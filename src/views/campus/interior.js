// 剖面示意按层拆分。后半部为功能空间，前半部留给设备、过道与楼梯。
const ivory='#f3f9ff', steel='#55748c', ink='#193754', glass='#57bcd7', oak='#dfb486'
const sides=[-1,1]
const finishes=['#1c9aaf','#467bd0','#168c80','#bb8052','#655fba','#3c8da5']
const programs={
  library:['lobby','stacks','forum','reading','study'],
  lab:['lab','study','forum','lab','lab','study'],
  class:['class','forum','class','study','reading'],
  dorm:['lobby','beds','beds','beds','beds','beds'],
  food:['counter','dining','dining'],
  hall:['stage','forum','stage'],
  east:['class','lab','study','forum'],
  west:['lobby','study','forum','study']
}

export function furnishFloor({box,round,crown},b,n){
  const {w,d,id}=b
  const room=programs[id][n-1]
  const accent=finishes[n-1], back=-d/2, wood='#9e6749'
  const upholstery=n%2?'#2c90a4':'#557aca'
  const paper=['#f5c375','#e77862','#94e4da','#89aff9',ivory]
  box(0,1,0,w+2,2,d+2,steel)
  box(0,1.6,0,w+2.2,.5,d+2.2,'#58c9ef',true)
  box(0,2.5,0,w,1,d,'#cae0ea')
  for(let x=-w/2+10;x<w/2;x+=10)box(x,3.02,0,.15,.03,d,'#99b9cc')
  for(let z=back+10;z<-back;z+=10)box(0,3.02,z,w,.03,.15,'#99b9cc')
  // 共享走廊、边缘线和正面扶手。入口中央留空。
  box(0,3.06,d*.055,w-3,.06,4,'#96b7ca')
  box(0,3.1,d*.055,w-4,.08,.65,accent)
  box(0,3.13,d*.27,11,.1,d*.44,'#ebf4f8')
  for(const s of sides){
    box(s*5.5,3.24,d*.27,.5,.1,d*.44,accent)
    box(s*(w*.25+4),6.8,d*.49,w*.5-9,.52,.8,steel)
    for(let x=9;x<w/2;x+=11)box(s*x,5,d*.49,.52,4,.65,steel)
  }
  // 后窗、横梁、分段灯槽与侧墙。
  const panes=Math.round(w/12)
  box(0,10,back+.8,w,14,1.5,'#4599c1')
  box(0,4.7,back+1.4,w,3.4,2.7,ivory)
  box(0,18,back+1.4,w,2,2.7,ivory)
  box(0,16.7,back+2.6,w,.56,.55,'#c4ffff',true)
  for(let j=0;j<panes;j++){
    const x=w*((j+.5)/panes-.5)
    box(x,13,back+1.65,w/panes-.9,6,.42,'#89d7ea')
    box(x-w/(2*panes)+.35,11,back+1.9,.8,11,1.1,ivory)
  }
  for(const s of sides){
    box(s*(w/2-1),10,back*.55,2,14,d*.45,'#d4e4f0')
    box(s*(w/2-1),17,back*.55,2.2,.8,d*.45,ivory)
    box(s*(w/2-2),10,back*.55,.4,2.1,d*.44,accent)
  }
  function plant(x,z){
    round(x,4.65,z,3.8,3.3,3.8,ivory)
    round(x,6.32,z,3.2,.2,3.2,wood)
    for(const s of sides)crown(x+s,7.9,z-s*.55,3,5.6,3,s>0?'#61b89c':'#2a9184')
    crown(x,9,z,3.3,7,3,'#8fce8f')
  }
  const stair=(n%2?1:-1)*(w/2-7)
  for(let i=0;i<9;i++){
    box(stair,3.5+i*.58,d*.395-i*1.96,9,1+i*1.16,2,ivory)
    box(stair,4.04+i*1.16,d*.395-i*1.96,9,.14,.52,steel)
  }
  for(const s of sides)box(stair+s*4.6,7,d*.27,.6,8,17,'#96afc4')
  plant(-stair,d*.31)
  plant(-stair,d*.14)

  function partition(x){
    box(x,9,back*.55,1.45,12,d*.41,ivory)
    box(x,15,back*.55,1.6,.7,d*.41,accent)
    box(x,9,back*.14,1.55,12,1.35,steel)
  }
  function rug(x,z,width,depth,color){
    box(x,3.13,z,width,.18,depth,color)
  }
  function table(x,z,width,depth=5,top=oak){
    box(x,7,z,width,.8,depth,top)
    for(const s of sides)box(x+s*(width/2-1.6),5,z,1,3.8,depth-.85,steel)
  }
  function chair(x,z,s=1,color=upholstery){
    box(x,4.4,z,1.3,2.3,1.2,steel)
    box(x,5.35,z,4.1,.85,3.9,color)
    box(x,6.8,z+s*1.8,4.1,3.1,.6,color)
  }
  function monitor(x,z){
    box(x,8.4,z,1,2,1.1,steel)
    box(x,10.5,z,6.2,3.8,.75,ink)
    box(x,10.5,z+.4,5.6,3.2,.15,glass,true)
    box(x,7.55,z+1.85,4,.3,1.2,steel)
  }
  function display(x,width){
    box(x,11.3,back+3,width,9,1.3,ink)
    box(x,11.3,back+3.75,width-1.5,7.5,.35,accent,true)
    for(let i=0;i<5;i++){
      const h=[2,4.5,3.2,5.7,5][i]
      box(x+(i-2)*width*.13,8.5+h/2,back+4,width*.07,h,.3,ivory,true)
    }
  }
  function tableSet(x,z,width,seats){
    table(x,z,width,6.6)
    for(let j=0;j<seats;j++){
      const cx=x+width*((j+.5)/seats-.5)
      for(const s of sides)chair(cx,z+s*5.8,s)
      box(cx,7.55,z,3,.28,2.4,paper[j%5])
    }
  }
  const middle=back*.535
  if(room==='lobby'){
    // 接待台两翼分别为休息等候区与自助查询区。
    const desk=w*.29
    display(0,desk*.85)
    rug(0,middle,desk+7,d*.29,'#93c2c8')
    box(0,6,middle+2,desk,5.6,5.2,wood)
    box(0,6,middle+4.7,desk-2,2.7,.3,accent)
    box(0,9,middle+2,desk+2,.85,6.2,ivory)
    for(const s of sides){
      box(s*(desk/2-1),6,middle-3,3,5.7,6,wood)
      box(s*(desk/2-1),9,middle-3,4,.85,5.9,ivory)
      box(s*desk*.24,10.8,middle+2,5,3,.5,ink)
      plant(s*w*.21,middle+2)
    }
    const x=-w*.345
    round(x,3.17,middle,21,.18,21,'#83b5d1')
    round(x,5,middle,2,3.6,2,steel)
    round(x,6.9,middle,6,.58,6,ivory)
    for(const s of sides)for(const shift of [-5,0,5])chair(x+shift,middle+s*7,s)
    for(let i=0;i<3;i++){
      const tx=w*.275+i*8
      box(tx,8,middle,5,9.8,4,ivory)
      box(tx,10.5,middle+2.1,4,4,.35,glass,true)
      box(tx,6,middle+2.1,3,.45,.4,ink)
    }
  }else if(room==='stacks'){
    // 开放书库内使用错色书脊与两列通道。
    for(let i=-1;i<=1;i++){
      const x=i*w*.31, span=w*.245
      rug(x,middle,span+3,d*.36,'#c3b39e')
      for(const z of [back*.73,back*.33]){
        box(x,8.25,z,span,10,3,wood)
        for(let row=0;row<3;row++){
          box(x,3.5+row*3.1,z+.35,span+.5,.52,3.8,oak)
          const count=Math.floor(span/1.55)
          for(let j=0;j<count;j++){
            const h=1.65+((j*3+row)%5)*.22
            box(x+span*((j+.5)/count-.5),3.75+row*3.1+h/2,z+1.6,span/count-.2,h,1,paper[(j+row*2)%5])
          }
        }
        box(x,13.4,z+.2,span+1,.7,4,oak)
      }
    }
  }else if(room==='forum'){
    partition(0)
    for(const s of sides){
      const x=s*w*.25
      rug(x,middle,w*.36,d*.31,s<0?'#9dced1':'#a6bede')
      display(x,22)
      tableSet(x,middle,w*.26,4)
      plant(x+s*(w*.18),middle+4)
    }
  }else if(room==='reading'||room==='dining'){
    const count=w>=134?4:3
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*(w-7)/count
      if(room==='reading'){
        tableSet(x,middle,w/count-10,3)
        for(const s of sides){
          box(x+s*5,9.3,middle,.45,3.8,.45,steel)
          box(x+s*5,11.2,middle,4.8,.7,1.7,'#ffe1a4',true)
        }
      }else{
        round(x,5,middle,2.3,4,2.3,steel)
        round(x,7,middle,12,.8,12,oak)
        for(const s of sides){
          for(const t of sides)chair(x+s*4.5,middle+t*7,t,s===t?'#de9559':upholstery)
          round(x+s*2.8,7.58,middle,2.4,.4,2.4,ivory)
        }
      }
    }
  }else if(room==='counter'){
    for(let i=-1;i<=1;i++){
      const x=i*w*.31
      display(x,17)
      box(x,6.4,middle,w*.26,6.2,7,accent)
      box(x,9.55,middle,w*.27,.6,8,ivory)
      for(let j=-2;j<=2;j++)box(x+j*4.6,10,middle,3.7,.8,4.6,paper[j+2])
    }
  }else if(room==='stage'){
    display(0,w*.37)
    box(0,4.4,back*.76,w*.59,2.7,6.5,oak)
    box(w*.195,8,back*.76,5,5,4,accent)
    for(const s of sides)plant(s*w*.36,middle)
    for(let i=-5;i<=5;i++)if(i)for(let j=0;j<2;j++)chair(i*7,back*.43+j*5,1,j?accent:upholstery)
  }else{
    // 不同层使用不同开间数量。宿舍、机房、教室分别布置床柜、操作台、课桌。
    const bays=room==='beds'?4+n%2:room==='class'?2:2+n%2
    const span=(w-5)/bays
    for(let i=0;i<bays;i++){
      const x=(i-(bays-1)/2)*span
      if(i)partition(x-span/2)
      rug(x,middle,span-4,d*.32,i%2?'#b9cbde':'#a1c3cd')
      if(room==='beds'){
        for(const s of sides){
          const bx=x+s*(span/2-5)
          box(bx,4.8,middle,6.7,3.3,15,wood)
          box(bx,6.8,middle,6.6,1.2,14.8,ivory)
          box(bx,7.5,middle+2,6.6,.7,10.5,accent)
          box(bx,7.7,middle-5,5.7,1,3,ivory)
        }
        box(x,8.3,back+5,7,10,4,oak)
      }else if(room==='class'){
        display(x,span*.49)
        for(let j=-1;j<=1;j++){
          const cx=x+j*span*.28
          for(const z of [back*.69,back*.36]){
            table(cx,z,span*.22,3.7)
            chair(cx,z+4.2)
          }
        }
      }else{
        const lab=room==='lab'
        table(x,middle,span*.68,7,lab?ivory:oak)
        for(const s of sides){
          const tx=x+s*span*.16
          chair(tx,middle+6)
          if(lab&&s>0){
            box(tx,10,middle,7,5,5,'#98adbc')
            box(tx,10.8,middle+2.6,5,1.6,.3,glass,true)
            for(const dx of [-2,0,2])round(tx+dx,13.4,middle,1.1,2,1.1,steel)
          }else monitor(tx,middle-1)
        }
      }
    }
  }
}

