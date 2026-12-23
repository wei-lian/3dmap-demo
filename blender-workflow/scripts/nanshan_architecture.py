"""Building shells referenced to the independent wings in nanshan/buildings.js."""
from math import ceil
from nanshan_mesh import (Frame, WHITE, CHALK, STONE, SHADOW, SILL, ROOF, DARK, GLASS, CYAN, STRIP,
                          glazing, parapet, end_faces, long_faces)
from nanshan_gate import entrance
from nanshan_entry import paired_doors, canopy, postal_counter, safety_rails, METAL


def roof_plant(f,w,d,h,large):
    """Stair bulkhead, lifted mechanical plinth and shaded condenser grilles."""
    x=w*.29
    f.box(x,h+1.37,0,5.35,2.42,4.57,STONE)
    f.box(x,h+2.62,0,5.75,.18,4.98,SHADOW,ROOF)
    f.panel(x,h+1.32,2.32,1.4,2.24,DARK)
    r=f.local(-w*.25,h+.25,-d*.18)
    length=min(w*.33,16)
    r.box(0,.21,0,length,.41,2.42,SHADOW)
    for j in range(ceil(length/2.6) if large else 2):
        u=1.4-length*.5+2.48*j
        r.box(u,.91,0,2.1,1.03,2,STONE,SILL)
        r.slab(u,1.45,0,1.47,1.47,DARK)
    f.box(0,h+.34,d*.31,w*.76,.16,.27,SHADOW)


def stair_end(end,d,h,n,kind):
    """Closed cross wall with narrow stairs or vertical reveal at a core."""
    if kind in ('tower','highrise'):
        end.panel(-d*.27,h*.5,.08,3.55,h-.8,GLASS)
        for j in range(n):
            end.panel(-d*.27,(j+.5)*h/n,.119,3.55,.31,SILL)
        if kind=='tower':
            end.box(d*.14,h*.5,.16,d*.39,h,.54,CHALK)
        return
    if kind in ('service','annex','seminar','link'):
        end.panel(0,h*.51,.063,d*.24,h*.73,CYAN)
        return
    for j in range(n):
        for k in (-1,1):
            end.panel(k*d*.29,(j+.57)*h/n,.057,1.19,1.91,glazing(k+3,j))
    end.box(0,h/2,.13,d*.25,h,.31,STONE)


def laboratory(f,w,d,h,n):
    """No. 6B. Twin eight-bay fronts, three glazed cores and open rooftop frames."""
    f.box(0,h/2,0,w,h,d,'#b6bebe')
    level=h/n
    for side,g in enumerate(long_faces(f,d)):
        for x in (0,-w/2+1.82,w/2-1.82):
            width=4.42 if x else 6.39
            g.box(x,h*.5,.24,width,h+.1,.74,DARK)
            g.panel(x,h*.5,.64,width-.58,h-.4,GLASS)
            for j in range(n):
                g.panel(x,(j+.3)*level,.7,width-.49,.18,CYAN)
            for side_bar in (-1,1):
                g.box(x+side_bar*width*.406,h*.5,.69,.11,h,.14,SILL)
                g.box(x+side_bar*width*.157,h*.5,.682,.059,h-.36,.11,METAL)
        for sign in (-1,1):
            lane=(w/2-8)/8
            for k in range(8):
                u=sign*(3.76+(k+.5)*lane)
                for j in range(n):
                    y=level*j
                    g.panel(u,y+level*.56,.065,lane-.41,level*.64,DARK)
                    g.panel(u,y+level*.57,.112,lane-.69,level*.53,glazing(k,j,side+sign))
                    for mullion in (-.57,.57):
                        g.panel(u+mullion,y+level*.56,.153,.092,level*.55,SHADOW)
                    if j and (k*13+j*5)%7!=0:
                        g.box(u+.63,y+.39,.18,1.08,.73,.42,CHALK)
                        g.panel(u+.63,y+.39,.41,.69,.51,SHADOW)
                g.box(u-sign*(lane/2),h/2,.36,.41,h,1.15,STONE)
            g.box(sign*3.57,h/2,.52,.67,h+.3,1.33,WHITE)
            g.box(sign*(w/2-4.11),h/2,.52,.68,h+.3,1.33,CHALK)
            # Clear sky visible between the uprights of the crown.
            for k in range(9):
                g.box(sign*(3.76+k*lane),h+2.31,.17,.74,4.71,.95,STONE)
            g.box(sign*(3.76+4*lane),h+4.68,.17,lane*8+.68,.85,1.05,CHALK)
            g.box(sign*(3.76+4*lane),h-.25,.24,lane*8+.77,1.15,1.22,STONE)
        for j in range(1,n):
            g.box(0,j*level,.08,w-.62,.15,.33,SILL)
        g.box(0,3.51,1,7.65,.38,3.57,STONE)
        paired_doors(g.local(0,.104,.77),4.56,3.02)
        canopy(g,7.65,2.74,3.42)
        for k in (-1,1):
            g.box(k*2.631,1.689,1.641,.161,3.379,.25,METAL)
            g.box(k*2.631,1.723,1.783,.073,3.07,.086,SILL)
        g.box(0,3.57,2.8,6,.14,.09,STRIP)
    for end,depth in end_faces(f,w,d):
        stair_end(end,depth,h,n,'tower')
        end.box(0,h+4.68,0,d+.46,.83,.78,CHALK)
        for k in (-1,1):
            end.box(k*(d/2-.34),h+2.3,0,.77,4.69,.71,CHALK)
    parapet(f,w,d,h,STONE)
    roof_plant(f,w,d,h,True)
    f.box(0,h+2.2,0,6.7,4.05,9.11,SILL,ROOF)


