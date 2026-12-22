// 以寅初路与元培南路交叉口为原点，向东、向南为正，单位约为米。
// 每个翼楼保留长轴角度、檐高与架空高度，网页、插画、Blender 共用。
export const unit = .79
export const point = (east, south) => [686 + east * unit, 180 + south * unit].map(n => +n.toFixed(3))
export const gateArc = {center:[166,-41], radius:59, halfDepth:7.2, start:46, end:224, axis:135, opening:30.5, towerAngle:3.28}
const rad = Math.PI / 180

// 将局部横、纵向偏移换算到地图坐标，正角度沿顺时针旋转。
export function offset(x,z,a,u,v) {
  const c=Math.cos(a*rad),s=Math.sin(a*rad)
  return [x+c*u-s*v, z+s*u+c*v]
}
export function footprint(b) {
  return b.outline ?? [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>offset(b.x,b.z,b.angle,u*b.w/2,v*b.d/2))
}

// 长翼、折角和天桥分开描述。owner 只用于关联原有八个监测对象。
function volumes() {
  const list=[]
  const add=(id,kind,x,z,w,d,floors,angle=0,options={})=>{
    const h=floors*({tower:3.8,highrise:3.6,apartment:3.65,dining:5.2}[kind]||3.95)
    list.push({id,kind,x,z,w,d,floors,angle,h,base:0,...options})
  }
  const link=(id,x,z,w,d,angle=0,base=4.3,h=4.4)=>add(id,'link',x,z,w,d,1,angle,{base,h})
  // 1号楼两翼和门厅的弧线均由同一圆心生成，中央 7 跨保持开敞。
  const {center:[cx,cz],radius:r,halfDepth:dr,start,end,axis,opening,towerAngle:tower}=gateArc
  const ring=(a,radius)=>offset(cx,cz,a,radius,0)
  const arcs=[[start,axis-opening-tower,'arc',10],[axis-opening+tower,axis+opening-tower,'portal',7],[axis+opening+tower,end,'arc',10]]
  for (const [a,b,type,count] of arcs) {
    for(let i=0;i<count;i++){
      const step=(b-a)/count,t=a+step*(i+.5)
      const [x,z]=ring(t,r)
      const open=type==='portal'
      const outline=[ring(t-step/2,r+dr),ring(t+step/2,r+dr),ring(t+step/2,r-dr),ring(t-step/2,r-dr)]
      add('hall',type,x,z,2*r*Math.sin(rad*step/2),dr*2,open?1:5,t+90,
        {outline, step, bay:i, base:open?13.8:0, h:open?5.6:19.4})
    }
  }
  for(const a of [axis-opening,axis+opening]){
    const [x,z]=ring(a,r)
    add('hall','stair',x,z,6.8,16,5,a+90,{h:22})
  }
  link('gate-link',96,-28,24,4,0,5,3.6)
  // 财贞楼的老楼呈折线形，东北侧新增的17幢以两道深灰坡檐围出内庭。
  add('east','school',23,54,48,18,5,90)
  add('east','school',39,92,41,17,5,45,{h:19.6})
  add('east','school',73,105,49,18,5)
  add('east','fins',68,34,60,24,5,0,{h:20.5})
  add('east','fins',86,64,24,36,5,0,{h:20.5})
  link('east',36,43,16,6)
  link('east',89,90,24,6,90)
  // 3、4号楼平行，5号楼按城南大道方向转折。
  add('teaching3','school',53,-27,61,19,5)
  add('class','school',53,-69,55,20,5)
  add('teaching5','school',69,-119,60,19,5,41)
  link('science-walk',27,-48,26,4,90)
  link('science-walk',80,-47,25,4,90)
  link('science-walk',36,-99,40,5,107)
  // 综合实验教学楼沿东界折转，朝向球场的一侧是玻璃竖带高楼。
  add('lab','lab',174,64,67,19,5)
  add('lab','lab',223,45,60,19,5,-45,{h:19.9})
  add('lab','lab',244,63,65,19,5,-45)
  add('lab','tower',170,105,78,22,12,0,{h:46.6})
  add('lab','lab',217,96,22,21,5)
  link('lab',153,85,26,7,90,4,11.2)
  link('lab',206,84,23,6,90,4,11.2)
  // 西教学区十栋，图书馆所在的13号楼与南部的13幢公寓分属两个组团。
  add('west','school',-198,32,85,17,4)
  add('west','seminar',-226,19,32,12,2)
  add('teaching8','school',-178,-32,59,17,4)
  add('teaching9','school',-185,-74,74,19,4)
  add('teaching9','seminar',-219,-74,16,15,4,45,{h:16.58})
  add('teaching10','school',-235,-107,40,15,4,-27)
  add('teaching10','school',-205,-116,32,15,4,-5)
  for(const x of [-194,-166])link('languages',x,-53,26,4,90)
  link('languages',-197,-95,31,5,90)
  add('teaching11','school',-316,73,95,23,4)
  add('teaching12','school',-318,21,92,22,4)
  add('library','library',-306,-30,76,23,4)
  add('library','seminar',-330,-57,29,28,2)
  add('library','annex',-276,-39,22,28,4,0,{h:16.77})
  for(const [id,z] of [['teaching11',73],['teaching12',21]]) {
    add(id,'annex',-284,z+4,29,26,4,0,{h:16.75})
    add(id,'annex',-354,z-1,20,26,4,0,{h:16.75})
  }
  add('teaching16','annex',-460,48,18,18,4)
  for(const [id,z] of [['teaching14',-43],['teaching15',6],['teaching16',55]]){
    add(id,'school',-418,z,70,25,5)
  }
  for(const x of [-388,-293]){
    link('west-links',x,-17,51,5,90)
    link('west-links',x,33,51,5,90)
  }
  link('west-links',-257,26,34,5)
  // 田径场以南的旧宿舍为三列，东西两排长度不同，楼间有架空连廊。
  for(const [col,x,w] of [[0,62,68],[1,159,70],[2,232,39]]){
    for(const [row,z] of [371,412,454].entries()){
      const num=[[7,8,9],[4,5,6],[1,2,3]][col][row]
      add(num===4?'dorm':'apt'+num,'apartment',x,z,w,19,6,0,{h:22.4,number:num})
      if(row<2)link('apt-walk',x+(col===1?-1:1)*(w/2-4),z+20.5,24,4,90,4,12)
    }
  }
  add('apt10','apartment',-99,333,39,18,6,-9)
  // 南山餐厅的主立面朝东，三联折板屋顶面向食堂广场。
  add('food','dining',-40,383,53,46,2,90)
  add('food','dining',-44,457,57,46,2,90)
  add('food','dining',-48,505,39,42,2,90)
  add('food','service',-50,419,30,23,2)
  add('food','service',-79,382,19,33,2)
  add('food','service',-76,452,18,59,2)
  // 南侧新宿舍的两组院落和最南侧折翼，尺度参照规划调整公示并按现状定位。
  for(const [number,x,z,w,f,h] of [[11,62,507,57.8,15,54.2],[13,143,507,50.6,16,57.8],[12,62,565,57.8,15,54.2]]){
    add('apt'+number,'highrise',x,z,w,18.7,f,0,{h,number})
  }
  add('apt14','highrise',106,625,48,18.7,15,0,{h:54.2})
  add('apt14','highrise',141,633,37,18.7,15,29,{h:54.2})
  for(const [x,z] of [[65,536],[142,536],[110,597]]){
    add('courtyard','service',x-15,z,9,37,2)
    add('courtyard','service',x+15,z,9,37,2)
    add('courtyard','service',x,z+14,23,9,2)
    add('courtyard','service',x,z-14,23,9,2)
  }
  // 溪南文澜书院整体随溪岸偏转。
  for(const [i,[x,z,w]] of [[-21,738,62],[-32,775,62],[-121,709,68],[-132,746,68],[-189,800,58]].entries()){
    add('apt'+(i+15),'apartment',x,z,w,20,i===4?5:6,15,{number:15+i})
  }
  return list
}

// 主体体块保留地图坐标，便于渲染端直接按同一中心旋转。
export const wings=volumes().map(v=>{
  const [x,z]=point(v.x,v.z)
  return {...v,x,z,w:v.w*unit,d:v.d*unit,h:v.h*unit,base:v.base*unit,outline:v.outline?.map(p=>point(...p))}
})
export const monitored=['library','lab','class','dorm','food','hall','east','west']
export const mainWings = Object.fromEntries(monitored.map(id=>[
  id,wings.find(v => v.id===id && (id==='lab'?v.kind==='tower':id==='hall'?v.kind==='arc'&&v.angle>301:id==='east'?v.kind==='fins':true))
]))

// 每层设备与室内模型继续使用独立的演示剖面。主楼的地图中心选在有实体的翼楼上。
export const footprints=monitored.map(id=>{
  const v=mainWings[id]
  return [v.x,v.z,Math.abs(v.angle)===90?v.d:v.w,Math.abs(v.angle)===90?v.w:v.d]
})
