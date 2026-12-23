"""Whitelisted character study stages for workflow.py campus-sample --mascot --study."""
from pathlib import Path
import sys
import time
import json
import bpy
from workflow import signature,png_valid,write_json,frame_reusable
from save_hooks import register
from blender_task import audit,devices
from .studio import CAMS,clay,review,screen_defaults

STAGES=('clay','paint','rig')
STEM='blue-guide-'
SHEETS=('reference.png','01-turnaround_v005.png','02-character_v005.png')


def path_of(root,stage):
    return root/'reports'/(STEM+stage+'.json')


def fixed_source(root,stage,expected=None):
    path=path_of(root,stage)
    if not path.is_file():return None
    item=json.loads(path.read_text(encoding='utf-8'))
    blend=Path(item['source']).resolve()
    if (not blend.is_file() or blend.parent!=(root/'scenes').resolve() or
        not blend.match(STEM+stage+'_v[0-9][0-9][0-9].blend') or
        item.get('digest')!=signature([blend]) or (expected and item.get('inputs')!=expected)):
        return None
    return blend


def inputs(root,stage):
    home=Path(__file__).parent
    own=[home/(n+'.py') for n in ('__init__','workshop','studio','pattern','portrait','coiffure','costume','design')]
    if stage in ('paint','rig'):own.extend([home/'palette.py',home/'atlas.py',home/'brocade.py'])
    if stage=='rig':
        own.extend([home/'skeleton.py',home/'binding.py',home/'pose_check.py'])
        # Rigify is bundled with Blender. Changes to its metarig or generators invalidate the rig only.
        for base in bpy.utils.script_paths():
            package=Path(base)/'addons_core/rigify'
            if package.is_dir():own.extend(package.rglob('*.py'))
    return [*own,Path(bpy.app.binary_path),root/'config.json',root/'assets/dependencies.json',
            *(root/'assets/blue-guide'/n for n in SHEETS),
            *(root/'scripts'/(n+'.py') for n in ('whale_mesh','workflow','campus_build','save_hooks','blender_task'))]


def preview(root,run,source,stage,sig):
    before=time.perf_counter()
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    report=audit(root,time.perf_counter()-before)
    report.update(source=str(source),devices=devices(),frames=[],stage=stage)
    report['guide_parts']=review(scene)
    write_json(run/'audit.json',report)
    if report['errors'] or report['metrics']['placed_triangles']>125000:
        raise ValueError('Bounded character study halted by the mesh check or an asset error')
    if scene.render.resolution_x>1280 or scene.render.resolution_y>720 or scene.cycles.samples>64:
        raise ValueError('Preview outside fixed character envelope')
    folder=root/'renders'/source.stem
    folder.mkdir(parents=True,exist_ok=True)
    digest=signature([source,*report['dependencies']])+sig
    schedule=[(name,name,None) for name in CAMS]
    if stage=='rig':
        from .pose_check import SAMPLES,apply_pose
        schedule=[('Neutral','Front',None),('Back','Back',None),('Side','Left',None),('High','High',None)]+SAMPLES
        report['poses']={}
    if len(schedule)>12:raise ValueError('Only twelve fixed previews allowed')
    scene.render.use_persistent_data=True
    start=time.perf_counter()
    for title,camera,sample in schedule:
        image=folder/(title+'.png')
        key=digest+'-'+title+'-'+camera
        step=time.perf_counter()
        if stage=='rig':report['poses'][title]=apply_pose(scene,sample)
        sidecar=image.with_suffix('.json')
        reused=frame_reusable(image,sidecar,key)
        if not reused:
            scene.camera=bpy.data.objects[camera]
            scene.render.filepath=str(image)
            bpy.ops.render.render(write_still=True)
            if not png_valid(image):raise ValueError('Invalid frame '+title)
            write_json(sidecar,{'signature':key,'sha256':signature([image])})
        report['frames'].append({'path':str(image),'frame':1,'reused':reused,'seconds':time.perf_counter()-step})
        report['metrics']['render_seconds']=time.perf_counter()-start
        write_json(run/'audit.json',report)


def produce(root,run,stage):
    if stage not in STAGES:raise ValueError(stage)
    folder=root/'scenes'
    files=inputs(root,stage)
    parent=None
    if stage!='clay':
        earlier=STAGES[STAGES.index(stage)-1]
        parent=fixed_source(root,earlier)
        if not parent:raise ValueError('Missing or edited parent. Preserve edits and rebuild the fixed '+earlier+' stage')
        previous=json.loads(path_of(root,earlier).read_text(encoding='utf-8'))
        verified=Path(previous['verified']) if previous.get('verified') else None
        if not verified or not (verified/'summary.json').is_file() or not json.loads(
              (verified/'summary.json').read_text(encoding='utf-8'))['status'].startswith('passed'):
            raise ValueError('Complete the previous preview before moving to '+stage)
        files.append(parent)
    sig=signature(files)
    source=fixed_source(root,stage,sig)
    index=path_of(root,stage)
    if not source:
        if stage=='clay':
            scene=clay()
        else:
            bpy.ops.wm.open_mainfile(filepath=str(parent),load_ui=False,use_scripts=False)
            scene=bpy.context.scene
            if stage=='paint':
                from .palette import paint
                write_json(run/'paint.json',paint(scene,run))
            else:
                from .skeleton import rigify
                from .binding import bind
                rig=rigify(scene)
                write_json(run/'binding.json',bind(scene,rig))
        scene['study_stage']=stage
        scene['reference']='//../assets/blue-guide/reference.png'
        scene['design']='//../assets/blue-guide/01-turnaround_v005.png'
        scene['prior']=parent.name if parent else 'Original illustration'
        screen_defaults(scene,stage!='clay')
        review(scene)
        stem=STEM+stage
        n=1+max([0]+[int(f.stem[-3:]) for f in folder.glob(stem+'_v[0-9][0-9][0-9].blend')])
        source=folder/f'{stem}_v{n:03}.blend'
        register(root)
        bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
        write_json(index,{'inputs':sig,'source':str(source),'digest':signature([source]),'created':str(run)})
    preview(root,run,source,stage,sig)
    data=json.loads(index.read_text(encoding='utf-8'))
    data['verified']=str(run)
    write_json(index,data)
