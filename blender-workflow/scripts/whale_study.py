"""Fixed solo character study. Called only from the guarded campus-sample builder."""
import bpy
from mathutils import Vector, Matrix, Euler
from array import array
from pathlib import Path
from math import radians
import json
import time
import struct

from workflow import signature, png_valid, write_json, frame_reusable
from save_hooks import register
from blender_task import audit, devices, look_at
from whale_family import character
from whale_proportions import SIZES
from whale_pose import sample, fold

AXES = Matrix.Rotation(radians(90), 3, 'X')
CLIPS = [('Idle',64),('Walk',24),('Wave',56),('Run',20),('Bow',44)]
# Framing is horizontal. Set the preview film directly, leaving the mascot world complete.
VIEWS = [
    ('Portrait',(0,1.04,4),1.98,1),('Hello',(-1.07,1.24,4),2.15,117),
    ('Back',(-1.28,1.19,-4),2.05,1),('Above',(-2.7,3.72,3.08),2.02,7)
]


def material(role):
    name = 'Whale_'+role
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5,0,0):
        mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    tint = nodes.new('ShaderNodeVertexColor')
    tint.layer_name = 'Tint'
    tint.location = (-520,200)
    bsdf = nodes.get('Principled BSDF')
    links.new(tint.outputs['Color'],bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .48 if role == 'Marine' else .67
    bsdf.inputs['Specular IOR Level'].default_value = .10
    return mat


def add_parts(scene, parts, form):
    size=SIZES[form]
    sections, objects = {}, {}
    for part in parts.values():
        right=part.name[:-1]+'R'
        other=parts.get(right) if part.name.endswith('L') else None
        if (other and other.role==part.role and other.faces==part.faces and other.colors==part.colors and
                len(other.points)==len(part.points) and all((Vector(a)-Vector(b)).length<1e-7
                                                          for a,b in zip(other.points,part.points))):
            mesh=objects[right].data
        else:
            mesh=make_mesh(part)
        ob = bpy.data.objects.new(part.name, mesh)
        objects[part.name] = ob
        group = part.outfit or part.accessory or 'Shared'
        if group not in sections:
            sections[group] = bpy.data.collections.new(group)
            scene.collection.children.link(sections[group])
        sections[group].objects.link(ob)
        if part.parent:
            ob.parent = objects[part.parent]
            ob.location = AXES @ (Vector(part.pivot)-Vector(parts[part.parent].pivot))
        else:
            ob.location = AXES @ Vector(part.pivot)
            ob['stride'] = size.stride*size.scale
            ob['runStride'] = size.run*size.scale
            ob['form'] = form
            ob['eye'] = size.eye
            ob['height'] = size.height
        if part.accessory:
            ob['accessory']=part.accessory
        if part.role=='Pleats':
            ob.shape_key_add(name='Basis',from_mix=False)
            shape=ob.shape_key_add(name='Stride',from_mix=False)
            bottom=min(p.co.z for p in shape.data)
            for vertex in shape.data:
                p=vertex.co
                spread=min(1.,max(0.,(.052-p.z)/(.052-bottom)))
                # Extra cloth follows the knee in front. Keep the rear hem close to the calf.
                if p.y<0:
                    drop=max(0,-p.z)
                    depth=min(.315,.063+drop*1.44) if form!='child' else .098*spread
                    full=min(1.,max(0.,(.092-p.z)/.105))
                    p.y-=depth*full*min(1.,-p.y/.109)
                    p.z+=.023*spread**2
                else:
                    p.y*=1+.13*spread
        ob['joint'] = part.name
        if part.outfit:
            ob['uniform'] = part.outfit
        ob.select_set(True)
    return objects


def make_mesh(part):
    mesh=bpy.data.meshes.new(part.name)
    mesh.from_pydata([(x,-z,y) for x,y,z in part.points],[],part.faces)
    if mesh.validate(verbose=False):
        raise ValueError('Invalid geometry in '+part.name)
    mesh.materials.append(material(part.role))
    mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    tint=mesh.color_attributes.new('Tint','BYTE_COLOR','POINT')
    def linear(v):
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    values=array('f')
    for c in part.colors:
        values.extend(linear(x) for x in c)
        values.append(1.)
    tint.data.foreach_set('color',values)
    mesh.color_attributes.active_color=tint
    mesh.update()
    return mesh


def setup(scene, form):
    height=SIZES[form].height
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.render.threads_mode, scene.render.threads = 'FIXED', 2
    scene.render.resolution_x, scene.render.resolution_y = 688, 664
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.film_transparent = True
    scene.render.fps = 24
    scene.render.filepath = '//../renders/whale/'
    scene.world = bpy.data.worlds.new('Pearl')
    scene.world.color=(.65,.71,.92)
    if not scene.world.node_tree:
        scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value=(.78,.86,1,1)
        bg.inputs['Strength'].default_value=.55
    scene.view_settings.view_transform='Standard'
    scene.view_settings.exposure=-.28
    scene.frame_end=sum(n+1 for _,n in CLIPS)
    rig = bpy.data.collections.new('Studio')
    scene.collection.children.link(rig)
    aim=Vector((0,0,height*.5))
    for name, pos, size, power, tint in [
        ('Warm key',(-2,3.3,2.7),3.5,209,(1.,.88,.81)),
        ('Silk fill',(1.4,1.4,3.1),2.6,86,(.81,.92,1.)),
        ('Rim',(1.4,2.95,-2.04),2.2,132,(.69,.91,1.))]:
        data=bpy.data.lights.new(name,'AREA')
        data.energy, data.size, data.color = power,size,tint
        obj=bpy.data.objects.new(name,data)
        rig.objects.link(obj)
        obj.location=AXES @ Vector(pos)
        look_at(obj,aim)
    for name,pos,width,_ in [*VIEWS,('Side',(4,1.,1.1),2.,1)]:
        data=bpy.data.cameras.new(name)
        data.type='ORTHO'
        data.ortho_scale=width*height/1.70
        obj=bpy.data.objects.new(name,data)
        rig.objects.link(obj)
        obj.location=AXES @ Vector(pos)
        look_at(obj,aim)
    scene.camera=bpy.data.objects['Portrait']


def animate(scene, objects, form):
    """Place all clips on an editable timeline; the browser receives the same named tracks."""
    frame=1
    tracks=[]
    for name, count in CLIPS:
        scene.timeline_markers.new(name,frame=frame)
        channels={}
        for i in range(count+1):
            t=i/count
            def add(key,kind,value):
                channels.setdefault((key,kind),[]).append(value)
            pose=sample(name,t,form)
            for key,(pos,angles) in pose.items():
                ob=objects[key]
                r=Euler(angles,'ZYX').to_matrix()
                ob.rotation_mode='QUATERNION'
                ob.rotation_quaternion=(AXES @ r @ AXES.transposed()).to_quaternion()
                ob.keyframe_insert('rotation_quaternion',frame=frame)
                q=r.to_quaternion()
                values=channels.get((key,'rotation'))
                if values and sum(a*b for a,b in zip(values[-1],[q.x,q.y,q.z,q.w]))<0:
                    q.negate()
                add(key,'rotation',[q.x,q.y,q.z,q.w])
                if pos is not None:
                    ob.location=AXES @ Vector(pos)
                    ob.keyframe_insert('location',frame=frame)
                    add(key,'translation',pos)
            for key in ('Skirt','SkirtDark'):
                if key not in objects:continue
                shape=objects[key].data.shape_keys.key_blocks['Stride']
                shape.value=fold(pose)
                shape.keyframe_insert('value',frame=frame)
                add(key,'weights',(shape.value,))
            closed = (name in ('Idle','Wave') and i in (37,38,39)) or (name=='Bow' and .34<t<.65)
            for key,visible in [('Blink',closed),('Eyes',not closed)]:
                ob=objects[key]
                ob.scale=(1. if visible else .00001,)*3
                ob.keyframe_insert('scale',frame=frame)
                add(key,'scale',tuple(ob.scale))
            frame+=1
        tracks.append((name,count,channels))
    scene.frame_set(1)
    return tracks


def add_clips(kit,tracks):
    """Add separate named clips to avoid exporter-dependent grouping of object actions."""
    data=kit.read_bytes()
    n=struct.unpack_from('<I',data,12)[0]
    gltf=json.loads(data[20:20+n])
    nodes={item.get('extras',{}).get('joint'):i for i,item in enumerate(gltf['nodes'])}
    # The default outfit must also be readable by a regular glTF viewer.
    for node in gltf['nodes']:
        clothes=node.get('extras',{}).get('uniform','').split()
        if (clothes and 'ribbon' not in clothes) or node.get('extras',{}).get('accessory'):
            node['scale']=[.00001]*3
    buf=bytearray(data[28+n:])
    def accessor(points,width):
        flat=[n for v in points for n in v]
        v={'buffer':0,'byteLength':4*len(flat),'byteOffset':len(buf)}
        a={'componentType':5126,'count':len(points),'type':{1:'SCALAR',3:'VEC3',4:'VEC4'}[width],
           'bufferView':len(gltf['bufferViews'])}
        if width==1:
            a.update(min=[min(flat)],max=[max(flat)])
        buf.extend(struct.pack('<%df'%len(flat),*flat))
        gltf['bufferViews'].append(v)
        gltf['accessors'].append(a)
        return len(gltf['accessors'])-1
    gltf['animations']=[]
    for name,count,channels in tracks:
        animation={'name':name,'channels':[],'samplers':[]}
        times=accessor([(i/24,) for i in range(count+1)],1)
        for (key,kind),values in channels.items():
            # Unanimated viewers also need the idle pose, including closed-lid visibility.
            if name=='Idle':
                gltf['nodes'][nodes[key]][kind]=values[0]
            animation['channels'].append({'sampler':len(animation['samplers']),'target':{'node':nodes[key],'path':kind}})
            animation['samplers'].append({'input':times,'output':accessor(values,len(values[0])),
                                          'interpolation':'STEP' if kind=='scale' else 'LINEAR'})
        gltf['animations'].append(animation)
    gltf['buffers'][0]['byteLength']=len(buf)
    header=json.dumps(gltf,ensure_ascii=False,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    kit.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(buf),len(header),b'JSON')
                    +header+struct.pack('<I4s',len(buf),b'BIN\x00')+buf)


