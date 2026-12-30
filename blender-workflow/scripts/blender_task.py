"""Executed by Blender. Audit does not evaluate modifiers or bake simulations."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import sys
import time

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from workflow import write_json, signature, frame_reusable, evaluate


def audit(root, load_seconds=0):
    scene = bpy.context.scene
    errors, warnings = [], []
    if not scene.camera or scene.camera.type != 'CAMERA':
        errors.append('Active scene has no camera')
    if scene.frame_end < scene.frame_start or scene.frame_step < 1:
        errors.append('Invalid frame range')
    meshes = list(bpy.data.meshes)
    triangles = {m.name: sum(max(0, len(p.vertices) - 2) for p in m.polygons) for m in meshes}
    objects = list(scene.objects)
    mesh_objects = [o for o in objects if o.type == 'MESH']
    fingerprints, duplicates = {}, []
    for mesh in meshes:
        if len(mesh.vertices) + len(mesh.polygons) > 300000:
            warnings.append(f'Duplicate fingerprint skipped for large mesh: {mesh.name}')
            continue
        h = hashlib.sha256()
        for vertex in mesh.vertices:
            h.update(repr(tuple(round(v, 6) for v in vertex.co)).encode())
        for polygon in mesh.polygons:
            h.update(repr(tuple(polygon.vertices)).encode())
        fp = h.hexdigest()
        if fp in fingerprints:
            duplicates.append([fingerprints[fp], mesh.name])
        else:
            fingerprints[fp] = mesh.name
    if duplicates:
        warnings.append(f'{len(duplicates)} candidate duplicate mesh datablocks; review before linking (attributes/materials may differ)')
    costly, simulations = [], []
    for obj in objects:
        for mod in obj.modifiers:
            if mod.type in {'SUBSURF', 'MULTIRES', 'BOOLEAN', 'REMESH', 'NODES', 'PARTICLE_SYSTEM', 'ARRAY'}:
                entry = {'object': obj.name, 'modifier': mod.name, 'type': mod.type}
                if mod.type == 'SUBSURF':
                    entry.update(viewport=mod.levels, render=mod.render_levels,
                                 estimated_render_triangles=triangles.get(obj.data.name, 0) * 4 ** mod.render_levels)
                costly.append(entry)
            if mod.type in {'CLOTH', 'SOFT_BODY', 'FLUID', 'DYNAMIC_PAINT', 'MESH_SEQUENCE_CACHE'}:
                cache = getattr(mod, 'point_cache', None)
                baked = bool(cache and cache.is_baked)
                if mod.type == 'FLUID' and mod.domain_settings:
                    baked = bool(getattr(mod.domain_settings, 'has_cache_baked_data', False))
                simulations.append({'object': obj.name, 'type': mod.type, 'baked_confirmed': baked})
        for particle in obj.particle_systems:
            simulations.append({'object': obj.name, 'type': 'PARTICLES', 'count': particle.settings.count,
                                'children': particle.settings.rendered_child_count,
                                'baked_confirmed': particle.point_cache.is_baked})
    if scene.rigidbody_world:
        simulations.append({'type': 'RIGID_BODY', 'baked_confirmed': scene.rigidbody_world.point_cache.is_baked})
    if costly:
        warnings.append(f'{len(costly)} potentially costly modifiers; evaluated geometry not expanded during audit')
    if any(not s['baked_confirmed'] for s in simulations):
        warnings.append('Simulation cache unconfirmed/unbaked; validate a bounded sample before baking/rendering')
    textures, dependencies = [], []
    for image in bpy.data.images:
        if image.source == 'VIEWER':
            continue
        w, h = image.size[:]
        # float32 RGBA plus mipmap overhead; excludes transient render buffers/compression.
        estimate = int(w * h * max(image.channels, 4) * 4 * 4 / 3)
        textures.append({'name': image.name, 'size': [w, h], 'estimated_bytes': estimate,
                         'source': image.source, 'packed': bool(image.packed_file)})
        if max(w, h) > 2048:
            warnings.append(f'Large texture {image.name}: {w}x{h}; retain quality until visual comparison')
        if image.source in {'SEQUENCE', 'MOVIE', 'TILED'}:
            warnings.append(f'{image.name}: sequence/movie/UDIM requires full dependency list in assets/dependencies.json')
        if image.filepath and not image.packed_file and image.source != 'GENERATED':
            dependencies.append(Path(bpy.path.abspath(image.filepath, library=image.library)))
    for library in bpy.data.libraries:
        dependencies.append(Path(bpy.path.abspath(library.filepath)))
    for collection in (bpy.data.sounds, bpy.data.movieclips, bpy.data.cache_files, bpy.data.fonts):
        for block in collection:
            path = getattr(block, 'filepath', '')
            if path and not getattr(block, 'packed_file', None) and path != '<builtin>':
                dependencies.append(Path(bpy.path.abspath(path, library=block.library)))
    manifest = root / 'assets/dependencies.json'
    if manifest.exists():
        for path in json.loads(manifest.read_text(encoding='utf-8')).get('files', []):
            p = Path(path)
            dependencies.append(p if p.is_absolute() else root / p)
    for path in dependencies:
        if not path.is_file():
            errors.append(f'Missing dependency: {path}')
    unique_used = {o.data.name for o in mesh_objects}
    blend = Path(bpy.data.filepath) if bpy.data.filepath else None
    orphans = {kind: [x.name for x in getattr(bpy.data, kind) if x.users == 0 and not x.use_fake_user]
               for kind in ('meshes', 'materials', 'images', 'actions')}
    if any(orphans.values()):
        warnings.append('Unused datablocks present; inspect before any cleanup')
    if any(o.instance_type != 'NONE' for o in objects):
        warnings.append('Collection/vertex/face instances present; placed_triangles excludes expanded instances')
    metrics = {'objects': len(objects), 'mesh_objects': len(mesh_objects), 'unique_meshes': len(unique_used),
               'unique_triangles': sum(triangles.get(n, 0) for n in unique_used),
               'placed_triangles': sum(triangles.get(o.data.name, 0) for o in mesh_objects),
               'shared_mesh_objects': sum(o.data.users > 1 for o in mesh_objects),
               'collection_instances': sum(o.instance_type == 'COLLECTION' for o in objects),
               'texture_bytes': sum(x['estimated_bytes'] for x in textures),
               'blend_bytes': blend.stat().st_size if blend and blend.exists() else 0,
               'project_bytes': sum(p.stat().st_size for p in root.rglob('*') if p.is_file()),
               'load_seconds': load_seconds, 'render_seconds': 0}
    return {'metrics': metrics, 'errors': errors, 'warnings': warnings, 'textures': textures,
            'duplicate_mesh_candidates': duplicates, 'costly_modifiers': costly, 'simulations': simulations,
            'orphans': orphans, 'dependencies': sorted(set(str(p.resolve()) for p in dependencies)),
            'geometry_note': 'Base mesh counts only; modifiers/GN/collection expansion are unmeasured. Estimate or benchmark separately.'}


def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def build_smoke(root):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for name in ('WORLD', 'ASSETS', 'LIGHTING', 'CAMERAS'):
        if name not in bpy.data.collections:
            bpy.context.scene.collection.children.link(bpy.data.collections.new(name))
    def move(obj, collection):
        for col in list(obj.users_collection):
            col.objects.unlink(obj)
        bpy.data.collections[collection].objects.link(obj)
    def material(name, color, metallic=0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = .35
        return mat
    teal = material('MAT_TestTeal', (.025, .38, .33))
    ground = material('MAT_Base', (.12, .16, .21))
    gold = material('MAT_TestGold', (.8, .4, .055), .55)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .6))
    original = bpy.context.object
    original.name = 'ASSET_LinkedBlock_01'
    original.data.materials.append(teal)
    move(original, 'ASSETS')
    bevel = original.modifiers.new('SmallEdgeBevel', 'BEVEL')
    bevel.width, bevel.segments = .07, 2
    for i, loc in enumerate(((1.5, 0, .6), (-1.5, 0, .6), (0, 1.5, .6)), 2):
        obj = original.copy()
        obj.data = original.data
        obj.name = f'ASSET_LinkedBlock_{i:02}'
        obj.location = loc
        bpy.data.collections['ASSETS'].objects.link(obj)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.6, location=(0, 0, 1.7))
    sphere = bpy.context.object
    sphere.name = 'ASSET_TestSphere'
    sphere.data.materials.append(gold)
    for p in sphere.data.polygons:
        p.use_smooth = True
    move(sphere, 'ASSETS')
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=3.3, depth=.2, location=(0, 0, 0))
    base = bpy.context.object
    base.name = 'WORLD_TestPlinth'
    base.data.materials.append(ground)
    move(base, 'WORLD')
    for name, loc, power, size in [('Key', (2, -4, 6), 850, 5), ('Fill', (-4, 1, 4), 650, 4)]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.shape, light.size = power, 'DISK', size
        obj = bpy.data.objects.new(name, light)
        bpy.data.collections['LIGHTING'].objects.link(obj)
        obj.location = loc
        look_at(obj, (0, 0, .7))
    for name, loc in [('Front', (7, -9, 7)), ('Rear', (-8, 7, 6)), ('High', (3, 2, 11))]:
        data = bpy.data.cameras.new(name)
        cam = bpy.data.objects.new('CAM_' + name, data)
        bpy.data.collections['CAMERAS'].objects.link(cam)
        cam.location = loc
        data.type, data.ortho_scale = 'ORTHO', 9
        look_at(cam, (0, 0, .5))
    scene = bpy.context.scene
    scene.camera = bpy.data.objects['CAM_Front']
    scene.world.color = (.18, .18, .18)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 320, 240
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.threads_mode, scene.render.threads = 'FIXED', 2
    scene.frame_start, scene.frame_end = 1, 24
    scene.render.fps = 24
    scene.render.film_transparent = False
    scene['purpose'] = 'Technical smoke test only; not an art direction proposal'
    from save_hooks import register
    register(root)
    path = root / 'scenes/smoke_v001.blend'
    if path.exists():
        path = root / f'scenes/smoke_{time.time_ns()}.blend'
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path))
    return path


def devices():
    result = {'render_engine': bpy.context.scene.render.engine, 'cycles_device': bpy.context.scene.cycles.device,
              'compute_devices': [], 'graphics_backend': 'not tested by CPU smoke render'}
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.refresh_devices()
        result['compute_devices'] = [{'name': d.name, 'type': d.type, 'enabled': d.use} for d in prefs.devices]
    except Exception as exc:
        result['device_query_error'] = str(exc)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, required=True)
    parser.add_argument('--run', type=Path, required=True)
    parser.add_argument('--mode', required=True)
    parser.add_argument('--blend', type=Path)
    parser.add_argument('--frames')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    root, run = args.root, args.run
    source = build_smoke(root) if args.mode == 'smoke' else args.blend
    if args.mode == 'shaoxing':
        from shaoxing.build import build
        source = build(root)
    start = time.perf_counter()
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    result = audit(root, time.perf_counter() - start)
    result['source'] = str(source)
    result['devices'] = devices()
    if args.mode == 'smoke':
        checks = {}
        camera = bpy.context.scene.camera
        bpy.context.scene.camera = None
        checks['missing_camera_blocks'] = 'Active scene has no camera' in audit(root)['errors']
        bpy.context.scene.camera = camera
        missing = bpy.data.images.new('TestMissingDependency', width=1, height=1)
        missing.source = 'FILE'
        missing.filepath = str(run / 'does-not-exist.png')
        checks['missing_dependency_blocks'] = any('Missing dependency' in e for e in audit(root)['errors'])
        bpy.data.images.remove(missing)
        mesh = bpy.data.objects['ASSET_LinkedBlock_01'].data.copy()
        checks['duplicate_mesh_detected'] = bool(audit(root)['duplicate_mesh_candidates'])
        bpy.data.meshes.remove(mesh)
        checks['shared_mesh_preserved'] = result['metrics']['shared_mesh_objects'] == 4
        checks['save_hook_ran'] = (root / 'reports/save-latest.json').exists()
        write_json(run / 'integration-tests.json', checks)
        if not all(checks.values()):
            raise RuntimeError('Blender integration test failed: ' + str(checks))
    write_json(run / 'audit.json', result)
    if result['errors']:
        raise RuntimeError('; '.join(result['errors']))
    rendered = []
    if args.mode in ('smoke', 'preview'):
        scene = bpy.context.scene
        if args.mode == 'smoke':
            jobs = [('CAM_' + name, 1) for name in ('Front', 'Rear', 'High')]
        else:
            frames = sorted(set(int(x) for x in (args.frames or str(scene.frame_current)).split(',')))
            if len(frames) > 12 or any(f < scene.frame_start or f > scene.frame_end for f in frames):
                raise RuntimeError('Preview requires 1..12 frames within scene range; full production render needs user approval and a separate plan')
            if scene.render.resolution_x * scene.render.resolution_y * (scene.render.resolution_percentage / 100) ** 2 > 1280 * 720:
                raise RuntimeError('Preview resolution exceeds 1280x720. Create an explicit preview version first; original quality was not changed.')
            if scene.render.engine != 'CYCLES' or scene.cycles.device != 'CPU':
                raise RuntimeError('This hardware profile permits CPU Cycles only; benchmark GPU/EEVEE in a new profile first')
            if scene.cycles.samples > 64:
                raise RuntimeError('Preview exceeds 64 Cycles samples; create an explicit bounded preview profile')
            if scene.render.image_settings.file_format != 'PNG' or scene.render.image_settings.color_mode not in ('RGB', 'RGBA'):
                raise RuntimeError('Preview requires PNG RGB/RGBA output; create a preview copy first')
            jobs = [(scene.camera.name, f) for f in frames]
        # Hash input, code, config and declared external dependencies. Conservative shot invalidation.
        deps = json.loads((root / 'assets/dependencies.json').read_text(encoding='utf-8'))
        risky_dependencies = (bool(result['simulations']) or any(x['type'] == 'NODES' for x in result['costly_modifiers'])
                              or len(bpy.data.volumes) > 0
                              or (scene.sequence_editor is not None and len(scene.sequence_editor.strips) > 0)
                              or any(x['source'] in ('SEQUENCE', 'MOVIE', 'TILED') for x in result['textures']))
        if risky_dependencies and not deps.get('complete_reviewed', False):
            raise RuntimeError('Complex external dependencies require complete_reviewed=true with every cache/sequence/volume/VSE file explicitly listed in assets/dependencies.json')
        # File output nodes can escape this output drive; audit-only is still allowed.
        trees = [getattr(scene, 'node_tree', None), getattr(scene, 'compositing_node_group', None)]
        def has_file_output(tree, visited=None):
            visited = set() if visited is None else visited
            if not tree or tree.as_pointer() in visited:
                return False
            visited.add(tree.as_pointer())
            return any(n.type == 'OUTPUT_FILE' or has_file_output(getattr(n, 'node_tree', None), visited) for n in tree.nodes)
        if any(has_file_output(tree) for tree in trees):
            raise RuntimeError('Preview with compositor File Output requires a separate disk/output plan')
        sig = signature([source, Path(bpy.app.binary_path), root / 'config.json', root / 'scripts/blender_task.py',
                         root / 'scripts/workflow.py', root / 'assets/dependencies.json'] + result['dependencies'])
        target_dir = root / 'renders' / sig[:16]
        target_dir.mkdir(parents=True, exist_ok=True)
        start = time.perf_counter()
        # A second smoke pass exercises actual cache skips using the same input signature.
        for name, frame in (jobs + jobs if args.mode == 'smoke' else jobs):
            if args.mode == 'smoke':
                scene.camera = bpy.data.objects[name]
            scene.frame_set(frame)
            safe_name = re.sub(r'[^A-Za-z0-9_-]', '_', name) + '_' + hashlib.sha256(name.encode()).hexdigest()[:6]
            target = target_dir / f'{safe_name}_{frame:04}.png'
            sidecar = target.with_suffix('.json')
            if frame_reusable(target, sidecar, sig):
                rendered.append({'path': str(target), 'reused': True})
                continue
            scene.render.filepath = str(target)
            before = time.perf_counter()
            bpy.ops.render.render(write_still=True)
            if not __import__('workflow').png_valid(target):
                raise RuntimeError(f'Invalid rendered frame: {target}')
            write_json(sidecar, {'signature': sig, 'sha256': signature([target]), 'camera': scene.camera.name,
                                 'frame': frame, 'seconds': time.perf_counter() - before})
            rendered.append({'path': str(target), 'reused': False, 'seconds': time.perf_counter() - before})
        result['metrics']['render_seconds'] = time.perf_counter() - start
    result['frames'] = rendered
    write_json(run / 'audit.json', result)


if __name__ == '__main__':
    main()
