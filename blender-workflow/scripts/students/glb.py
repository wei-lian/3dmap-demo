"""Small GLB 2.0 writer. All materials embedded, additional clothes kept out of the default scene."""
import json
import struct
import numpy as np
from motion import Motion
from textiles import tangent_frame
from expression import blink_delta, blink_curve


def padded(blob, fill=b'\0'):
    return blob + fill * (-len(blob) % 4)


class Kit:
    def __init__(self, rig):
        self.rig = rig
        self.binary = bytearray()
        self.nodes, self.meshes, self.materials = [], [], []
        self.images, self.textures, self.animations = [], [], []
        self.views, self.accessors = [], []
        self.roots = [0]
        self.eyelids = []
        inverse = []
        for name, parent in rig.parents.items():
            p = rig.joints[name]
            local = p if parent is None else p - rig.joints[parent]
            node = {'name': name.replace('.', '_'), 'translation': local.tolist()}
            if parent is not None:
                self.nodes[rig.index[parent]].setdefault('children', []).append(rig.index[name])
            else:
                node['extras'] = {'stride': rig.stride, 'runStride': rig.run_stride,
                                  'eye': rig.eye[1], 'height': rig.person.height, 'joint': name}
            self.nodes.append(node)
            bind = np.eye(4)
            bind[3, :3] = -p
            inverse.append(bind.reshape(16))
        self.skin = {'name': 'Student', 'skeleton': 0, 'joints': list(range(len(rig.parents))),
                     'inverseBindMatrices': self.accessor(inverse)}

    def view(self, data, target=None):
        view = {'buffer': 0, 'byteOffset': len(self.binary), 'byteLength': len(data)}
        if target:
            view['target'] = target
        self.views.append(view)
        self.binary.extend(padded(data))
        return len(self.views) - 1

    def accessor(self, values, kind='f', target=None, bounds=False, normalized=False):
        array = np.asarray(values, dtype={'f': '<f4', 'h': '<u2', 'b': 'u1', 's': '<i2'}[kind])
        if not np.isfinite(array).all():
            raise ValueError('Bad asset data')
        width = 1 if array.ndim == 1 else array.shape[1]
        accessor = {'componentType': {'f': 5126, 'b': 5121, 'h': 5123, 's': 5122}[kind],
                    'count': len(array), 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[width],
                    'bufferView': self.view(array.tobytes(), target)}
        if bounds:
            vectors = array.reshape(-1, width)
            accessor.update(min=vectors.min(0).tolist(), max=vectors.max(0).tolist())
        if normalized:
            accessor['normalized'] = True
        self.accessors.append(accessor)
        return len(self.accessors) - 1

    def material(self, name, texture=None, color=(1., 1., 1.), rough=.76, metal=0., alpha=None, double=False):
        pbr = {'metallicFactor': metal, 'roughnessFactor': rough, 'baseColorFactor': [*color, 1.]}
        material = {'name': name, 'pbrMetallicRoughness': pbr, 'doubleSided': double}
        if texture:
            mime = 'image/jpeg' if texture[:2] == b'\xff\xd8' else 'image/png'
            self.images.append({'bufferView': self.view(texture), 'mimeType': mime, 'name': name})
            self.textures.append({'source': len(self.images) - 1})
            pbr['baseColorTexture'] = {'index': len(self.textures) - 1}
        if alpha:
            material.update(alphaMode='MASK', alphaCutoff=alpha)
        self.materials.append(material)
        return len(self.materials) - 1

    def thread(self,material,name,picture):
        self.images.append({'bufferView':self.view(picture),'mimeType':'image/jpeg','name':'Weave_'+name})
        self.textures.append({'source':len(self.images)-1})
        self.materials[material]['normalTexture']={'index':len(self.textures)-1,'texCoord':1,'scale':.51 if name=='tee' else .69}

    def surface(self, name, surface, material, triangles=None, uniform='', accessory='', normals=None, colors=None):
        faces = surface.triangles if triangles is None else triangles
        if not len(faces):
            return
        pairs, indices = np.unique(faces.reshape(-1, 2), axis=0, return_inverse=True)
        if len(pairs) >= 65535:
            raise ValueError('Part exceeds unsigned short index capacity')
        rows, uvs = pairs.T
        xyz = surface.xyz[rows]
        normals = (surface.vertex_normals() if normals is None else normals)[rows]
        zero = np.linalg.norm(normals, axis=1) < 1e-6
        normals[zero] = [0., 1., 0.]
        influence = surface.influence[rows]
        joints = np.argsort(-influence, axis=1)[:, :4]
        weights = np.take_along_axis(influence, joints, axis=1)
        # Round the first weight last, retaining an exact sum after quantization.
        packed = np.rint(weights / weights.sum(1, keepdims=True) * 65535).astype(int)
        packed[:, 0] += 65535 - packed.sum(1)
        joints[packed == 0] = 0
        attrs = {
            'POSITION': self.accessor(xyz, 'f', 34962, True),
            'NORMAL': self.accessor(normals, 'f', 34962),
            'JOINTS_0': self.accessor(joints, 'b', 34962),
            'WEIGHTS_0': self.accessor(packed, 'h', 34962, normalized=True)
        }
        if surface.uv is not None:
            uv = surface.uv[uvs]
            if uv.min() >= 0 and uv.max() <= 1.:
                attrs['TEXCOORD_0'] = self.accessor(np.rint(uv * 65535), 'h', 34962, normalized=True)
            else:
                attrs['TEXCOORD_0'] = self.accessor(uv, 'f', 34962)
        if 'normalTexture' in self.materials[material]:
            tangent=tangent_frame(xyz,normals,uv,indices.reshape(-1,3))
            attrs['TANGENT']=self.accessor(tangent,'f',34962)
            attrs['TEXCOORD_1']=self.accessor(uv*6.,'f',34962)
        if colors is not None:
            attrs['COLOR_0'] = self.accessor(np.column_stack([colors[rows], np.full(len(rows), 255)]),
                                            'b', 34962, normalized=True)
        primitive = {'attributes': attrs, 'indices': self.accessor(indices.ravel(), 'h', 34963),
                     'material': material}
        node = {'name': name, 'skin': 0, 'mesh': len(self.meshes)}
        mesh = {'name': name, 'primitives': [primitive]}
        if name.startswith('Skin') or name in ('Iris', 'Lashes'):
            delta = blink_delta(surface, name, self.rig)[rows]
            if np.max(abs(delta)) > .00001:
                self.eyelids.append(len(self.nodes))
                primitive['targets'] = [{'POSITION': self.accessor(delta,'f',34962,True)}]
                mesh.update(weights=[0.], extras={'targetNames':['Blink']})
        self.meshes.append(mesh)
        if uniform:
            node['extras'] = {'uniform': uniform}
        if accessory:
            node['extras'] = {'accessory': accessory}
        if ((not uniform or self.rig.person.style in uniform.split()) and
                (not accessory or self.rig.person.accessory in accessory.split())):
            self.roots.append(len(self.nodes))
        self.nodes.append(node)

    def animate(self):
        for name, times, data in Motion(self.rig).clips():
            samplers, channels = [], []
            time = self.accessor(times, bounds=True)
            for (bone, path), values in data.items():
                if len(values) != len(times):
                    raise ValueError(f'Incomplete keyframes in {name} / {bone}')
                if path == 'rotation' and np.max(np.abs(np.asarray(values)[:, :3])) < 1e-6:
                    continue
                i = self.rig.index[bone]
                if name == 'Idle':
                    self.nodes[i][path] = values[0].tolist()
                channels.append({'sampler': len(samplers), 'target': {'node': i, 'path': path}})
                samplers.append({'input': time, 'output': self.accessor(values)})
            if self.eyelids:
                when, values = blink_curve(name, times[-1])
                for i in self.eyelids:
                    channels.append({'sampler':len(samplers), 'target':{'node':i,'path':'weights'}})
                samplers.append({'input':self.accessor(when,bounds=True),'output':self.accessor(values)})
            self.animations.append({'name': name, 'samplers': samplers, 'channels': channels})

    def write(self, destination):
        self.animate()
        doc = {'asset': {'version': '2.0', 'generator': 'USX Campus Student Studio',
                         'copyright': 'Includes CC0 MakeHuman HM08 and system assets (makehumancommunity.org)'},
               'scene': 0, 'scenes': [{'name': self.rig.person.key, 'nodes': self.roots}],
               'nodes': self.nodes, 'meshes': self.meshes, 'skins': [self.skin],
               'materials': self.materials, 'textures': self.textures, 'images': self.images,
               'accessors': self.accessors, 'bufferViews': self.views, 'animations': self.animations,
               'buffers': [{'byteLength': len(self.binary)}]}
        header = padded(json.dumps(doc, separators=(',', ':')).encode(), b' ')
        blob = (struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header) + len(self.binary), len(header), b'JSON') +
                header + struct.pack('<I4s', len(self.binary), b'BIN\0') + self.binary)
        destination.write_bytes(blob)
        print(destination.name, len(blob), 'bytes,', len(self.meshes), 'parts,',
              sum(a['count'] // 3 for a in self.accessors if 'target' in self.views[a['bufferView']]
                  and self.views[a['bufferView']]['target'] == 34963), 'triangles including options')
