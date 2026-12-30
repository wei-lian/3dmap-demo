import { stoneGray } from './garden-buildings.js'
import { field } from './garden-land.js'

// Sloping, fractured stone faces, lofted from successively displaced sections.
// Heights describe inferred profiles, not survey vertices.
function rocks({random,face,tri,layer}) {
  const palette = [0xa78e78,0x8b7763,0x9e8169,0x7e6c5f,0x968375,0xa79c85]
  return (x,z,sections,crown=0x948662) => layer('采石遗迹',()=>{
    const n=13, angles=Array.from({length:n},(_,i)=>2*Math.PI*(i+random()*.6)/n)
    const pigment=angles.map(()=>Math.floor(random()*palette.length))
    const rings = sections.map(([h,w,d,dx=0,dz=0]) => angles.map(a=>[
      x+dx+Math.sin(a)*w*(.89+.21*random()),h,z+dz+Math.cos(a)*d*(.89+.21*random())
    ]))
    for(let i=0;i<n;i++) {
      const j=(i+1)%n
      for(let k=1;k<rings.length;k++) {
        const low=rings[k-1], high=rings[k]
        const c=palette[(pigment[i]+Math.floor(random()*2))%palette.length]
        face(low[i],low[j],high[j],high[i],c)
      }
      const last=rings.at(-1)
      const [h,,,dx=0,dz=0] = sections.at(-1)
      tri(last[i],last[j],[x+dx,h+.18,z+dz],crown)
      tri(rings[0][j],rings[0][i],[x,sections[0][0],z],palette[2])
    }
  })
}

// The supplied 720yun views 128960052 / 128960050 / 128969426 show a small
// quarry pool, a narrow path, and parallel inclined stone fins on the skyline.
export function yangshan(m) {
  const { ground,slab,tree,grove,stone,random,rod,path,ripples,box,local }=m
  const blade=rocks(m)
  const pond=[[-15,-17],[-7,-21],[3,-20],[11,-15],[13,-5],[11,0],[13,12],[10,22],[1,23],[-10,18],[-16,3],[-13,-5]]
  ground([[field,[pond]]],0xa49d72)
  m.layer('水面',()=>slab(pond,.01,.018,0x3b7570,0x2e6a64))
  ripples(-2,1,20,34,48)
  // Tall south-facing fins with tapering crowns.
  const crowns = [9,16,12,23,27,33,28,31,22,18,20,24,18,15,19,12]
  crowns.forEach((h,i)=>{
    const x=-48+i*6.37, z=-31+3*Math.sin(i*.9)
    blade(x,z,[[.45,10,8.5],[h*.3,8,6.34,.95],[h*.8,5.16,4.7,2.4],[h,3,2.5,4.15]],0x887968)
    if (i%2===0) tree(x+2,z+1,3.25,h,'pine')
  })
  for(const s of [-1,1]) {
    for(let i=0;i<9;i++) {
      const x=(25+random()*5)*s,z=-20+i*5.8
      const h=5+random()*11
      blade(x,z,[[0,10,7],[3,9,5,.23],[h*.86,6.1,3.2,1.45],[h,3.2,2.6,2.22]])
      if(i%2===0) tree(x+2,z,4.75,h)
    }
    for(let i=0;i<6;i++) {
      const x=(42+random()*6)*s,z=-20+i*9
      blade(x,z,[[0,10,9],[3.6,9,7],[7+random()*4,5.36,4.94,.72]])
    }
    grove(51*s,-22,55*s,33,20,8)
    grove(20*s,35,52*s,41,12,5.85)
  }
  for(let i=0;i<18;i++) {
    const x = -17.6+1.1*Math.sin(i*.62), z=-14+i*1.91
    blade(x,z,[[0,3,2.26],[4.1,2.72,2.15,-.38],[5.12+random()*2,1.93,1.42,-.91]],0xbcab82)
  }
  const track=[[-10,41],[0,32],[12,27],[15,11],[13,0],[15,-6],[12,-16],[4,-22],[-4,-22]]
  path(track,2.4,.85,0x9d8b76)
  track.slice(1).forEach(([x,z],i)=>{
    const [u,v]=track[i],l=Math.hypot(x-u,z-v),steps=Math.ceil(l/.72)
    local(u,0,v,Math.atan2(z-v,x-u),()=>{
      for(let j=0;j<steps;j++) for(const s of [-1,1]) {
        box((j+.5)*l/steps,.88,s*.52,l/steps-.03,.077,1,random()>.5?stoneGray:0xac9e8d)
      }
    })
  })
  for(let i=0;i<68;i++) {
    const [x,z]=pond[i%pond.length], r=.15+random()*.76
    stone(x+random()-.5,.37,z+random()-.5,r,r*.82,r*1.42,stoneGray)
  }
  for(let i=0;i<82;i++) {
    const x=16.85+random()*2,z=-8+random()*22,h=1.46+random()*1.19
    rod([x,.82,z],[x+.24,h,z],.028,0xceae63,.016,4)
    stone(x+.27,h+.14,z,.063,.29,.063,0xe1c485)
  }
  for(const [x,z,h] of [[-6,-21,8],[-19,24,7],[3,28,4],[23,29,5],[32,15,8],[-18,34,6]]) tree(x,z,h)
}

