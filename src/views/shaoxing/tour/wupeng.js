// 船体沿局部 +X 指向船首。各段截面从吃水线下收至黑漆船舷，再铺甲板。
const {sin,cos,PI,abs}=Math
const ink=0x22282a,oak=0x784628,bamboo=0xbd955d,skin=0xe1a479
const planks=[0x503425,0x493027,0x422922,0x633d2a]
const suits=[0x285d71,0x386578,0x7f4436]

function hull({face,beam,box,turn}) {
  const section=(i,level)=>{
    const u=i/13, end=abs(u),bow=end**4
    const width=(.719-.32*bow-.16*end**8)*[.62,.88,.98,1,1.04,1][level]
    const x=(3.49-[.53,.36,.23,.16,.11,.12][level])*u
    const y=[-.24,-.105,.096,.29,.374,.419][level]+bow*.338
    return [x,y,width]
  }
  for(let i=-13;i<13;i++){
    for(const side of [-1,1]){
      const edge=(j,k)=>{const [x,y,z]=section(j,k);return [x,y,z*side]}
      for(let k=0;k<5;k++) {
        const p=[edge(i,k),edge(i+1,k),edge(i+1,k+1),edge(i,k+1)]
        face(side>0?p:p.reverse(),k===4?ink:planks[k])
      }
      beam(edge(i,5),edge(i+1,5),.071,.061,ink)
      beam(edge(i,3),edge(i+1,3),.018,.022,0xbc7838)
    }
    const [x,y,w]=section(i,5),[u,v,h]=section(i+1,5)
    face([[x,y,w],[u,v,h],[u,v,-h],[x,y,-w]],i%3?0x875637:0x995f38)
  }
  for(const s of [-1,1]){
    const edge=(k,t)=>{const [x,y,z]=section(s*13,k);return [x,y,z*t]}
    for(let k=0;k<5;k++){
      const p=[edge(k,1),edge(k,-1),edge(k+1,-1),edge(k+1,1)]
      face(s>0?p:p.reverse(),ink)
    }
    beam(edge(5,-1),edge(5,1),.084,.084,oak)
    for(let i=0;i<6;i++)box(-1.8+i*.72,.419,s*.61,.066,.126,.07,oak)
    for(let i=0;i<5;i++){
      const x=2.55+i*.129
      box(s*x,.409+.36*(x/3.37)**4,0,.114,.025,1.05-.12*i,i%2?bamboo:oak)
    }
  }
  box(2.46,.483,0,.074,.17,.074,oak)
  box(2.46,.633,0,.184,.054,.072,ink)
  // 艏部的缆绳盘在系柱下，船首两侧沿舷钉住竹制压条。
  for(let k=0;k<4;k++){
    const pt=t=>[2.46+cos(t)*(.105+k*.034),.546+k*.009,.023+sin(t)*(.083+k*.024)]
    for(let i=0;i<16;i++)beam(pt(i*PI/8),pt((i+1)*PI/8),.032,.031,k%2?bamboo:0xd6b77a)
  }
  for(const s of [-1,1]){
    beam([2.22,.485,s*.646],[3.29,.734,s*.294],.033,.035,0xc59459)
    turn(1.94,.447,s*.62,[[0,.047],[.086,.055],[.136,.038]],8,0x9c3924)
  }
  for(const x of [-.92,.9]){
    box(x,.487,0,.262,.106,1.13,0x79422a)
    box(x,.582,0,.29,.041,1.14,0xb77846)
  }
  box(3.268,.752,0,.084,.048,.493,0xc19458)
  box(3.298,.712,0,.08,.05,.46,0xa63126)
}

function awning({beam,face,box},x,w) {
  const vertex=(u,j,r=1)=>[x+w*u,.49+1.04*r*sin(j*PI/16),.682*r*cos(j*PI/16)]
  for(let j=0;j<16;j++) {
    for (const r of [1,.978]) {
      const p=[vertex(0,j,r),vertex(1,j,r),vertex(1,j+1,r),vertex(0,j+1,r)]
      face(r===1?p:p.reverse(),r!==1?0x93623f:j%4===2?0x313536:0x242b2c)
    }
    for (const u of [0,.105,.5,.895,1]) {
      const edge=u===0||u===1
      beam(vertex(u,j),vertex(u,j+1),edge?.044:.024,edge?.045:.027,edge?bamboo:0x907448)
    }
  }
  for(const s of [-1,1]) {
    box(x+w/2,.45,s*.673,w,.07,.052,ink)
    box(x+w/2,.483,s*.558,w-.12,.12,.18,0x693a28)
  }
}

function boatman({beam,turn,box,treeHead},coat){
  // 船老大坐在艄板上，右手扶舵，左手随桨柄。箬笠分出竹骨与深色帽沿。
  box(-2.38,.46,0,.41,.125,.89,oak)
  turn(-2.38,.552,0,[[0,.172],[.133,.202],[.404,.224],[.506,.191],[.56,.12]],10,coat,.87)
  turn(-2.38,1.09,0,[[0,.085],[.081,.078],[.108,.115],[.266,.135]],10,skin)
  turn(-2.399,1.315,0,[[0,.14],[.101,.137],[.141,.066]],10,ink)
  turn(-2.38,1.361,0,[[0,.302],[.025,.314],[.116,.134],[.151,.044]],16,0xddaf62)
  turn(-2.38,1.355,0,[[0,.31],[.014,.321]],16,0x886333)
  for(let i=0;i<12;i++){
    const a=i*PI/6
    beam([-2.38,1.51,0],[-2.38+.30*cos(a),1.398,.30*sin(a)],.008,.009,bamboo)
  }
  for(const s of [-1,1]){
    box(-2.259,1.274,s*.045,.017,.015,.028,ink)
    beam([-2.35,.634,.108*s],[-2.07,.807,.169*s],.158,.17,ink)
    beam([-2.07,.807,.169*s],[-1.853,.516,.176*s],.12,.117,0x343a40)
    box(-1.833,.471,.176*s,.208,.074,.126,ink)
    const elbow=[-2.419,.855,.241*s]
    const hand=s>0?[-2.274,.74,.322]:[-2.365,.815,-.392]
    beam([-2.37,1.029,.134*s],elbow,.132,.121,coat)
    beam(elbow,hand,.097,.093,coat)
    treeHead(...hand,.055,.06,skin)
  }
  beam([-2.275,.74,.322],[-3.48,-.153,.774],.056,.061,oak)
  beam([-3.25,.017,.69],[-3.52,-.19,.793],.105,.075,0x553a2d)
  box(-2.32,.47,-.59,.059,.235,.059,oak)
  turn(-2.32,.672,-.59,[[0,.057],[.044,.057]],8,bamboo)
}

export function drawFleet(m) {
  suits.forEach((coat,i)=>m.part('乌篷船 · '+(i+1),()=>{
    hull(m)
    awning(m,-1.66,1.38)
    awning(m,.31,1.42)
    boatman(m,coat)
  }))
}
