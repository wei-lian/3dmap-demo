"""Render schematic, georeferenced map previews, not photographs.

Inputs are the checked-in Nanchang OSM vectors and AWS Terrarium DEM. The
orthographic view uses the actual local metre coordinates and sampled heights.
Building heights without OSM height tags use the compiler's default. This
script needs numpy, Pillow and shapely 2; the local project dependency directory
is also supported. Run from any directory with Python 3.

Map data © OpenStreetMap contributors, via OpenFreeMap.
https://www.openstreetmap.org/copyright · https://openfreemap.org/
Elevation: AWS Open Data Terrain Tiles (Terrarium).
https://registry.opendata.aws/terrain-tiles/
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCAL_DEPS = ROOT / "artifacts/shaoxing/deps"
if LOCAL_DEPS.is_dir():
    sys.path.insert(0, str(LOCAL_DEPS))

import numpy as np
import shapely as geo
from PIL import Image, ImageDraw
from shapely.strtree import STRtree

DATA = ROOT / "public/nanchang"
OUT = DATA / "previews"
CENTER_LON, CENTER_LAT = 115.892151, 28.676493
W, H, SS = 480, 270, 2
ANGLE = math.radians(23)
CA, SA = math.cos(ANGLE), math.sin(ANGLE)
TILT = .53

# The view spans differ by site type. These are map windows centred on the
# place coordinates, not surveyed scenic-area boundaries.
WIDE = {"meiling", "hongya", "yaohu", "aixihu", "xianghu", "zoo", "haihun", "anjian", "jinfeng"}


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf8"))


def ring(flat):
    return list(zip(flat[::2], flat[1::2]))


class Elevation:
    def __init__(self):
        self.meta = read("elevation.json")
        self.grid = np.fromfile(DATA / "elevation.bin", dtype="<i2").reshape(
            self.meta["height"], self.meta["width"]
        ).astype(np.float32)
        for _ in range(2):
            a = np.pad(self.grid, 1, mode="edge")
            windows = np.lib.stride_tricks.sliding_window_view(a, (3, 3))
            median = np.median(windows, axis=(-2, -1))
            bad = (np.abs(self.grid - median) > 120) | (self.grid < -50) | (self.grid > 1000)
            self.grid[bad] = median[bad]

    def __call__(self, x, z):
        m = self.meta
        lon, lat = CENTER_LON + x / 96700, CENTER_LAT - z / 110850
        u = min(m["width"] - 1, max(0, (lon - m["west"]) / (m["east"] - m["west"]) * (m["width"] - 1)))
        v = min(m["height"] - 1, max(0, (m["north"] - lat) / (m["north"] - m["south"]) * (m["height"] - 1)))
        i, j = int(u), int(v)
        a, b = u - i, v - j
        i1, j1 = min(i + 1, m["width"] - 1), min(j + 1, m["height"] - 1)
        return float((self.grid[j, i] * (1 - a) + self.grid[j, i1] * a) * (1 - b)
                     + (self.grid[j1, i] * (1 - a) + self.grid[j1, i1] * a) * b)


class Layer:
    def __init__(self, rows, kind):
        self.shapes, self.values = [], []
        for value, flat in rows:
            points = ring(flat)
            if len(points) < (3 if kind == "polygon" else 2):
                continue
            shape = geo.Polygon(points) if kind == "polygon" else geo.LineString(points)
            if shape.is_empty:
                continue
            self.shapes.append(shape)
            self.values.append(value)
        self.tree = STRtree(self.shapes)

    def clip(self, window):
        for index in self.tree.query(window):
            shape = self.shapes[index]
            try:
                if not shape.is_valid:
                    shape = geo.make_valid(shape)
                shape = shape.intersection(window)
                if not shape.is_empty:
                    yield self.values[index], shape
            except geo.GEOSException:
                continue


def parts(shape, kind):
    if shape.geom_type == kind:
        yield shape
    elif hasattr(shape, "geoms"):
        for child in shape.geoms:
            yield from parts(child, kind)


def shade(color, amount):
    return tuple(max(0, min(255, round(c + amount))) for c in color)


def landmark_triangles():
    # Export the actual local Three.js landmark geometry used by the atlas.
    # Other sites retain their mapped footprints without invented buildings.
    code = r'''
import * as T from 'three';
import { createDetailedLandmark } from './src/views/nanchang/landmarks.js';
const output = {};
for (const id of ['tengwang','shengjin']) {
  const root = createDetailedLandmark(id), faces = [];
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const p=mesh.geometry.getAttribute('position'), ix=mesh.geometry.index;
    const color=mesh.material.color.getHexString();
    for (let i=0; i<(ix ? ix.count : p.count); i+=3) {
      const vertices=[];
      for (let j=0;j<3;j++) {
        const v=new T.Vector3().fromBufferAttribute(p,ix ? ix.getX(i+j) : i+j).applyMatrix4(mesh.matrixWorld);
        vertices.push(v.toArray().map(n=>n*.36));
      }
      faces.push([color,vertices]);
    }
  });
  output[id]=faces;
}
console.log(JSON.stringify(output));
'''
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=ROOT, encoding="utf8"))


def render(place, layers, elevation, landmarks):
    x, z = (place["lon"] - CENTER_LON) * 96700, (CENTER_LAT - place["lat"]) * 110850
    width, depth = ((1800, 1250) if place["id"] in WIDE else
                    (450, 350) if place["id"] in landmarks else (900, 700))
    left, right, top, bottom = x - width / 2, x + width / 2, z - depth / 2, z + depth / 2
    window = geo.box(left, top, right, bottom)
    img = Image.new("RGB", (W * SS, H * SS), (228, 237, 232))
    draw = ImageDraw.Draw(img)
    # Sample a wider area than the visible window. The central crop fills the
    # card with local terrain instead of showing the edges of a map tile.
    n, m = (100, 76) if place["id"] in WIDE else (60, 48)
    samples = np.array([[elevation(left + width * i / n, top + depth * j / m)
                         for i in range(n + 1)] for j in range(m + 1)])
    base = float(samples.min())
    heights_y = [((SA * (left + width * i / n - x) + CA * (top + depth * j / m - z)) * TILT
                  - (samples[j, i] - base) * 1.6)
                 for j in range(m + 1) for i in range(n + 1)]
    ymin, ymax = min(heights_y) - 45, max(heights_y)
    scale = min((W - 36) / (CA * width + SA * depth),
                (H - 50) / (ymax - ymin)) * SS * 2.5
    ycenter = (ymin + ymax) / 2

    def project(u, v, h=None):
        if h is None:
            h = elevation(u, v)
        dx, dz = u - x, v - z
        return (W * SS / 2 + (CA * dx - SA * dz) * scale,
                H * SS * .48 + ((SA * dx + CA * dz) * TILT - (h - base) * 1.6 - ycenter) * scale)

    def poly(points, color):
        draw.polygon(points, fill=color)

    def projected(coords, height=None):
        return [project(u, v, height) for u, v in coords]

    # Terrain cells are ordered back to front. A light hillshade provides
    # relief in mountainous areas without inventing photographic detail.
    cells = [(i, j) for j in range(m) for i in range(n)]
    cells.sort(key=lambda ij: SA * width * ij[0] / n + CA * depth * ij[1] / m)
    for i, j in cells:
        uv = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
        heights = [samples[b, a] for a, b in uv]
        slope = ((heights[0] - heights[1]) / (width / n)
                 + (heights[0] - heights[3]) / (depth / m)) * 70
        h = sum(heights) / 4
        color = (205, 222, 191) if h < 55 else (181, 210, 174) if h < 180 else (151, 189, 157)
        corners = [project(left + width * a / n, top + depth * b / m, samples[b, a]) for a, b in uv]
        poly(corners, shade(color, max(-22, min(22, slope))))

    for kind, shape in layers["land"].clip(window):
        color = {"residential": (218, 222, 198), "commercial": (230, 217, 188),
                 "industrial": (204, 212, 198), "retail": (230, 217, 188)}.get(kind)
        if color:
            for p in parts(shape, "Polygon"):
                poly(projected(p.exterior.coords), color)

    for _, shape in layers["water"].clip(window):
        for p in parts(shape, "Polygon"):
            poly(projected(p.exterior.coords), (109, 183, 194))
    for kind, shape in layers["streams"].clip(window):
        for p in parts(shape, "LineString"):
            draw.line(projected(p.coords), fill=(101, 173, 189), width=(4 if kind else 2) * SS, joint="curve")
    # Road hierarchy matches the source compiler. Draw casing before centres.
    roads = list(layers["roads"].clip(window))
    roads.sort(key=lambda item: -item[0])
    for rank, shape in roads:
        color = [(224, 152, 87), (234, 175, 103), (245, 204, 139), (248, 228, 184),
                 (249, 242, 216), (249, 245, 228), (237, 231, 207), (246, 239, 217), (143, 151, 146)][min(8, rank)]
        for p in parts(shape, "LineString"):
            points = projected(p.coords)
            thickness = (5 if rank < 2 else 3 if rank < 4 else 2) * SS
            draw.line(points, fill=(173, 175, 153), width=thickness + SS, joint="curve")
            draw.line(points, fill=color, width=thickness, joint="curve")

    buildings = []
    for height, shape in layers["buildings"].clip(window):
        for p in parts(shape, "Polygon"):
            if p.area < 12:
                continue
            centre = p.centroid
            if place["id"] in landmarks and math.hypot(centre.x - x, centre.y - z) < 42:
                continue
            order = SA * (centre.x - x) + CA * (centre.y - z)
            buildings.append((order, max(3, min(100, height)), p))
    for _, height, p in sorted(buildings, key=lambda item: item[0]):
        centre = p.centroid
        h = elevation(centre.x, centre.y)
        points = list(p.exterior.coords)
        low, high = projected(points, h), projected(points, h + height / 1.6)
        for k in range(len(points) - 1):
            poly([low[k], low[k + 1], high[k + 1], high[k]], (134, 153, 144) if k % 2 else (163, 177, 160))
        poly(high, (224, 219, 195) if height < 25 else (177, 198, 193))

    if place["id"] in landmarks:
        ground = elevation(x, z)
        faces = []
        for color, vertices in landmarks[place["id"]]:
            a, b, c = np.array(vertices)
            normal = np.cross(b - a, c - a)
            length = np.linalg.norm(normal)
            if length < 1e-6:
                continue
            normal /= length
            light = max(0, float(normal @ np.array([-.45, .82, .35])))
            rgb = tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))
            rgb = tuple(round(v * (.70 + .30 * light)) for v in rgb)
            order = float(SA * (a[0] + b[0] + c[0]) / 3 + CA * (a[2] + b[2] + c[2]) / 3
                          + (a[1] + b[1] + c[1]) / 3 * .6)
            points = [project(x + u, z + v, ground + h / 1.6) for u, h, v in vertices]
            faces.append((order, points, rgb))
        for _, points, color in sorted(faces, key=lambda item: item[0]):
            poly(points, color)

    return img.resize((W, H), Image.Resampling.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    command = ["node", "--input-type=module", "-e",
               "import {places} from './src/views/nanchang/places.js'; console.log(JSON.stringify(places))"]
    places = json.loads(subprocess.check_output(command, cwd=ROOT, encoding="utf8"))
    city = read("city.json")
    layers = {
        "land": Layer(read("landuse.json"), "polygon"),
        "water": Layer([(0, p[0]) for p in city["lakes"]], "polygon"),
        "streams": Layer(city["streams"], "line"),
        "roads": Layer(city["roads"], "line"),
        "buildings": Layer(read("buildings.json"), "polygon"),
    }
    elevation = Elevation()
    landmarks = landmark_triangles()
    for place in places:
        image = render(place, layers, elevation, landmarks)
        image.save(OUT / (place["id"] + ".webp"), "WEBP", quality=88, method=6)
        print(place["id"], flush=True)
    print(f"Wrote {len(places)} map previews to {OUT}")


if __name__ == "__main__":
    main()