def hipped(f,w,d,y,rise):
    """Four true roof slopes, ridge, shadow gap and deep grey eaves."""
    a,b=(w+2.2)*.5,(d+2.2)*.5
    f.box(0,y-.15,0,2*a,.36,2*b,DARK,ROOF)
    if a<b:
        f,a,b=f.local(angle=90),b,a
    r=max(.31,a-b+1)
    p=(-r,y+rise,0)
    q=(r,y+rise,0)
    c=[(-a,y,-b),(-a,y,b),(a,y,b),(a,y,-b)]
    f.face([c[0],c[1],p],'#474c4d')
    f.face([c[1],c[2],q,p],'#515553')
    f.face([c[2],c[3],q],'#41474a')
    f.face([c[3],c[0],p,q],'#454b50')
    for j,corner in enumerate(c):
        f.beam(corner,p if j<2 else q,.19,'#69706f')
    f.box(0,y+rise,.01,r*2+.38,.23,.31,SHADOW)
    # Subtle courses follow the slope, with no image applied to the roof.
    for s in (-1,1):
        for i in range(1,9):
            t=i/9
            f.box(0,y+rise*t,s*b*(1-t),2*(a+(r-a)*t),.05,.12,'#606665')


def caizhen(f,w,d,h,n,extension):
    """Two wings meet on a mitred hip, with a stone corner and a visible inner roof terrace."""
    f=f.local(-w/2,0,-d/2)
    length=d+extension
    outline=[(0,0),(w,0),(w,length),(w-d,length),(w-d,d),(0,d)]
    f.volume(outline,0,h,DARK,ROOF)
    faces=[(w/2,0,180,w),(w,length/2,-90,length),((w-d)/2,d,0,w-d),
           (w-d,d+extension/2,90,extension),(0,d/2,90,d),(w-d/2,length,0,d)]
    for j,(x,z,theta,span) in enumerate(faces):
        g=f.local(x,0,z,theta)
        trim=4.56 if j<2 else .63
        count=max(6,round((span-trim)/2.44))
        step=(span-trim)/count
        u=(trim/2-.12) * (1 if j==0 else -1) if j<2 else 0
        screen=g.local(u)
        for k in range(count):
            at=step*(k+.5-count*.5)
            screen.panel(at,h*.495,.113,step-.16,h-.51,'window:#3d535c' if k%4 else CYAN)
        for level in range(1,n):
            screen.box(0,level*h/n,.12,span-trim,.21,.18,SHADOW)
        for k in range(count+1):
            at=step*(k-count*.5)
            base=3.61 if j==1 and abs(at)<2.55 else 0
            screen.box(at,(h*.8+base)/2,.54,.48,h*.8-base,1.22,WHITE)
            screen.box(at,h*.905,.18,.15,h*.19,.26,'#55534d')
        g.box(0,h*.8,.54,span+.55,.59,1.4,CHALK)
        if j==1:
            # The east forecourt faces the road. The centre of the screen is at (98,54.16).
            for a,b in ((-span/2-.24,u-2.55),(u+2.55,span/2+.24)):
                g.box((a+b)/2,.56,.22,b-a,1.12,1.19,STONE)
            paired_doors(screen.local(0,.175,.178),4.74,2.91)
            screen.box(0,.082,1.35,5.66,.186,3.82,STONE,CHALK)
            screen.box(0,3.56,1.48,7.73,.28,3.96,WHITE,STONE)
            canopy(screen,7.73,3.41,3.51)
        else:
            g.box(0,.56,.22,span+.48,1.12,1.19,STONE)
        if j<2:
            screen.box(0,h*.81,1.26,7.12,.14,.12,STRIP)
        for k in range(count):
            at=step*(k+.5-count*.5)
            screen.panel(at,h*.828,.184,step-.18,.124,STONE)
            if not k%3:
                screen.box(at,h*.917,.194,.092,h*.141,.123,METAL)
    f.box(w-1.56,h*.4,1.56,5.49,h*.8,5.49,CHALK)
    for j in range(1,9):
        f.box(w-1.56,j*h*.8/9,1.56,5.51,.032,5.51,SILL)

    # A continuous L-shaped pitch with six slopes. The two ridge axes share one vertex.
    a=d/2
    boundary=[(-1,-1),(w+1,-1),(w+1,length+1),(w-d-1,length+1),(w-d-1,d+1),(-1,d+1)]
    f.volume(boundary,h-.18,.34,ROOF)
    e=[(x,h+.16,z) for x,z in boundary]
    peak=[(a,h+2.49,a),(w-a,h+2.49,a),(w-a,h+2.49,length-a)]
    for j,(i,k) in enumerate(((0,1),(1,2),(2,2),(2,1),(1,0),(0,0))):
        p,q=e[j],e[(j+1)%6]
        f.face([q,p,peak[i],peak[k]],['#484f52','#45494b','#565e61'][j%3])
        f.beam(p,peak[i],.19,'#667176')
        if i<k:
            f.beam(peak[i],peak[k],.26,'#7a8282')
        for l in range(1,9):
            t=l/9
            def interp(src,dst):
                return tuple(u*(1-t)+v*t for u,v in zip(src,dst))
            f.beam(interp(p,peak[i]),interp(q,peak[k]),.09,'#5c6265')
    terrace=f.local(w-d-3,h*.8,d+extension*.55)
    terrace.box(0,-.25,0,5.93,.38,extension*.68,WHITE,SILL)
    for k in range(6):
        terrace.box(-1,.5,k*2.99-7.47,1.86,1.02,2.4,WHITE,SHADOW)
        terrace.slab(-1,1.03,k*2.99-7.47,1.35,1.89,DARK)