// 设备坐标均相对于机位中心，底部贴合 y=3 的地板。返回值用于投影标签。
export function buildEquipment({box,round},dev,color){
  const off=dev.state==='离线',screen=off?'#647483':'#68eafa'
  const plate='#d8ebf2',body='#99b6cb',charcoal='#254564'
  if(dev.name==='新风机组'){
    box(0,3.6,0,21,1.2,12,steel)
    box(0,9,0,20,9.6,11,plate)
    box(0,13.75,0,20.6,.7,11.7,body)
    box(0,12.4,5.57,19,.8,.3,color,true)
    box(-3,8.6,5.56,12,5.8,.4,ink)
    for(let i=0;i<6;i++)box(-3,6.1+i*.95,5.88,11.5,.38,.55,body)
    box(6,8.6,5.65,5,5.8,.7,steel)
    box(6,9.7,6.1,3.5,1.6,.3,screen,true)
    for(const s of sides){
      const x=5*s
      round(x,14.2,0,9.6,.65,9.6,ivory)
      round(x,14.59,0,8.6,.25,8.6,ink)
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4
        box(x+Math.cos(angle)*2.47,14.85,-Math.sin(angle)*2.47,2.8,.25,.94,plate,false,angle+.37)
      }
      round(x,15,0,2.25,.6,2.25,color,true)
    }
    return 15.3
  }
  if(dev.name==='智能电表'){
    box(0,3.75,0,12,1.5,8,steel)
    box(0,11.8,0,11,15,7,plate)
    box(0,14,3.6,9.5,8,.85,charcoal)
    box(0,15,4.1,8.5,4,.18,screen,true)
    if(!off)for(let i=0;i<8;i++){
      const h=1+((i*3)%5)*.35
      box(i-3.5,13.4+h*.5,4.25,.62,h,.18,ink)
    }
    for(let i=0;i<4;i++)box(i*2-3,11.45,4.1,1.25,.88,.3,i===0?color:body,true)
    box(0,7.2,3.45,8.6,3.6,.65,body)
    for(let i=-2;i<=2;i++)box(i*1.5,7.2,3.9,.8,1.8,.46,steel)
    box(0,19.32,0,11.3,.84,7.35,color,true)
    return 19.74
  }
  if(dev.name==='网络机柜'){
    box(0,3.6,0,12,1.2,10,steel)
    box(0,13.4,0,11,18.4,9.4,charcoal)
    for(const s of sides)box(s*5.2,13.4,4.7,.72,18.4,1.1,body)
    for(let i=0;i<7;i++){
      const y=6.1+i*2.25
      box(0,y,4.82,9.7,1.95,.5,i%2?steel:'#406482')
      box(-1.55,y,5.14,5.1,.88,.25,ink)
      for(const dx of [1.7,2.7,3.7])box(dx,y,5.2,.53,.53,.25,dx===1.7?color:screen,true)
    }
    box(0,22.6,0,11.6,.8,10,plate)
    box(0,21.55,4.8,9.7,.8,.65,color,true)
    for(let i=-2;i<=2;i++)box(0,23.05,i*1.28,7.6,.2,.7,steel)
    return 23.15
  }
  // 环境监测仪有圆形防护百叶、探杆和面向通道的采集屏。
  round(0,3.6,0,10,1.2,10,steel)
  round(0,6.8,0,3,5.2,3,body)
  round(0,12,0,8.2,7,8.2,plate)
  box(0,12,3.7,6,4.6,1.3,charcoal)
  box(0,12,4.4,4.9,2.9,.25,screen,true)
  round(0,15.6,0,8.6,1.3,8.6,color,true)
  round(0,18,0,6.25,4,6.25,steel)
  for(let i=0;i<4;i++)round(0,16.7+i,0,8.8,.43,8.8,ivory)
  round(0,20.3,0,8.8,.8,8.8,plate)
  round(0,22,0,.72,3,.72,steel)
  round(0,23.5,0,1.3,.72,1.3,color,true)
  return 23.86
}
