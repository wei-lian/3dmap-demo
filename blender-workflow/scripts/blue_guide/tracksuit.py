"""Joined waist, seat, inseam and legs for the campus track suits. One skinned part per suit."""
from math import cos,sin,pi
import numpy as np
from whale_mesh import mix,rgb
from whale_proportions import SIZES
from .drape import ease,primitive,skin
from .campus_mesh import append,array


def trousers(doc,blob,size,names):
    child=size==SIZES['child']
    hip=size.hip*size.scale
    knee=size.knee*size.scale
    ankle=size.ankle*size.scale
    w=.151 if child else .168
    d=.101 if child else .115
    rise=.056 if child else .107
    bottom=-.015 if child else -.022
    base='#2557a0' if child else '#163465'
    shade='#172f68' if child else '#142c55'
    points,colors,faces,weights=[],[],[],[]
    def vtx(x,y,z,color,weight):
        points.append((x,hip+y,z))
        colors.append(rgb(color))
        weights.append(weight)
        return len(points)-1
    def join(lo,hi,s=1):
        assert len(lo)==len(hi)
        for j in range(len(lo)):
            # The mirrored leg has the opposite winding along the shared inseam.
            f=(lo[j-1],lo[j],hi[j],hi[j-1])
            faces.append(f if s>0 else f[::-1])
    def blend(x,y,progress=0.):
        transition=ease(.5+(knee-hip-y)/.174)
        influence=.32*ease((rise-y)/(rise-bottom))
        total=influence+(1-influence)*progress
        l=.5+.5*max(-1,min(1,x/.071))
        body=0. if child else .86*ease((y-.018)/.092)
        return {'Hips':(1-total)*(1.-body),'Body':(1-total)*body,
                'ThighL':total*l*(1-transition),'ThighR':total*(1-l)*(1-transition)}
    waist=[]
    for t,rx,rz in [(0,.992,1.),(.22,1.,1.),(.62,.933,.94),(.84,.875,.876),(1.,.863,.857)]:
        y=bottom+(rise-bottom)*t
        loop=[]
        for j in range(48):
            a=j*pi/24
            tuck=1. if child else 1.-.123*ease((t-.42)/.52)
            x,z=w*rx*sin(a)*tuck,d*rz*cos(a)*tuck
            color=mix(base,shade,.21*(1.-cos(4*a))+.16*t)
            loop.append(vtx(x,y,z,color,blend(x,y)))
        if waist:join(waist[-1],loop)
        waist.append(loop)
    # Close the waistband under the blouse with a narrow turned rim.
    inner=[]
    for j in range(48):
        a=j*pi/24
        x,z=w*.721*sin(a),d*.713*cos(a)
        inner.append(vtx(x,rise-.003,z,shade,blend(x,rise)))
    join(waist[-1],inner)
    gusset=[]
    for j in range(1,8):
        a=j*pi/8
        y=bottom-(.030 if child else .052)*sin(a)
        gusset.append(vtx(0.,y,-d*cos(a),shade,blend(0.,y)))
    for side,s in [('L',1),('R',-1)]:
        last=[waist[0][(s*j)%48] for j in range(25)]+gusset
        rows=[(-.054,.076,.094),(-.070,.075,.089),(-.079,.074,.087),(-.082,.074,.087),
              (-.086,.074,.087),(-.090,.075,.088),(-.093,.075,.088),(-.094,.071,.083)]
        if not child:
            yk=knee-hip
            foot=ankle-hip
            rows=[(-.094,.083,.112),(-.117,.082,.106),(-.155,.079,.098),(-.185,.077,.092),
                  (yk+.098,.072,.082),(yk+.053,.069,.078),(yk+.022,.068,.078),
                  (yk,.068,.078),(yk-.022,.067,.075),(yk-.066,.066,.072),
                  (yk-.13,.064,.07),(foot+.129,.056,.064),(foot+.102,.057,.066),
                  (foot+.064,.053,.055),(foot+.059,.055,.063),(foot+.042,.052,.058),
                  (foot+.028,.047,.054),(foot+.008,.047,.052),(foot+.001,.047,.052),
                  (foot,.045,.049)]
        for i,(level,rx,rz) in enumerate(rows):
            loop=[]
            for j in range(32):
                a=(j-4)*pi/16
                x=s*(size.hip_width*size.scale+rx*sin(a))
                z=rz*cos(a)
                y=level
                if i==0:
                    head=np.array(points[last[j]])
                    f=.24 if j<=24 else .057
                    x=x*(1-f)+f*head[0]
                    z=z*(1-f)+f*head[2]
                    y=level*(1.-f)+(head[1]-hip)*f
                tint=mix(base,shade,.16+.16*cos(3.*a+.8))
                if child:
                    tint=mix(tint,'#78bde8',[.11,.39,.74,.0,.17,.89,.86,.16][i])
                elif j==12 and 1<i<16:tint='#389bd2'
                elif i>15:tint='#1a3970'
                # Full thigh influence below the transition. Maintain a narrow gusset at the top.
                k=ease(.5+(knee-hip-y)/.174)
                f=[.69,.92][i] if i<2 else 1.
                bind={'Thigh'+side:f*(1-k),'Shin'+side:f*k,'Hips':1-f}
                loop.append(vtx(x,y,z,tint,bind))
            join(loop,last,s)
            last=loop
    p,tri=primitive(doc,blob,points,faces,colors)
    a=p['attributes']
    pos=np.asarray(points)
    # A quiet bias twill continues across the seat, with no added seam on the centre panel.
    uv=np.column_stack([(pos[:,0]+.39*pos[:,2])/.164,-pos[:,1]/.164])
    a['TEXCOORD_0']=array(doc,blob,uv,'VEC2')
    from .campus_mesh import normals
    n=normals(pos,tri)
    t=np.cross(np.array([0.,1.,0.]),n)
    pole=np.linalg.norm(t,axis=1)<.0001
    t[pole]=np.cross(np.array([0.,0.,1.]),n[pole])
    t/=np.linalg.norm(t,axis=1,keepdims=True)
    a['TANGENT']=array(doc,blob,np.column_stack([t,-np.ones(len(t))]),'VEC4')
    skin(doc,blob,a,names,weights)
    return p


def track_fit(doc,blob,nodes,names,size,material):
    child=size==SIZES['child']
    hip=nodes['Hips']
    lining={'name':'Underlayer','extras':{'uniform':'sailor ribbon'},'mesh':hip.pop('mesh')}
    hip['children'].append(append(doc['nodes'],lining))
    for side in ('L','R'):
        if child:
            node=nodes['Shorts'+side]
            node.pop('mesh')
            node.pop('scale',None)
            node.pop('extras',None)
            node['name']='Hem guide '+side
        else:
            for stem,pivot in [('Trouser','Thigh'),('Cuff','Shin')]:
                node=nodes[stem+side]
                node['mesh']=nodes[pivot+side].pop('mesh')
                node['name']='Under'+pivot+side
                node['extras']={'uniform':'sailor ribbon'}
                node.pop('scale',None)
    pants=trousers(doc,blob,size,names)
    pants['material']=material
    # Keep inactive skinned clothes outside the default scene. A zero scale is cancelled out
    # by the inverse skin transform in several GLB viewers. dressKit promotes the chosen root.
    idx=append(doc['meshes'],{'name':'Track bottoms','primitives':[pants]})
    append(doc['nodes'],{'name':'Track bottoms','mesh':idx,'skin':0,
                         'extras':{'uniform':'sport','wardrobeRoot':True}})
