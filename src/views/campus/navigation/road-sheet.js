import { getCampus } from '../campus-data.js'
import { footprint } from '../nanshan/buildings.js'
import { streetIndex } from './streets.js'

// 路网、建筑和小径编号从南山底图读取。锚点只指定排字位置，单位与路网一致。
const primary={
  寅初路:[563,180,0],元培南路:[686,358,0,true],景岳路:[773,365,0,true],
  城南大道:[923,191,45],常禧路:[288,163,-4,true],南山路:[892,70,-45],
  坡塘路:[938,462,19,true],镜湖路:[409,619,20]
}
const colors={campus:'#007974',city:'#ca642e',planned:'#ac7154',path:'#576b8a'}
const ink='#173e45',muted='#496669',paper='#fffef9'

function paint(ctx){
  ctx.lineCap=ctx.lineJoin='round'
  ctx.textBaseline='middle'
  function line(points,color,width=1,dash=[]){
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    ctx.setLineDash(dash)
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
    ctx.setLineDash([])
  }
  function fill(color,stroke,width=1){
    ctx.fillStyle=color
    ctx.fill()
    if(stroke){
      ctx.strokeStyle=stroke
      ctx.lineWidth=width
      ctx.stroke()
    }
  }
  function shape(points,...style){
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    ctx.closePath()
    fill(...style)
  }
  function box(x,y,w,h,r,...style){
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,r)
    fill(...style)
  }
  function dot(x,y,r,...style){
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    fill(...style)
  }
  function text(value,x,y,size,color=ink,align='center',outline=0,weight=700){
    ctx.font=weight+' '+size+'px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.textAlign=align
    if(outline){
      ctx.strokeStyle=paper
      ctx.lineWidth=outline
      ctx.strokeText(value,x,y)
    }
    ctx.fillStyle=color
    ctx.fillText(value,x,y)
  }
  function badge(i,x,y){
    dot(x,y,13,colors.path,paper,2)
    text(String(i+1),x,y+.5,16,paper)
  }
  return {line,shape,box,dot,text,badge}
}

function drawBase(ctx,campus,roads,pen){
  const {shape,box,line}=pen
  shape(campus.boundary,'#e0efdf','#709f90',2)
  ctx.save()
  ctx.clip()
  for(const [x,z,w,d] of campus.hills){
    ctx.save()
    ctx.translate(x,z)
    ctx.scale(w,d)
    const green=ctx.createRadialGradient(0,0,0,0,0,1)
    green.addColorStop(0,'#60ae6275')
    green.addColorStop(1,'#60ae6200')
    ctx.fillStyle=green
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  ctx.restore()
  for(const area of campus.water)shape(area,'#a4dce5','#79bdc7')
  const [x,z,w,d]=campus.track
  box(x-w/2,z-d/2,w,d,w/2,'#a7d8a9','#d48d71',6)
  for(const b of campus.pitches)box(b.x-b.w/2,b.z-b.d/2,b.w,b.d,1,'#a4cabb',paper)
  for(const wing of campus.wings){
    if(!wing.base)shape(footprint(wing),'#b2c4c4','#809ca2')
  }
  for(const type of ['path','campus','city','planned']){
    for(const road of roads.filter(r=>r.type===type)){
      const width={path:3.4,campus:9,city:11,planned:5}[type]
      for(const {a,b} of road.segments){
        if(type!=='planned')line([a,b],paper,width+3)
      }
      // 规划路用一条连续的虚线，避免每个顶点都重新开始虚线段。
      if(type==='planned')line([road.segments[0].a,...road.segments.map(s=>s.b)],colors[type],width,[12,9])
      else for(const {a,b} of road.segments)line([a,b],type==='path'?'#8193a8':colors[type],width)
    }
  }
}

function labels(ctx,campus,roads,pen){
  const {line,text,dot,badge}=pen
  for(const r of roads){
    const anchor=primary[r.name]
    if(!anchor)continue
    const [x,y,angle,vertical]=anchor
    const size=r.type==='planned'?20:23
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle*Math.PI/180)
    if(vertical){
      Array.from(r.title).forEach((v,i)=>text(v,0,(i-(r.title.length-1)/2)*(size+2),size,colors[r.type],'center',6))
    }else text(r.title,0,0,size,colors[r.type],'center',6)
    ctx.restore()
  }
  const gate=(at,tip,dx,dy)=>{
    const [x,y]=at
    line([at,[x+dx,y+dy]],ink,1.8)
    dot(x,y,6,ink,paper,2)
    text(tip,x+dx+Math.sign(dx)*7,y+dy,20,ink,dx<0?'right':'left',5)
  }
  gate(campus.nodes.gate,'南山正门',56,0)
  gate(campus.nodes.northGate,'文渊路入口',-64,-27)
  gate(campus.nodes.westGate,'常禧路出口',-53,0)
  for(const [v,x,z] of [
    ['图书馆',436,146],['财贞楼',733,226],['阳明湖',625,279],['田径场',731,364],
    ['体育中心',836,365],['南山食堂',623,505],['学生公寓',819,526],
    ['秀松书院',793,609],['文澜书院',614,768]
  ])text(v,x,z,17,ink,'center',4)
  line([[391,394],[412,363],[433,394],[391,394]],'#438063',3)
  line([[424,380],[434,369],[451,394],[433,394]],'#438063',3)
  text('龙 山',420,420,26,'#336448')
  const paths=roads.filter(r=>r.type==='path')
  // 两条公寓步道紧邻，使用秀松书院步道南端的直线段标号。
  paths.forEach((road,i)=>{
    const {a,b}=road.segments.at(-1)
    const at=road.name==='秀松书院步道'?[(a[0]+b[0])/2,(a[1]+b[1])/2]:road.at
    badge(i,...at)
  })
  return paths
}

