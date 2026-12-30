import { clipped, touches, triangles } from './street-plan.js'
import { noise } from './landscape.js'

const {abs, max, min, hypot, atan2, PI} = Math
const lightWall=[0xf0e9d7,0xe3ded2,0xe9edeb,0xefe4d3,0xd6dacc]
const glass=[0x68838c,0x67858d,0x577179,0x547580]
const brick=[0x8c6953,0x847565,0xab8972,0x777c79]

export function drawBuildings(w,sites) {
  const {place,part,face,box,lit} = w
  let windows=0
  function pane(x,y,z,width,height,color) {
    face([[x,y,z],[x+width,y,z],[x+width,y+height,z],[x,y+height,z]],color)
  }
  function build({ring,h,kind,index,distance,cx,cz}) {
    const wall=lightWall[index%5], trim=brick[index%4], industrial=kind===2
    const stories=max(1,Math.round(h/(industrial?6:3.25))), floor=h/stories, top=h+.94
    const roof=industrial?0x7598a8:[0x76868b,0x8b8e89,0x7c8586,0x899299][index%4]
    const detail=distance<151&&windows<8200
    for(const [a,b,c] of triangles([ring])) {
      const pts=[a,c,b].map(i=>[ring[i][0],top,ring[i][1]])
      face(pts,roof)
    }
    if(detail&&kind>=0&&ring.length===4&&h>6&&
      hypot(ring[0][0]-ring[1][0],ring[0][1]-ring[1][1])>5&&
      hypot(ring[1][0]-ring[2][0],ring[1][1]-ring[2][1])>3.6){
      const [[a,b],[u,v]]=ring
      const yaw=atan2(b-v,u-a)
      place(cx,top,cz,yaw,()=>{
        box(0,0,0,3.9,1.18,2.67,wall)
        box(0,1.16,0,4.16,.16,2.81,0x707b80)
        for(let k=-1;k<=1;k++)box(k*1.06,1.32,0,.71,.11,1.79,0x536976)
      })
    }
    for(let i=0;i<ring.length;i++) {
      const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length]
      const len=hypot(x-u,z-v)
      if(len<.001)continue
      // This local +Z points out of the building. Avoid dressing the cut face
      // where a footprint continues beyond the 640 m neighbourhood.
      place(u,0,v,atan2(v-z,x-u),()=>{
        pane(0,.92,0,len,h+.02,wall)
        if(len<2.8||max(abs(x),abs(z),abs(u),abs(v))>318)return
        const bays=min(13,max(1,Math.floor(len/(industrial?6.4:3.7))))
        const span=len/bays
        pane(0,.956,.016,len,min(3.8,floor*.9),trim)
        pane(0,top-.36,.011,len,.32,roof)
        if(detail&&kind>=0)box(len/2,top-.1,0,len,.42,.21,0xc8cdc6)
        for(let level=0;level<stories;level++) {
          const y=.94+level*floor
          if(!detail||windows>10400) {
            if(windows>12500&&level>0) continue
            const light=noise(index+level,i)
            lit(light>.56?light*.61:0,()=>pane(.43,y+floor*.26,.031,len-.86,floor*.42,glass[index%4]))
            windows++
            continue
          }
          for(let j=0;j<bays;j++) {
            const door=!level&&j===Math.floor(bays/2)
            const width=span*(door?.76:.62), px=j*span+(span-width)/2
            const base=y+(door?.02:floor*.25), high=floor*(door?.77:.49)
            const light=noise(index+level,i*13+j)
            lit(door?.35:light>.47?light*.9:0,()=>pane(px,base,.04,width,high,glass[(level+j+index)%4]))
            pane(px+width*.5,base,.052,.071,high,0xe3e1d7)
            pane(px,base+high*.78,.053,width,.055,0xcdd9d6)
            if(!door&&level<3) pane(px-.057,base-.085,.06,width+.114,.093,0xd2cfc5)
            if(door) {
              box(px+width/2,base+high+.08,.36,width+.47,.16,.79,0x47575b)
              pane(px+.1,base+.05,.064,width-.2,.15,0x384449)
            }
            windows++
          }
        }
      })
    }
  }
  for(const [name,measured] of [['地图建筑轮廓',true],['街坊示意',false]]) {
    const items=sites.filter(site=>(site.kind<0)===measured)
    if(items.length)part(name,()=>items.forEach(build))
  }
}

