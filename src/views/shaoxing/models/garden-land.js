import { stoneGray, trim, wood } from './garden-buildings.js'
export const lawn = 0x97b06a, tile = 0xd0c6ae, pool = 0x419993
const sides = [-1,1]
export const field = [[-60,-45],[60,-45],[60,45],[-60,45]]
export function landscape(m) {
  const { random, box, local, face, stone, rod, layer, slab } = m
  function base() {
    layer('底座',()=>{
      box(0,-3,0,119.3,1,89.3,0x43534c)
      box(0,-2,0,119.65,.19,89.65,0xcfa765)
      box(0,-1.81,0,120,1.44,90,0x737565)
    })
  }
  function ground(patches, surface=lawn) {
    layer('水面',()=>box(0,-.37,0,119.99,.37,89.99,pool))
    for(const [points,holes=[]] of patches) layer('台岸',()=>slab(points,-.39,.85,stoneGray,surface,holes))
  }
  function path(points,w=2,y=.85,c=tile) {
    for(let i=1;i<points.length;i++) {
      const [a,b] = points[i-1], [x,z] = points[i]
      local((a+x)/2,y,(b+z)/2,Math.atan2(z-b,x-a),()=>{
        box(0,-.02,0,Math.hypot(x-a,z-b)+w*.42,.06+i*.001,w,c)
      })
    }
  }
  function tree(x,z,h,y=.85,species='broad') {
    layer('园木',()=>local(x,y,z,random()*6.28,()=>{
      const pine = species==='pine', blossom = species==='plum'
      const colors = pine ? [0x21533c,0x30664f,0x498459] : blossom
        ? [0xb26961,0xe58677,0xf8b2a1] : [0x396344,0x618e48,0x8caa4e]
      const f = .46*h
      rod([0,0,0],[.02*h,f,0],.04*h,0x51372a,.024*h)
      for(let i=0;i<4;i++) {
        const t = i*2.28
        const dx = h*.19*Math.cos(t), dz = h*.19*Math.sin(t)
        const k = f + h*(i*.068+.058), r = h*(pine?.23:.27)
        rod([.02*h,f*.87,0],[dx,k,dz],.022*h,wood,.01*h,5)
        stone(dx,k,dz,r,pine?r*.46:r*.86,r,colors[i%2])
      }
      stone(.04*h,.86*h,0,.25*h,pine?.13*h:.2*h,.24*h,colors[2])
      stone(-.11*h,.76*h,.16*h,.18*h,.15*h,.21*h,colors[1])
    }))
  }
  function grove(x1,z1,x2,z2,count,h=9,y=.85,species) {
    for(let i=0;i<count;i++) tree(x1+random()*(x2-x1),z1+random()*(z2-z1),h*(.63+random()*.58),y,species)
  }
  function shore(loop,count=3,h=.83) {
    layer('驳岸',()=>loop.forEach(([x,z],i)=>{
      const [u,v] = loop[(i+1)%loop.length]
      const n = Math.ceil(Math.hypot(x-u,z-v)/count)
      for(let j=0;j<n;j++) {
        const r = count*(.22+random()*.61)
        stone(x+(u-x)*j/n,.33,z+(v-z)*j/n,r,h*(.7+random()*.76),r*.83,random()<.5?stoneGray:0x807f6a)
      }
    }))
  }
  function ripples(x,z,w,d,n=50) {
    layer('水面',()=>{
      for (let i=0;i<n;i++) {
        const X = x+w*(random()-.5), Z = z+d*(random()-.5)
        box(X,0,Z,.4+random()*1.8,.026,.09,random()<.5?0x91cdc0:0x6cb8b0)
      }
    })
  }
  function boat(x,z,angle) {
    layer('乌篷船',()=>local(x,0,z,angle,()=>{
      const hull = 0x3e271a
      box(0,-.05,0,4.45,.23,1.17,hull,wood)
      for(const s of sides) {
        box(0,.17,s*.58,4.55,.21,.11,hull)
        rod([s*2.18,.1,0],[s*3,.43,0],.59,hull,.29,5)
        for(let j=0;j<10;j++){
          const end = (i,a) => [s*a,.28+Math.sin(i*Math.PI/10)*.99,Math.cos(i*Math.PI/10)*.66]
          const a = s===1 ? .17 : 1.69, b = s===1 ? 1.69 : .17
          face(end(j,a),end(j,b),end(j+1,b),end(j+1,a),0x232d31)
          for (const x of [.17,.9,1.69]) rod(end(j,x),end(j+1,x),.036,0x977858,.036,4)
        }
      }
      rod([1.51,.52,.34],[3.46,.025,1.4],.041,wood,.079)
      stone(2.03,.91,0,.26,.39,.22,0x31566c)
      stone(2.03,1.34,0,.14,.16,.15,0xc59068)
      rod([2.03,1.42,0],[2.03,1.55,0],.29,0xd7b261,.048,9)
    }))
  }
  // A segmented vault, actual stone treads and a stepped parapet, built
  // along local X. A 90 degree turn spans an east-west canal.
  function bridge(x,z,{angle=0,span=15,w=3.15,rise=2.55,n=20}={}) {
    layer('拱桥',()=>local(x,.85,z,angle,()=>{
      const step = span/n
      const arch = t => rise*(1-t*t)
      const open = t => (rise+.49)*Math.sqrt(Math.max(0,1-2.01*t*t))-1.34
      for(let i=0;i<n;i++) {
        const a = (i-n/2)*step, b = a+step
        const bottom = u => open(u*2/span)
        const top = arch((a+b)/span)
        const front = w/2
        const c = i%2 ? 0x9c988e:0xaaa79a
        const left = [a,bottom(a),front],right=[b,bottom(b),front]
        const leftBack = [a,bottom(a),-front],rightBack=[b,bottom(b),-front]
        face(left,leftBack,rightBack,right,c)
        for(const s of sides) {
          const Z=s*front
          const p=[a,bottom(a),Z], q=[b,bottom(b),Z], r=[b,top,Z], t=[a,top,Z]
          if(s>0) face(p,q,r,t,c)
          else face(q,p,t,r,c)
          rod(p,q,.112,trim,.112,5)
          const H = u => arch(u*2/span)+.95
          rod([a,H(a),Z],[b,H(b),Z],.092,trim,.092,5)
          if(i%2===0 || i===n-1) {
            const X=i===n-1?b:a
            box(X,top-.22,Z,.24,H(X)-top+.38,.25,trim)
            stone(X,H(X)+.16,Z,.19,.19,.19,stoneGray)
          }
        }
        box((a+b)/2,top-.61,0,step+.003,.68,w+.19,stoneGray,trim)
      }
    }))
  }
  return { base,ground,path,tree,grove,shore,ripples,boat,bridge }
}
