import { IcosahedronGeometry } from 'three'
import { townWorkshop } from './town-mesh.js'
import { oldStreets } from './town-streets.js'

export const ground = 1.15
export const white = 0xebe9dd, wood = 0x51362a, ink = 0x30393f, slate = 0x686d68
const { PI, cos, sin } = Math
const crown = new IcosahedronGeometry(1).attributes.position
const paving = [0xc4bda9, 0xd5cbb5, 0xbab8aa, 0xccc6b6, 0xc5c1b4]
const leaves = [0x587945, 0x83964b, 0x729850, 0x3a7354, 0x67975c, 0x9ca955, 0x598446]
const foliage = [0x4a7845, 0x628151, 0x437046, 0x689158, 0x5e935b]
export const stone = [0x9c9887, 0x918576, 0xa39582, 0xb9ab97, 0xaca593]

// Drafted strokes, including the signboards in the editable export.
const signs = {
  鲁:'20 02|21 61 43|13 83 86 16 13|43 46|15 85|17 87 89 19 17|18 88',
  迅:'10 21|03 23 27 08|17 49 99|31 71 76 88 97|34 64|50 58',
  故:'02 42|20 25|05 35 38 08 05|60 52 44|53 93|63 66 49|84 76 69|55 78 99',
  里:'10 80 85 15 10|12 82|40 49|17 87|09 99',
  三:'11 81|24 74|08 98', 味:'02 32 37 07 02|42 82|45 95|60 69|64 58 39|65 77 99',
  书:'11 61 64|04 84 88 78|30 39|80 91',
  屋:'10 80 82 12 16 09|24 84|54 36 86 75|67 69|37 87|29 99',
  百:'00 90|50 32|12 82 89 19 12|15 85',
  草:'01 91|30 32|60 62|13 83 86 16 13|14 84|07 97|56 59',
  园:'00 90 99 09 00|22 72|24 74|44 46 27|54 57 77 76',
  祖:'10 21|02 32 14 06|24 29|25 36|41 81 89 49 41|44 84|47 87|39 99',
  居:'10 80 82 12 16 09|24 94|52 56|36 86 89 39 36',
  周:'09 16 10 90 99 89|22 72|50 54|24 74|36 76 78 38 36',
  家:'40 51|03 02 92 83|14 74|44 06|34 56 59 49|45 17|56 29|83 65 77 99',
  德:'20 01|23 05|14 19|31 91|60 63|33 93 95 35 33|53 55|73 75|36 96|37 28|57 59 79 89|67 78|87 98',
  寿:'11 81|23 73|05 95|40 35 09|26 96|74 79 69|37 48',
  堂:'01 12|81 72|50 53|04 03 93 94|34 74 76 36 34|17 87|56 59|09 99',
  八:'31 35 28 09|61 65 78 99', 字:'40 51|03 02 92 83|24 74 56 59 49|06 96',
  桥:'20 29|02 42|22 06|24 36|80 41|43 93|61 54 45|63 95|55 57 49|85 89',
  酒:'01 12|04 15|08 17|30 90|50 53 45|70 75 85|32 92 99 39 32|37 97',
  茶:'01 91|30 32|60 62|14 52 94|25 85|54 59|37 18|77 98'
}