export function drawStreets(w,plan) {
  const {part,face}=w
  const {streets,water,streams,plots}=plan
  function fill(rings,y,color) {
    const all=rings.flat()
    for(const [a,b,c] of triangles(rings))face([a,c,b].map(i=>[all[i][0],y,all[i][1]]),color)
  }
  function tile(pts,y,color) {
    const ring=clipped(pts)
    if(ring.length>=3)face(ring.map(([x,z])=>[x,y,z]),color)
  }
  function strip(s,start,end,y,width,offset,color) {
    const l=offset-width/2, r=offset+width/2
    tile([s.point(start,r),s.point(end,r),s.point(end,l),s.point(start,l)],y,color)
  }
  part('街坊地表',()=>{
    tile([[-320,320],[320,320],[320,-320],[-320,-320]],.94,0xb6cd9d)
  })
  if(plots.length&&!plan.homes)part('街坊用地',()=>{
    for(const [kind,ring] of plots)fill([ring],.947,
      {residential:0xdfdac7,commercial:0xe4dbc3,retail:0xeadabe,industrial:0xc0c7bf}[kind]||0xc6d1ac)
  })
  if(water.length||streams.length)part('水面',()=>{
    for(const lake of water)fill(lake,.953,0x61acb4)
    for(const s of streams)strip(s,-1,s.length+1,.954,2*s.half,0,0x5fa9b4)
  })
  part('路缘与人行道',()=>{
    for(const s of streets) {
      const {rank,length,half}=s
      const curb=rank<=4?3.45:2.28
      strip(s,-1,length+1,.962,(half+curb)*2,0,0xc7c4b5)
      strip(s,-.66,length+.66,.974,2*half+.45,0,0xefe9d7)
      if (s.active&&rank<6) {
        for(const sign of [-1,1]) {
          strip(s,0,length,.971,.29,sign*(half+curb-.57),0xe3b565)
          if(plan.homes)for(const k of [-1,0,1])
            strip(s,0,length,.978,.017,sign*(half+curb-.57+k*.074),0xb57d3d)
          for(let t=0;t<length;t+=2.4)
            strip(s,t,t+.04,.97,curb-.29,sign*(half+curb*.55),0x9f9c97)
        }
      }
    }
  })
  part('道路与步道',()=>{
    for(const s of streets) {
      const {rank,length,half,active}=s
      const pavement=rank===6?0xbdb4a3:rank===8?0x8c8982:active?0x69767d:0x7c8384
      strip(s,-.54,length+.54,active?1:.996,2*half,0,pavement)
    }
  })
  part('标线',()=>{
    for(const s of streets) {
      const {rank,length,half}=s
      if (rank<6) {
        for(const sign of [-1,1]) strip(s,0,length,1.016,.145,sign*(half-.35),0xfffcdf)
        if(s.active&&plan.homes)for(let t=9;t<length-1;t+=26)for(const k of [-1,1]){
          strip(s,t,t+.72,1.016,.225,k*(half-.14),0x374244)
          for(let j=0;j<8;j++)strip(s,t+.04+j*.085,t+.075+j*.085,1.024,.184,k*(half-.14),0x78817e)
        }
        if(rank<=3) {
          for(const k of [-1,1]) strip(s,0,length,1.022,.155,k*.14,0xffc655)
          for(let t=2;t<length-3;t+=8)for(const sign of [-1,1])
            strip(s,t,t+3.2,1.022,.148,sign*half*.5,0xf5f4ea)
        } else if(rank===4) {
          for(let t=1;t<length-2;t+=6.6) strip(s,t,t+3.1,1.022,.158,0,0xfce6a2)
        }
      } else if(rank===8) {
        for(const k of [-1,1])strip(s,0,length,1.025,.11,k*.72,0x443e36)
      }
    }
  })
  // Stripe ends just before mapped junctions, not at arbitrary intervals.
  part('过街线',()=>{
    const crossings=[]
    for(const s of streets) {
      if(!s.active||s.rank<2||s.rank>5) continue
      for(const other of streets) {
        if(other.active||other.rank<2||other.rank>5)continue
        const cross=s.u*other.v-s.v*other.u
        if(abs(cross)<.72)continue
        const a=other.ax-s.ax,b=other.az-s.az
        const t=(a*other.v-b*other.u)/cross,q=(a*s.v-b*s.u)/cross
        if(q< -1||q>other.length+1||t< -1||t>s.length+1||plan.wet(...s.point(t)))continue
        for(const dir of [-1,1]){
          const at=t+dir*(other.half/abs(cross)+3.6)
          const [x,z]=s.point(at)
          if(at<2.8||at>s.length-2.8||crossings.some(([u,v])=>hypot(u-x,v-z)<5))continue
          crossings.push([x,z])
          strip(s,at-1.67,at+1.67,1.029,2*s.half-.86,0,0x69767d)
          for(let k=-s.half+.68;k<s.half-.42;k+=.85)strip(s,at-1.46,at+1.46,1.038,.45,k,0xf7f4e8)
          strip(s,at+dir*2.32-.14,at+dir*2.32+.14,1.038,s.half-.56,-dir*s.half*.5,0xf7f4e8)
        }
      }
    }
  })
}

