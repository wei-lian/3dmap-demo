import { workshop } from './garden-mesh.js'
import { architecture, stoneGray, trim, wood, vermilion } from './garden-buildings.js'
import { landscape, field, tile } from './garden-land.js'
import { donghu, dafu } from './garden-cliffs.js'
import { dayu, xishi, caoe, yueju } from './garden-temples.js'
import { yangshan, qian, keyan } from './garden-quarry.js'
import { finishSite } from './garden-details.js'

// Representative local studies, not survey footprints. 1 unit = 1 m. Real
// reference dimensions are cited separately from inferred spans and setbacks.
const view = (name,x,y,z,distance,dir=[.25,.44,1]) => ({name,target:[x,y,z],distance,dir})
export const gardenViews = {
  shenyuan: [view('荷池水榭',-22,2,-8,19,[.14,.24,1]),view('钗头凤碑',-7,2.5,-23,25),view('葫芦池',3,1,2,60,[.12,1,1]),view('六朝井亭',35,3,19,20,[.86,.31,-.51])],
  lanting: [view('御碑亭',-25,6,-21,30),view('曲水流觞',-5,1,6,52,[.1,1.3,1]),view('鹅池碑亭',28,3,10,20)],
  donghu: [view('陶公洞',-18,8,-10,42),view('仙桃洞',23,4,-9,31),view('秦桥',-32,2,21,33)],
  dayu: [view('享殿',-25,6,0,42,[1,.42,.26]),view('配殿',1,4,24,32,[.1,.4,-1])],
  xishi: [view('西施殿',-9,6,-20,42),view('浣纱江畔',10,2,18,35)],
  dafu: [view('石城山大佛殿',0,13,-12,48,[.05,.19,1]),view('弥勒造像',0,14.4,-27,11,[0,.03,1]),view('禅定印',0,6.8,-25.3,10,[.14,.16,1])],
  shusheng: [view('题扇桥',0,2,5,28,[1,.48,.1]),view('河埠',16,1,-.5,17,[1,.43,.36])],
  caoe: [view('正殿',-21,6,0,41,[1,.55,.42]),view('戏台',14,5,0,23,[-1,.2,.23])],
  yueju: [view('水上戏台',-4,5,-8,32,[.27,.21,1]),view('水街',28,2,2,33)],
  yangshan: [view('石壁幽潭',-3,2,1,42,[.48,.62,1]),view('石城峰林',-15,17,-28,64,[-.34,.4,1])],
  qian: [view('石阶高跨',-19.5,1,0,21,[-.16,.31,1]),view('石板纤道',0,1,0,34,[1,.2,.37]),view('石拱桥',20,2,0,22)],
  keyan: [view('云骨',-22,17,-3,68),view('天工大佛',16,7,-12,24,[0,.14,1]),view('莲花坪',0,1,9,28,[.35,1,.4])]
}

