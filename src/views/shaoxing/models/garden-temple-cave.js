import { maitreya } from './garden-maitreya.js'
import { field } from './garden-land.js'
import { stoneGray, trim } from './garden-buildings.js'
const sides=[-1,1], {sin,cos,PI}=Math
const beam=0x582b26, copper=0x986941, columns=0x823027, yellow=0xdfaf55

// The facade narrows in five successive stages against a natural rock canopy.
// Reference image 2, https://sxwg.sx.gov.cn/art/2024/5/7/art_1651026_59015937.html
function frontage(m) {
  const {box,local,rod,sign,layer,lantern,roof,carving}=m
  layer('佛阁 · 五重檐',()=>{
    const widths=[27,23.6,19.2,14.7,10.44]
    const captions=['','大雄寶殿','三生聖跡','彌勒洞天']
    widths.forEach((w,i)=>{
      const base=2.14+i*4.12, z=-10-i*1.57, level=base+3.97
      const span=w/5
      for(const s of sides) {
        box(s*(w/2+.23),base,z-2.54,.54,4.15,5.3,0x7d4d35)
        const length=32+z
        box(s*(w/2+.28),base,z-length/2,.64,4.1,length,0x745342)
      }
      box(0,level-.48,z,w+.43,.48,.7,beam)
      box(0,level-.21,z+.37,w+.64,.13,.12,copper)
      box(0,level-.51,z+.38,w+.31,.075,.09,yellow)
      for(let bay=0;bay<5;bay++) {
        const X=(bay-2)*span
        if (i===0 && bay===2) {
          for(const s of sides) {
            box(s*2.51,base,z-1.25,.17,3.59,2.47,columns)
            for(const y of [.47,2.75]) box(s*2.41,base+y,z-1.25,.046,.098,2.23,copper)
          }
          continue
        }
        box(X,base,z-.11,span,3.67,.22,0x36221e)
        box(X,base+.2,z+.02,span,.52,.08,beam)
        box(X,base+.83,z+.04,span-.41,2.42,.082,i<2?0x272d2a:0x77a2a0)
        for(let j=0;j<13;j++) box(X+(j/12-.5)*(span-.42),base+.77,z+.09,j%3?.044:.097,2.53,.073,beam)
        for(let j=0;j<9;j++) box(X,base+.76+j*.317,z+.11,span-.35,j%3?.032:.077,.068,beam)
        if(i>0) {
          box(X,base+.62,z+.48,span,.13,.17,copper)
          for(let j=0;j<12;j++) box(X+(j/12-.5)*span,base,z+.47,.073,.62,.097,beam)
        }
      }
      for(let j=0;j<=5;j++) {
        const x=(j-2.5)*span
        rod([x,base,z+.26],[x,level,z+.26],.187,columns,.166,10)
        box(x,base,z+.26,.49,.25,.51,stoneGray)
        for(let k=0;k<3;k++) {
          box(x,level-.77+.17*k,z+.34+k*.13,.45+.35*k,.126,.42,beam)
          box(x,level-.71+.17*k,z+.45+k*.11,.22,.146,.53+.32*k,copper)
        }
      }
      if (i===0) for(const s of sides) lantern(s*3.21,level-.32,z+.97)
      if(captions[i]) {
        const plaqueWidth=i===1?6.12:i===2?4.08:3.55
        box(0,base+1.08,z+.43,plaqueWidth,1.61,.18,yellow)
        box(0,base+1.18,z+.51,plaqueWidth-.18,1.42,.13,i===1?0xe7ce99:i===2?0x25312a:0x222956)
        sign([...captions[i]].reverse().join(''),0,base+1.86,z+.575,plaqueWidth-.41,1.21,i===1?'#241812':'#ffe49d')
      }
      if(i===4) {
        box(0,base+.46,z+.51,1.68,2.78,.21,yellow)
        box(0,base+.54,z+.61,1.52,2.62,.12,0x222957)
        sign('逍遙樓',0,base+1.84,z+.67,1.24,2.53,'#ffdfa4',true)
      }
      const W=w/2+1.49
      function p(x,t) {
        const kick=1.61*Math.abs(x/W)**9
        return [x,level+kick*(1-t*.75)+t*.47+t*t*.51,z+2.71-t*5.54]
      }
      const n=Math.round(W*7.6)
      for(let j=0;j<n;j++) {
        const x=W*(2*j/n-1),u=W*(2*(j+1)/n-1)
        for(let k=0;k<3;k++){
          const a=p(x,k/3),b=p(u,k/3),c=p(u,(k+1)/3),d=p(x,(k+1)/3)
          const below=([x,y,z])=>[x,y-.18,z]
          const cTile=[0x44483a,0x555645,0x364138,0x686a48,0x4f5944][(j*7+k)%5]
          const quad=(A,B,C,D,c)=>m.face(A,B,C,D,c)
          quad(a,b,c,d,cTile)
          quad(below(d),below(c),below(b),below(a),beam)
          if(!k) quad(below(a),below(b),b,a,0x726545)
          if(!j) quad(a,d,below(d),below(a),beam)
          if(j===n-1) quad(b,below(b),below(c),c,beam)
          rod(a,d,.058,0x858064,.057,4)
        }
        const [X,Y,Z]=p(x,0)
        rod([X,Y-.144,Z],[X,Y-.146,Z+.123],.077,0x958258,.084,6)
      }
      for (const s of sides){
        const [X,Y,Z]=p(s*W,0)
        rod([X,Y,Z],[X+.45*s,Y+.86,Z+.15],.12,copper,.04)
        carving(X,Y+.12,Z,.17,.23,.18,yellow)
      }
      if (i===4) local(0,level+.97,z-6,0,()=>roof(0,w+2,10.47,3.51))
    })
  })
}
function cliff(m){
  const {layer,box,face,random,tree,stone}=m
  const stoneColors=[0x777262,0x706556,0x8d8270,0x806f5b,0x867862,0x6a6054]
  layer('岩壁 · 石城山',()=>{
    const n=96,steps=26
    const rows=[]
    // Continue the exposed ridge to a weathered back slope. Leave the first
    // four metres of the crown planar for the tree roots.
    function backSlope([x,y,z]){
      const cap=[x,y,z-4]
      const rear=[cap]
      for(let k=1;k<=11;k++){
        const t=k/11
        const fissure=sin(1.26*x+t*3)+.65*cos(.6*x-t*5)
        rear.push([x,.85+(y-.85)*(1-t**1.52),cap[2]-(43+cap[2])*t+fissure*sin(t*PI)*.53])
      }
      return rear
    }
    for(let i=0;i<=n;i++){
      const x=116*(i/n-.5)
      const h=37-14*Math.abs(x)/58+2.6*sin(.36*x)+random()*2
      const row=[]
      for(let j=0;j<=steps;j++){
        const t=j/steps,y=.82+t*h
        const z=Math.max(-34,-15-1.32*Math.max(0,15-Math.abs(x)))+
          (3.5*sin(.32*x+t*.68)+1.43*cos(.67*x+t*3)+1.54*random()-3*t)*Math.min(1,Math.abs(x)/15)
        row.push([x+.47*random(),y,Math.abs(x)<13 && y<21.5 ? -35.4 : z])
      }
      rows.push(row)
      if(i===0)continue
      const prev=rows[i-1]
      for(let j=0;j<steps;j++) {
        const color=stoneColors[(i*9+Math.floor(2*random())+Math.floor(j/7))%6]
        face(prev[j],row[j],row[j+1],prev[j+1],color)
        if(random()<.066 && Math.abs(x)>16) {
          const [a,b,c]=row[j]
          stone(a,b,c,.65+random(),.3+random()*.49,.61,0x526939)
          for(let l=0;l<4;l++) stone(a-.68+random(),b-.28,c+.21,.41,.51+random()*.79,.37,0x758943)
        }
      }
      const A=prev.at(-1),B=row.at(-1),a=backSlope(A),b=backSlope(B)
      face(A,B,b[0],a[0],0x647643)
      for(let k=1;k<b.length;k++) {
        face(a[k-1],b[k-1],b[k],a[k],k<3?0x687947:stoneColors[(k*3+i)%6])
      }
      if(i===1||i===n) {
        const edge=i===1?prev:row,back=i===1?a:b
        for(let j=0;j<steps;j++){
          const v=edge[j],u=edge[j+1]
          const P=[v,u,[u[0],u[1],back[0][2]],[v[0],v[1],back[0][2]]]
          face(...(i===1?P:P.reverse()),stoneGray)
        }
        for(let j=1;j<back.length;j++) {
          const u=back[j-1],v=back[j],p=[u[0],.85,u[2]]
          const q=[v[0],.85,v[2]]
          if(j===back.length-1) m.tri(p,...(i===1?[u,v]:[v,u]),stoneGray)
          else face(...(i===1?[p,u,v,q]:[p,q,v,u]),stoneGray)
        }
      }
      // Use the midpoint of this sloping cap, not the taller endpoint.
      // A short embedded root covers the trunk's full width on steep sections.
      if(i%2===0) tree((A[0]+B[0])/2,(A[2]+B[2])/2-2.7,
        4.8+2*random(),(A[1]+B[1])/2-.24,'pine')
    }
    for(const s of sides)for(let i=0;i<6;i++) {
      const x=(13.8-1.35*i)*s,y=2+4.1*i,z=-11-i*1.58
      for(let j=0;j<4;j++) {
        const r=3.8+random()*2
        stone(x+s*(j+2.3),y+1,z-6,r,6.25,6.8,stoneColors[(i+j)%6])
        stone(x+s*(j+2.7),y+2,z-2.6,2.3,1.2,.92,0x5a7631)
      }
    }
    box(0,2,-34.6,26,22,.64,0x826547)
  })
}
function grotto(m) {
  const {layer,local,rod,box,stone,carving}=m
  local(0,2.14,-28.65,0,()=>{
    layer('石窟 · 身光与头光',()=>{
      for(const [y,r,z] of [[7.4,7.4,-3.94],[13.07,4.33,-2.87]]) {
        const disc=(rad,front,color)=>rod([0,y,z-.35],[0,y,z+front],rad,color,rad,64)
        disc(r,0,0xa01912)
        disc(r-.33,.04,0xedc67a)
        disc(r-.6,.08,0x7b2118)
        disc(r-.72,.12,0xb62713)
        for(let i=0;i<47;i++){
          const a=i*PI/46
          stone(r*cos(a),y+r*sin(a),z,.18,.32,.16,yellow)
        }
      }
      box(0,18.98,2.47,17,.4,17.9,beam)
      for(const s of sides){
        box(9*s,0,2.2,.81,19,16.8,0x8d5c37)
        for(let i=0;i<5;i++) {
          const z=3.4+i*1.22
          box(s*7.3,0,z,1.11,1.12,1.21,beam)
          carving(s*7.3,1.38,z,.39,.36,.43,yellow)
          carving(s*7.3,1.97,z,.21,.41,.25,yellow)
          carving(s*7.3,2.48,z,.19,.24,.18,yellow)
        }
      }
    })
    maitreya(m)
  })
}
export function dafu(m) {
  const {ground,hall,grove,box,roof,stairs,rod,layer,local,tree}=m
  ground([[field]])
  cliff(m)
  layer('天王坪与石栏',()=>{
    for(let i=-12;i<=12;i++)for(let j=0;j<21;j++) {
      box(i*2.3,.85,-8+j*2.2,2.284,.045,2.187,((i*j)%3)?0xb1a995:0xb9b09d)
    }
    box(0,.85,-21,29,1.29,28,stoneGray,trim)
    stairs(0,.895,-7,8.5,1.245,8)
    for(const s of sides) {
      for(let j=0;j<=8;j+=2) {
        const z=-7+j*.32,y=2.14-j*1.245/8
        box(s*4.21,y-.17,z,.27,1.19,.27,trim)
        m.carving(s*4.21,y+1.1,z,.2,.22,.2,trim)
      }
      rod([s*4.21,3.01,-7],[s*4.21,1.76,-4.44],.103,trim)
      for(let j=0;j<8;j++) {
        const X=s*(4.22+1.38*j)
        box(X,2.11,-7.18,.25,1.11,.27,trim)
        box(X,2.35,-7.18,1.42,.42,.11,stoneGray)
        box(X,2.88,-7.18,1.42,.16,.19,trim)
      }
    }
  })
  frontage(m)
  grotto(m)
  for(const s of sides) {
    hall(s*34,4,{w:21,d:8,angle:s*PI/2,wall:0xe5a846,color:columns})
    grove(s*49,-1,s*51,37,20,12,.85,'pine')
    grove(s*21,22,s*23,39,9,8)
    for (const z of [7,19,31]) {
      const x=s*13
      rod([x,.87,z],[x,2,z],.34,stoneGray,.19)
      box(x,2,z,.87,.68,.87,trim)
      local(x,2.75,z,0,()=>roof(0,1.48,1.48,.49))
    }
    for (const z of [-4,2,9,15]) tree(s*21,z,11)
  }
}
