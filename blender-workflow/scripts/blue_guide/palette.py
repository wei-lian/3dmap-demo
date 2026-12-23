"""Bake the illustration's gradients and small details to one editable, packed sRGB texture."""
from array import array
import bpy
import numpy as np
from .design import model
from .atlas import atlas
from .studio import world


def material(role,picture,surface):
    name='Guide | '+role
    if name in bpy.data.materials:return bpy.data.materials[name]
    mat=bpy.data.materials.new(name)
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    node=nodes['Principled BSDF']
    node.location=(100,110)
    nodes['Material Output'].location=(475,110)
    image=nodes.new('ShaderNodeTexImage')
    image.location=(-260,165)
    image.image=picture
    image.interpolation='Linear'
    image.extension='EXTEND'
    uv=nodes.new('ShaderNodeUVMap')
    uv.uv_map='GuideUV'
    uv.location=(-510,160)
    links.new(uv.outputs[0],image.inputs['Vector'])
    links.new(image.outputs['Color'],node.inputs['Base Color'])
    nodes.active=image
    rough={'Frame':.34,'Eyes':.37,'Lip':.49,'Silk':.54,'Skin':.68,'Leather':.44,'Marine':.66}
    node.inputs['Roughness'].default_value=rough.get(role,.79)
    node.inputs['Specular IOR Level'].default_value=.11 if role in ('Ink','Twill','Embroidery') else .19
    # Fill the deeply shaded face, keeping the painted pupils and tiny catchlights readable from above.
    fill={'Skin':.92,'Eyes':.81,'Ink':.21,'Glint':1.87,'Frame':.23,'Cotton':.71,'Silk':.61,'Twill':.25,
          'Leather':.24,'Embroidery':.29,'Lip':.32,'Marine':.175}.get(role,0.)
    if fill:
        links.new(image.outputs['Color'],node.inputs['Emission Color'])
        node.inputs['Emission Strength'].default_value=fill
    channels=nodes.new('ShaderNodeTexImage')
    channels.location=(-749,-224)
    channels.image=surface
    channels.extension='EXTEND'
    channels.label='Height / roughness / weave'
    split=nodes.new('ShaderNodeSeparateColor')
    split.location=(-453,-224)
    links.new(uv.outputs[0],channels.inputs['Vector'])
    links.new(channels.outputs[0],split.inputs[0])
    links.new(split.outputs[1],node.inputs['Roughness'])
    if role in ('Twill','Cotton','Marine','Silk','Embroidery','Leather'):
        bump=nodes.new('ShaderNodeBump')
        bump.location=(-191,-249)
        bump.inputs['Distance'].default_value=.00117 if role=='Silk' else .0008
        bump.inputs['Strength'].default_value=.47 if role=='Silk' else .36
        links.new(split.outputs[0],bump.inputs['Height'])
        links.new(bump.outputs['Normal'],node.inputs['Normal'])
        if role not in ('Silk','Leather'):
            node.inputs['Sheen Weight'].default_value=.09
            node.inputs['Sheen Roughness'].default_value=.63
    if role=='Eyes':
        node.inputs['Coat Weight'].default_value=.26
        node.inputs['Coat Roughness'].default_value=.22
    if role=='Frame':
        node.inputs['Metallic'].default_value=.34
    nodes.active=image
    return mat


def paint(scene,run):
    parts=model()
    texture=run/'BlueGuide-albedo.png'
    mapping,report=atlas(parts,texture)
    picture=bpy.data.images.load(str(texture),check_existing=False)
    picture.name='Blue Guide | Base color'
    picture.colorspace_settings.name='sRGB'
    picture.pack()
    if not picture.packed_file:raise ValueError('Failed to embed artwork')
    picture.filepath_raw='//../assets/blue-guide/BlueGuide-albedo_v004.png'
    surface=bpy.data.images.load(str(run/report['surface']),check_existing=False)
    surface.name='Blue Guide | Height and roughness'
    surface.colorspace_settings.name='Non-Color'
    surface.pack()
    if not surface.packed_file:raise ValueError('Failed to embed surface data')
    surface.filepath_raw='//../assets/blue-guide/BlueGuide-surface_v004.png'
    degenerate=0
    total=0
    for name,part in parts.items():
        ob=scene.objects[name]
        mesh=ob.data
        if len(part.points)!=len(mesh.vertices) or len(part.faces)!=len(mesh.polygons):
            raise ValueError('Wrong topology on '+name)
        if any((ob.matrix_world@v.co-world(p)).length>2.e-6 for p,v in zip(part.points,mesh.vertices)):
            raise ValueError('Clay no longer matches design at '+name)
        mesh.materials.clear()
        mesh.materials.append(material(part.finish,picture,surface))
        colors=mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        rgba=np.ones((len(part.points),4),dtype=np.float32)
        rgba[:,:3]=np.asarray(part.colors)
        colors.data.foreach_set('color_srgb',rgba.reshape(-1))
        mesh.color_attributes.active_color=colors
        layer=mesh.uv_layers.new(name='GuideUV',do_init=False)
        refs=mapping[name]
        coords=np.empty((len(mesh.loops),2),np.float32)
        seams=set()
        for f,ind in zip(mesh.polygons,part.faces):
            if tuple(f.vertices)!=tuple(ind):raise ValueError('Different polygon order on '+name)
            island=refs[max(ind)]
            uv=island.uv(ind)
            for j in range(1,len(ind)-1):
                u,v=uv[j]-uv[0],uv[j+1]-uv[0]
                if abs(u[0]*v[1]-u[1]*v[0])<1.e-15:degenerate+=1
            coords[f.loop_start:f.loop_start+f.loop_total]=uv
            for j,i in enumerate(ind):
                a,b=ind[j-1],i
                if island.side is not None:
                    if max(a,b)<island.fan:seams.add(tuple(sorted((a,b))))
                else:
                    ends=[k-island.origin for k in (a,b)]
                    if all(t%island.n==island.cut for t in ends) or (
                            island.closed and all(t<island.n for t in ends)):
                        seams.add(tuple(sorted((a,b))))
        if coords.min()<0 or coords.max()>1 or not np.all(np.isfinite(coords)):
            raise ValueError('UV outside texture on '+name)
        layer.uv.foreach_set('vector',coords.ravel())
        mesh.uv_layers.active=layer
        mesh.edges.foreach_set('use_seam',[tuple(sorted(e.vertices)) in seams for e in mesh.edges])
        mesh.update()
        total+=len(coords)
    if degenerate:raise ValueError(('Degenerate UVs',degenerate))
    study=bpy.data.materials.get('Porcelain study')
    if study and not study.users:bpy.data.materials.remove(study)
    report.update(uv_corners=total,degenerate_uvs=degenerate,parts=len(parts),packed=True)
    scene['texture']=picture.filepath_raw
    scene['surface']=surface.filepath_raw
    return report
