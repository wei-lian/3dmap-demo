"""No. 1 and the open arc facing Chengnan Avenue. No image textures or font dependencies."""
from math import radians, sin, cos, hypot
from nanshan_mesh import Frame, WHITE, CHALK, SHADOW, SILL, ROOF, GLASS, CYAN, DARK, STRIP, glazing, join_seams

# Original single-line lettering on a 12-unit grid. Each pair is a stroke vertex, top to bottom.
LETTERING = {
    '绍': [[4,1,1,5,4,5],[5,3,1,9,5,8],[1,11,5,10],[6,2,11,2,10,6,9,5],
           [8,2,7,5,5,6],[6,7,6,11],[6,7,11,7,11,11],[6,10.7,11,10.7]],
    '兴': [[2,2,3.4,5],[5,1,6.3,4],[10,1,8,5],[1,6,11,6],[4.5,8,1,11],[7.5,8,11,11]],
    '大': [[1,5,11,4.5],[6,1,5.6,6,4,9,1,11],[6,5,8,9,11,11]],
    '学': [[2,1,3,3],[5,1,6,3],[10,1,8,3.5],[1,5.7,1.5,4,11,4,10,5.8],
           [3,6,8,6,6,7.5,6,11,4.6,10.5],[1,8,11,8]],
    '南': [[1,2.5,11,2.5],[6,.4,5.6,4.7],[1.4,4.7,1.4,11.3],[1.4,4.7,10.7,4.7,10.7,11.3,9.6,11],
           [4,5.3,5,6.9],[8,5.3,7,6.9],[3,7,9,7],[3,9,9,9],[6,7,6,11]],
    '山': [[6,1,6,9.8],[1.5,4,1.5,10,10.5,10],[10.5,4,10.5,11]],
    '校': [[.4,4,4.5,4],[2.6,1,2.6,11.5],[2.5,4,.4,8],[2.6,5,4.4,7],[7,1,8,2.7],
           [4.7,3.1,11.4,3.1],[6.7,4,4.8,6.6],[9,4,11.2,6.3],[5.7,6,8.3,9.5,11,11],[10,6,7.5,9.2,4.5,11]],
    '区': [[11,1.5,1,1.5,1,10.8,11,10.8],[4,3.5,9.5,9],[9.5,3,7,6,3,9]],
}


def write_sign(frame,arc):
    radius=arc['radius']-arc['halfDepth']-.2
    # The two lengths follow the curved, inner face of the fascia.
    for i,letter in enumerate('绍兴大学南山校区'):
        major=i<4
        x=(i-2.46)*5.15 if major else 7.3+(i-4)*2.7
        a=arc['axis']+x/radius*180/3.14159265
        pos=frame.local(radius*cos(radians(a)),0,radius*sin(radians(a)),a+90)
        size,height=(3.08,17.27) if major else (1.56,16.39)
        for stroke in LETTERING[letter]:
            pts=[((u-6+.075*(6-v))*size/12,height+(6-v)*size/12,.02)
                 for u,v in zip(stroke[::2],stroke[1::2])]
            for j,(p,q) in enumerate(zip(pts,pts[1:])):
                dx,dy=q[0]-p[0],q[1]-p[1]
                n=.33*size/12/hypot(dx,dy)
                pos.beam((p[0]-dx*n,p[1]-dy*n,p[2]),(q[0]+dx*n,q[1]+dy*n,q[2]),
                         .11 if major else .07,'#312a26',size*(.089 if j==0 else .081))