export function quarter(name, seed) {
  const api = townWorkshop(name, seed)
  const { box, beam, pick, random, face, turn, place, profile, part } = api
  const kit = oldStreets(api)
  const { lantern } = kit

  function lettering(text, x, y, z, size, color) {
    for (let i = 0; i < text.length; i++) {
      for (const line of signs[text[i]].split('|')) {
        let last
        for (const [col, row] of line.split(' ')) {
          const u = x + size * (i + .11 - text.length / 2 + col * .086)
          const v = y + size * (.39 - row * .086)
          if (last) {
            const [a, b] = last
            const t = Math.atan2(v - b, u - a), r = size * .034
            const du = r * sin(t), dv = r * cos(t)
            face([[a+du,b-dv,z],[u+du,v-dv,z],[u-du,v+dv,z],[a-du,b+dv,z]], color)
          }
          last = [u,v]
        }
      }
    }
  }
  function tablet(text, x, y, z, size) {
    const w = size * (text.length + .48)
    box(x, y - size * .71, z, w, size * 1.42, .11, 0xb88d53)
    box(x, y - size * .64, z + .05, w - .09, size * 1.28, .08, 0x262322)
    lettering(text, x, y, z + .11, size, 0xf3cb7a)
  }
  function island(w, d) {
    box(0,-3,0,w-.6,1.1,d-.6,0x525d55)
    box(0,-1.9,0,w,.15,d,0xcaa470)
    box(0,-1.75,0,w,1.7,d,0x58716c)
    box(0,-.05,0,w,.05,d,0x549b95)
  }
  // Local +z follows the watercourse. Thin lines mark individual glints.
  function channel(w, d) {
    for (const s of [-1,1]) {
      for (const [offset, size, c] of [[.75,1.5,0x498b84],[.23,.45,0x37786e]]) {
        box(s*(w/2-offset),.001,.0,size,.005/size,d,c)
      }
    }
    for (let i = 0; i < d*w*.32; i++) {
      const x = (random() - .5) * (w - 1), z = (random() - .5) * (d - 1)
      const size = random() * .42 + .08
      face([[x-size,.024,z],[x,.024,z+.05],[x+size,.024,z],[x,.024,z-.04]],
        pick([0x79b4af,0x6fb4a9,0x4e948d,0x398981,0x9bc8b3]))
    }
  }
  function land(w,d,color=0xc2bca9) {
    box(0,-.05,0,w,ground-.08,d,0x938779)
    box(0,ground-.13,0,w,.13,d,color)
  }
  // Paving joints and ashlar courses are cut into a continuous supporting bed.
  function pave(w, d, size = 1.6) {
    box(0,ground-.01,0,w,.024,d,0xa9a798)
    const ny = Math.ceil(d / (size * .55)), step = d/ny
    for (let i=0; i<ny; i++) {
      const z = -d/2 + i*step
      let x = -w/2
      while (x < w/2) {
        let x2 = Math.min(x + size * (.72 + random() * .58), w/2)
        if (w/2 - x2 < .4) x2 = w/2
        const a=x+.018, b=x2-.018, c=z+.014, e=z+step-.014
        face([[a,ground+.023,e],[b,ground+.023,e],[b,ground+.023,c],[a,ground+.023,c]],pick(paving))
        x = x2
      }
    }
  }
  function quay(length) {
    const step = length/Math.ceil(length/1.52)
    for (let i=0; i<length/step-.5; i++) {
      const x = -length/2 + step*(i+.5)
      for (let j=0; j<3; j++)
        box(x,ground-(j+1)*.4,0,step-.015,.39,j===0?.53:.45,pick(stone))
    }
  }
  function treeHead(x,y,z,r,ry,color) {
    for (let i=0;i<crown.count;i+=3) {
      const points = [i,i+1,i+2].map(n=>[x+r*crown.getX(n),y+ry*crown.getY(n),z+r*crown.getZ(n)])
      face(points, color)
    }
  }
  // Keep decorative variation independent of plot and traffic generation.
  const noise = a => Math.abs(Math.sin(a*34.213+11.31)*7139.26)%1
  function tree(x,z,h,willow=false,near=false) {
    const y=ground+.025
    turn(x,y,z,[[0,.05*h],[h*.4,.026*h],[h*.7,.012*h]],6,0x694b32)
    for (let i=0;i<7;i++) {
      const t=i*2.41, r=h*(.115+random()*.145), a=x+r*cos(t), b=z+r*sin(t)
      const top=y+(.61+random()*.22)*h
      beam([x,y+h*.32,z],[a,top,b],h*.028,h*.022,0x705139)
      const c=pick(willow?leaves:foliage)
      treeHead(a,top,b,h*(near?.171:.235),h*(near?.16:.23),c)
      if(near) {
        // Split into small leafy crowns at the ends of individual branches.
        for(let j=0;j<9;j++){
          const f=j*2.399+i, u=noise(x+f*4), v=noise(z+f*5.1)
          const tx=a+cos(f)*h*(.105+.11*v),tz=b+sin(f)*h*(.105+.11*v)
          const ty=top+(u-.44)*h*.216,radius=h*(.073+.076*noise(f*37))
          if(j%2===0)beam([a,top-h*.17,b],[tx,ty,tz],.077,.077,0x74513c)
          const green=[0x376738,0x467439,0x54843a,0x628f44,0x709342,0x86a447,0x98b049]
          const n=Math.floor((u*3+v*3))
          treeHead(tx,ty,tz,radius,.72*radius,green[n])
          for(let l=0;l<3;l++) {
            const x1=tx+cos(l*2.07+f)*radius*.8,z1=tz+sin(l*2.07+f)*radius*.89
            const y1=ty+.46*radius*(l-1)
            const verts=Array.from({length:5},(_,k)=>[x1+cos(k*1.256)*radius*.38,y1+sin(k*1.256)*radius*.29,z1+cos(k*1.256)*.16])
            face(verts,green[Math.min(6,n+l)])
            face(verts.reverse(),green[n])
          }
        }
      }
      if (willow) for(let j=0;j<6;j++) {
        const f=t-.54+j*.2, len=(random()*.47+.22)*h
        const first=[a+cos(f)*h*.14,top,b+sin(f)*h*.14]
        const middle=[a+cos(f)*h*.23,top-len*.37,b+sin(f)*h*.23]
        const end=[middle[0]+sin(f)*.19,top-len,middle[2]+.1]
        const c=pick(leaves)
        beam(first,middle,.19,.17,c)
        beam(middle,end,.12,.12,c)
      }
    }
    treeHead(x,y+h*.85,z,h*(near?.151:.235),h*(near?.12:.22),pick(leaves))
  }
  function pot(x,z) {
    turn(x,ground,z,[[0,.22],[.46,.34],[.52,.36]],7,0x835131)
    turn(x,ground+.42,z,[[0,.35],[.04,.35]],7,0xe9b658)
    for (let i=0;i<9;i++) {
      const a=2*PI*i/9, t=[x+.37*sin(a),ground+.97+random()*.28,z+.37*cos(a)]
      const base=[x,ground+.5,z], tip=[x+.7*sin(a),ground+.78,z+.7*cos(a)]
      const l=[t[0]+.09*cos(a), t[1]-.1, t[2]-.09*sin(a)]
      const r=[t[0]-.09*cos(a), t[1]-.1, t[2]+.09*sin(a)]
      const col=pick(foliage)
      face([base,l,t],col);face([base,t,r],col);face([tip,t,l],col);face([tip,r,t],col)
      face([l,base,r],col);face([r,tip,l],col)
    }
  }
  function person(x,z,y=ground+.025,umbrella=false,look={}) {
    const coat=look.coat??pick([0xeeaa43,0xe8d5b0,0x388e88,0xa33122,0x7195ac,0xd86447,0xf2efe4])
    const skin=0xe3ac84, hair=0x392e29, step=look.step??(.19*noise(11*x+z))
    const trousers=noise(x+z)>.5?0x43424a:0x30414b
    place(x,y,z,look.facing??random()*PI*2,()=>{
      for (const k of [-1,1]) {
        const px=.094*k,pz=k*step
        box(px,0,pz+.042,.132,.083,.239,0x302e2a)
        box(px,.004,pz+.042,.139,.024,.24,0xe3daca)
        beam([px,.046,pz],[px,.45,pz*.58+.032],.133,.121,trousers)
        beam([px,.45,pz*.58+.032],[px,.82,0],.149,.151,trousers)
        const elbow=look.camera?[k*.259,1.23,.233]:[k*.245,1.095,-pz*.5]
        const hand=look.camera?[k*.139,1.46,.253]:umbrella&&k>0?[.15,1.19,.188]:[k*.223,.86,-pz+.038]
        beam([k*.178,1.322,0],elbow,.128,.129,coat)
        beam(elbow,hand,.106,.107,coat)
        treeHead(...hand,.071,.089,skin)
      }
      turn(0,.75,0,[[0,.237],[.19,.202],[.535,.233],[.61,.126]],7,coat,.73)
      turn(0,1.31,0,[[0,.084],[.118,.078],[.137,.116],[.305,.136]],7,skin,1.04)
      turn(0,1.567,-.023,[[0,.142],[.081,.137],[.141,.068]],8,hair)
      box(0,1.462,-.098,.204,.136,.08,hair)
      for(const s of [-1,1])box(s*.047,1.523,.119,.022,.017,.027,hair)
      if(look.camera) {
        box(0,1.422,.247,.244,.147,.126,0x232727)
        box(0,1.499,.245,.09,.093,.123,0x17191d)
        box(0,1.453,.331,.115,.115,.098,0x384147)
        box(0,1.469,.386,.094,.084,.018,0x324e60)
        for(const s of [-1,1])beam([s*.116,1.44,.229],[s*.123,1.363,-.082],.014,.013,0x262425)
      }
      if(look.bag??(noise(x+z)>.54)) {
        box(0,1.03,-.174,.31,.336,.127,0x8d573c)
        box(0,1.052,-.251,.25,.166,.048,0xa97648)
        for(const s of [-1,1])beam([s*.124,1.357,-.034],[s*.137,1.089,.177],.041,.038,0x775842)
      }
      if (umbrella) {
        box(.15,.97,.17,.03,1.15,.03,wood)
        turn(.15,1.86,.17,[[0,.69],[.19,.34],[.24,.034]],10,look.shade??pick([0xcd4838,0xf5c77d,0xf4e4c3]))
        if(look.shade)for(let n=0;n<10;n++){
          const a=n*PI/5
          beam([.15,2.09,.17],[.15+cos(a)*.69,1.857,.17+sin(a)*.69],.013,.014,0xe1a968)
        }
      }
    })
  }
  function boat(x,z,yaw) {
    place(x,0,z,yaw,()=>{
      box(0,-.12,0,4.36,.52,1.39,0x422e23)
      box(0,.38,0,4.6,.07,1.37,0x925b34)
      for(const side of [-1,1]) {
        place(0,0,0,side===1?0:PI,()=>{
          profile([[2.18,-.12],[3.04,-.12],[3.6,.71],[2.18,.39]],0,1.4,0x422e23,.55)
          for(const k of [-1,1])beam([3.6,.73,k*.27],[2.19,.43,k*.69],.09,.1,0x272327)
        })
        box(0,.43,.69*side,4.42,.1,.09,ink)
      }
      for (const x0 of [-1.72,.38]) {
        const coord=(a,k,r)=>[x0+a,.51+.98*r*sin(k*PI/10),.68*r*cos(k*PI/10)]
        for(let i=0;i<10;i++) {
          for(const r of [1,.94]) {
            const p=[coord(0,i,r),coord(1.27,i,r),coord(1.27,i+1,r),coord(0,i+1,r)]
            face(r===1?p:p.reverse(),r===1?0x292a29:0xb4804d)
          }
          for(const a of [0,.29,.98,1.27])beam(coord(a,i,1),coord(a,i+1,1),.048,.051,0xcaae72)
        }
      }
      person(-2.15,0,.45)
      beam([-3.07,1.8,0],[-1.47,-.1,1.22],.076,.075,wood)
    })
  }
  // More compact profiles for the roofs outside the principal courtyards.
  function hall(w,d,h,bays,detail=false,shop=false) {
    const wall=pick([white,0xe1decd,0xf1efe8,0xf1e8d6])
    const tile=pick([0x484e52,0x3b454c,0x465155,0x535c61,0x434344])
    const gable=d*.19
    box(0,0,0,w+.18,.38,d+.18,slate)
    box(0,.38,0,w,h-.38,d,wall)
    // Close the gables at either end, following both pitches of the roof.
    // The profile is split at the ridge to avoid a straight prism piercing
    // the curved roof surface.
    place(0,0,0,PI/2,()=>{
      const half=d/2+.77
      for(const side of [-1,1]) {
        const p=[[0,h-.08],[side*half,h-.08],[side*half,h],[side*half/2,h+gable*.36],[0,h+gable]]
        // Fan triangulation starts at the bottom centre on both sides.
        profile(side>0?p:[p[0],...p.slice(1).reverse()],0,w,wall)
      }
    })
    for (const a of [0,PI]) place(0,0,0,a,()=>{
      const hd=d/2+.77
      for(let i=0;i<2;i++) {
        const x=w/2+.36, y=i===0?h+gable:h+gable*.36, z=i*hd/2
        const y2=i===0?h+gable*.36:h
        const roof=(v)=>[[-x,y2+v,z+hd/2],[x,y2+v,z+hd/2],[x,y+v,z],[-x,y+v,z]]
        api.solid(roof(.11),roof(-.045),tile,ink)
        if(detail) for(let k=-x+.18;k<x;k+=.35)
          face([[k,y2+.124,z+hd/2],[k+.099,y2+.124,z+hd/2],[k+.099,y+.124,z],[k,y+.124,z]],0x626b6e)
      }
      box(0,h-.23,d/2,w+.35,.24,.24,wood)
      if(h>5.3)box(0,3.29,d/2,w,.23,.38,wood)
      if(shop&&a===0)box(0,.27,d/2,w,2.95,.11,wood)
      for(let i=0;i<bays;i++){
        const x=(i-(bays-1)/2)*w/bays
        const door=i===Math.floor(bays/2)
        const width=Math.min(w/bays*.76,2.66)
        for(const base of h>5.3?[0,3.22]:[0]) {
          const bot=door&&!base?.14:.92
          if(detail&&!a) {
            kit.windowBay(x,base+bot,d/2+.08,width,2.69-bot,door&&!base,true)
          } else {
            const left=x-width/2, right=x+width/2, z=d/2+.082
            face([[left,base+bot,z],[right,base+bot,z],[right,base+2.67,z],[left,base+2.67,z]],door&&!base?wood:0x424d4a)
            box(x,base+bot,z,.077,2.67-bot,.072,wood)
          }
        }
      }
      if(detail&&!a) {
        for(let i=0;i<=bays;i++)box((i/bays-.5)*(w-.21),0,d/2+.38,.18,h,.18,wood)
        box(0,.026,d/2,w+.22,.18,1.36,0xb8ad99)
        if(shop)for(const side of [-1,1])lantern(side*(w/2-.69),3.36,d/2+.64)
      }
    })
    box(0,h+gable+.052,0,w+1,.27,.31,ink)
    if(detail)for(const side of [-1,1]){
      for (let j=-1;j<=1;j++) {
        const cap=h+gable+.58-Math.abs(j)*gable*.45
        box(side*w/2,h-.2,j*d/3,.25,cap-h+.2,d/3,wall)
        box(side*w/2,cap,j*d/3,.45,.16,d/3+.32,ink)
      }
    }
  }
  function fence(x,z,w,angle=0,h=2.22) {
    place(x,ground,z,angle,()=>{
      box(0,0,0,w,h,.33,white)
      box(0,0,0,w,.5,.42,slate)
      box(0,h,0,w,.16,.59,ink)
      box(0,h+.14,0,w,.1,.31,0x525e60)
    })
  }
  function lane(x,z,w,yaw,d) {
    place(x,ground,z,yaw,()=>{
      let u=-w/2
      while(u<w/2) {
        let width=pick([8,10.5,12,15,16])
        if(w/2-u-width<7)width=w/2-u
        hallAt(u+width/2,random()*.6,width-.95,d-random(),pick([3.7,5.99,6.45,7.1]),3)
        u+=width
      }
    })
  }
  function hallAt(x,z,...args) {place(x,0,z,0,()=>hall(...args))}
  return {...api,...kit,part,treeHead,tree,pot,person,boat,lettering,tablet,island,land,quay,pave,channel,hall,lane,fence}
}
