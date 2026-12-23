import { shortNames, anchor } from './views.js'
import { project } from '../paths.js'
import { numberedBlocks } from './directory.js'
import { unit } from './buildings.js'

// 位移在屏幕上计算。拥挤时依次尝试锚点两侧和上下空位，避免压住楼号及工具栏。
const offsets={
  gate:[66,-32],hall:[79,20],lab:[115,31],east:[-55,27],class:[-65,-32],library:[-18,-57],
  west:[-45,47],dorm:[96,35],food:[-73,16],lake:[-49,1],hill:[-43,46],sports:[100,22],
  field:[-55,45],wenlan:[-12,75],northGate:[-53,-7],westGate:[-35,-28],newlyBuilt:[-99,30],
  shop:[-100,-1],shuttle:[91,-72],parcel:[-127,-2]
}
const names={...shortNames,library:'南山分馆',hill:'龙山',gate:'南山正门',dorm:'公寓4幢'}
const smallSet=new Set(['hall','class','east','west','field','northGate','westGate'])

export function siteAnchor(campus,p) {
  const [x,y,z]=anchor(campus,p.id)
  return project(x,z,y*.88)
}

// 屋顶缩放后保持可点，文字区分教学楼和公寓。
export function roofNumbers(campus){
  return numberedBlocks(campus).map(({id,number,housing,main})=>({
    id, housing, name:campus.places[id].name, title:number+(housing?'幢':''),
    anchor:project(main.x,main.z,main.h+main.base+.8)
  }))
}

// 投影后各方向比例不同。比例尺与底图的水平线平行，按投影逆变换计算。
export function scaleBar(scale) {
  const east=project(1,0),south=project(0,1),o=project(0,0)
  const metresToPx=unit*scale*((east.x-o.x)*(south.z-o.z)-(south.x-o.x)*(east.z-o.z)) /
    Math.hypot(south.z-o.z,east.z-o.z)
  const metres=[200,100,50,25,10].find(m=>m*metresToPx<=116)??10
  return {metres,width:metres*metresToPx}
}

// 先排楼号，再放当前选中地点、校园地标与服务点。只在相机或选中地点变化时重算。
export function callouts(labels,markers,numbers,view,active) {
  const {w,h,scale,x,y,left=0,right=0}=view
  const compact=scale<.64
  const k=Math.min(1.16,Math.max(.61,scale))
  const areas=[]
  const end=w-right
  const add=(x,z,rx,rz)=>areas.push({x,z,rx,rz})
  const blocked=(x,z,rx,rz)=>x-rx<left+4||x+rx>end-4||z-rz<5||z+rz>h-5||
    areas.some(a=>Math.abs(x-a.x)<rx+a.rx+4 && Math.abs(z-a.z)<rz+a.rz+4)
  const pixel=p=>[x+p.anchor.x*scale,y+p.anchor.z*scale]
  const spots=[],services=[],roofs=[]
  if (w>760) {
    add(end-180,46,175,31)
    add(end-44,h*.5,28,98)
    add(left+31,40,24,25)
    if (!right) {
      if (!left) {
        add(160,h-78,153,50) // 指北针
        add(w-210,h-69,201,32) // 收起路线面板后的进度条
      } else add(end-(h<=472?217:163),h-66,156,48)
    }
  } else {
    add(end-128,34,128,30)
    add(end-85,94,85,25)
    add(84,111,78,50)
    if (!active) add(w/2,h-53,w/2,49)
  }
  const gate=labels.find(p=>p.id==='gate')
  if(gate){
    const [u,v]=pixel(gate)
    add(u+4*scale,v-14*scale,16*scale,26*scale)
  }
  if (scale>1.27) for (const p of numbers) {
    const [u,v]=pixel(p),rx=p.housing?17:10
    const shift=[0,11,18,24].find(delta=>!blocked(u,v+delta,rx,9))
    if (shift!==undefined) {
      add(u,v+shift,rx,9)
      roofs.push({...p,rx,anchor:{x:p.anchor.x,z:p.anchor.z+shift/scale},scale:1/scale})
    }
  }
  function arrange(p,service=false) {
    const [u,v]=pixel(p)
    const key=service?p.key:p.id
    const selected=active===p.id
    if (u<left-15||v<-12||u>end+15||v>h+15)return
    const title=service||selected?p.name:(names[p.id]??p.name)
    const size=service ? .8 : compact ? .68 : .82
    const rx=(service?54:10+title.length*8)*size,rz=(service?15:14)*size
    const [dx,dz]=offsets[key]??[13,-41]
    const d=rx+17,top=rz+21
    const choices=[[dx*k,dz*k],[dx*k,dz*k-33],[dx*k,dz*k+33],
      [0,-top],[-d,0],[d,0],[0,top],[-d,-top],[d,-top],[-d,top],[d,top]]
    const fit=choices.find(([a,b])=>!blocked(u+a,v+b,rx,rz))
    if(!fit && !selected)return
    const [a,b]=fit??choices[0]
    add(u+a,v+b,rx,rz)
    if (service)services.push({...p,scale:size/scale,dx:a/size,dz:b/size})
    else spots.push({...p,title,anchor:{x:p.anchor.x+a/scale,z:p.anchor.z+b/scale},
      scale:size/scale,line:[-a/size,-b/size]})
  }
  const selected=labels.find(p=>p.id===active&&!p.outside)
  if (selected)arrange(selected)
  for (const p of labels) {
    if(p.outside){spots.push(p);continue}
    if(p===selected||p.wing||(compact&&smallSet.has(p.id)))continue
    arrange(p)
  }
  if(!compact) for(const p of markers)arrange(p,true)
  return {spots,services,roofs,areas}
}
