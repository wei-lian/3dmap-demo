"""Create an editable, self-contained scene per district landmark plus the city relief."""
import json
import math
import time
import bpy
import numpy as np
from mathutils import Vector
from save_hooks import register

def surface(name, points, indices, scene, collection=None):
    mesh=bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set('co',np.ascontiguousarray(points,dtype='f').ravel())
    mesh.loops.add(indices.size)
    mesh.loops.foreach_set('vertex_index',indices.astype('i').ravel())
    mesh.polygons.add(indices.size//3)
    mesh.polygons.foreach_set('loop_start',np.arange(0,indices.size,3,dtype='i'))
    mesh.update(calc_edges=True)
    ob=bpy.data.objects.new(name,mesh)
    (collection if collection is not None else scene.collection).objects.link(ob)
    return mesh

def color_material(name):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bsdf=m.node_tree.nodes.get('Principled BSDF')
    attr=m.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='彩绘'
    bsdf.inputs['Roughness'].default_value=.84
    m.node_tree.links.new(attr.outputs['Color'],bsdf.inputs['Base Color'])
    return m

def setup(scene,width,aim):
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.render.resolution_x=640
    scene.render.resolution_y=440
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.film_transparent=False
    scene.view_settings.view_transform='Standard'
    scene.world=bpy.data.worlds.new('晴空')
    scene.world.color=(.69,.79,.86)
    scene.world.use_nodes=True
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.36,.43,.41,1.)
    sun=bpy.data.lights.new('日照','SUN')
    sun.angle=.16
    sun.energy=2.2
    light=bpy.data.objects.new('日照',sun)
    light.rotation_euler=(.42,-.36,-.26)
    scene.collection.objects.link(light)
    camera=bpy.data.cameras.new('总览')
    camera.type='ORTHO'
    camera.ortho_scale=width
    camera.clip_start=width/10000
    camera.clip_end=width*6
    ob=bpy.data.objects.new('三向检查',camera)
    scene.collection.objects.link(ob)
    scene.camera=ob
    scene.frame_start=1
    scene.frame_end=3
    for i,d in enumerate([(.46,-1,.82),(-.52,1,.75),(.01,-.06,1)]):
        ob.location=Vector(aim)+Vector(d)*width
        ob.rotation_euler=(-Vector(d)).to_track_quat('-Z','Y').to_euler()
        for prop in ['location','rotation_euler']:
            ob.keyframe_insert(data_path=prop,frame=i+1)
    scene.frame_set(1)

