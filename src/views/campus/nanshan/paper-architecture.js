import { footprint, unit } from './buildings.js'
import { project } from '../paths.js'

// 以楼体的真实四角投影作画，不依赖固定朝向的贴图。相同笔触的窗格、栏杆合并为路径。
const ink='#415c62',dark='#405766',cyan='#78a8b0',sun='#ffedbf'
const round=n=>Math.round(n*100)/100
const average=points=>points.reduce(([x,z],[u,v])=>[x+u/points.length,z+v/points.length],[0,0])
const lerp=([x,z],[u,v],t)=>[x+(u-x)*t,z+(v-z)*t]
const lift=([x,z],h)=>[x,z-h]
const dist=([x,z],[u,v])=>Math.hypot(x-u,z-v)
export const stroke=points=>'M'+points.map(([x,z])=>round(x)+' '+round(z)).join('L')
export const shape=points=>stroke(points)+'Z'

// 侧面窗台、廊柱均沿各自立面插值，弧形门的内外弦长可以不同。
function facade(a,b,base,h,v,draw,lit) {
  const length=dist(a,b),front=Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])
  const {floors:n,kind}=v,portal=kind==='portal'
  const high=kind==='highrise',tower=kind==='tower',fins=kind==='fins'
  const apt=kind==='apartment'||high,dining=kind==='dining'
  const at=(u,t)=>lift(lerp(a,b,u),base+t)
  const quad=(u,w,t,r)=>shape([at(u,t),at(u+w,t),at(u+w,t+r),at(u,t+r)])
  const tint=high||tower||kind==='lab'?'#e3eded':'#fff4d8'
  const face=portal?'#fff8db':lit?tint:high?'#99b1b5':'#c0c7b9'
  draw(quad(0,1,0,h),face,ink,.71)
  if(portal){
    draw(quad(0,1,-.2,.71),'#bba784')
    draw(quad(0,1,-2.87,.75),tint,ink,.28)
    const thickness=Math.min(.25,.78/length)
    const column=quad(0,thickness,-base,base+.33)
    draw(column,'#f6edcf',ink,.34)
    if(v.bay===6)draw(quad(1-thickness,thickness,-base,base+.3),tint,ink,.33)
    return
  }
  if(length<2.25)return
  if(kind==='stair'){
    draw(quad(.29,.31,1,h-2),dark)
    draw(quad(.34,.1,1,h-2),cyan)
    return
  }
  if(kind==='link'){
    draw(quad(.012,.976,h*.26,h*.51),lit?'#78a5a4':'#5b7b84',dark,.32)
    const s=Math.max(1,Math.round(length/4))
    draw(Array.from({length:s-1},(_,k)=>stroke([at((k+1)/s,.14*h),at((k+1)/s,h*.9)])).join(''),'none',sun,.51)
    return
  }
  const count=kind==='arc'?2:Math.max(1,Math.round(length/(fins?2:tower?3.45:front?3.38:3.91)))
  let windows='',lights='',bars='',sills='',pillars='',gleam=''
  const step=h/n,slim=!front&&length<19
  const margin=slim ? .14:.032
  const span=(1-margin*2)/count
  for(let i=0;i<n;i++){
    const y=i*step
    if(i>0){
      bars+=stroke([at(.018,y),at(.982,y)])
      if(apt||tower||dining) sills+=stroke([at(.007,y+.42),at(.993,y+.42)])
    }
    for(let k=0;k<count;k++){
      const width=span*(dining||fins ? .92:slim ? .55:.73)
      const u=margin+span*(k+.5)-width/2
      const height=step*(dining||apt ? .74:slim ? .54:.61)
      const rect=quad(u,width,y+step*.18,height)
      if((k*5+3*i+Math.round(v.x))%8===0)lights+=rect
      else windows+=rect
      if(!slim)gleam+=stroke([at(u+.014,y+step*.32),at(u+width-.014,y+step*.32)])
    }
  }
  draw(windows,lit?'#507580':'#385968')
  draw(lights,'#719da7',null,0,'window-pane')
  draw(gleam,'none',high?'#93d6d4':cyan,.37)
  draw(bars,'none',high?'#6b8696':lit?'#b7c8c2':'#94a7aa',apt ? .61:.32)
  draw(sills,'none',lit?'#fffae3':'#dde2d9',.31)
  if(fins||dining||apt||tower||kind==='arc'){
    for(let j=0;j<=count;j++){
      const u=margin+j*span
      if(dining&&j%3!==0)continue
      pillars+=stroke([at(u,.2),at(u,fins?h*.81:h-.12)])
    }
    draw(pillars,'none',dining?'#b36f43':lit?'#fbf5dc':'#d8ddd1',dining?1.16:fins ? .84:.41)
  }
  if(tower&&front){
    for(const pos of [.028,.47,.916]){
      draw(quad(pos,.056,0,h),dark)
      draw(quad(pos+.007,.01,0,h),cyan)
    }
  }
  if(length>18&&!apt&&!dining){
    draw(quad(.457,.086,0,2.92),dark,ink,.27)
    draw(quad(.398,.204,2.81,.63),sun,ink,.25)
  }
}