def entrance(mesh, data):
    """Both stair towers, six pairs of columns and a curved double ribbon form one continuous portal."""
    arc=data['gateArc']
    ox,oz=data['origin']
    cx,cz=arc['center']
    px,pz=data['centers']['hall']
    unit=data['unit']
    f=Frame(mesh,ox-px+cx*unit,data['turf'],oz-pz+cz*unit,0,unit)
    r,d=arc['radius'],arc['halfDepth']

    def pt(angle,radius):
        a=radians(angle)
        return cos(a)*radius,sin(a)*radius

    def band(a,b,near,far,y,h,body,cap=None):
        f.volume([pt(a,far),pt(b,far),pt(b,near),pt(a,near)],y,h,body,cap)

    for v in data['wings']:
        if v['id']!='hall' or v['kind']=='stair':
            continue
        angle=v['angle']-90
        open_bay=v['kind']=='portal'
        step=v['step']
        a,b=angle-step/2,angle+step/2
        x,z=pt(angle,r)
        center=f.local(x,0,z,angle+90)
        cosine=cos(radians(step/2))
        j=v['bay']
        if open_bay:
            # The arch is open through the full depth. The lower band has no solid infill.
            band(a,b,r-d,r+d,14.7,.85,WHITE,SILL)
            for edge in (r-d,r+d-.68):
                band(a,b,edge,edge+.68,10.35,.81,WHITE)
                band(a,b,edge,edge+.68,14.23,1.28,CHALK)
                band(a,b,edge,edge+.68,15.48,3.99 if 0<j<6 else .48,WHITE,CHALK)
            # Recessed lintel reveal below the fascia. Preserve the full seven-bay opening.
            for edge in (r-d+.43,r+d-.61):
                band(a,b,edge,edge+.175,10.21,.125,STONE_RIB)
            if j:
                for edge in (r-d+.37,r+d-.37):
                    u,vz=pt(a,edge)
                    f.local(u,0,vz,a+90).box(0,7.49,0,.64,15,1.03,WHITE)
                for h in (10.64,15.02):
                    u,vz=pt(a,r)
                    f.local(u,0,vz,a+90).box(0,h,0,.43,.44,d*2-.8,SILL)
                if j>1:
                    u,vz=pt(a,r)
                    f.local(u,0,vz,a+90).box(0,17.06,0,.33,3.83,d*2-1.1,STONE_RIB)
            if j in (1,5):
                u,vz=pt(a if j==1 else b,r)
                f.local(u,0,vz,angle+90).box(0,17.44,0,.47,4.1,d*2,CHALK)
            continue

        # Curved exterior, deeply recessed windows and bright piers along the concave facade.
        band(a,b,r-d+.31,r+d-.31,-.10,19.6,CHALK,ROOF)
        for edge in (r-d,r+d-.29):
            band(a,b,edge,edge+.29,18.44,1.48,CHALK,ROOF)
        band(a,b,r-d+2.6,r-d+2.8,19.52,.16,SHADOW)
        for side in (1,-1):
            radius=r-side*d
            elev=center.local(0,0,r-radius*cosine,0 if side==1 else 180)
            width=2*radius*sin(radians(step/2))
            elev.box(-width/2,.5*19.16,0,.72,19.2,.87,WHITE)
            elev.box(0,.55,0,width-.64,1.13,.6,SILL)
            for floor in range(5):
                y=floor*3.71
                elev.panel(0,y+2.02,-.26,width-.74,2.91,DARK)
                panes=4 if floor==4 else 2
                bay=(width-.81)/panes
                for n in range(panes):
                    center_x=(n+.5-panes*.5)*bay
                    elev.panel(center_x,y+2.05,-.199,bay-(.157 if floor==4 else .14),2.49,
                               glazing(j*panes+n,floor,side))
                    if n:
                        elev.box(center_x-bay*.5,y+2.028,-.14,.109,2.657,.193,
                                 CHALK if floor==4 else STONE_RIB)
                elev.box(0,y+.53,-.04,width-.71,.18,.78,SILL,CHALK)
                elev.panel(0,y+2.84,-.158,width-.75,.08,SHADOW)
                if (j+floor)%4!=1 and floor>0:
                    elev.box(width*.26,y+.43,.26,.94,.62,.59,STONE_RIB,CHALK)
                    elev.panel(width*.26,y+.43,.57,.68,.40,'#6b7a7b')
        if j==0 and a<arc['axis'] or j==9 and b>arc['axis']:
            # The two exposed end walls face the avenue, each with one deep upper opening.
            sign=1 if a<arc['axis'] else -1
            tip=a if sign==1 else b
            tx,tz=pt(tip,r)
            end=f.local(tx,0,tz,tip if sign<0 else tip+180)
            end.box(0,9.65,.04,d*2+.2,19.65,.57,CHALK,ROOF)
            end.panel(0,16.83,.36,9.1,2.84,SHADOW)
            end.panel(2,16.83,.412,3.9,2.84,GLASS)
            end.box(.55,16.83,.55,.48,2.9,.49,WHITE)
            end.panel(-2.38,2.86,.36,5.53,5.75,'#737c7e')

    for side in (-1,1):
        a=arc['axis']+side*arc['opening']
        x,z=pt(a,r)
        stair=f.local(x,0,z,a+90)
        stair.box(0,11,0,6.9,22.04,16,WHITE,ROOF)
        for k in (-1,1):
            facade=stair.local(0,0,k*8,0 if k==1 else 180)
            facade.panel(side*k*2.04,10.18,.066,1.25,17.2,GLASS)
            for j in range(5):
                facade.panel(side*k*2.04,2.84+j*3.37,.11,1.25,.21,SILL)
            facade.box(0,22.22,0,6.9,.44,.28,ROOF)
        if side==1:
            stair.box(-.73,6.7,8.1,1.62,1.45,.28,'#1e4067')
            stair.panel(-.73,6.7,8.25,.2,1.0,WHITE)
            stair.panel(-.85,7.09,8.25,.31,.19,WHITE)
        stair.box(0,22.06,0,2.45,.17,4.15,DARK)
        stair.box(0,22.23,0,1.8,.21,.13,STRIP)
    write_sign(f,arc)
    join_seams(mesh)


STONE_RIB='#d6d7ce'