def residence_entry(g,width,rise):
    """Recess the doors behind the canopy. Retain the lintel and flanking glazed lights."""
    door=min(width-.54,4.18)
    paired_doors(g.local(0,rise,.174),door,2.48)
    if width>door+1:
        for sign in (-1,1):
            g.panel(sign*(width+door)*.25,1.65,.122,(width-door)*.5-.38,2.51,CYAN)
    g.box(0,3.223,1.03,width+.31,.195,2.56,STONE,WHITE)
    canopy(g,width+.31,2.29,3.186)
    g.box(0,.089,1.362,width-.21,.198,2.76,STONE,SHADOW)
    if rise>.33:
        g.box(0,.234,1.108,width-.27,.136,2.35,WHITE,STONE)


def rail_runs(count,gaps):
    """Half-open intervals of balcony bays, with no rail across a doorway."""
    first=0
    for left,right in sorted(gaps):
        if first<left:
            yield first,left
        first=right
    if first<count:
        yield first,count


def apartment(f,w,d,h,n,modern,active,postal=False,entry=None):
    """Six-storey balcony rows or the taller blue-glass student residences."""
    mat='#d5dce0' if modern else CHALK
    band='#86939e' if modern else '#ccd2d2'
    f.box(0,h/2,0,w,h,d,mat)
    step=h/n
    count=round((w-6)/(3.56 if modern else 3.87))
    bay=(w-6)/count
    for side,g in enumerate(long_faces(f,d)):
        counter=postal and side==0
        gaps=[(10,13)] if counter else []
        direction=1 if side==0 else -1
        if entry and entry['side']==direction:
            # Door centres and the walkable stops come from the same local facade coordinates.
            center=count*.5+entry['along']*direction/bay
            start=round(center-.5) if abs(center-round(center))>.4 else round(center)-1
            end=round(center*2)-start
            if start<0 or end>count or abs((start+end)*.5-center)>.001:
                raise ValueError('Entrance does not align with balcony bays')
            gaps.append((start,end))
            residence_entry(g.local(entry['along']*direction),(end-start)*bay,.391 if modern else .276)
        full=side==0 or modern
        depth=1.22 if modern else 1.43
        g.panel(0,h/2,.04,w-5.1,h-.22,'#82939e' if modern else '#84949d')
        for j in range(n):
            y=j*step
            g.box(0,y+.16,depth*.47 if full else .16,w+.08,.46 if modern else .23,depth+.22 if full else .62,band)
            for i in range(count):
                u=bay*(i+.5-count/2)
                if not j and any(a<=i<b for a,b in gaps):
                    continue
                g.panel(u,y+.54*step,.085,bay-.26,step*.76,glazing(i,j,side))
                if not full:
                    continue
                if modern:
                    g.panel(u,y+.93,depth+.07,bay-.35,1.09,'window:#78bdd3' if i%2 else 'window:#88c5d0')
                    g.panel(u,y+.92,depth+.104,.09,1.08,DARK)
                    g.panel(u-.61,y+2.23,.14,.094,1.7,SILL)
                    # Curtains behind the balcony glazing, with a sparse variation in colour.
                    if (i*5+3*j+side)%8==2:
                        g.panel(u-.41,y+2.08,.17,1.02,1.57,
                                ['#b4c8c9','#d4cfb7','#8196a9','#bc929d'][j%4])
                else:
                    g.panel(u,y+.68,depth+.04,bay-.21,.76,'window:#65838e')
                    g.panel(u+.74,y+.69,depth+.085,1.04,.75,STONE)
                    g.panel(u+.74,y+.69,depth+.132,.73,.52,SHADOW)
                    if (i+j)%5==0:
                        g.panel(u-.46,y+1.28,.29,1.11,1.14,['#c5d9db','#859aac','#bd9891'][i%3])
            if counter and not j:
                postal_counter(g.local(4*bay,0,.048),bay)
            if full and not j and gaps:
                for i,k in rail_runs(count,gaps):
                    g.box(bay*((i+k-count)/2),1.48 if modern else 1.08,depth+.1,bay*(k-i),.092,.11,DARK)
            elif full:
                g.box(0,y+(1.48 if modern else 1.08),depth+.1,w-5.85,.092,.11,DARK)
        for k in range(count+1):
            start=step if any(a<k<b for a,b in gaps) else 0
            g.box(bay*(k-count*.5),(h+start)/2,depth*.43 if full else .1,.34 if modern else .24,h-start,depth+.22 if full else .34,mat)
        for sign in (-1,1):
            g.box(sign*(w/2-1.47),h/2,.46,2.99,h,1.43,mat)
            if not modern:
                for j in range(n):
                    g.panel(sign*(w/2-1.25),step*(j+.54),1.24,1.11,1.43,CYAN)
        g.box(0,h-.06,.76,w+.32,.74,1.79,band if modern else WHITE)
        if active:
            g.box(0,h+.04,1.71,7.53,.21,.12,STRIP)
    for end,depth in end_faces(f,w,d):
        stair_end(end,depth,h,n,'highrise' if modern else 'apartment')
        if modern:
            for j in range(n):
                end.box(0,j*step+.13,.14,d+.57,.47,.42,band)
    parapet(f,w,d,h,mat,SHADOW if modern else ROOF)
    roof_plant(f,w,d,h,modern)
    if modern:
        f.box(-w*.31,h+1.74,d*.1,6.27,3.16,5.17,mat,SHADOW)
    else:
        for sign in (-1,1):
            f.box(0,h+.48,sign*(d/2-2),w-2,.22,.18,'#999e97')