// Two different crossings in the 720yun views 128970544 and 128962792.
// This study places representative spans end to end, not at a measured interval.
export function qian(m) {
  const {ground,ripples,grove,box,stone,bridge,layer,rod,random,boat,path} = m
  ground([[[[-60,-45],[60,-45],[60,-29],[35,-32],[11,-29],[-12,-26],[-60,-30]]]])
  grove(-53,-41,55,-36,36,8)
  path([[-57,-32],[-12,-30],[28,-35],[56,-32]],2.36)
  const stones=[0x9a7f6a,0x907765,0x988774,0x836f62]
  const tint=()=>stones[Math.floor(random()*stones.length)]
  for(let i=0;i<63;i++) {
    const x=-56+random()*112
    stone(x,.69,-31+random()*2.25,.63+random(),1.12+random(),1.43,0x78943e)
  }
  layer('条石平桥',()=>{
    for(const [start,end,n] of [[-60,-24,10],[-15,11,7],[29,60,8]]) {
      const span=(end-start)/n
      for(let i=0;i<n;i++) {
        const x=start+i*span
        for(let k=0;k<3;k++) box(x+.58,-.17+.225*k,0,1.16-.08*k,.225,1.82,tint())
        for(let k=0;k<4;k++) box(x+span/2,.5,(k-1.5)*.415,span-.023,.36+random()*.025,.405,tint())
      }
    }
  })
  layer('石阶与高跨',()=>{
    for(const s of [-1,1]){
      for(let i=0;i<6;i++){
        const x=-19.5+s*(4.32-i*.41),y=.88+.194*i
        box(x,-.12,0,.41,y+.12,1.69,tint())
        box(x,y,0,.416,.149,1.76,tint())
      }
      box(-19.5+s*1.9,-.24,0,.49,1.87,1.67,tint())
      for (let i=0;i<3;i++) box(-19.5+s*1.77,1.26+i*.19,0,.71+i*.23,.19,1.72,tint())
    }
    for(let i=0;i<4;i++) box(-19.5,1.83,(i-1.5)*.421,4.15,.33,.419,tint())
  })
  bridge(20,0,{w:1.91,span:18,n:26,rise:2.77})
  // Stepping stones and independent posts beside the navigation channel.
  for(let i=0;i<8;i++) {
    const x=-52+i*14
    rod([x,0,-24],[x,.6,-24],.122,0x755e49,.106)
  }
  ripples(0,7,110,62,593)
  boat(2,4,-.47)
  boat(43,-12,.37)
}