// https://www.shaoxingtour.cn/rwjq/lxgl_syjq/syjd.htm
function shenyuan({ground,path,shore,hall,pavilion,tree,grove,wall,stone,box,rod,random,ripples,bridge}) {
  const pond = [[-31,-5],[-22,-11],[-11,-10],[-3,-4],[6,-5],[12,-12],[21,-13],[29,-8],
    [31,-2],[27,6],[19,9],[10,8],[5,5],[-4,6],[-10,13],[-19,17],[-30,15],[-36,6]]
  ground([[field,[pond]]])
  shore(pond,2.1)
  ripples(-3,1,53,12,80)
  // Water pavilion and emergent lotus beds from the supplied 720yun panorama.
  for (let i=0;i<370;i++) {
    const x = i<185 ? -31+random()*5 : -16+random()*6, z = -5+random()*12
    const y = .24+random()*.63
    rod([x,0,z],[x,y,z],.024,0x487526,.016,4)
    rod([x,y,z],[x+.014,y+.056,z],.07,0x64903f,.37+random()*.19,7)
    if(i%17===0) stone(x,y+.17,z,.14,.18,.18,0xffb5a5)
  }
  for (const x of [-25,-19]) for (const z of [-10,-7,-5]) box(x,0,z,.25,.94,.25,stoneGray)
  hall(-22,-8,{w:7.3,d:5.9,h:3.05,open:true,color:0x362e23,lights:false,raised:.37,steps:false})
  for(const s of [-1,1]) {
    box(-22,1.81,-8+2.96*s,7.31,.15,.13,wood)
    box(-22+s*3.64,1.81,-8,.13,.15,5.91,wood)
  }
  for(const [x,z,h] of [[-17,-12,14],[-27,-12,10],[-20,-13,11]]) tree(x,z,h)
  bridge(1,1,{angle:Math.PI/2,span:14,rise:1.86,w:2.2})
  for(const z of [-40,40]) wall(0,z,107)
  for(const x of [-53,53]) wall(x,0,80,Math.PI/2)
  path([[-42,-28],[-39,0],[-38,18],[-20,25],[-6,24],[1,15],[1,7]],2.9)
  path([[1,-5],[1,-15],[-31,-16],[-41,-20]],2.65)
  path([[2,-15],[25,-17],[36,-12],[40,1],[35,19],[21,25],[-6,24]],2.7)
  path([[-33,-16],[-33,-24]],2.8)
  path([[20,-17],[22,-22]],3)
  path([[0,24],[0,40]],3.2)
  // Surviving wall fragments, with paired steles under a staggered tile cap.
  for(let i=0;i<11;i++) {
    const x = -19+i*2.4,h = 3.61-.059*(i-5)**2+.21*random()
    box(x,.85,-23,2.4,h,.76,0xaa9880)
    box(x,.85+h,-23,2.4,.16,.95,0x56544e)
  }
  for(const x of [-11,-3]) box(x,1.51,-22.58,7,2.07,.12,0x403f3a)
  hall(-34,-28,{w:15,d:8,open:true})
  hall(21,-27,{w:20,d:11,lights:false})
  pavilion(35,19,{hole:true,r:3.43})
  rod([35,1.24,19],[35,1.82,19],1.12,stoneGray,1.12,10)
  rod([35,1.82,19],[35,1.86,19],.78,0x283838,.78,10)
  pavilion(-37,12,{r:3.23,n:4})
  for(const s of [-1,1]) stone(5+1.23*s,2.17,32,1.38,2.76+s*.54,1.1,0x857d69)
  grove(-49,-37,48,-35,21)
  for(const x of [-49,49]) grove(x,-33,x+1,33,10)
  grove(-42,28,-7,37,16)
  grove(14,30,38,35,15)
  for(const [x,z] of [[-22,21],[-32,-12],[12,-15],[15,14],[27,12],[-23,-23],[-13,-18],[5,-20]]) tree(x,z,7,.85,'plum')
  for(const [x,z] of [[-40,-9],[-28,20],[32,9],[42,-17],[25,17],[-7,17],[11,21]]) tree(x,z,9)
}

// https://www.shaoxingtour.cn/rwjq/ltjq.htm
function lanting({ground,path,shore,hall,pavilion,tablet,grove,wall,stone,box,rod,ripples,random,slab,layer}) {
  const goosePond = [[21,16],[30,13],[43,14],[48,22],[43,32],[28,32],[19,24]]
  const stream = Array.from({length:56},(_,i)=>[-26+i*.78,5+Math.sin(i*.34)*6])
  const bank = [...stream.map(([x,z])=>[x,z-1.03]),...stream.map(([x,z])=>[x,z+1.03]).reverse()]
  ground([[field,[goosePond,bank]]])
  shore(goosePond,1.73)
  layer('水面',()=>slab(bank,.01,.77,0x419993))
  shore(bank,.76,.56)
  ripples(32,22,20,12,32)
  for(let i=0;i<6;i++) {
    const x = 25+random()*16,z = 18+i*1.68
    stone(x,.22,z,.59,.33,.32,0xfffce8)
    rod([x+.27,.21,z],[x+.47,.77,z],.096,0xfffdeb,.075)
    stone(x+.47,.76,z,.18,.154,.152,0xfffdeb)
    stone(x+.68,.76,z,.135,.08,.095,0xe79036)
  }
  // Two-tiered octagonal pavilion. The official monument size is 6.8 x 2.6.
  pavilion(-25,-21,{n:8,h:6.56,r:4.53,double:true,color:vermilion})
  tablet(-25,-21,1.27,6.8,2.6,10)
  pavilion(28,10,{r:3,n:3,color:stoneGray})
  tablet(28,10,1.27,2.15,1.08,0)
  hall(-5,-10,{bays:3,w:15,d:7})
  hall(30,-22,{w:22,d:10})
  wall(16,-37,63,0,.85,3.2)
  for(let i=0;i<19;i++) box(-13+i*3.2,1.48,-36.75,2.84,2.35,.15,0x656a63)
  for(let i=0;i<18;i++) {
    const x = -29+i*2.32
    rod([x,.88,22],[x,1.63,22],.47,0x514336,.71,10)
    rod([x,1.63,22],[x,1.67,22],.6,0x243d3a,.6,10)
    box(x,.85,23.52,1.77,.29,1.41,stoneGray,trim)
  }
  path([[-42,42],[-40,5],[-37,-12],[-25,-17],[-25,-6],[-4,-4],[16,-5],[23,-12],[31,-15]],2.8)
  path([[-41,18],[16,17],[28,9],[24,-12]],2.57)
  grove(-55,-38,-46,37,47,12,.85,'pine')
  grove(-39,-39,-20,-33,16)
  grove(-32,31,12,40,32,12,.85,'pine')
  grove(49,-37,54,34,22,10)
  grove(-34,0,-30,13,5,8)
  grove(28,-6,42,3,6,8)
  grove(-11,-29,14,-23,10,9)
  grove(18,37,48,40,13,9)
}

