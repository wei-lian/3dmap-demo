import { trim, stoneGray, wood, vermilion } from './garden-buildings.js'
import { field } from './garden-land.js'

// Quarry walls are made of full-depth stone outcrops. The recessed passages
// are genuine holes, so a low camera can enter the cliff from the water.
function geology({ layer,local,slab,stone,tree,random,face }) {
  const palette = [0x827969,0x909083,0x807e6e,0x706855,0x958875,0x958671]
  function bank(x1,x2,front,back,height) {
    layer('岩壁',()=>{
      const n = Math.ceil((x2-x1)/3), w=(x2-x1)/n
      for(let i=0;i<n;i++) {
        const a=x1+i*w, b=a+w
        const h=typeof height==='number'?height:height((i+.5)/n)-random()*1.73
        const z=front+random()*3, c=palette[Math.floor(random()*palette.length)]
        slab([[a,back],[b,back],[b,z-.91],[b-w*.57,z],[a,z-.73]],-.24,h,c,0x71824f)
        for(let j=0;j<7;j++) {
          const y=(j+.6)*h/8
          stone(a+w*.51,y,z-.42,w*.51,h*.13,.84+random(),c)
          if(random()>.73) stone(a+w*.42,y+.51,z+.44,w*.49,.96,1.2,0x587538)
        }
        if(random()>.22) tree(a+w*.5,z-2.35,3.35+5*random(),h,'pine')
        if(back< -7) stone(a+w*.5,h,(z+back)*.5,w*.91,.52+random()*1.7,Math.abs(z-back)*.49,0x657c42)
      }
    })
  }
  function tunnel(x,z,w,H,top,peach=false) {
    layer('洞门',()=>local(x,0,z,0,()=>{
      const outline = [[-w/2,0],[-w/2,top],[w/2,top],[w/2,0]]
      for(let i=0;i<=16;i++) {
        const t = Math.PI*i/16
        outline.push([Math.cos(t)*w*.325,1+Math.sin(t)**(peach?1.56:.65)*H])
      }
      // Rotate a vertical contour into the extrusion plane. A direct sweep
      // connects the intrados to the exterior on both faces.
      for(let i=4;i<outline.length-1;i++){
        const [a,b] = outline[i], [c,d] = outline[i+1]
        const color = peach ? [0xb99179,0xb58b75,0xbc957d][i%3] : palette[i%6]
        const front = random()*.81
        const sides = [a,c]
        const heights = [b,d]
        // A trapezoidal section, end-capped on the lake and cave sides.
        const p = (k,y,z) => [sides[k],y,z]
        const l = z => [p(0,b,z),p(1,d,z),p(1,top,z),p(0,top,z)]
        const [A,B,C,D]=l(front), [E,F,G,J]=l(-4)
        face(A,D,C,B,color)
        face(E,F,G,J,0x635f52)
        face(E,A,B,F,0x5a5349)
        face(C,D,J,G,0x789054)
        face(E,J,D,A,color)
        face(B,C,G,F,color)
        stone((a+c)/2,(heights[0]+heights[1])/2+.54,front,.34,.69,.25,color)
      }
      bank(-w/2,-w*.325,.03,-4,top)
      bank(w*.325,w/2,.03,-4,top)
      for(let i=0;i<6;i++) tree((i-2.5)*w/6,-1.65,3+random()*2,top,'pine')
    }))
  }
  return {bank,tunnel}
}

// https://www.shaoxingtour.cn/rwjq/dhjq.htm
// The published 47 m water-to-rim height is used at Tao Gong cave. The
// relative placement of caves and bridge is illustrative, not cadastral.
export function donghu(m) {
  const {bank,tunnel} = geology(m)
  const {ground,pavilion,ripples,grove,bridge,box,boat,tree,rod,path} = m
  const island = [[-55,-2],[-45,-7],[-31,-2],[-26,6],[-33,10],[-49,9]]
  ground([[island],[[[-60,34],[-19,35],[11,30],[38,33],[60,24],[60,45],[-60,45]]]])
  bank(-58,58,-37,-44,t=>21+26*Math.sin(Math.PI*Math.pow(t,.63)))
  bank(-58,-28,-12,-36,t=>22+t*23)
  bank(-8,15,-13,-36,t=>46-18*t)
  bank(31,58,-12,-36,t=>30-t*16)
  tunnel(-18,-11,20,13.5,47)
  tunnel(23,-10,16,5.73,17,true)
  // A narrow perpendicular stone screen separates the two channels.
  for (const z of [-14.5,-20.5]) box(23,0,z,.24,8,4,0xa9947c)
  box(23,3,-17.5,.24,5,2,0xa9947c)
  boat(-17,-8,-1.42)
  boat(21,-5,-.95)
  boat(7,12,.13)
  boat(-20,20,-.44)
  boat(39,18,.33)
  ripples(0,15,104,28,202)
  bridge(-32,21,{angle:Math.PI/2,span:12,rise:2.18,n:14,w:2.58})
  for(const s of [-1,1]) {
    box(-32,.58,21+s*10,2.59,.27,8,stoneGray,trim)
    for (let i=0;i<3;i++) {
      const z = 21+s*(6+i*2.67)
      box(-32,-.06,z,2.52,.65,.47,stoneGray)
      for(const t of [-1,1]) {
        const x = -32+1.22*t
        box(x,.85,z,.22,1,.21,trim)
        rod([x,1.68,z],[x,1.68,z+2.67*s],.095,trim)
      }
    }
  }
  pavilion(-42,3,{r:3.4})
  pavilion(34,39,{r:3.3,n:4})
  path([[-53,40],[-32,37],[2,39],[16,35],[34,38],[55,34]],2.3)
  grove(-55,1,-48,5,6,7)
  for(const x of [-53,-41,-21,-6,14,46,53]) tree(x,38,6)
}

export { dafu } from './garden-temple-cave.js'