def canteen(f,w,d,h,active):
    """East-facing double gallery. The local -Z side opens onto Yuanpei South Road."""
    f.box(0,h*.5,2.42,w,h,d-4.86,STONE)
    front=f.local(0,0,-d/2,180)
    count=round(w/10.9)
    step=w/count
    for y in (0,h/2):
        front.panel(0,y+2.32,-4.78,w,4.54,DARK)
        for k in range(count*3):
            front.panel((k+.5)*step/3-w*.5,y+2.29,-4.73,step/3-.19,4.08,glazing(k,round(y)))
    front.box(0,h/2,-1.82,w+.62,.56,6.21,WHITE,STONE)
    front.panel(0,h/2+.79,1.31,w,1,'window:#6d8891')
    front.box(0,h/2+1.38,1.31,w,.12,.15,DARK)
    safety_rails(front,w,h/2+.799,1.377,count*5)
    for k in range(count):
        u=(k+.5)*step-w/2
        if k%2==0:
            paired_doors(front.local(u,.39,-4.638),4.52,3.411)
        front.box(u,h/2-.338,-1.82,step-.98,.169,.249,METAL)
        for side in (-1,1):
            front.box(u+side*step*.214,h/2-.459,-1.692,1.621,.043,.18,'warm:#d1cec0')
    front.box(0,.18,-.52,w+.63,.38,9.84,STONE)
    for i in range(count+1):
        u=i*step-w/2
        front.box(u,h/2,.21,1,h,1.25,'#b67146')
        front.box(u,h/2,.91,.76,h-.36,.16,'#db9860')
    for i in range(count):
        u=i*step-w/2
        for sign in (-1,1):
            a=u+(1+sign)*step/2
            c=u+step/2
            front.beam((a,h+.17,-d/2),(c,h+2.44,-d/2),d+3.81,ROOF,.38)
            front.beam((a,h+.27,2.01),(c,h+2.54,2.01),.28,'#696f71',.39)
            for k in range(1,5):
                t=k/5
                front.box(a+(c-a)*t,h+.41+t*2.27,-d/2,.13,.13,d+3.57,'#626763')
        front.face([(u,h,-d/2*2),(u+step*.5,h+2.34,-d),(u+step,h,-d)],SILL)
    for end,depth in end_faces(f,w,d):
        for j in range(2):
            end.panel(1.3,h*(.25+.5*j),.066,depth*.64,3.18,GLASS)
    if not active:
        return
    front.box(0,h/2,3.13,8.18,.54,5.45,CHALK)
    front.box(0,h/2+.11,5.93,7.77,.16,.11,STRIP)
    for sign in (-1,1):
        front.box(sign*2,2.6,4.78,.84,5.13,.81,'#bb7442')
        for k in range(24):
            y=(k+1)*(h*.5+.13)/24
            front.box(sign*(14.1-k*.44),y/2,4.62,.45,y,3.44,STONE,CHALK)
        for offset in (-1.72,1.72):
            front.beam((sign*14.32,1.14,4.62+offset),(sign*3.61,h/2+1.22,4.62+offset),.16,DARK)
            for k in range(7):
                front.box(sign*(14.25-k*1.76),.62+k*h/12,4.62+offset,.09,1.21,.11,CYAN)
    front.box(0,h/2+1.25,6.28,7.42,.14,.14,DARK)