// 厚屋檐、女儿墙、屋顶机房和折板分别绘制，楼层数使用翼楼外观层数。
function roof(points,v,draw) {
  const {kind}=v,center=average(points)
  const [a,b,c,d]=points
  const rim=points.map(p=>lerp(center,p,1.026))
  const portal=kind==='portal',dining=kind==='dining'
  const roofColor=kind==='highrise'?'#869da3':kind==='link'?'#b9c9c2':portal?'#fbf1db':'#677d85'
  draw(shape(rim),'#f2efde',ink,portal ? .42:.66)
  const inset=points.map(p=>lerp(center,p,portal ? .8:.93))
  draw(shape(inset),roofColor)
  if(kind==='fins'||['teaching14','teaching15','teaching16'].includes(v.id)){
    const [p,q,r,s]=v.d>v.w?[b,c,d,a]:points
    const x=lift(lerp(average([p,s]),center,.39),2.6),y=lift(lerp(average([q,r]),center,.39),2.6)
    draw(shape([s,r,y,x]),'#526970',ink,.44)
    draw(shape([q,r,y]),'#4c656c',ink,.31)
    draw(shape([p,s,x]),'#80979b',ink,.31)
    let tile=''
    for(let j=1;j<8;j++)tile+=stroke([lerp(s,x,j/8),lerp(r,y,j/8)])
    draw(tile,'none','#7f9494',.26)
    draw(stroke([x,y]),'none','#efebd5',.57)
    return
  }
  if(dining){
    const n=Math.round(v.w/8)
    for(let j=0;j<n;j++){
      const x=j/n,y=(j+.5)/n,z=(j+1)/n
      const p=lift(lerp(a,b,y),1.98),q=lift(lerp(d,c,y),1.98)
      draw(shape([lerp(a,b,x),p,q,lerp(d,c,x)]),'#82969c',ink,.42)
      draw(shape([p,lerp(a,b,z),lerp(d,c,z),q]),'#536974',ink,.46)
      draw(stroke([p,q]),'none','#ece6ce',.53)
    }
    return
  }
  if(portal||kind==='arc'||kind==='link'||kind==='stair')return
  const map=(u,t,h=0)=>lift(lerp(lerp(a,b,u),lerp(d,c,u),t),h)
  if(kind==='tower'){
    for(const [u,z] of [[.06,.463],[.537,.94]]){
      let skeleton=stroke([map(u,.91,3.52),map(z,.91,3.52)])
      for(let i=0;i<9;i++){
        const t=u+(z-u)*i/8
        skeleton+=stroke([map(t,.91),map(t,.91,3.52)])
      }
      draw(skeleton,'none',ink,1.18)
      draw(skeleton,'none','#fff7de',.71)
    }
  }
  if(v.w>19){
    draw(shape([map(.17,.52),map(.41,.52),map(.41,.77),map(.17,.77)]),'#415e6b')
    draw(shape([map(.13,.36,1.12),map(.36,.36,1.12),map(.36,.63,1.12),map(.13,.63,1.12)]),'#e9e5d1',dark,.37)
    draw(stroke([map(.48,.31),map(.87,.31)]),'none','#9db2b1',.54)
    let vents=''
    for(let k=0;k<3;k++){
      const u=.62+k*.074
      vents+=shape([map(u,.47),map(u+.048,.47),map(u+.048,.59),map(u,.59)])
    }
    draw(vents,'#c6d1cd',dark,.23)
  }
}

// 正门明信片的视线从城南大道望向校内，地图本身保持北向投影。
export function inkBuilding(v,projector=project) {
  const points=footprint(v).map(([x,z])=>{const p=projector(x,z);return [p.x,p.z]})
  const base=v.base,top=base+v.h
  const paths=[]
  const draw=(d,fill,color,width,cls)=>{
    if(d)paths.push({d,fill,stroke:color,'stroke-width':width,class:cls})
  }
  const [x,z]=average(points)
  const shadow=shape(points.map(([u,t])=>[u+top*.33,t+top*.23]))
  for(const [i,a] of points.entries()){
    const b=points[(i+1)%points.length]
    if(a[0]-b[0]>.055)facade(a,b,base,v.h,v,draw,Math.abs(a[1]-b[1])<.61*Math.abs(a[0]-b[0]))
  }
  const roofPoints=points.map(p=>lift(p,top))
  roof(roofPoints,v,draw)
  return {x,z,top,paths,shadow,id:v.id,kind:v.kind,
    depth:Math.max(...points.map(p=>p[1]))+base*.035,
    bounds:[...points,...roofPoints]}
}

export function postcard(block) {
  const [dx,dz]=block.id==='hall'?[Math.SQRT1_2,-Math.SQRT1_2]:block.id==='food'?[.94,.341]:[.4,.9165]
  const view=(x,z)=>({x:dz*x-dx*z,z:(dx*x+dz*z)*(block.id==='hall' ? .32:.47)})
  const parts=block.wings.map(v=>inkBuilding(v,view)).sort((a,b)=>a.depth-b.depth)
  const pts=parts.flatMap(p=>p.bounds)
  const span=i=>[Math.min(...pts.map(v=>v[i]))-4*unit,Math.max(...pts.map(v=>v[i]))+6*unit]
  const [left,right]=span(0),[top,bottom]=span(1)
  const portal=parts.filter(p=>p.kind==='portal')
  const sign=portal.length?average(portal.map(p=>[p.x,p.z-p.top+1.66])):null
  return {parts,sign,viewBox:[left,top,right-left,bottom-top].join(' ')}
}
