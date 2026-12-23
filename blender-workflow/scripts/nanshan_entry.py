"""Recessed shopfronts, entrance frames and door furniture in local facade metres."""
from nanshan_mesh import WHITE, STONE, SHADOW, SILL, DARK, GLASS, CYAN

METAL='#536572'
STEEL='#ced7da'
GOLD='#c8ae79'


def paired_doors(front, width=4.26, height=2.94, stone=STONE, detail=True):
    # The facade origin is the finished threshold, outside the masonry. Lights remain independent.
    f=front
    half=width*.5
    leaf=min(1.07,width*.276)
    transom=height-.49
    f.panel(0,height/2,0,width,height,DARK)
    f.box(0,.046,.077,width+.22,.092,.24,SHADOW,STEEL)
    f.box(0,height+.03,.092,width+.24,.152,.29,stone)
    for s in (-1,1):
        center=s*leaf*.5
        f.panel(center,transom/2+.015,.047,leaf-.061,transom-.111,GLASS)
        f.panel(s*(half+leaf)*.5,transom*.5,.032,half-leaf-.055,transom-.144,CYAN)
        f.box(s*half,height/2,.084,.126,height,.255,stone)
        for x in (leaf,.028):
            f.box(s*x,transom*.5,.078,.057,transom,.083,METAL)
        f.panel(center,1.12,.101,leaf-.046,.079,'#b6d1cc')
        f.panel(center,.165,.103,leaf-.049,.144,METAL)
        if detail:
            # U handles with two short sockets and a threshold rail.
            f.box(s*.163,1.21,.181,.037,.674,.045,STEEL)
            for y in (.91,1.511):
                f.box(s*.163,y,.115,.038,.038,.143,STEEL)
            f.panel(s*(half+leaf)*.5,1.12,.098,half-leaf-.073,.083,'#bdcfce')
        f.panel(s*width*.25,transom+.243,.037,width*.5-.08,.368,CYAN)
    f.box(0,transom,.091,width,.083,.122,STEEL)
    f.box(0,height-.033,.072,width,.062,.148,METAL)


def canopy(front,width,depth,height):
    # The membrane, drip rail, corbels and recessed strip are readable from under the canopy.
    front.box(0,height-.123,depth*.53,width-.24,.086,depth*.91,'#89999d')
    front.box(0,height-.13,depth,width+.02,.072,.102,METAL)
    for s in (-1,1):
        front.box(s*width*.33,height-.21,depth*.55,.14,.158,depth*.84,SILL)
        front.panel(s*width*.25,height-.122,depth+.061,width*.491,.038,'warm:#c4cbbe')


def postal_counter(front,bay):
    # Apt 12 south side. Keep the entire outdoor approach clear of projections.
    wide=bay*3
    front.panel(0,1.712,.032,wide,3.11,'#35605a')
    paired_doors(front.local(0,.171,.173),3.69,2.46)
    for side in (-1,1):
        for k in range(3):
            u=side*(2.494+k*1.066)
            front.panel(u,1.552,.142,.987,2.056,'window:#416a68')
            front.box(u-.529*side,1.48,.196,.067,2.26,.155,'#cad7cd')
            front.panel(u,1.26,.215,1.02,.09,'#6cb899')
    front.box(0,2.946,.424,wide+.25,.565,.73,WHITE)
    front.panel(0,2.942,.806,wide-.068,.467,'#4d9f83')
    front.box(0,3.249,.593,wide+.351,.093,1.199,WHITE)
    for k in range(3):
        front.panel(-wide*.41,2.851+k*.092,.827,.59-k*.09,.051,WHITE)


def safety_rails(front,span,y,z,sections):
    # Slim upright posts, consistently spaced along a walkable upper gallery.
    for k in range(1,sections):
        front.box(span*(k/sections-.5),y,z,.067,1.13,.069,METAL)
    front.box(0,y+.524,z,span,.057,.094,STEEL)
    front.box(0,y-.511,z,span,.083,.061,SHADOW)