// https://www.kq.gov.cn/art/2019/11/25/art_1504948_40488782.html
// Narrow-footed Yun Gu, a carved figure in a cliff niche and the lotus plaza.
export function keyan(m) {
  const { ground,tree,grove,pavilion,stone,box,rod,path,ripples,boat,layer,local }=m
  const tower=rocks(m)
  const shore=[[-60,-45],[60,-45],[60,17],[35,15],[28,20],[4,23],[-17,19],[-43,12],[-60,14]]
  ground([[shore]])
  tower(-22,-3,[[0,4.5,3.7],[2,2.34,1.42],[6,2.56,1.93,.56],[12,4.19,3.41,0],[22,6.17,4.68,-1],[28,5.56,4.32,-.18],[31,4.84,3.84,.68]])
  tree(-21,-3,4.92,31,'pine')
  tree(-23,-4,3.6,31,'pine')
  for(let i=0;i<10;i++) {
    const x=-50+i*11.1, h=10+5*Math.sin(i*.75)
    tower(x,-32,[[0,8.7,8],[h*.75,7.8,7],[h,6.31,5.55,1]])
    tree(x,-32,6,h)
  }
  for(const s of [-1,1]) {
    tower(16+s*7,-14,[[0,4.82,6],[7,4.48,5.8],[13,4.16,4.56],[19,3.13,3.98,-s*2]])
  }
  tower(16,-20,[[0,9.76,6],[12,9.13,5],[17,9.17,5.1],[22,4.38,3]])
  tower(16,-13,[[14.5,5.34,3.2],[17.46,7.1,4.3],[20,5.71,3.32]])
  layer('天工石佛',()=>local(16,1.1,-12,0,()=>{
    const stone = m.carving
    const c=0xc3a67f, d=0x8c7058
    box(0,-.25,0,8,.6,7,stoneGray)
    rod([0,.35,0],[0,1.76,0],3.42,d,3.11,12)
    for(let i=0;i<14;i++) stone(Math.sin(i*.449)*2.79,1.73,Math.cos(i*.449)*2.79,.93,.45,.86,c)
    stone(0,2.77,0,3.58,1.82,2.81,c)
    rod([0,3.69,0],[0,7.26,0],2.32,c,1.89,11)
    stone(0,7.01,0,2.41,1.28,1.61,c)
    stone(0,9.19,.2,1.51,1.84,1.53,c)
    stone(0,10.49,.2,1.57,.86,1.42,d)
    stone(0,9.26,1.71,.16,.36,.19,c)
    stone(0,8.75,1.68,.31,.052,.09,d)
    for(const s of [-1,1]) {
      stone(s*1.51,9,.15,.19,.63,.27,c)
      stone(s*.47,9.41,1.66,.28,.054,.077,d)
      rod([s*1.74,7.01,0],[s*2.61,4.65,1.21],.83,c,.66)
      rod([s*2.61,4.65,1.21],[s*.58,4.02,2],.71,c,.46)
      stone(s*.52,4.06,2,.67,.33,.51,c)
    }
  }))
  path([[-54,7],[-25,11],[-4,8],[17,6],[45,9],[55,6]],4)
  path([[16,-9],[16,17]],5)
  rod([0,.86,9],[0,1.09,9],6.46,stoneGray,6.44,24)
  for(let i=0;i<16;i++) local(0,1.09,9,i*Math.PI/8,()=>stone(0,0,3.75,1.16,.4,2.4,0xe3d9be))
  stone(0,1.15,9,2.14,.58,2.14,0xb59763)
  pavilion(41,-7,{r:3.8,n:6})
  grove(49,-22,54,3,11,9)
  grove(-52,-21,-40,1,13,9)
  grove(-8,-12,2,-1,6,6)
  ripples(0,33,110,19,135)
  boat(-32,24,.26)
  boat(27,33,-.11)
}
