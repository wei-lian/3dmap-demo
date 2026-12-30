import * as T from 'three'
import { project } from './places.js'
import { townWorkshop } from './models/town-mesh.js'
import { streetHorizon } from './street-horizon.js'

// Open water on each model edge. Coordinates are east (+x) and south (+z)
// in the site's local frame. Cover the stand but leave its whole interior free.
function mouths(id) {
  const x=(a,b)=>[[0,-1,a,b],[0,1,a,b]], z=(a,b)=>[[1,-1,a,b],[1,1,a,b]]
  return ({
    luxun:x(56,67), bazi:[...z(-4,4),[0,-1,4.15,7.95],[0,1,6.1,9.4]],
    anchang:x(-8.6,8.6),keqiao:[...x(-7,7),...z(-4.35,4.35)],
    xixiao:[...z(-6.4,6.4),[0,1,6.5,21.6]], shusheng:x(-.5,10.5),
    yueju:x(-5,9), caoe:[...z(51,102),[0,1,-90,90]],
    donghu:[[0,-1,-31,34],[0,1,-31,24]],
    qian:[...x(-29,111),[1,1,-170,170]],keyan:[...x(16,110),[1,1,-170,170]],
    xishi:[...x(14,80),[1,1,-170,170]]
  })[id] || []
}

