"""An interchangeable visitor pass fitted to each shirt. Chest-space units in metres."""
import numpy as np
from rig import X,Y,Z
from accessories import Trim


def front(garment):
    # Intersect the actual garment triangles along the viewing axis in the rest pose.
    a,b,c=garment.xyz[garment.triangles[:,:,0]].transpose(1,0,2)
    b=b-a
    c=c-a
    den=b[:,0]*c[:,1]-c[:,0]*b[:,1]
    valid=abs(den)>1.e-9
    den=np.where(valid,den,1.)
    def at(x,y):
        u,v=x-a[:,0],y-a[:,1]
        p=(u*c[:,1]-v*c[:,0])/den
        q=(v*b[:,0]-u*b[:,1])/den
        hit=valid&(p>=0)&(q>=0)&(p+q<=1.)
        return np.max((a[:,2]+p*b[:,2]+q*c[:,2])[hit],initial=-1.)
    return at


def make_pass(kit,rig,garments):
    blue=kit.material('Woven marine strap',color=(.009,.096,.298),rough=.84,double=True)
    cream=kit.material('Ivory card',color=(.95,.896,.789),rough=.46,double=True)
    brass=kit.material('Brushed pin',color=(.83,.58,.23),rough=.32,metal=.46,double=True)
    k=rig.person.height/1.76
    y0=rig.joints['upperarm01.L'][1]+.043*k
    for outfit,surface in garments.items():
        strap,card,clip=[Trim(rig) for _ in range(3)]
        envelope=front(surface)
        center=y0-.239*k
        depth=max(envelope(x*k,center+y*k) for x in (-.031,.0,.031)
                  for y in (-.028,-.006,.025,.049))+.012
        for side in (-1,1):
            line=[]
            for t in np.linspace(0.,1.,17):
                x=side*k*(.094-.087*t)
                y=y0-.188*k*t
                z=max(envelope(x,y),envelope(x-side*.006,y),envelope(x+side*.006,y))+.006
                z=max(z,.037+.062*t)
                if t>.82:z=max(z,depth-.017*(1.-t))
                line.append(np.array([x,y,z]))
            # Take the strap over the actual shoulder ridge and meet behind the collar.
            gx,gy,gz=surface.xyz.T
            peak=surface.xyz[np.argmax(gy*(np.abs(gx-side*.094*k)<.014))]
            crown=peak[1]+.004
            line[:0]=[np.array([side*x*k,cy,cz]) for x,cy,cz in [
                (.0,crown-.024,peak[2]-.112*k),(.058,crown-.008,peak[2]-.088*k),
                (.088,crown-.001,peak[2]-.043*k),(.094,crown,peak[2])]]
            for i,cy in enumerate(np.linspace(crown-.004,y0,10,endpoint=False)):
                x=side*.094*k
                z=max(envelope(x,cy),envelope(x-side*.007,cy),envelope(x+side*.007,cy))
                line.insert(4+i,np.array([x,cy,max(peak[2]+.022,z+.008)]))
            for shift in (-.004,-.0014,.0014,.004):
                strap.tube([v+X*shift for v in line],.0021,Z,steps=6)
        def local(x,y,z):
            return np.array([x*k,center+y*k,depth+z*k])
        def plate(part,width,bottom,top,z):
            # Separate flat faces, with a turned bevel and a solid back.
            start=len(part.xyz)
            for lift,inset in [(-.003,.001),(-.002,0),(.0,0),(.0007,.001)]:
                for x,y in [(-1,bottom),(1,bottom),(1,top),(-1,top)]:
                    part.xyz.append(local(x*(width-inset),y+inset*(1 if y==bottom else -1),z+lift))
            part.bridge(4,4,start)
            for ids in [(0,2,1),(0,3,2),(12,13,14),(12,14,15)]:
                part.faces.append(tuple(start+i for i in ids))
        plate(strap,.037,-.052,.052,0.)
        plate(card,.034,-.049,.048,.002)
        plate(strap,.034,.03,.045,.004)
        for length,y in ((.028,-.012),(.019,-.022),(.022,-.031)):
            strap.tube([local(-length,y,.003),local(length,y,.003)],.0016,Y,steps=5)
        clip.disc(local(0,.058,.0),np.array([.009,.012,.006])*k,10)
        clip.disc(local(0,.012,.003),np.array([.009,.009,.001])*k,12)
        for part,mat,name in [(strap,blue,'PassBand'),(card,cream,'Pass'),(clip,brass,'Fastener')]:
            part.flush(kit,name+'_'+outfit,mat,'badge','spine01',outfit)