def previews(root,run,source,kit):
    start=time.perf_counter()
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
    report=audit(root,time.perf_counter()-start)
    report.update(source=str(source),kit_path=str(kit),glb_bytes=kit.stat().st_size,devices=devices(),frames=[])
    write_json(run/'audit.json',report)
    if report['errors'] or report['metrics']['placed_triangles']>125000 or report['metrics']['objects']>90:
        raise RuntimeError('Character study exceeds its bounded size or fails audit')
    scene=bpy.context.scene
    images=root/'renders'/source.stem
    images.mkdir(parents=True,exist_ok=True)
    sig=signature([source,kit,Path(bpy.app.binary_path),root/'config.json',Path(__file__),
                   root/'assets/dependencies.json',*report['dependencies']])
    scene.render.use_persistent_data=True
    start=time.perf_counter()
    for camera,frame in [(v[0],v[3]) for v in VIEWS]+[('Side',n) for n in range(66,72)]+[('Sailor',1),('Sport',151)]:
        step=camera=='Side'
        image=images/(f'Step_{frame}.png' if step else camera+'.png')
        key=f'{sig}-{camera}-{frame}'
        t=time.perf_counter()
        reused=frame_reusable(image,image.with_suffix('.json'),key)
        if not reused:
            scene.frame_set(frame)
            if camera in ('Sailor','Sport'):
                for ob in scene.objects:
                    if ob.get('uniform'):
                        ob.hide_render=camera.lower() not in ob['uniform'].split()
                    if ob.get('accessory'):
                        ob.hide_render=ob['accessory']!=('star' if camera=='Sport' else 'bow')
            scene.camera=bpy.data.objects['Portrait' if camera in ('Sailor','Sport') else camera]
            scene.render.resolution_percentage=43 if step else 100
            scene.cycles.samples=4 if step else 10
            scene.render.filepath=str(image)
            bpy.ops.render.render(write_still=True)
            if not png_valid(image):
                raise RuntimeError('Incomplete preview: '+str(image))
            write_json(image.with_suffix('.json'),{'signature':key,'sha256':signature([image])})
        report['frames'].append({'path':str(image),'frame':frame,'reused':reused,'seconds':time.perf_counter()-t})
        report['metrics']['render_seconds']=time.perf_counter()-start
        write_json(run/'audit.json',report)