// 只在道路实际跨水或紧邻岸线处设栏杆，路口和漫游入口保留通行净空。
export function drawBalustrades(w,plan,stops){
  if(!plan.water.length&&!plan.streams.length)return
  const {place,part,box}=w
  part('临水石栏与桥沿',()=>{
    let count=0
    for(const s of plan.streets){
      if(s.rank>=7)continue
      const edge=s.half+(s.rank<=4?3.23:2.1)
      const steps=Math.ceil(s.length/2.42),run=s.length/steps
      for(const k of [-1,1])for(let i=0;i<steps;i++){
        if(count>=420)return
        const t=(i+.5)*run
        const [x,z]=s.point(t,k*edge)
        if(max(abs(x),abs(z))>318)continue
        if(!plan.wet(x,z)&&!plan.wet(...s.point(t,k*(edge+1.6))))continue
        if(stops.some(([,u,,v])=>hypot(u-x,v-z)<3.3))continue
        if(plan.streets.some(p=>p!==s&&p.distance(x,z)<p.half+1.37))continue
        if(plan.sites.some(({ring})=>touches(ring,x,z,1.46)))continue
        place(x,.962,z,atan2(-s.v,s.u),()=>{
          box(0,0,0,run,.19,.34,0x97998d)
          box(-run/2,0,0,.19,1.12,.23,0xb7b7aa)
          box(-run/2,1.11,0,.234,.079,.26,0xd9d7c9)
          for(const y of [.38,.92])box(0,y,0,run,.091,.107,0x455659)
          box(0,.18,0,.07,.77,.092,0x596368)
        })
        count++
      }
    }
  })
}

