export const stoneGray = 0x99968b, trim = 0xded7bf, wood = 0x743e26, vermilion = 0xb23f24
const gold = 0xe0aa56, timber = 0x4d3026, plaster = 0xfff6da, ridge = 0x626566
const tiles = [0x313c43,0x3f474a,0x374448], sides = [-1,1]

export function architecture(m) {
  const { box, face, tri, rod, local, stone, layer } = m
  function lantern(x,y,z) {
    const stem = (lo,hi,r,t,c) => rod([x,y+lo,z],[x,y+hi,z],r,c,t,8)
    stem(-.88,0,.05,.05,gold)
    stem(-.69,-.2,.19,.19,timber)
    stem(-.62,-.45,.18,.35,0xd53015)
    stem(-.45,-.28,.35,.18,0xf64c1c)
    stem(-.48,-.42,.36,.36,0xffba43)
    stem(-1.13,-.83,.075,.045,0xf84319)
  }
  // A tiled hip roof has a raised outer arris, sagging tile planes and four
  // distinct ridges. Each course follows the curve, including the eave caps.
  function roof(y,w,d,h,hip = .55,finish=tiles) {
    const half = Math.max(.08,w/2-d/2*hip)
    const lift = hip<.1 ? .08 : Math.min(1.25,h*.37)
    for (let side=0;side<4;side++) {
      const front = side%2 === 0
      const n = Math.ceil((front?w:d)/.53)
      function point(u,t) {
        const width = (w/2*(1-t)+half*t)
        const depth = d/2*(1-t)
        const x = front ? u*width : width, z = front ? depth : -u*depth
        const sign = side<2 ? 1 : -1
        const up = lift*u**6*(1-t)**2
        return [sign*x, y+h*(.29*t+.71*t*t)+up,sign*z]
      }
      const base = ([x,,z]) => [x,y-.18,z]
      for (let i=0;i<n;i++) {
        const u = 2*i/n-1, v = 2*(i+1)/n-1
        const a = point(u,0), b = point(v,0)
        face(base(a),base(b),b,a,wood)
        tri(base(b),base(a),[0,y-.18,0],timber)
        for (let j=0;j<5;j++) {
          const p = point(u,j/5), q = point(v,j/5), r = point(v,(j+1)/5), s = point(u,(j+1)/5)
          if (!front && j===4) tri(p,q,[half*Math.sign(p[0]),y+h,0],finish[i%3])
          else face(p,q,r,s,finish[i%3])
        }
      }
      // A single ridge occupies the seam between adjoining faces.
      for (let j=0;j<5;j++) rod(point(1,j/5),point(1,(j+1)/5),.14,ridge,.14,5)
      const [x,Y,z] = point(1,0)
      rod([x,Y,z],[x*1.025,Y+.38,z*1.025],.19,ridge,.045)
    }
    box(0,y+h-.05,0,2*half+.65,.27,.33,ridge)
    for (const s of sides) rod([s*half,y+h,0],[s*(half+.42),y+h+.63,0],.22,ridge,.085)
  }
  function stairs(x,y,z,w,h,n) {
    for (let i=0;i<n;i++) box(x,y,z+.32*(i+.5),w,h*(1-i/n),.322,stoneGray,trim)
  }
  function hall(x,z,{ y=.85,w=16,d=8,h=4.4,bays=3,angle=0,open=false,
    color=wood,wall=plaster,double=false,raised=.55,lights=true,house=false,steps=true,style='' }={}) {
    layer(open?'轩廊':'厅堂',()=>local(x,y,z,angle,()=>{
      box(0,-.07,0,w+1,raised+.07,d+1,stoneGray,trim)
      if(steps) stairs(0,0,d/2+.5,w*.32,raised,Math.ceil(raised/.18))
      const e = raised+h, step = w/bays
      const yu=style==='dayu', cao=style==='caoe', xi=style==='xishi'
      const glazed=yu?[0x31594d,0x2a5048,0x356354]:tiles
      const panel=yu?0x8f2b1e:xi?0x49291f:0x683621
      const frameTone=yu?0x2f554c:cao?0x83502f:0x5d3625
      if (!open) {
        box(0,raised,0,w-.18,h,d-2.2,wall)
        box(0,raised,0,w-.13,.44,d-2.1,0x75766b)
      }
      for (const side of sides) {
        const z = side*d/2
        box(0,e-.46,z,w+.55,.44,.36,timber)
        box(0,e-.42,z,w+.64,.078,.39,gold)
        for (let i=0;i<=bays;i++) {
          const x = i*step-w/2
          box(x,raised,z,.54,.36,.54,stoneGray)
          rod([x,raised+.35,z],[x,e,z],.19,color,.17)
          box(x,e-.72,z,.76,.2,.48,color)
          box(x,e-.53,z,1.26,.2,.53,wood)
          box(x,e-.35,z,.33,.19,1.74,timber)
          if (lights && (!i || i===bays)) lantern(x,e-.2,z+.82*side)
          if (i===bays) continue
          if (open) {
            if (i!==Math.floor(bays/2)) box(x+step/2,raised+.51,z,step,.16,.4,timber)
            continue
          }
          const center = x+step/2, front = (d/2-1.1)*side
          const door = i===Math.floor(bays/2)
          const sill = raised + (door ? 0 : 1)
          const top = e-.7, frame = step*(door?.86:.69)
          box(center,sill,front,frame,top-sill,.13,timber)
          box(center,raised+1.3,front,frame-.26,h-2.21,.15,door ? panel : xi?0xd7bc8f:0x253839)
          for (let j=1;j<7;j++) box(center+(j/7-.5)*frame,sill,front,.067,top-sill,.21,wood)
          for (const level of [1.2,1.5,h-1.12]) box(center,raised+level,front,frame,.075,.22,color)
          if(door) {
            box(center,raised,front,frame+.37,.17,.47,0x635347,0xbca276)
            for(const s of sides)box(center+s*frame/2,raised,front,.17,h-.62,.29,frameTone)
            if(style)for(let j=-2;j<=2;j++){
              const u=center+j*frame*.17
              box(u,raised+.24,front,frame*.142,.82,.28,panel)
              box(u,raised+.31,front+.149*side,frame*.109,.66,.041,wood)
            }
            if(yu)for(let k=0;k<7;k++)for(let j=0;j<9;j++)
              stone(center+(j-4)*.445,raised+1.79+k*.527,front+.138*side,.068,.068,.05,gold)
          }else if (h>3.02) {
            // Each sash has a carved transom. The sill is deep enough to
            // throw its own shadow when seen at eye level from the lane.
            box(center,sill-.148,front,frame+.26,.154,.39,timber)
            const repeat=style?9:5, z=front+.129*side
            for(let k=0;k<repeat;k++) {
              const u=center+frame*((k+.5)/repeat-.5),width=frame/repeat
              const y=raised+(house?2.37:h-1.51)
              for(const s of sides)
                rod([u-width*.47,y+.17*s,z],[u+width*.47,y-.17*s,z],.029,style?gold:wood,.029,4)
            }
            if(style)for(let j=0;j<5;j++) {
              box(center,raised+1.65+(h-3.51)*j/5,z,frame,.055,.076,frameTone)
            }
            if(cao||xi) {
              // Round carved wood panel, with spokes or petals in relief.
              const y=raised+(h+.12)/2, r=frame*.287
              rod([center,y,z],[center,y,z+side*.067],r+.096,timber,r+.096,xi?24:4)
              rod([center,y,z],[center,y,z+side*.081],r,xi?0xb08051:0x994f29,r,xi?24:4)
              for(let j=0;j<12;j++) {
                const a=Math.PI*j/6,x=center+r*.66*Math.sin(a),v=y+r*.66*Math.cos(a)
                rod([center,y,z+.1*side],[x,v,z+.1*side],.027,xi?timber:gold,.069,5)
                stone(x,v,z+.11*side,.076,.073,.056,xi?timber:gold)
              }
              stone(center,y,z+.11*side,r*.23,r*.23,.1,gold)
            }
          }
          if (house && h>5.5) {
            box(center,raised+2.81,front,step,.63,.29,plaster)
            box(center,raised+3.13,front,step,.21,.61,timber)
            box(center,raised+3.5,front,frame,.13,.21,color)
          }
          if (door) for (const s of sides) stone(center+.21*s,raised+1.11,front+.15*side,.091,.084,.08,gold)
        }
        box(side*w/2,e-.41,0,.31,.37,d+.41,wood)
        if (!open) box(side*w/2,raised,0,.26,h,.25,timber)
      }
      if (house) {
        const rise = d*.26
        roof(e,w+.66,d+1.34,rise,.047)
        for(const s of sides) for(let i=-2;i<=2;i++) {
          const h = rise*(1-Math.abs(i)*.42)+.42, x=s*(w/2+.23)
          box(x,e-.33,i*d/5,.32,h+.33,d/5,plaster)
          box(x,e+h,i*d/5,.47,.19,d/5+.18,tiles[0])
        }
        return
      }
      const eave = e + (double?3.31:0)
      if (double) {
        roof(e,w+4.15,d+4.15,2.58,.55,glazed)
        box(0,e,0,w-2,3.31,d-2,timber)
        for (const s of sides) {
          box(0,e+1.6,(d/2-.99)*s,w-1.95,.24,.21,gold)
          for (let i=0;i<2*bays;i++) box((i/(2*bays-1)-.5)*(w-2.3),e,(d/2-.96)*s,.28,3.12,.26,color)
        }
      }
      roof(eave,w+(double?.65:2.65),d+(double?.65:2.65),d*.33+.43,.55,glazed)
    }))
  }
  function tablet(x,z,y,height,width,lines=3) {
    local(x,y,z,0,()=>{
      box(0,0,0,width+.8,.2,1.37,stoneGray)
      box(0,.2,0,width+.35,.2,1.1,trim)
      box(0,.4,0,width,height-.4,.55,0x666964)
      for (const s of sides) {
        box(0,.63,.28*s,width*.83,height-.92,.015,0x343e3e)
        for (let i=0;i<lines;i++) {
          const x = ((i+.5)/lines-.5)*width*.76
          for(let j=0;j<7;j++) box(x,.84+j*(height-1.23)/7,.291*s,.031,(height-1.23)*.11,.02,trim)
        }
      }
    })
  }
  // Octagonal double roofs and triangular stone pavilions use separate radial
  // geometry. Leave the oculus open on the well pavilion.
  function pavilion(x,z,{y=.85,r=4,h=4,n=6,double=false,hole=false,color=wood}={}) {
    layer('攒尖亭',()=>local(x,y,z,0,()=>{
      const angle = i => (i+.5)*2*Math.PI/n
      const point = (i,r,h) => [Math.sin(angle(i))*r,h,Math.cos(angle(i))*r]
      function deck(h,r,t,c) {
        const base = Array.from({length:n},(_,i)=>point(i,r,h))
        const top = base.map(([u,v,w])=>[u,v+t,w])
        for(let i=0;i<n;i++){
          const j=(i+1)%n
          face(base[i],base[j],top[j],top[i],c)
          tri(top[i],top[j],[0,h+t,0],c)
          tri(base[j],base[i],[0,h,0],c)
        }
      }
      deck(-.06,r+.45,.48,trim)
      function tier(level,R,H,stop) {
        const tip = stop || .06
        for(let i=0;i<n;i++) {
          function pointOnRoof(u,t) {
            const rad = R+(tip-R)*t
            const v = level+H*(.37*t+.63*t*t) + .77*(2*u-1)**6*(1-t)**2
            const a = point(i,rad,v), b = point(i+1,rad,v)
            return a.map((p,k)=>p+(b[k]-p)*u)
          }
          for(let j=0;j<8;j++) for(let k=0;k<5;k++){
            const a = pointOnRoof(j/8,k/5), b = pointOnRoof((j+1)/8,k/5)
            const c = pointOnRoof((j+1)/8,(k+1)/5), d = pointOnRoof(j/8,(k+1)/5)
            const lower = ([x,y,z]) => [x,y-.19,z]
            face(a,b,c,d,tiles[j%3])
            face(lower(d),lower(c),lower(b),lower(a),wood)
            if (!k) face(lower(a),lower(b),b,a,timber)
            if (k===4) face(d,c,lower(c),lower(d),ridge)
            if (!j) rod(a,d,.124,ridge,.13,5)
          }
          rod(point(i,R,level+.75),point(i,R+.22,level+1.18),.17,ridge,.044)
        }
      }
      for (let i=0;i<n;i++) {
        rod(point(i,r,.42),point(i,r,h),.19,color,.17,8)
        rod(point(i,r,h-.34),point(i+1,r,h-.34),.22,wood,.22,6)
        rod(point(i,r,h-.57),point(i+1,r,h-.57),.072,gold)
        rod(point(i,r,.42),point(i,r,.78),.31,stoneGray,.31)
        rod(point(i,r-.5,h-.26),point(i,r+.75,h-.26),.18,wood,.17)
        if(i!==n-1) rod(point(i,r,1.12),point(i+1,r,1.12),.115,wood)
      }
      if (double) {
        tier(h,r+1.36,2,r*.77)
        deck(h+1.86,r*.78,1.14,timber)
      }
      const height = h+(double?3:0)
      tier(height,r+(double?-.13:1.28),2.13,hole?1.14:0)
      if(!hole) rod([0,height+2,0],[0,height+2.93,0],.25,gold,.081,8)
    }))
  }
  function wall(x,z,w,angle=0,y=.85,h=2.65) {
    local(x,y,z,angle,()=>{
      box(0,0,0,w,h,.44,plaster)
      box(0,0,0,w,.38,.49,stoneGray)
      box(0,h,0,w+.16,.19,.85,tiles[0])
      box(0,h+.19,0,w+.16,.14,.48,ridge)
    })
  }
  return { stairs,roof,hall,tablet,pavilion,wall,lantern }
}