def city_scene(root,cache,scene):
    folder=root.parent/'public/shaoxing'
    with (folder/'surface.bin').open('rb') as f:
        n,faces=np.fromfile(f,'<u4',2)
        points=np.fromfile(f,'<f4',n*2).reshape(-1,2)
        idx=np.fromfile(f,'<u4',faces*3)
    h=np.fromfile(folder/'height.bin','<u2').reshape(385,385)
    x,z=points.T
    i,j=np.rint((points+72)/.375).astype(int).T
    mesh=surface('会稽山脉与杭绍平原',np.column_stack([x*1000,-z*1000,h[j,i]]),idx,scene)
    uv=mesh.uv_layers.new(name='市域投影')
    uv.data.foreach_set('uv',np.ascontiguousarray(np.column_stack([.5+x/144,.5-z/144])[idx],dtype='f').ravel())
    m=bpy.data.materials.new('绍兴市域 · 地形与交通')
    m.use_nodes=True
    tex=m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(cache/'print.png'))
    tex.image.pack()
    m.node_tree.links.new(tex.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    mesh.materials.append(m)
    scene['坐标']='WGS84 局部平面，原点 120.6°E 29.8°N，东 X 北 Y，米'
    scene['来源']='DataV / AWS Terrain Tiles / © OpenStreetMap contributors via OpenFreeMap, ODbL'
    # Vertex colours allow solid viewport inspection before material preview is ready.
    pixels=np.empty(2048*2048*4,dtype='f')
    tex.image.pixels.foreach_get(pixels)
    iu,jv=np.clip(np.column_stack([.5+x/144,.5-z/144])*2048,0,2047).astype('i').T
    col=mesh.color_attributes.new(name='地貌',type='BYTE_COLOR',domain='POINT')
    col.data.foreach_set('color',pixels.reshape(-1,4)[jv*2048+iu].ravel())
    setup(scene,195000,(-4500,-5100,0))
    def altitude(x,z):
        a,b=(x/1000+72)/.375,(z/1000+72)/.375
        i,j=int(a),int(b)
        return float(h[j,i])*(1-a+i)*(1-b+j)+float(h[j,i+1])*(a-i)*(1-b+j)+float(h[j+1,i])*(1-a+i)*(b-j)+float(h[j+1,i+1])*(a-i)*(b-j)
    return altitude

def urban(root,scene,altitude,zones):
    from mathutils.geometry import tessellate_polygon
    # Only survey/map footprints in this collection. Missing height tags are schematic.
    buildings=json.loads((root.parent/'public/shaoxing/buildings.json').read_text('utf-8'))
    positions,triangles=[],[]
    for height,ring in buildings:
        pts=list(dict.fromkeys(zip(ring[::2],ring[1::2])))
        if len(pts)<3 or any(abs(x-a)<w and abs(z-b)<d for x,z in pts for a,b,w,d in zones):
            continue
        base=len(positions)
        n=len(pts)
        level=max(altitude(x,z) for x,z in pts)
        positions.extend((x,-z,altitude(x,z)-1) for x,z in pts)
        positions.extend((x,-z,level+(height or 9)) for x,z in pts)
        for a,b,c in tessellate_polygon([[Vector((x,-z,0)) for x,z in pts]]):
            triangles.extend([(base+n+a,base+n+b,base+n+c),(base+a,base+c,base+b)])
        for j in range(n):
            a,b=base+j,base+(j+1)%n
            triangles.extend([(a,b,b+n),(a,b+n,a+n)])
    mesh=surface('街区 · 公开轮廓与示意高度',np.array(positions),np.array(triangles),scene)
    material=bpy.data.materials.new('街区 · 浅石色')
    material.diffuse_color=(.81,.81,.74,1)
    mesh.materials.append(material)

def build(root):
    cache=root/'caches/shaoxing'
    plan=json.loads((cache/'plan.json').read_text('utf-8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    register(root)
    current=bpy.context.scene
    if len(plan)>1:
        current.name='00 绍兴市域'
        altitude=city_scene(root,cache,current)
    zones=[]
    paint=color_material('江南 · 材质色')
    for k,site in enumerate(plan):
        name=f"{k+1:02d} {site['name']}"
        scene=bpy.data.scenes.new(name) if len(plan)>1 else current
        scene.name=name
        scene['位置 WGS84']=[site['lon'],site['lat']]
        scene['精度']=site['precision']
        scene.unit_settings.system='METRIC'
        assets=bpy.data.collections.new(name+' · 建筑与景观')
        scene.collection.children.link(assets)
        for piece in site['pieces']:
            path=cache/piece['file']
            if path.parent!=cache or path.suffix!='.bin':raise ValueError(path)
            xyz,rgb=np.fromfile(path,'<f4').reshape(2,piece['count'],3)
            # Weld shared vertices, retaining sharp corners and per-face pigment.
            pos,idx=np.unique(xyz,axis=0,return_inverse=True)
            mesh=surface(piece['name'],pos[:,[0,2,1]]*[1,-1,1],idx,scene,assets)
            col=mesh.color_attributes.new(name='彩绘',type='BYTE_COLOR',domain='CORNER')
            rgba=np.ones((len(rgb),4),dtype='f')
            rgba[:,:3]=rgb
            col.data.foreach_set('color',rgba.ravel())
            mesh.materials.append(paint)
        x,y,z=site['size']
        setup(scene,max(x*1.42,z*1.68), (0,0,max(2,y*.24)))
        if len(plan)>1:
            a=(site['lon']-120.6)*96700
            b=(29.8-site['lat'])*110850
            zones.append((a,b,x*.5,z*.5))
            instance=bpy.data.objects.new('地标 · '+site['name'],None)
            instance.instance_type='COLLECTION'
            instance.instance_collection=assets
            instance.rotation_euler.z=site['yaw']
            level=max(altitude(a+u,b+v) for u in (-x/2,0,x/2) for v in (-z/2,0,z/2))
            instance.location=(a,-b,level+.16)
            current.collection.objects.link(instance)
    if len(plan)>1:
        urban(root,current,altitude,zones)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                view=area.spaces.active
                view.clip_end=1000000
                view.shading.color_type='VERTEX'
                view.region_3d.view_perspective='CAMERA'
    label='shaoxing' if len(plan)>1 else 'shaoxing_'+plan[0]['id']
    path=root/'scenes'/f'{label}_v{time.time_ns()}.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
    return path