function drawPage(ctx){
  const campus=getCampus('nanshan'),roads=streetIndex(campus)
  const pen=paint(ctx),{text,shape,line,dot,box,badge}=pen
  box(0,0,1120,1472,0,paper)
  box(46,36,7,88,3,colors.campus)
  text('绍 兴 大 学     /     校 园 导 览',74,48,22,colors.campus,'left')
  text('南山校区道路图',71,102,48,ink,'left')
  ctx.save()
  ctx.translate(994,81)
  dot(0,0,36,'#ecf4ee','#adcbc2',1.5)
  shape([[0,-32],[-10,6],[0,0],[10,6]],'#c9492b')
  shape([[0,32],[-10,6],[0,0],[10,6]],ink)
  dot(0,0,4,paper,ink)
  for(const [c,x,y] of [['北',0,-51],['东',52,0],['南',0,51],['西',-52,0]])text(c,x,y,20,c==='北'?'#bd3c24':ink)
  ctx.restore()
  box(40,163,1040,932,26,'#f3f5ef','#cedbce')
  ctx.save()
  ctx.clip()
  ctx.translate(55,235)
  drawBase(ctx,campus,roads,pen)
  const paths=labels(ctx,campus,roads,pen)
  ctx.restore()
  const titles={campus:'校内主路',city:'周边街道',planned:'规划道路',path:'校内支路'}
  for(const [i,[type,title]] of Object.entries(titles).entries()){
    const y=878+i*42
    line([[90,y],[150,y]],colors[type],type==='path'?4:7,type==='planned'?[11,8]:[])
    text(title,172,y,21,ink,'left')
  }
  const length=100*campus.unit
  line([[90,1055],[90,1046],[90+length,1046],[90+length,1055]],ink,2)
  text('约 100 米',187,1051,17,muted,'left',0,500)
  text('校内支路',48,1141,27,ink,'left')
  text('编号对应图中位置，名称供导览使用',181,1143,19,muted,'left',0,500)
  paths.forEach(({name},i)=>{
    const x=65+i%4*260,y=1202+Math.floor(i/4)*49
    badge(i,x,y)
    text(name,x+26,y,21,ink,'left')
  })
  line([[48,1390],[1072,1390]],'#cbdad3')
  text('依据公开迎新图和规划资料绘制。规划道路沿用 2023 年公示名称，实际通行请以现场为准。',48,1431,19,muted,'left',0,500)
}

// 按需输出双倍分辨率 PNG，用户可直接保存到手机，无需联网请求地图瓦片。
export async function saveRoadSheet(){
  const canvas=document.createElement('canvas')
  canvas.width=2240
  canvas.height=2944
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)throw new Error('无法创建画布')
  ctx.scale(2,2)
  drawPage(ctx)
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!png)throw new Error('无法生成图片')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(png)
  link.download='绍兴大学南山校区道路图.png'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
