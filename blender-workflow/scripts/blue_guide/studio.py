"""Orthographic camera rig, soft lighting and closed mesh checks for the fixed studio study."""
import bpy
import bmesh
from math import cos,sin,radians
from mathutils import Vector
from .pattern import UNIT
from .design import model,inspect
from blender_task import look_at

CAMS={'Front':(0,46,0,1.245),'Left':(90,46,0,1.245),'Back':(180,46,0,1.245),
      'Right':(-90,46,0,1.245),'Quarter':(36,46,0,1.27),'Back angle':(-141,46,0,1.27),
      'High':(38,46,31,1.39),'Face study':(16,58,2,.891)}


def world(p):
    return Vector((p[0]*UNIT,-p[2]*UNIT,p[1]*UNIT))


def collection(name):
    group=bpy.data.collections.get(name)
    if group is None:
        group=bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(group)
    return group


def clay():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.name='Blue Guide'
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='CENTIMETERS'
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=10
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=3
    scene.cycles.diffuse_bounces=2
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
    scene.render.resolution_x,scene.render.resolution_y=696,716
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.film_transparent=True
    scene.render.filepath='//../renders/blue-guide/'
    scene.view_settings.view_transform='Standard'
    scene.view_settings.exposure=-1.49
    scene.frame_start=scene.frame_end=1
    env=bpy.data.worlds.new('Diffuse daylight')
    scene.world=env
    if not env.node_tree:env.use_nodes=True
    bg=env.node_tree.nodes['Background']
    bg.inputs['Color'].default_value=(.89,.936,1.,1.)
    bg.inputs['Strength'].default_value=.53
    aim=Vector((0,0,.61))
    for name,where,energy,size,tint in [
        ('Large softbox',(-1.45,-2.1,2.76),188.,2.84,(1.,.946,.91)),
        ('Fill',(1.59,-1.82,1.62),82.,2.8,(.83,.923,1.)),
        ('Rim',(1.22,1.89,2.38),139.,1.9,(.84,.93,1.))]:
        light=bpy.data.lights.new(name,'AREA')
        light.shape='DISK'
        light.energy,light.size,light.color=energy,size,tint
        obj=bpy.data.objects.new(name,light)
        obj.location=where
        collection('Lighting').objects.link(obj)
        look_at(obj,aim)
    for name,(yaw,y,tilt,width) in CAMS.items():
        eye=world((0,y,0))
        a,b=radians(yaw),radians(tilt)
        camera=bpy.data.cameras.new(name)
        camera.type='ORTHO'
        camera.ortho_scale=width
        ob=bpy.data.objects.new(name,camera)
        collection('Cameras').objects.link(ob)
        ob.location=eye+3.4*Vector((sin(a)*cos(b),-cos(a)*cos(b),sin(b)))
        look_at(ob,eye)
    scene.camera=bpy.data.objects['Front']
    mat=bpy.data.materials.new('Porcelain study')
    mat.diffuse_color=(.86,.86,.86,1.)
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=(.78,.78,.78,1.)
    bsdf.inputs['Roughness'].default_value=.74
    pieces=model()
    inspect(pieces)
    for name,part in pieces.items():
        rows=[world(v) for v in part.points]
        center=sum(rows,Vector())/len(rows)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([v-center for v in rows],[],part.faces)
        if mesh.validate(verbose=True):raise ValueError('Malformed mesh: '+name)
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
        mesh.update()
        mesh.materials.append(mat)
        obj=bpy.data.objects.new(name,mesh)
        obj.location=center
        obj['blue_guide']=True
        obj['binding']=part.bind
        obj['finish']=part.finish
        collection(part.group).objects.link(obj)
    bpy.context.view_layer.update()
    return scene


def review(scene):
    manifest={}
    for ob in scene.objects:
        if not ob.get('blue_guide'):continue
        bm=bmesh.new()
        bm.from_mesh(ob.data)
        edges=sum(1 for e in bm.edges if not (e.is_manifold and e.is_contiguous))
        small=sum(1 for f in bm.faces if f.calc_area()<1.e-13)
        volume=bm.calc_volume(signed=True)
        bm.free()
        if edges or small or volume<=0.:
            raise ValueError((ob.name,edges,small,volume))
        manifest[ob.name]={'vertices':len(ob.data.vertices),'faces':len(ob.data.polygons),'volume':volume,
                           'invalid_edges':edges,'degenerate':small,'uv':len(ob.data.uv_layers)}
    if len(manifest)!=61 or bpy.data.actions or any(ob.data.shape_keys for ob in scene.objects if ob.type=='MESH'):
        raise ValueError('The canonical guide must have 61 static parts, no animation or expression keys')
    return manifest


def screen_defaults(scene,coloured):
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            v=area.spaces.active
            v.clip_start=.001
            v.clip_end=40.
            v.shading.color_type='VERTEX' if coloured else 'MATERIAL'
            v.shading.light='STUDIO'
            v.overlay.show_extras=False
            v.overlay.show_floor=False
            v.overlay.show_axis_x=False
            v.overlay.show_axis_y=False
            v.region_3d.view_location=(0,0,.55)
            v.region_3d.view_distance=1.71
            v.region_3d.view_perspective='ORTHO'
            v.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
