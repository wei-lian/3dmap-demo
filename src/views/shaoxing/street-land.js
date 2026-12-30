import * as T from 'three'
import { grove } from './grove.js'
import { noise, paintFields } from './landscape.js'
import { extent, touches } from './street-plan.js'

const palette=[0x64893d,0x41734a,0x698e4c,0x8b9d41,0x367052,0x728f4b]
const zoning={residential:'#c2c39e',commercial:'#c7c1a6',retail:'#d1c8ac',industrial:'#b2b7ae'}

// 用地边界、水岸和地面阴影烘焙到局部贴图上，放大观察时只采样一张地表。
export function landTexture(x,z,span,size,coverAt) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  paintFields(ctx,x-span/2,z-span/2,span,coverAt)
  ctx.translate(size/2,size/2)
  ctx.scale(size/span,size/span)
  ctx.lineJoin='round'
  ctx.lineCap='round'
  const texture=new T.CanvasTexture(canvas)
  texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return {ctx,texture}
}

// 各类地块先铺底，再绘出水岸和路肩，实际水面与路面仍由独立几何网格承载。
export function paintBanks(ctx,plan){
  function path(ring){
    ctx.moveTo(...ring[0])
    for(let i=1;i<ring.length;i++)ctx.lineTo(...ring[i])
    ctx.closePath()
  }
  function stroke(color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  for(const [kind,ring] of plan.plots){
    ctx.beginPath();path(ring)
    ctx.fillStyle=zoning[kind]||'#aabc83';ctx.fill()
    stroke('#a6b182',1.7)
  }
  for(const rings of plan.water){
    ctx.beginPath();rings.forEach(path)
    stroke('#729551',8);stroke('#a6b87b',4);stroke('#bcbd94',1.5)
    ctx.fillStyle='#5a9c9d';ctx.fill('evenodd')
  }
  for(const s of plan.streams){
    ctx.beginPath();ctx.moveTo(s.ax,s.az);ctx.lineTo(s.bx,s.bz)
    stroke('#83a462',2*s.half+4);stroke('#5a9c9d',2*s.half)
  }
  for(const s of plan.streets){
    ctx.beginPath();ctx.moveTo(s.ax,s.az);ctx.lineTo(s.bx,s.bz)
    stroke('#93a764',2*s.half+(s.rank<=4?10.7:7))
    stroke('#c3bda7',2*s.half+(s.rank<=4?7.1:4.7))
    stroke('#758084',2*s.half)
  }
}

// 在林地加密，在水边形成疏密不同的岸线；路口、院落和步行点留空。
export function planting(plan,occupied,stops){
  const {x,z,sites,streets,wet,coverAt}=plan
  const trees=[]
  const lots=sites.map(({parcel,ring})=>{
    const outline=parcel||ring
    const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1])
    return {outline,left:Math.min(...xs)-2.55,right:Math.max(...xs)+2.55,
      top:Math.min(...zs)-2.55,bottom:Math.max(...zs)+2.55}
  })
  const open=(a,b)=>{
    if(wet(a,b)||streets.some(s=>s.distance(a,b)<s.half+5.7))return false
    if(stops.some(([,u,,v])=>Math.hypot(u-a,v-b)<6))return false
    if(occupied.some(([u,v])=>Math.abs(u-a)<3.6&&Math.abs(v-b)<3.6))return false
    return !lots.some(lot=>a>=lot.left&&a<=lot.right&&b>=lot.top&&b<=lot.bottom&&touches(lot.outline,a,b,2.55))
  }
  function tree(a,b,seed,wood){
    if(Math.max(Math.abs(a),Math.abs(b))>extent-3||!open(a,b))return
    const h=(wood?5.7:3.7)+noise(seed,1)*(wood?8.4:5.7)
    trees.push([a,.94,b,h,.76+.59*noise(seed,2),palette[Math.floor(noise(seed,3)*palette.length)]])
  }
  for(let i=0;i<78;i++)for(let j=0;j<78;j++){
    const a=i*8-308+(noise(i,j)-.5)*6,b=j*8-308+(noise(j+14,i)-.5)*6
    const wood=coverAt?.(x+a,z+b)===1
    const group=noise(Math.floor((x+a)/31),Math.floor((b+z)/27))
    if(noise(j,i+20)>(wood?.7:group>.84?.23:.008))continue
    tree(a,b,i*78+j,wood)
  }
  // 在每条岸线两侧试种，湿地一侧由水系碰撞判断剔除。
  for(const [ring] of plan.water)for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[u,v]=ring[(i+1)%ring.length]
    const d=Math.hypot(u-a,v-b)
    if(d<2)continue
    for(let t=3;t<d;t+=7.5){
      const seed=Math.round(a*t+b)
      if(noise(seed,21)>.67)continue
      for(const sign of [-1,1]){
        const off=sign*(2+noise(seed,11)*2.1)
        tree(a+((u-a)*t-(v-b)*off)/d,b+((v-b)*t+(u-a)*off)/d,seed,false)
      }
    }
  }
  return trees
}