def classroom(f,w,d,h,n,v,active):
    kind=v['kind']
    link=kind=='link'
    simple=kind in ('annex','service','seminar') or link
    tint=STONE if kind in ('lab','seminar','service') else CHALK
    f.box(0,h/2,0,w,h,d,tint,ROOF)
    if link:
        for g in long_faces(f,d):
            g.panel(0,h*.57,.065,w-.45,h*.64,CYAN)
            for k in range(1,round(w/3)):
                g.panel(k*3-w*.5,h*.57,.104,.18,h*.69,WHITE)
            g.box(0,h-.13,0,w,.37,.45,SILL)
        return
    step=h/n
    count=max(3,round((w-2)/(4.63 if simple else 3.97)))
    bay=(w-2)/count
    for side,g in enumerate(long_faces(f,d)):
        for j in range(n):
            y=j*step
            g.box(0,y+.22,0,w+.12,.41,.64,SILL,CHALK)
            for i in range(count):
                u=(i+.5-count/2)*bay
                if j==0 and abs(u)<2.83 and not simple:
                    g.panel(u,1.65,.065,bay-.15,3.09,GLASS)
                else:
                    g.panel(u,y+step*.55,.065,bay*.79,step*.59,glazing(i,j,side))
                    if active or kind=='lab':
                        g.panel(u,y+step*.55,.105,.085,step*.61,STONE)
                        g.panel(u,y+step*.71,.118,bay*.8,.086,SILL)
            if not simple:
                if j:
                    g.box(0,y+step*.2,.18,w-1,.14,.68,CHALK)
                else:
                    for s in (-1,1):
                        g.box(s*(w+4)/4,y+step*.2,.18,(w-6)/2,.14,.68,CHALK)
                if side and j:
                    g.box(0,y,.53,w-1,.25,1.38,STONE)
                    g.box(0,y+1,1.18,w-1,.134,.118,DARK)
        if simple:
            continue
        for k in range(count+1):
            x=bay*(k-count/2)
            base=3.72 if abs(x)<2.55 else 0
            g.box(x,(h+base)*.5,.19,.39,h-base,.87 if not side else 2.03,WHITE)
        g.box(0,3.61,1.61,9.43,.39,4.22,STONE)
        paired_doors(g.local(0,.461,.164),4.521,2.675)
        canopy(g,9.43,3.675,3.45)
        for s in (-1,1):
            g.box(s*3.89,1.83,2.64,.45,3.67,.46,WHITE)
        for i in range(3):
            g.box(0,.12+i*.13,2.38-.42*i,8.35,.19,5.84-.84*i,STONE)
        if active:
            g.box(0,3.63,3.74,8,.17,.12,STRIP)
        if kind=='library':
            g.box(0,(h*.97+3.756)/2,.67,11.22,h*.97-3.756,1.51,GLASS)
            for s in (-1,1):
                g.box(s*4.12,1.85,.67,2.98,3.1,1.51,GLASS)
            for k in range(1,n):
                g.box(0,k*step+.251,1.465,11.14,.12,.141,METAL)
            for k in range(6):
                bottom=3.76 if k in (2,3) else 0
                g.box((k-2.5)*2.08,(h*.975+bottom)/2,1.64,.48,h*.975-bottom,.64,WHITE)
            g.box(0,h,1.16,12.24,.64,2.16,CHALK)
    for end,depth in end_faces(f,w,d):
        stair_end(end,depth,h,n,kind)
    if v['id'] in ('teaching14','teaching15','teaching16'):
        hipped(f,w,d,h,2.7)
    else:
        parapet(f,w,d,h,tint)
        if not simple and w>28:
            roof_plant(f,w,d,h,active)