// https://www.shaoxingtour.cn/rwjq/ssgl.htm
// The single-span Tishan stone arch links two rows of canal-side houses.
function shusheng({ground,hall,wall,tree,bridge,ripples,boat,stairs,box,stone,rod}) {
  ground([[[[-60,-45],[60,-45],[60,-.5],[-60,-.5]]],[[[-60,10.5],[60,10.5],[60,45],[-60,45]]]],tile)
  bridge(0,5,{angle:Math.PI/2,w:3.44,rise:2.34,span:16})
  ripples(0,5,114,8,151)
  boat(-21,5,-.12)
  boat(34,4,.08)
  for(const s of [-1,1]) {
    // Leave the bridgehead clear for the alley and fan stall.
    for(let i=0;i<3;i++) {
      const x=s*(11+i*17.5)
      hall(x,-13,{w:15,d:9,h:i===1?6.19:4.51,house:true})
      hall(x,-33,{w:14,d:9,h:i===2?5.67:4.22,lights:false,house:i!==1})
      hall(x,24,{w:14,d:9,h:i===2?5.82:4.52,angle:Math.PI,house:i!==0})
      wall(x,39,14)
      for (const side of [-1,1]) wall(x+side*7.38,-23,12,Math.PI/2)
    }
    for(const x of [-50,-36,-24,-10,9,22,39,51]) tree(x,s===1?16:-5,5.72)
    for(const x of [-33,-12,14,41]) tree(x,-22,6)
    for(const x of [-44,-28,-12,12,32,46]) tree(x,36,7)
    for (let i=0;i<54;i++) {
      const x=i*2.2-58
      if(Math.abs(x)<2 || Math.abs(x-16)<3) continue
      box(x,.85,5+5.75*s,2.13,.12,.49,stoneGray)
      if(i%4===0) rod([x,.97,5+5.75*s],[x,1.37,5+5.75*s],.2,stoneGray,.22)
    }
  }
  stairs(16,0,-.5,4.31,.85,5)
  box(16,.85,-3,4.31,.07,5,trim)
  box(5,.85,-4,3.15,.78,1.19,wood)
  for(let i=0;i<5;i++) {
    const x = 3.78+i*.58
    rod([x,1.63,-3.56],[x,2.08,-4.11],.037,wood)
    stone(x,2.13,-4.11,.33,.33,.059,trim)
  }
}

const sites = { shenyuan, lanting, donghu, dafu, dayu, xishi, caoe, yueju, shusheng, yangshan, qian, keyan }
export function buildGarden(id) {
  if (!Object.hasOwn(sites,id)) throw new RangeError('Unknown garden ' + id)
  const m = workshop([...id].reduce((n,c)=>n*31+c.charCodeAt(0),0))
  const kit = { ...m,...architecture(m),...landscape(m) }
  kit.base()
  kit.layer('景物',()=>sites[id](kit))
  finishSite(kit,id)
  const group = kit.finish(id)
  group.userData.metresPerUnit = 1
  return group
}