// 只给街道浏览的底面附加贴图和远近树丛，保持碰撞网格和测距单位不变。
export function dressLand(model){
  const {plan,occupied,stops}=model.userData.landscape
  const trees=[...planting(plan,occupied,stops),...plan.avenue]
  const {ctx,texture}=landTexture(plan.x,plan.z,extent*2,1536,plan.coverAt)
  paintBanks(ctx,plan)
  // 宅旁铺一圈院基和墙根暗部，避免民居直接立在种植行上。
  for(const site of plan.sites){
    const ring=site.parcel||site.ring
    ctx.beginPath();ctx.moveTo(...ring[0])
    for(const pt of ring)ctx.lineTo(...pt)
    ctx.closePath()
    ctx.lineWidth=4.6;ctx.strokeStyle='#96a574';ctx.stroke()
    ctx.lineWidth=2.45;ctx.strokeStyle='#baba9e';ctx.stroke()
    ctx.fillStyle='#86836b';ctx.fill()
  }
  for(const [x,,z,h] of trees){
    ctx.fillStyle='#465f37aa'
    ctx.beginPath();ctx.ellipse(x,z,h*.46,h*.39,1.3,0,Math.PI*2);ctx.fill()
  }
  const ground=model.getObjectByName('街坊地表')
  const {position}=ground.geometry.attributes
  const uv=new Float32Array(position.count*2)
  for(let i=0;i<position.count;i++){
    uv[2*i]=.5+position.getX(i)/(extent*2)
    uv[2*i+1]=.5-position.getZ(i)/(extent*2)
  }
  ground.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  ground.material.vertexColors=false
  ground.material.map=texture
  return grove(trees,true,trees.length-plan.avenue.length)
}

// 同一张衰减贴图表现灯头和路面受光区，整条街只需两次绘制，不逐盏创建光源。
export function streetLights(lamps){
  if(!lamps?.length)return
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  const gradient=ctx.createRadialGradient(48,48,0,48,48,48)
  for(const [at,color] of [[0,'#fff'],[.17,'#fffd'],[.54,'#fff5'],[1,'#fff0']])
    gradient.addColorStop(at,color)
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,96,96)
  const options={map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,
    color:0xffd893,blending:T.AdditiveBlending,fog:false}
  const pools=new T.InstancedMesh(new T.PlaneGeometry(17,17).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({...options,opacity:.32,polygonOffset:true,polygonOffsetUnits:-2}),lamps.length)
  const centers=[],matrix=new T.Matrix4()
  for(const [i,[x,z]] of lamps.entries()){
    pools.setMatrixAt(i,matrix.makeTranslation(x,1.044,z))
    centers.push(x,6.91,z)
  }
  const bulbs=new T.BufferGeometry()
  bulbs.setAttribute('position',new T.Float32BufferAttribute(centers,3))
  const light=new T.Points(bulbs,new T.PointsMaterial({...options,size:2.7}))
  pools.add(light)
  pools.name='路灯与地面照明'
  return pools
}