def whole_campus(make,data,sample=False):
    """The GLB uses local origins for monitored shells, map coordinates for the common site."""
    centers=data['centers']
    parts={}
    u=data['unit']
    for v in data['wings']:
        key,kind=v['id'],v['kind']
        if sample and key not in ('hall','lab','east','class','library','dorm','teaching3','teaching5','science-walk','gate-link'):
            continue
        active=key in centers
        if key=='hall':
            continue
        name='shell_'+key if active else (
            'residential' if key.startswith('apt') or key=='courtyard' else
            'pavilions' if kind=='link' else 'academic')
        if name not in parts:
            parts[name]=make(name)
        x,z=centers.get(key,(0,0))
        f=Frame(parts[name],v['x']-x,data['turf']+v['base'],v['z']-z,v['angle'],u)
        w,d,h,n=v['w']/u,v['d']/u,v['h']/u,v['floors']
        if kind=='tower':
            laboratory(f,w,d,h,n)
        elif kind=='fins':
            if w>d:
                other=next(t for t in data['wings'] if t['kind']=='fins' and t['d']>t['w'])
                caizhen(f,w,d,h,n,other['d']/u)
        elif kind in ('apartment','highrise'):
            entry=data['entries'].get(key) if key!='apt14' or v['angle']==0 else None
            apartment(f,w,d,h,n,kind=='highrise',active,key=='apt12',entry)
        elif kind=='dining':
            canteen(f,w,d,h,active and w>50)
        else:
            classroom(f,w,d,h,n,v,active)
    entrance(make('shell_hall'),data)
    if not sample:
        from nanshan_sport import sports_center, running_track, campus_grounds
        sports_center(make('sports_center'),data)
        running_track(make('track'),data)
        campus_grounds(make('grounds'),data)