// Footprints in buildings.json are separate from blocks.bin's estimates.
// Both use metres projected east and south, with the city centre as origin.
export function surroundings(place,model,extent,data,buildings,blocks,extension) {
  const {id}=place, street=id==='street'
  if(street&&model.userData.landscape)return streetHorizon(model.userData.landscape.plan,data,buildings,blocks)
  const w=extent[0]/2,d=extent[1]/2
  const [cx,cz]=(place.center || project(place)).map(v=>v*1000)
  const angle=model.rotation.y+(place.yaw||0), c=Math.cos(angle),s=Math.sin(angle)
  const local=(x,z)=>[(x-cx)*c-(z-cz)*s,(x-cx)*s+(z-cz)*c]
  const outside=(x,z)=>Math.max(Math.abs(x)-w,Math.abs(z)-d)
  const base=['luxun','bazi'].includes(id)?1.15:street||['keqiao','anchang','xixiao'].includes(id)?1:.85
  const city=['luxun','bazi','keqiao','anchang','xixiao','shusheng','shenyuan','street'].includes(id)
  const {root,part,box,face,turn:ridge,place:at,random,pick}=townWorkshop('街巷与远山',Math.round(cx+cz))
  root.rotation.y=model.rotation.y
  const water=mouths(id)
  const rim=street?0:68
  const ground=city?0xcac6af:0x9dab70
  const channels=(x,z)=>water.some(([axis,side,min,max])=>{
    const [u,v,l]=axis?[z,x,d]:[x,z,w]
    return u*side>l && v>min && v<max
  })
  const used=new Uint8Array(512*512)
  // A five metre occupancy map keeps background cottages and trees clear
  // of real roads, canals and building footprints.
  function occupy(x,z,r,mark=false) {
    const x0=Math.floor((x-r)/5)+256,z0=Math.floor((z-r)/5)+256
    const x1=Math.floor((x+r)/5)+256,z1=Math.floor((z+r)/5)+256
    if(x0<0||z0<0||x1>511||z1>511)return true
    for(let i=z0;i<=z1;i++)for(let j=x0;j<=x1;j++){
      if(mark)used[i*512+j]=1
      else if(used[i*512+j])return true
    }
    return false
  }
  part('街区地面与河道延伸',()=>{
    const rw=w+rim,rd=d+rim
    const tile=(x0,x1,z0,z1,h,color)=>{
      if(x0>=x1||z0>=z1)return
      box((x0+x1)/2,-.56,(z0+z1)/2,x1-x0,h+.56,z1-z0,color)
    }
    tile(-1800,-rw,-1800,1800,base,ground)
    tile(rw,1800,-1800,1800,base,ground)
    tile(-rw,rw,-1800,-rd,base,ground)
    tile(-rw,rw,rd,1800,base,ground)
    if(!rim)return
    const edges=(axis,r)=>{
      const values=[-r-rim,-r,r,r+rim]
      for(const [a,,lo,hi] of water)if(a!==axis)for(const v of [lo,hi])if(Math.abs(v)<r+rim)values.push(v)
      return [...new Set(values)].sort((a,b)=>a-b)
    }
    const xs=edges(0,w),zs=edges(1,d)
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const a=xs[i-1],b=xs[i],p=zs[j-1],q=zs[j],x=(a+b)/2,z=(p+q)/2
      if(outside(x,z)<0)continue
      const wet=channels(x,z)
      tile(a,b,p,q,wet?0:base,wet?0x519995:ground)
      if(wet)for(let u=a;u<=b+3;u+=4)for(let v=p;v<=q+3;v+=4)occupy(u,v,2,true)
    }
  })

  // Interval of a segment inside a rectangle, including parallel strands.
  function clip(x,z,dx,dz,hw,hd) {
    let lo=0,hi=1
    for(const [p,q,h] of [[x,dx,hw],[z,dz,hd]]) {
      if(!q){if(Math.abs(p)>h)return null;continue}
      const a=(-h-p)/q,b=(h-p)/q
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
    }
    return lo<hi?[lo,hi]:null
  }
  const widths=[16,13,12,9,7,5,2.2,3.4,5]
  function routes(rows,river){
    for(const [kind,line] of rows) {
      const wide=river?(kind?12:5):widths[kind]
      for(let i=2;i<line.length;i+=2) {
        const xa=line[i-2],za=line[i-1],xb=line[i],zb=line[i+1]
        if(Math.min(xa,xb)>cx+1500||Math.max(xa,xb)<cx-1500||Math.min(za,zb)>cz+1500||Math.max(za,zb)<cz-1500)continue
        const [x,z]=local(xa,za),[u,v]=local(xb,zb)
        const dx=u-x,dz=v-z
        const section=clip(x,z,dx,dz,1100,1100)
        if(!section)continue
        const cut=clip(x,z,dx,dz,w+wide*.5,d+wide*.5)
        const [l,r]=section
        let ranges=cut?[[l,Math.min(cut[0],r)],[Math.max(cut[1],l),r]]:[section]
        // 河岸近景延长时，原投影水道和沿河小路不能平铺在模型水面上方。
        if(extension){
          const {x:cx,z:cz,w,h}=extension.channel
          const overlap=clip(x-cx,z-cz,dx,dz,(w+wide)/2,(h+wide)/2)
          if(overlap)ranges=ranges.flatMap(([a,b])=>[[a,Math.min(overlap[0],b)],[Math.max(overlap[1],a),b]])
        }
        for(const [a,b] of ranges) {
          if(a>=b)continue
          const len=Math.hypot(dx,dz)*(b-a)
          const px=x+dx*(a+b)/2,pz=z+dz*(a+b)/2
          const count=Math.ceil(len/4)
          for(let j=0;j<=count;j++) {
            const f=a+(b-a)*j/count
            occupy(x+dx*f,z+dz*f,wide/2,true)
          }
          if(len<.02)continue
          at(px,base,pz,Math.atan2(-dz,dx),()=>{
            const surface=(width,y,color)=>{
              const h=width/2,t=len/2
              face([[-t,y,h],[t,y,h],[t,y,-h],[-t,y,-h]],color)
            }
            if(river)surface(wide,.034,0x509994)
            else{
              surface(wide,.059,kind===6?0xafa794:0x787c79)
              if(kind<5)surface(.19,.085,0xe6d0a3)
            }
          })
        }
      }
    }
  }
  part('市域道路和河网',()=>{routes(data.streams,true);routes(data.roads,false)})

  part('地图轮廓周边建筑',()=>{
    for(const [height,xy] of buildings) {
      if(Math.abs(xy[0]-cx)>1050||Math.abs(xy[1]-cz)>1050)continue
      const ring=[],bbox=new T.Box2()
      for(let i=0;i<xy.length-2;i+=2){
        const p=new T.Vector2(...local(xy[i],xy[i+1]))
        bbox.expandByPoint(p)
        ring.push(p)
      }
      const mid=bbox.getCenter(new T.Vector2()),size=bbox.getSize(new T.Vector2())
      const r=Math.max(size.x,size.y)*.5
      if(ring.length<3||outside(mid.x,mid.y)<r+2||occupy(mid.x,mid.y,r*.42))continue
      if(T.ShapeUtils.isClockWise(ring))ring.reverse()
      const h=height||8
      const upper=ring.map(p=>[p.x,base+h,p.y])
      const lower=ring.map(p=>[p.x,base-.1,p.y])
      for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length
        face([lower[i],upper[i],upper[j],lower[j]],0xe6e3d8)
      }
      for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring,[]))face([upper[a],upper[c],upper[b]],0x636965)
      occupy(mid.x,mid.y,r,true)
    }
  })

  const rows={town:[],tree:[],tower:[]}
  extension?.draw(root,occupy)
  function house(x,z,width,depth,h,yaw) {
    const r=Math.hypot(width,depth)/2
    if(outside(x,z)<r+1 || occupy(x,z,r*.62))return
    occupy(x,z,r*.62,true)
    rows[h>15?'tower':'town'].push([x,z,width,depth,h,yaw])
  }
  const binary=new DataView(blocks)
  for(let i=0;i<binary.byteLength;i+=16) {
    const x=binary.getInt32(i,true),z=binary.getInt32(i+4,true)
    if(Math.abs(x-cx)>1060||Math.abs(z-cz)>1060)continue
    house(...local(x,z),binary.getUint8(i+8),binary.getUint8(i+9),binary.getUint8(i+10),-binary.getInt16(i+12,true)/10000-angle)
  }
  for(let x=-460;x<460;x+=21)for(let z=-460;z<460;z+=19) {
    if(random()>(city?.69:.14))continue
    house(x+random()*4,z+random()*4,10+random()*6,8+random()*3,6+random()*4,0)
  }
  for(let i=0;i<2100;i++){
    const radius=i<820?Math.max(w,d)+105:790
    const x=(random()*2-1)*radius,z=(random()*2-1)*radius
    if(outside(x,z)<2 || occupy(x,z,1))continue
    const h=4+random()*10
    rows.tree.push([x,z,h,h,h,random()*6])
  }
  for(const [key,list] of Object.entries(rows)){
    if(!list.length)continue
    const builder=townWorkshop(key,34)
    const {box,part,turn,profile,face}=builder
    part(key,()=>{
      if(key==='tree'){
        box(0,0,0,.064,.57,.064,0x654535)
        for(const side of [-1,1])turn(side*.118,.32,0,[[0,.13],[.27,.275],[.59+side*.075,.093]],5,side>0?0x5c884a:0x719550)
      }else if(key==='town'){
        box(0,0,0,.94,.77,.92,0xf7f3e9)
        profile([[-.5,.76],[.5,.76],[.5,.81],[0,1],[-.5,.81]],0,1,0x475055)
        for(const s of [-1,1])for(const x of [-.31,0,.31]){
          const z=.463*s, u=x-.077*s, v=x+.077*s
          face([[u,.22,z],[v,.22,z],[v,.53,z],[u,.53,z]],0x5b4941)
        }
      }else{
        box(0,0,0,1,1,1,0xe7e6dd)
        for(let j=1;j<8;j++)for(const s of [-1,1]){
          const x=.502*s,y=j*.12
          face([[-x,y,x],[x,y,x],[x,y+.053,x],[-x,y+.053,x]],0x899da4)
          face([[x,y,x],[x,y,-x],[x,y+.053,-x],[x,y+.053,x]],0x899da4)
        }
      }
    })
    const proto=builder.root.children[0]
    const mesh=new T.InstancedMesh(proto.geometry,proto.material,list.length)
    const mat=new T.Matrix4(),size=new T.Vector3()
    list.forEach(([x,z,a,b,h,yaw],i)=>{
      mesh.setMatrixAt(i,mat.makeRotationY(yaw).scale(size.set(a,h,b)).setPosition(x,base,z))
      mesh.setColorAt(i,new T.Color(pick([0xfffdf2,0xecf7f5,0xe9e3dd,0xf4f4e7])))
    })
    mesh.name=key
    root.add(mesh)
  }
  if(!city)part('景深远山',()=>{
    for(let j=0;j<28;j++){
      const a=j*2.4,r=740+random()*660
      const h=73+random()*191
      at(Math.sin(a)*r,0,Math.cos(a)*r,a,()=>mound(h))
    }
  })
  function mound(h){
    ridge(0,0,0,[[0,325],[h*.49,220],[h*.87,87],[h,26]],11,pick([0x648b76,0x647d66,0x618668]))
  }
  for(const mesh of [...root.children]){
    if(!mesh.geometry.attributes.position.count)root.remove(mesh)
    mesh.castShadow=false
    mesh.receiveShadow=true
  }
  return root
}

