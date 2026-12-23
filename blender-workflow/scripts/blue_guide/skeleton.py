"""Fit Blender's bundled Rigify human to the illustration, including all ten fingers."""
import bpy
from mathutils import Vector
from .studio import collection,world
from .pattern import SHOULDER,ELBOW,WRIST,ANKLE,HIP,KNEE,oriented
from .costume import digit,hand_at

DIGITS=('thumb','f_index','f_middle','f_ring','f_pinky')
SIDES=((1,'L'),(-1,'R'))
HEAD='spine.006'
RIG='Blue Guide | Rigify'
META='Blue Guide | Metarig'


def select_only(ob):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=ob
    ob.select_set(True)


def fit(meta):
    from rigify.metarigs.Basic import basic_human
    basic_human.create(meta)
    bones=meta.data.edit_bones
    for _,k in SIDES:bones.remove(bones['breast.'+k])
    fingers=[]
    drape=[]
    def place(name,a,b,parent=None,join=False):
        bone=bones.get(name)
        if bone is None:bone=bones.new(name)
        bone.head,bone.tail=world(a),world(b)
        if parent:
            bone.parent=bones[parent]
            bone.use_connect=join
        bone.bbone_x=bone.bbone_z=min(.003,bone.length*.042)
        return bone

    midline=[(0.,25.4,0.),(0.,28.62,-.17),(0.,31.51,-.22),(0.,34.83,.06),
             (0.,37.98,.02),(0.,39.02,.04),(0.,40.19,.03),(0.,70.27,.04)]
    for i in range(7):
        place('spine'+(f'.{i:03}' if i else ''),midline[i],midline[i+1])
    for s,k in SIDES:
        d='.'+k
        def side(p):return oriented(p,s)
        hip=side((3.77,HIP,0.))
        knee=side((4.55,KNEE,.32))
        ankle=side((5.51,ANKLE,0.))
        toe=side((5.56,1.58,3.35))
        place('pelvis'+d,midline[0],side((4.58,29.64,.44)))
        place('thigh'+d,hip,knee)
        place('shin'+d,knee,ankle)
        place('foot'+d,ankle,toe)
        place('toe'+d,toe,side((5.56,1.42,6.78)))
        place('heel.02'+d,side((3.22,0.,-2.84)),side((7.88,0.,-2.84)))
        place('shoulder'+d,side((1.11,37.14,1.54)),side(SHOULDER))
        place('upper_arm'+d,side(SHOULDER),side(ELBOW))
        place('forearm'+d,side(ELBOW),side(WRIST))
        place('hand'+d,side(WRIST),hand_at(s,3.49,0.,.03))
        for j,base in enumerate(DIGITS):
            row=digit(s,j)
            joints=[row[i][:3] for i in ((0,1,2,4) if not j else (0,2,3,5))]
            parent='hand'+d
            for i in range(3):
                name=base+f'.0{i+1}'+d
                bone=place(name,joints[i],joints[i+1],parent,i>0)
                bone.align_roll(Vector((0,-1,0)))
                parent=name
                fingers.append((name,i))
        # Lower hair is supported by the torso, leaving space behind each shoulder
        # when the head turns. The roots still inherit the full head transform.
        for name,a,b,parent in [
            ('hair_fall',(14.5,44.,-12.),(20.,22.,-12.5),'spine.003'),
            ('hem_front',(4.46,29.94,3.62),(9.7,18.79,10.34),'spine'),
            ('hem_back',(4.46,29.94,-3.62),(9.7,18.79,-10.34),'spine')]:
            drape.append(name+d)
            place(name+d,side(a),side(b),parent)
    bpy.ops.object.mode_set(mode='OBJECT')
    for name,row in [('Digits',3),('Hair and hem',11),('Finger joints',12)]:
        col=meta.data.collections.new(name)
        col.rigify_ui_row=row
        col.rigify_color_set_id=6
    for entries,group in [([name for name,_ in fingers],'Digits'),(drape,'Hair and hem')]:
        for name in entries:
            bone=meta.data.bones[name]
            for col in list(bone.collections):col.unassign(bone)
            meta.data.collections[group].assign(bone)
    for name,i in fingers:
        if i:continue
        pb=meta.pose.bones[name]
        pb.rigify_type='limbs.super_finger'
        pb.rigify_parameters.primary_rotation_axis='X'
        pb.rigify_parameters.bbones=4
        pb.rigify_parameters.tweak_coll_refs.add().set_collection(meta.data.collections['Finger joints'])
    for name in drape:
        pb=meta.pose.bones[name]
        pb.rigify_type='basic.super_copy'
        params=pb.rigify_parameters
        params.make_control=True
        params.make_deform=True
        params.make_widget=True
    meta.data.display_type='OCTAHEDRAL'
    meta.show_in_front=True
    bpy.context.view_layer.update()


def rigify(scene):
    if 'rigify' not in bpy.context.preferences.addons:
        bpy.ops.preferences.addon_enable(module='rigify')
    meta=bpy.data.objects.new(META,bpy.data.armatures.new(META))
    collection('00 Rigify').objects.link(meta)
    select_only(meta)
    fit(meta)
    select_only(meta)
    if 'FINISHED' not in bpy.ops.pose.rigify_generate():
        raise RuntimeError('Rigify generation did not finish')
    rig=meta.data.rigify_target_rig
    if not rig or not rig.data.get('rig_id'):raise ValueError('Missing generated rig')
    rig.name=rig.data.name=RIG
    rig.show_in_front=True
    rig['metarig']=META
    rig['note']='Neutral A-pose. Use pose mode. FK enabled. Digits, Hair and hem are separate bone collections.'
    meta.hide_set(True)
    meta.hide_render=True
    if bpy.context.object.mode!='OBJECT':bpy.ops.object.mode_set(mode='OBJECT')
    select_only(rig)
    for b in rig.pose.bones:
        if 'IK_FK' in b:b['IK_FK']=1.
    for coll in rig.data.collections_all:
        coll.is_visible=coll.name in ('Root','Torso') or coll.name.endswith('(FK)')
    bpy.context.view_layer.update()
    names=[b.name for b in rig.data.bones if b.use_deform]
    print('Guide deformers:',names,flush=True)
    print('Guide controllers:',[b.name for b in rig.data.bones if not b.name.startswith(('ORG-','MCH-','DEF-'))],flush=True)
    for _,k in SIDES:
        for n in ['upper_arm','forearm','hand','thigh','shin','foot','toe','hair_fall','hem_front','hem_back',
                  *(f'{base}.0{i}' for base in DIGITS for i in range(1,4))]:
            if 'DEF-'+n+'.'+k not in names:raise ValueError('Missing bone '+n+'.'+k)
    scene['rigify']=rig.name
    return rig