// Keep all street fixtures out of the road, the mapped water and doorways.
export function verge(w,plan,stops,title) {
  const {part,box,turn,beam,place,pick,random,inscribe}=w
  const {sites,streets,wet}=plan
  const occupied=[]
  if(plan.homes){
    plan.avenue=[]
    plan.lamps=[]
  }
  const blocked=(x,z,r)=>{
    if(abs(x)>315||abs(z)>315||wet(x,z))return true
    if(plan.keepClear?.(x,z,r))return true
    if(stops.some(([,sx,,sz,tx,,tz])=>{
      const dot=((tx-sx)*(x-sx)+(tz-sz)*(z-sz))/3136
      const k=min(.38,max(0,dot))
      return hypot(x-sx,z-sz)<4.6||hypot(x-sx-k*(tx-sx),z-sz-k*(tz-sz))<1.16
    }))return true
    if(sites.some(({parcel,ring})=>touches(parcel||ring,x,z,r+.45)))return true
    if(streets.some(s=>s.distance(x,z)<s.half+r))return true
    if(occupied.some(([u,v])=>hypot(x-u,z-v)<4.2))return true
    occupied.push([x,z])
    return false
  }
  function lamp(sign) {
    turn(0,.944,0,[[0,.2],[.5,.17],[.67,.092],[5.7,.074]],6,0x39484b)
    beam([0,6.55,0],[0,7.03,-sign*1.45],.09,.11,0x39484b)
    box(0,6.93,-sign*1.41,.35,.16,.96,0x435355)
    w.lit(1,()=>box(0,6.9,-sign*1.41,.28,.04,.88,0xffefc5))
  }
  function tree(full, pit = true, position) {
    const h=4.95+random()*2.18
    turn(0,.941,0,[[0,.21],[h*.64,.132]],6,0x76604a)
    const leafy=pick([0x829f53,0x527e52,0x718e48,0x60914b])
    if(plan.avenue&&position){
      const [x,z]=position
      plan.avenue.push([x,.94,z,h*1.15,.71+random()*.26,leafy])
      if(full){
        turn(0,.974,0,[[0,.215],[1.08,.187]],7,0xe5dfce)
        box(0,.96,0,1.2,.064,1.2,0x656e52)
        for(const side of [-1,1]){
          beam([0,h*.43+.8,0],[side*1.05,h*.84,.32*side],.128,.14,0x715748)
          box(0,.97,.61*side,1.33,.094,.092,0xb0ada0)
          box(.61*side,.97,0,.092,.094,1.18,0xb0ada0)
        }
      }
      return
    }
    turn(0,h*.66,0,[[0,.86],[1.21,1.78],[h*.43,1.32],[h*.54,.52]],7,leafy)
    if(!full)return
    if(pit)box(0,.96,0,1.18,.056,1.18,0x676e58)
    for(const s of [-1,1]) {
      beam([0,h*.47,0],[s*1.25,h*.78,.5],.11,.138,0x705034)
      turn(s*1.2,h*.67,.5,[[0,.37],[.8,1.16],[1.82,.56]],6,pick([0x4b8050,0x86a952,0x68914c]))
    }
  }
  part('街牌与路灯',()=>{
    let signs=0,lamps=0
    const signLocations=[]
    const signed=streets.filter(s=>s.active)
    if(plan.homes)signed.sort((a,b)=>a.distance(0,0)-b.distance(0,0))
    for(const s of signed) {
      if(signs>=3||s.length<15)continue
      const t=min(s.length-3,max(3,-s.ax*s.u-s.az*s.v+(plan.homes?21:13)))
      if (plan.signedJunction && Math.abs(s.point(t)[0])<24) continue
      for(const k of [-1,1]) {
        const [x,z]=s.point(t,k*(s.half+1.21))
        if(plan.homes&&signLocations.some(([u,v])=>hypot(x-u,z-v)<68))continue
        if(blocked(x,z,.3))continue
        place(x,.94,z,atan2(-s.v,s.u)+k*PI*.45,()=>{
          const width=min(5,max(2.42,title.length*.54))
          box(0,0,0,.105,3.2,.105,0x596971)
          box(0,2.57,0,width,.82,.13,0xf7f3db)
          for(const heading of [0,PI])place(0,0,0,heading,()=>{
            box(0,2.61,.073,width-.09,.74,.034,0x196387)
            inscribe(title,0,2.98,.098,width-.29,.55)
          })
        })
        signLocations.push([x,z])
        signs++
        break
      }
    }
    for(const s of streets) {
      if(s.rank>=7||lamps>=81)continue
      for(let t=12;t<s.length;t+=s.active?34:58) {
        const k=lamps%2?1:-1
        const [x,z]=s.point(t,k*(s.half+1))
        if(blocked(x,z,.42))continue
        place(x,0,z,atan2(-s.v,s.u),()=>lamp(k))
        plan.lamps?.push(s.point(t,k*(s.half-.41)))
        lamps++
      }
    }
  })
  part('行道树',()=>{
    for(const s of streets) {
      if(s.rank===8||occupied.length>320)continue
      for(const k of [-1,1]) for(let t=5;t<s.length;t+=s.active?11:21) {
        const [x,z]=s.point(t,k*(s.half+1.02))
        if(blocked(x,z,.61))continue
        place(x,0,z,atan2(-s.v,s.u),()=>tree(s.active||hypot(x,z)<103,true,[x,z]))
      }
    }
  })
  // Outside the kerb, favour small irregular groups over another avenue.
  // Park furniture is constrained to solid, free verge next to a road.
  function clear(x,z,r) {
    if(abs(x)>317-r||abs(z)>317-r||wet(x,z))return false
    if(plan.keepClear?.(x,z,r))return false
    if(streets.some(s=>s.distance(x,z)<s.half+r))return false
    if(stops.some(([,u,,v])=>hypot(x-u,z-v)<r+3))return false
    if(occupied.some(([u,v])=>hypot(x-u,z-v)<r+1.25))return false
    return !sites.some(({parcel,ring})=>touches(parcel||ring,x,z,r+.84))
  }
  function seat() {
    box(0,.942,0,2.68,.032,1.47,0xb1ab9d)
    for (const side of [-1,1]) {
      box(side*.76,.973,0,.085,.431,.53,0x424747)
      box(side*.76,1.32,.245,.085,.61,.074,0x424747)
    }
    for (let i=0;i<4;i++)box(0,1.39,i*.14-.2,2.12,.063,.121,0xa06641)
    for (let i=0;i<3;i++)box(0,1.52+i*.146,.185,2.12,.124,.065,0xbb7e4c)
  }
  part('路边绿植与座椅',()=>{
    let groups=0,seats=0
    for (const s of streets) {
      if(!s.active||s.rank>7) continue
      for (const side of [-1,1]) {
        const yaw=atan2(-s.v,s.u)+(side<0?PI:0)
        for(let t=5;t<s.length-2&&groups<59;t+=15+random()*7) {
          const [x,z]=s.point(t,side*(s.half+5.28))
          if(!clear(x,z,2.14)) continue
          occupied.push([x,z])
          if(s.rank>1&&seats<11&&groups%4===0) {
            place(x,0,z,yaw,seat);seats++
          } else {
            place(x,0,z,yaw,()=>{
              box(0,.94,0,4.1,.21,1.76,0xa09e87)
              box(0,1.142,0,3.92,.064,1.59,0x697859)
              for(let i=-2;i<=2;i++)turn(i*.71,1.19,0,
                [[0,.46],[.4,.55],[.63+random()*.35,.286]],6,
                pick([0x62934e,0x578351,0x97ae58,0xab6055]))
            })
          }
          groups++
        }
      }
    }
    let trees=0
    for (let i=0;i<420&&trees<139;i++) {
      const x=random()*584-292,z=random()*584-292
      if(!clear(x,z,4))continue
      for(let j=0;j<4&&trees<139;j++) {
        const u=x+random()*19-9,v=z+random()*19-9
        if(!clear(u,v,2.47))continue
        occupied.push([u,v])
        place(u,0,v,random()*PI,()=>tree(false,false,[u,v]))
        trees++
      }
    }
  })
  return occupied
}
