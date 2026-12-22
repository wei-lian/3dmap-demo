"""Place shared assets using the exact route and terrain samples from the web map."""
from math import atan2, cos, sin, hypot
from campus_mesh import Part


def strip(mesh, x, y, z, w, d, yaw, color, thickness=0):
    ca,sa=cos(yaw),sin(yaw)
    def corner(dx,dz,height):
        return (x+ca*dx+sa*dz,height,z-sa*dx+ca*dz)
    def corners(height):
        return [corner(s*w/2,t*d/2,height) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
    if thickness:
        mesh.prism(corners(y-thickness/2),corners(y+thickness/2),color)
    else:
        mesh.face(corners(y)[::-1],color)


def assemble(place, decor, students, data):
    for item in data['instances']:
        place(item['name'], (item['x'],item.get('y',0),item['z']),item.get('angle',0),
              tuple(item.get('s'+axis, 1) for axis in 'xyz'))
    students(place, [s['position'] for s in data['students'][0]], data['students'])

    base = Part('Nanshan ground')
    base.box((570,-5.25,420),(4400,6.5,3900),'#688880')
    turf=data.get('turf',0)
    base.prism([(x,-2.02,z) for x,z in data['boundary']],
               [(x,turf,z) for x,z in data['boundary']],'#91ae75')
    for lake in data['water']:
        if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(lake,lake[1:]+lake[:1]))>0:
            lake=lake[::-1]
        base.face([(x,turf+.03,z) for x,z in lake],'#469b98')
    decor(base)
    for i,hill in enumerate(data['hills']):
        hillside=Part('Hillside '+str(i+1))
        coords,idx=hill['coords'],hill['indices']
        for j in range(0,len(idx),3):
            tri=[coords[k] for k in idx[j:j+3]]
            hillside.face(tri,'#729361' if tri[0][1]>36 else '#62916e')
        decor(hillside)

    roads=Part('Street network')
    def path(a,b,h,width,tint):
        x,z=a
        u,v=b
        # Adjacent road beds overlap at junctions. Offset the upper face by
        # a few millimetres to avoid coplanar self-shadowing in Cycles.
        elevation = h - .00045*((len(roads.polys)//6)%29)
        surface=elevation+.175
        strip(roads,(x+u)*.5,(surface-.01)/2,(z+v)*.5,hypot(x-u,z-v)+.65*width,width,
              -atan2(v-z,u-x),tint,surface+.01)
    for i,(a,b) in enumerate(data['streets']):
        width=data['roadInfo'][i]['width'] if 'roadInfo' in data else data['roadWidth']
        path(a,b,1.415,width+(.8 if width<4 else 3.3),'#c9c7bc')
        path(a,b,data['roadSurface']-.175,width,'#c3b39d' if width<4 else '#717980')
    decor(roads)
    for layer in data['surroundings']:
        outside=Part(layer['name'])
        edges={}
        for index,quad in enumerate(layer['quads']):
            # Vary elevation slightly where consecutive road slabs overlap.
            delta=0 if quad['tint']=='#7b959e' else .0007*(index%29)
            face=[(x,y+delta,z) for x,y,z in quad['points']]
            if quad['tint'] in ('#394f64','#48596a','#91a598','#7b959e','#7e968d'):
                # Road beds and street blocks extend to the terrain, not just a top surface.
                if sum(a[0]*b[2]-a[2]*b[0] for a,b in zip(face,face[1:]+face[:1]))<0:
                    face.reverse()
                floor=[(x,-2.04-delta,z) for x,_,z in face]
                outside.face(floor,quad['tint'])
                outside.face(face[::-1],quad['tint'])
                # Two adjoining parcels share the edge. Add sidewalls only on
                # the perimeter so identical internal faces never enter the mesh.
                for i in range(4):
                    side=[floor[i-1],face[i-1],face[i],floor[i]]
                    key=tuple(sorted(side))
                    if key in edges:
                        del edges[key]
                    else:
                        edges[key]=(side,quad['tint'])
            else:
                outside.face(face,quad['tint'])
        for side,tint in edges.values():
            outside.face(side,tint)
        if outside.polys:
            # The thin layers are paint and landscaping, not elevated objects.
            decor(outside).visible_shadow=False
    sidewalks,paint=Part('Sidewalks and curbs'),Part('Road markings')
    for item in data['strips']:
        strip(paint if item['h']==0 else sidewalks,item['x'],item['y'],item['z'],
              item['w'],item['d'],item['angle'],item['color'],item['h'])
    decor(sidewalks)
    decor(paint).visible_shadow=False
    # Follow the actual third walker so the close views remain framed when
    # the sidewalk layout changes. The road side keeps trees out of the view.
    walker=data['students'][0][-1]
    x,y,z=walker['position']
    fx,fz=cos(walker['angle']),-sin(walker['angle'])
    ox,_,oz=data['portraitOut']
    aim=(x,y+4.18*walker['scale'],z)
    s=walker['scale']
    front=(x+(fx*38-ox*7)*s,y+15.3*s,z+(fz*38-oz*7)*s)
    rear=(x-(fx*38+ox*7)*s,y+13.1*s,z-(fz*38+oz*7)*s)
    return [
        ('Campus', (382,918,1552), (629,8,399), 1002),
        ('Gate', (944,72,24), (786,13.8,175), 124),
        ('Sports', (520,186,526), (793,9,349), 277),
        ('Reverse', (1424,713,-490), (632,14,376), 1050),
        ('Promenade', rear, aim, 31*s),
        ('Street', front, aim, 29*s),
    ]