def assemble(root,run,form='child'):
    if form not in SIZES:
        raise ValueError('Unknown mascot form')
    stem='campus-whale'+('' if form=='child' else '-'+form)
    sources=[*sorted((root/'scripts').glob('whale_*.py')),Path(bpy.app.binary_path),root/'config.json',
             root/'assets/dependencies.json',root/'scripts/campus_build.py',root/'scripts/workflow.py',
             root/'scripts/blender_task.py',root/'scripts/save_hooks.py']
    folder=root/'scenes'
    sig=signature(sources)
    index=root/'reports'/(stem+'.json')
    if index.is_file():
        prev=json.loads(index.read_text(encoding='utf-8'))
        source,kit=Path(prev['source']),Path(prev['kit'])
        if (prev['inputs']==sig and source.is_file() and source.resolve().parent==folder.resolve()
                and source.stem.startswith(stem+'_v') and kit.is_file()
                and kit.resolve().is_relative_to((root/'reports/runs').resolve())
                and prev['digest']==signature([source,kit])):
            return previews(root,run,source,kit)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    parts=character(form)
    obs=add_parts(scene,parts,form)
    bpy.context.view_layer.objects.active=obs['Hips']
    kit=run/'whale-kit.glb'
    bpy.ops.export_scene.gltf(filepath=str(kit),export_format='GLB',use_selection=True,export_yup=True,
                              export_animations=False,export_morph=True,export_morph_normal=True,
                              export_texcoords=False,export_extras=True,
                              export_vertex_color='ACTIVE',export_all_vertex_colors=False)
    bpy.ops.object.select_all(action='DESELECT')
    setup(scene,form)
    add_clips(kit,animate(scene,obs,form))
    for name,part in parts.items():
        if (part.outfit and 'ribbon' not in part.outfit) or part.accessory:
            obs[name].hide_set(True)
            obs[name].hide_render=True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.color_type='VERTEX'
                space.overlay.show_extras=False
                space.region_3d.view_location=(0,0,SIZES[form].height*.5)
                space.region_3d.view_distance=2.6
                space.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
    version=1+max([0]+[int(f.stem[-3:]) for f in folder.glob(stem+'_v[0-9][0-9][0-9].blend')])
    source=folder/f'{stem}_v{version:03}.blend'
    register(root)
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
    write_json(index,{'inputs':sig,'source':str(source),'kit':str(kit),'digest':signature([source,kit])})
    previews(root,run,source,kit)
