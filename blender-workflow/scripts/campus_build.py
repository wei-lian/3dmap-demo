"""Rebuild an editable, linked campus from local map data and export its mesh library."""
import argparse
import hashlib
from array import array
from functools import lru_cache
import json
from math import radians
from pathlib import Path
import sys
import time

import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workflow import write_json, signature, png_valid, frame_reusable
from blender_task import audit, devices, look_at
from save_hooks import register
from campus_mesh import Part
from campus_homes import build_homes
from campus_people import build_people, pose
from campus_planting import build_planting


def xyz(p):
    return p[0], -p[2], p[1]


@lru_cache(None)
def rgba(hex_color):
    def linear(v):
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(linear(int(hex_color[i:i+2], 16)/255) for i in (1, 3, 5)) + (1.0,)


@lru_cache(None)
def finish(role):
    mat = bpy.data.materials.new('Campus_' + role)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    tint = nodes.new('ShaderNodeVertexColor')
    tint.layer_name = 'Tint'
    tint.location = (-540, 320)
    links.new(tint.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .28 if role == 'glass' else .74
    if role in ('light', 'accent'):
        links.new(tint.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = .48 if role == 'light' else .68
    return mat


def make_object(part, group):
    mesh = bpy.data.meshes.new(part.name)
    mesh.from_pydata(part.vertices, [], part.polys)
    if mesh.validate(verbose=False):
        raise ValueError('Invalid geometry: ' + part.name)
    slots, colors, indices = {}, array('f'), array('i')
    for poly, paint in zip(mesh.polygons, part.paint, strict=True):
        tag, _, value = paint.rpartition(':')
        role = {'window':'glass', 'warm':'light', 'cool':'light', 'lit':'light', 'accent':'accent'}.get(tag, 'stone')
        if role not in slots:
            slots[role] = len(slots)
            mesh.materials.append(finish(role))
        indices.append(slots[role])
        colors.extend(rgba(value) * poly.loop_total)
    mesh.polygons.foreach_set('material_index', indices)
    tint = mesh.color_attributes.new('Tint', 'BYTE_COLOR', 'CORNER')
    tint.data.foreach_set('color', colors)
    mesh.color_attributes.active_color = tint
    mesh.update()
    ob = bpy.data.objects.new(part.name, mesh)
    group.objects.link(ob)
    ob['asset'] = part.name
    return ob


def camera(scene, name, location, aim, width):
    data = bpy.data.cameras.new(name)
    data.type = 'ORTHO'
    data.ortho_scale, data.clip_end = width, 12000
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = xyz(location)
    look_at(obj, xyz(aim))
    return obj


def setup(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 6
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1
    scene.cycles.sample_clamp_indirect = 3
    scene.render.threads_mode, scene.render.threads = 'FIXED', 2
    scene.render.resolution_x, scene.render.resolution_y = 960, 576
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.fps = 24
    scene.render.filepath = '//../renders/campus/'
    scene.world = bpy.data.worlds.new('Evening skylight')
    scene.world.color = (.56, .68, .87)
    if not scene.world.node_tree:
        scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get('Background')
    if background:
        background.inputs['Color'].default_value = (.56, .68, .87, 1)
        background.inputs['Strength'].default_value = .32
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    data = bpy.data.lights.new('West sun', 'SUN')
    data.energy, data.angle, data.color = 3.5, .11, (1, .87, .71)
    sun = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(sun)
    sun.location = xyz((-5, 8, 3))
    look_at(sun, (0,0,0))
    fill_data = bpy.data.lights.new('Soft bounce', 'SUN')
    fill_data.energy, fill_data.angle, fill_data.color = 1.12, .46, (.81, .9, 1)
    fill = bpy.data.objects.new(fill_data.name, fill_data)
    scene.collection.objects.link(fill)
    fill.location = xyz((5,3,1))
    look_at(fill, (0,0,0))
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = .23
    scene.frame_end = 24


def sample_scene(place, decor, data):
    for i, name in enumerate(('courtyard', 'shop', 'residence', 'tower')):
        place(name, ((i-1.5)*74, 0, -36))
    for i, name in enumerate(('cedar','camphor','ginkgo','grove')):
        place(name, ((i-1.5)*48,0,8))
    for i, name in enumerate(('lantern','bench','bin','planter')):
        place(name, ((i-1.5)*17,0,26))
    pavement = Part('Sample paving')
    pavement.box((0,-.3,-10),(320,.6,144),'#889497')
    pavement.box((0,-.32,45),(320,.66,28),'#485567')
    pavement.box((792,data['turf']-.5,190),(475,1,392),'#98aa7d')
    pavement.box((444,data['turf']-.5,156),(116,1,82),'#d1cfc2')
    pavement.box((812,data['turf']-.5,473),(110,1,76),'#d1cfc2')
    decor(pavement)
    for name in ('hall','lab','class','east','library','dorm'):
        x,z=data['centers'][name]
        place('shell_'+name,(x,0,z))
    for name in ('pavilions','academic'):
        place(name,(0,0,0))
    return [
        ('Gate', (941,69,26), (786,13.8,175), 111),
        ('Laboratory', (893,64,484), (824,21,258), 126),
        ('ReadingRoom', (450,5.9,190), (444.26,3.75,165.39), 11.74),
        ('ResidenceDoor', (803,6,441), (811.61,3.48,465.59), 10.68),
        ('Caizhen', (783,5.6,217.4), (763.42,3.56,222.79), 11.6),
        ('Street', (154,114,245), (0,24,-22), 356),
        ('Courtyard', (-130,146,-300), (0,27,-20), 367),
        ('Avenue', (32,27,79), (0,8,11), 104),
        ('Students', (24,8,35), (0,4.4,41), 26),
        ('StudentsBack', (-24,7,48), (0,4.4,41), 26),
    ]


def students(place, origins, poses=None):
    axes = Matrix.Rotation(radians(90), 3, 'X')
    for i, origin in enumerate(origins):
        parts = {}
        if poses:
            pivot = bpy.data.objects.new(f'Walker {i+1}', None)
            bpy.data.collections['Students'].objects.link(pivot)
            pivot.scale = (poses[0][i]['scale'],)*3
            for frame, actors in enumerate(poses, 1):
                pivot.location = xyz(actors[i]['position'])
                pivot.rotation_euler.z = actors[i]['angle']
                pivot.keyframe_insert('location', frame=frame)
                pivot.keyframe_insert('rotation_euler', index=2, frame=frame)
        for key, (parent, off) in pose(i).items():
            name = f'student{i}_' + key
            obj = place(name, off)
            if poses:
                obj.parent = parts[parent] if parent else pivot
                for frame, actors in enumerate(poses, 1):
                    joint = actors[i]['pose'][key]
                    obj.location = xyz(joint['offset'])
                    if not parent:
                        obj.keyframe_insert('location', frame=frame)
                    # Three XYZ composes X*Y*Z, the Blender equivalent is ZYX.
                    rot = Euler(joint['rotation'], 'ZYX').to_matrix()
                    obj.rotation_euler = (axes @ rot @ axes.transposed()).to_euler()
                    obj.keyframe_insert('rotation_euler', frame=frame)
            elif parent:
                obj.parent = parts[parent]
            else:
                obj.location += Vector(xyz(origin))
            parts[key] = obj


def render_previews(root, run, source, kit, names, views, sample):
    expected = (['Gate','Laboratory','ReadingRoom','ResidenceDoor','Caizhen','Street','Courtyard','Avenue','Students','StudentsBack'] if sample else
                ['Campus','Gate','Sports','Reverse','Promenade','Street'])
    if views != expected:
        raise ValueError('Unexpected preview camera list')
    start = time.perf_counter()
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    report = audit(root, time.perf_counter()-start)
    report.update(source=str(source), devices=devices(), glb_bytes=kit.stat().st_size,
                  kit_path=str(kit), kit_assets=names, frames=[])
    write_json(run/'audit.json', report)
    if report['errors'] or report['metrics']['placed_triangles'] > 1000000:
        raise RuntimeError('Check scene errors and bounded kit triangle budget before rendering')
    scene = bpy.context.scene
    start = time.perf_counter()
    images = root / 'renders' / source.stem
    images.mkdir(parents=True, exist_ok=True)
    scene.render.use_persistent_data = True
    sig = signature([source, Path(bpy.app.binary_path), Path(__file__), root/'config.json',
                     root/'assets/dependencies.json', *report['dependencies']])

    def render_one(name, filename, frame):
        image = images / (filename+'.png')
        sidecar = image.with_suffix('.json')
        key = f'{sig}-{name}-{frame}'
        reused = frame_reusable(image, sidecar, key)
        before = time.perf_counter()
        if not reused:
            scene.frame_set(frame)
            scene.camera = bpy.data.objects[name]
            scene.render.filepath = str(image)
            bpy.ops.render.render(write_still=True)
            if not png_valid(image):
                raise RuntimeError('Unreadable preview: '+str(image))
            write_json(sidecar, {'signature':key, 'sha256':signature([image])})
        report['frames'].append({'path':str(image), 'frame':frame, 'reused':reused,
                                 'seconds':time.perf_counter()-before})
        report['metrics']['render_seconds'] = time.perf_counter()-start
        write_json(run/'audit.json', report)

    for name in views:
        render_one(name, name, 1)
    if not sample:
        scene.render.resolution_percentage = 40
        scene.cycles.samples = 3
        for frame in range(2, 8):
            render_one('Street', 'Step_%02d' % frame, frame)
    print('Blender asset kit', kit, len(names), signature([kit]))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path)
    parser.add_argument('--run', type=Path)
    parser.add_argument('--mode')
    parser.add_argument('--mascot', action='store_true')
    parser.add_argument('--study', choices=('clay','paint','rig'))
    parser.add_argument('--form', choices=('child','student','adult'), default='child')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    root, run = args.root, args.run
    sample = args.mode == 'campus-sample'
    if sample and args.mascot and args.study:
        from blue_guide.workshop import produce
        return produce(root,run,args.study)
    if sample and args.mascot:
        from whale_study import assemble
        return assemble(root, run, args.form)
    # Same procedural inputs can resume after interruption. Any manual edit of
    # the saved project invalidates the cache and is preserved in its own file.
    folder = root / 'scenes'
    prefix = 'street-study' if sample else 'nanshan'
    index = root / 'reports' / (prefix + '-assembly.json')
    data = root.parent/'src/views/campus'
    inputs = [Path(bpy.app.binary_path), root/'config.json', root/'assets/dependencies.json',
              *sorted((root/'scripts').glob('*.py'))]
    inputs.extend([data/'operations.json', data/'campuses.json', data/'kit-sizes.json',
                   root/'scripts/campus_plan.mjs'])
    plan = (run/'plan.json').read_bytes()
    sig = hashlib.sha256(signature(inputs).encode() + plan).hexdigest()
    try:
        previous = json.loads(index.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        previous = {}
    if previous.get('inputs') == sig:
        source, kit = Path(previous['source']), Path(previous['kit'])
        if (source.resolve().parent == folder.resolve() and source.stem.startswith(prefix+'_v')
                and kit.resolve().is_relative_to((root/'reports/runs').resolve())
                and source.is_file() and kit.is_file() and signature([source,kit]) == previous['digest']):
            render_previews(root, run, source, kit, previous['names'], previous['views'], sample)
            return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup(scene)
    site = json.loads(plan)
    scene.unit_settings.scale_length = 1/site['unit']
    light=bpy.data.objects['West sun']
    light.location=xyz((5,8,-3))
    look_at(light,(0,0,0))
    groups, originals, used = {}, {}, set()

    def group(name):
        if name not in groups:
            groups[name] = bpy.data.collections.new(name)
            scene.collection.children.link(groups[name])
        return groups[name]

    def put(part, category):
        originals[part.name] = make_object(part, group(category))
        return originals[part.name]

    def build(builder, category):
        parts = {}
        def make(name):
            parts[name] = Part(name)
            return parts[name]
        builder(make)
        for model in parts.values():
            # Symmetric legs have identical topology AND colours. Keep two pivots but one mesh.
            left = model.name[:-1] + 'L'
            other = parts.get(left) if model.name.endswith('R') else None
            if other and (other.vertices,other.polys,other.paint) == (model.vertices,model.polys,model.paint):
                obj = originals[left].copy()
                obj.name = obj['asset'] = model.name
                group(category).objects.link(obj)
                originals[model.name] = obj
            else:
                put(model, category)

    build(build_people, 'Students')
    build(build_homes, 'Neighborhood')
    build(build_planting, 'Landscape')
    from nanshan_architecture import whole_campus
    build(lambda make: whole_campus(make,site,sample), 'Architecture')
    if not sample:
        from campus_lod import build_lods
        build(build_lods, 'Web LOD')
    for ob in originals.values():
        ob.select_set(True)
    context = bpy.context
    context.view_layer.objects.active = next(iter(originals.values()))
    kit = run / 'campus.glb'
    # Export at the modelling origin. Every web instance keeps its own transform.
    bpy.ops.export_scene.gltf(filepath=str(kit), export_format='GLB',
                              use_selection=True, export_yup=True, export_animations=False,
                              export_texcoords=False, export_extras=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    bpy.ops.object.select_all(action='DESELECT')
    # Keep proxy meshes editable, but only use the full assets for Cycles.
    if not sample:
        groups['Web LOD'].hide_viewport = True
        groups['Web LOD'].hide_render = True

    def place(name, loc, turn=0, scale=(1,1,1)):
        ob = originals[name]
        if name in used:
            instance = ob.copy()
            ob.users_collection[0].objects.link(instance)
            ob = instance
        used.add(name)
        ob.location = xyz(loc)
        ob.rotation_euler.z = turn
        ob.scale = (scale[0], scale[2], scale[1])
        return ob

    def decor(part):
        return make_object(part, group('Site'))

    if sample:
        views = sample_scene(place, decor, site)
        students(place, [(0,.03,35),(0,.03,41),(0,.03,47)])
    else:
        from campus_site import assemble
        views = assemble(place, decor, students, site)
    unused = {name for name in originals if name not in used and not name.endswith('_far')}
    if unused:
        raise RuntimeError('Unplaced kit assets: ' + str(unused))
    for params in views:
        view = camera(scene, *params)
        if scene.camera is None:
            scene.camera = view
    scene.camera = bpy.data.objects[views[0][0]]
    scene.frame_set(1)
    scene['phase'] = args.mode
    version = max([0]+[int(p.stem.rsplit('_v', 1)[-1]) for p in folder.glob(prefix+'_v[0-9][0-9][0-9].blend')])+1
    source = folder / f'{prefix}_v{version:03}.blend'
    folder.mkdir(exist_ok=True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.clip_end = 15000
                space.shading.color_type = 'VERTEX'
                space.overlay.show_extras = False
                space.region_3d.view_location = xyz(views[0][2])
                space.region_3d.view_distance = views[0][3] * .8
                space.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
    register(root)
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
    names, cameras = sorted(originals), [view[0] for view in views]
    write_json(index, {'inputs':sig, 'source':str(source), 'kit':str(kit),
                       'digest':signature([source,kit]), 'names':names, 'views':cameras})
    render_previews(root, run, source, kit, names, cameras, sample)


if __name__ == '__main__':
    main()
