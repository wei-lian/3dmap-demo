"""从已有智慧园区 GLB 提取城市可用的静态模型。"""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'src/views/campus/assets/nanshan-site.glb'
OUTPUT = ROOT / 'src/views/city-life/assets/campus-streets.glb'
NAMES = {
    'bench', 'bin', 'lantern', 'planter', 'camphor', 'ginkgo', 'cedar', 'grove',
    'courtyard', 'residence', 'shop', 'tower',
}
NAMES |= {name + '_far' for name in ('bench', 'bin', 'lantern', 'planter', 'camphor', 'ginkgo', 'cedar', 'grove')}


def extract():
    data = SOURCE.read_bytes()
    size, kind = struct.unpack_from('<II', data, 12)
    if data[:4] != b'glTF' or kind != 0x4E4F534A:
        raise ValueError('源文件不是 GLB')
    source = json.loads(data[20:20 + size])
    offset = 20 + size
    length, kind = struct.unpack_from('<II', data, offset)
    if kind != 0x004E4942:
        raise ValueError('缺少 GLB 二进制数据')
    binary = memoryview(data)[offset + 8:offset + 8 + length]
    if source.get('extensionsUsed') or source.get('images'):
        raise ValueError('源模型含有尚未处理的扩展或贴图')

    result = {'asset': source['asset'], 'scene': 0, 'scenes': [{'nodes': []}],
              'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': []}
    payload = bytearray()
    maps = {name: {} for name in ('materials', 'accessors', 'bufferViews')}

    def copy_view(index):
        if index not in maps['bufferViews']:
            view = dict(source['bufferViews'][index])
            if view['buffer'] != 0:
                raise ValueError('模型包含多个缓冲区')
            start = view.get('byteOffset', 0)
            payload.extend(b'\0' * (-len(payload) % 4))
            view['byteOffset'] = len(payload)
            payload.extend(binary[start:start + view['byteLength']])
            maps['bufferViews'][index] = len(result['bufferViews'])
            result['bufferViews'].append(view)
        return maps['bufferViews'][index]

    def copy_accessor(index):
        if index not in maps['accessors']:
            accessor = dict(source['accessors'][index])
            if 'sparse' in accessor:
                raise ValueError('暂不支持稀疏访问器')
            accessor['bufferView'] = copy_view(accessor['bufferView'])
            maps['accessors'][index] = len(result['accessors'])
            result['accessors'].append(accessor)
        return maps['accessors'][index]

    def copy_material(index):
        if index not in maps['materials']:
            maps['materials'][index] = len(result['materials'])
            result['materials'].append(source['materials'][index])
        return maps['materials'][index]

    found = set()
    for node in source['nodes']:
        name = node.get('extras', {}).get('asset')
        if name not in NAMES:
            continue
        if node.get('children') or any(k in node for k in ('matrix', 'translation', 'rotation', 'scale')):
            raise ValueError(f'模型 {name} 含未处理的变换')
        mesh = source['meshes'][node['mesh']]
        primitives = []
        for primitive in mesh['primitives']:
            p = dict(primitive)
            p['attributes'] = {key: copy_accessor(value) for key, value in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = copy_accessor(p['indices'])
            if 'material' in p:
                p['material'] = copy_material(p['material'])
            primitives.append(p)
        result['scenes'][0]['nodes'].append(len(result['nodes']))
        result['nodes'].append({**node, 'mesh': len(result['meshes'])})
        result['meshes'].append({**mesh, 'primitives': primitives})
        found.add(name)
    if found != NAMES:
        raise ValueError(f'缺少模型 {NAMES - found}')
    result['buffers'] = [{'byteLength': len(payload)}]
    encoded = json.dumps(result, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    encoded += b' ' * (-len(encoded) % 4)
    payload.extend(b'\0' * (-len(payload) % 4))
    total = 12 + 8 + len(encoded) + 8 + len(payload)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(struct.pack('<4sII', b'glTF', 2, total) +
                       struct.pack('<II', len(encoded), 0x4E4F534A) + encoded +
                       struct.pack('<II', len(payload), 0x004E4942) + payload)
    print(f'已提取 {len(found)} 个模型，{OUTPUT.stat().st_size} 字节')


if __name__ == '__main__':
    extract()
