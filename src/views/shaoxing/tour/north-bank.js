import { quarter,ground,wood,stone } from '../models/old-quarter.js'

// 八字桥北侧的景深补景。沿已有 8 m 宽的延长河道布置，保留沿河步道与已知楼宇的位置。
export const northBank={
  channel:{x:0,z:-80,w:8,h:68},
  draw(target,occupy){
    const m=quarter('稽山河北段',21413)
    const {part,box,turn,place,pick,beam}=m
    part('北河沿 · 石岸和临水人家（远景示意）',()=>{
      for(const s of [-1,1]) {
        // 岸墙和压顶沿着原有模型的尽头接出。
        place(s*4,0,-80,Math.PI/2,()=>m.quay(68))
        box(s*6.57,ground+.002,-80,4.94,.021,68,0xbdb9ab)
        for(let i=0;i<7;i++) {
          const z=-51.5-i*9.43+(s<0?1:0)
          const x=s*(14.3+m.random()*1.51)
          if(occupy(x,z,3.25))continue
          occupy(x,z,5,true)
          const h=pick([3.64,5.95,6.66,7.12])
          place(x,ground,z,-s*Math.PI/2,()=>{
            m.hall(8.56,8.9,h,3)
            for(const a of [-1,1]){
              const height=h+1.42
              box(a*4.19,h-.11,0,.27,1.53,5.4,0xe6e1d0)
              box(a*4.19,height,0,.43,.181,5.62,0x384348)
              if(i%2)continue
              beam([a*3.42,3.26,4.38],[a*3.42,3.26,5.5],.089,.09,wood)
              m.lantern(a*3.42,3.26,5.31)
            }
          })
        }
        for(const z of [-49,-65,-81,-97,-108]){
          const x=s*4.5
          box(x,ground,z,.32,.53,.32,pick(stone))
          turn(x,ground+.5,z,[[0,.27],[.135,.18]],8,0x928978)
          if(z===-65||z===-97)continue
          const depth=z+(s>0?-5.2:1.3)
          m.tree(s*5.92,depth,6.27+m.random()*2.26,true)
          occupy(s*5.92,depth,1.3,true)
        }
        for(let i=0;i<4;i++)box(s*(4.04-.308*i),ground-.4-.219*i,s>0?-71:-59,.354,.35,3.19,pick(stone))
      }
    })
    for(const mesh of [...m.root.children])target.add(mesh)
  }
}
