"""Load locked CC0 geometry and garment correspondences. No third-party code execution."""
import hashlib
import io
import json
import os
import re
import urllib.request
import zipfile
from dataclasses import dataclass
from pathlib import Path
import numpy as np
from PIL import Image
from profiles import targets

LOCK = json.loads(Path(__file__).with_name('sources.json').read_text(encoding='utf-8'))


def digest(file):
    h = hashlib.sha256()
    with file.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def prepare(folder, fetch=False):
    """只接受锁定的网格、纹理和骨骼原始数据，下载需显式指定 --fetch。"""
    folder.mkdir(exist_ok=True, parents=True)
    for filename, (path, checksum) in LOCK['sources'].items():
        output = folder / filename
        if output.exists():
            if digest(output) != checksum:
                raise ValueError(f'Unrecognised source file: {output}')
            continue
        if not fetch:
            raise FileNotFoundError(f'Missing {output}. Use --fetch to obtain CC0 source assets.')
        if path.startswith('https://'):
            urls = [path, path.replace('files.', 'files2.')]
        else:
            commit = LOCK['commit']
            urls = [f'https://cdn.jsdelivr.net/gh/makehumancommunity/makehuman@{commit}/{path}',
                    f'https://raw.githubusercontent.com/makehumancommunity/makehuman/{commit}/{path}']
        temporary = output.with_suffix(output.suffix + '.part')
        for url in urls:
            try:
                with urllib.request.urlopen(url, timeout=60) as stream, temporary.open('wb') as tmp:
                    for block in iter(lambda: stream.read(1024 * 1024), b''):
                        tmp.write(block)
                if digest(temporary) != checksum:
                    raise ValueError('Source hash mismatch')
                os.replace(temporary, output)
                break
            except (OSError, ValueError) as e:
                print(filename, e)
        else:
            raise RuntimeError('Unable to obtain verified file ' + filename)


@dataclass
class Surface:
    xyz: np.ndarray
    uv: np.ndarray
    # Smoothing must be calculated on shared OBJ positions before UV seams are split.
    triangles: np.ndarray
    influence: np.ndarray = None
    hide: np.ndarray = None

    def vertex_normals(self):
        a, b, c = self.xyz[self.triangles[:, :, 0]].transpose(1, 0, 2)
        normal = np.cross(b - a, c - a)
        normal /= np.maximum(1e-12, np.linalg.norm(normal, axis=1, keepdims=True))
        sums = np.zeros_like(self.xyz)
        for i in range(3):
            np.add.at(sums, self.triangles[:, i, 0], normal)
        return sums / np.maximum(1e-12, np.linalg.norm(sums, axis=1, keepdims=True))


def obj(source, body=False):
    xyz, uv, triangles = [], [], []
    for line in source.splitlines():
        if line.startswith('v '):
            xyz.append(line.split()[1:4])
        elif line.startswith('vt '):
            uv.append(line.split()[1:3])
        elif body and line.startswith('g ') and line.strip() != 'g body':
            break
        elif line.startswith('f '):
            poly = [v.split('/')[:2] for v in line.split()[1:]]
            for i in range(2, len(poly)):
                triangles.append((poly[0], poly[i - 1], poly[i]))
    texcoords = np.asarray(uv, float)
    texcoords[:, 1] = 1. - texcoords[:, 1]
    return Surface(np.asarray(xyz, float), texcoords, np.asarray(triangles, int) - 1)


def fit(surface, source, base):
    """在变形后的人体参考三角形上重建衣物，保留法向偏移、关节权重和遮挡区域。"""
    rows, scales, mask = [], np.ones(3), np.zeros(len(base.xyz), bool)
    mapping = source.split('delete_verts')
    for line in mapping[0].splitlines():
        fields = line.split()
        if not fields:
            continue
        if fields[0] in ('x_scale', 'y_scale', 'z_scale'):
            axis = 'xyz'.index(fields[0][0])
            delta = base.xyz[int(fields[1]), axis] - base.xyz[int(fields[2]), axis]
            scales[axis] = abs(delta) / float(fields[3])
        elif fields[0].isdigit():
            rows.append(fields if len(fields) == 9 else [fields[0], 0, 0, 1., 0, 0, 0, 0, 0])
    if len(rows) != len(surface.xyz):
        raise ValueError(f'Invalid garment map, expected {len(surface.xyz)} verts, got {len(rows)}')
    m = np.array(rows, dtype=float)
    indices, bary, offset = m[:, :3].astype(int), m[:, 3:6, None], m[:, 6:]
    surface.xyz = np.sum(base.xyz[indices] * bary, axis=1) + offset * scales
    surface.influence = np.maximum(0, np.sum(base.influence[indices] * bary, axis=1))
    if len(mapping) > 1:
        for start, end in re.findall(r'(\d+)(?:\s*-\s*(\d+))?', mapping[1]):
            mask[int(start):int(end or start) + 1] = True
    surface.hide = mask
    return surface


class Library:
    def __init__(self, folder):
        self.folder = folder
        self.archive = zipfile.ZipFile(folder / 'makehuman_system_assets.zip')
        self.skeleton = json.loads((folder / 'default.mhskel').read_bytes())
        self.weights = json.loads((folder / 'default_weights.mhw').read_bytes())['weights']
        self.files = {p.split('/')[-1].rsplit('.', 1)[0]: p[:-4]
                      for p in self.archive.namelist() if p.endswith('.obj')}

    def body(self, person):
        base = obj((self.folder / 'base.obj').read_text(encoding='utf-8'), True)
        for name, amount in targets(person):
            morph = np.loadtxt(self.folder / (name + '.target'))
            base.xyz[morph[:, 0].astype(int)] += morph[:, 1:] * amount
        base.xyz[:, 0] *= person.build
        return base

    def part(self, name, base):
        stem = self.files[name]
        mesh = obj(self.archive.read(stem + '.obj').decode())
        return fit(mesh, self.archive.read(stem + '.mhclo').decode(), base)

    def image(self, name):
        if name == 'brown':
            material = 'eyes/materials/brown.mhmat'
        else:
            material = next(p for p in self.archive.namelist() if p.endswith('/' + name + '.mhmat'))
        lines = self.archive.read(material).decode().splitlines()
        filename = next(s.split()[1] for s in lines if s.startswith('diffuseTexture '))
        path = material.rsplit('/', 1)[0] + '/' + filename
        return Image.open(io.BytesIO(self.archive.read(path)))
