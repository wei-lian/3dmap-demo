<script setup>
import { onMounted, ref, watch } from 'vue'
import { bank, blend, distance, housingRows, randomStream, approach, waterfront } from './district-layout.js'
import { drawNeighborhood } from './nanshan/paper-neighborhood.js'
import { groundMatrix, project } from './paths.js'
import { districtSprites, drawSprites, makeAtlas, spriteWindow } from './district-sprites.js'

const {campus,layout,camera,night,season}=defineProps({
  campus:Object,layout:Object,camera:Object,night:Boolean,season:String
})
const {lots,roads,river}=layout
const random=randomStream(73185)
const path=points=>'M'+points.map(p=>p.map(Math.round).join(' ')).join('L')
const highway=[],lanes=[],bridges=[],trails=[],treeLine=[],blocks=[],water=[],houses=[],parks=[]
const rails=[],posts=[],farmland=[],groves=[],riverWalk=[],alleys=[]
const nanshan=campus.key==='nanshan'
const near=([x,z])=>Math.hypot(x-580,z-440)<2150
const colors={tilehouse:['#536e72','#685f5d','#455d6b'],teahouse:['#955c42','#67605d','#536b71'],
  flats:['#ddb58d','#efd5ae','#e8dbcb','#eecbb9'],tower:['#efeadd','#dbe4db','#cccfc6']}
function parapet(a,b){
  for(const side of [-1,1]){
    const len=distance(a,b),dx=side*(a[1]-b[1])*16/len,dz=side*(b[0]-a[0])*16/len
    const strip=[]
    for(let j=0;j<=12;j++){
      const [x,z]=blend(a,b,.12+j*.063)
      const h=8+5*Math.sin(Math.PI*j/12)
      const p=project(x+dx,z+dz)
      posts.push({x:p.x,y:p.z,h})
      strip.push([p.x,p.z-h+2])
    }
    rails.push(path(strip))
  }
}
const saplings=['elm','cypress','lime','willow','maple','blossom']
function tree(point,scale=.47+random()*.34){
  const p=project(...point)
  treeLine.push({kind:saplings[Math.floor(random()*saplings.length)],x:p.x,y:p.z,scale})
}
// 校外图形使用与校内相同的轴测方向，各栋插画按地块宽度及层数缩放。
function house(point,w,floors,oldTown){
  const p=project(...point)
  const kind=oldTown?(random()<.5?'tilehouse':'teahouse'):floors>6?'tower':'flats'
  const width=Math.min(1.46,Math.max(.58,w/74))
  const height=kind==='tower'?.75+floors*.026:oldTown?.74+random()*.24:.73+floors*.05
  const tones=colors[kind],color=tones[Math.abs(Math.round(p.x+p.z))%tones.length]
  houses.push({kind,x:p.x,y:p.z,width,height,color})
}
for(const lot of lots){
  const {point,lawn,park,center,pond,w,h,plots,oldTown,radius}=lot
  if(radius>2130){
    // 远景逐步转为田块与丘陵，在最小缩放下也保留连续地形。
    farmland.push({d:path(lawn)+'Z',woods:park || oldTown})
    for(const t of [.32,.55,.78])alleys.push(path([point(.08,t),point(.92,t)]))
    if(park || oldTown){
      const p=project(...point(.5,.5))
      groves.push({x:p.x,y:p.z,w:w/300,h:h/345})
    }
    continue
  }
  blocks.push({d:path(lawn)+'Z',park,oldTown})
  if(park){
    trails.push(path(lot.walk))
    if(pond)parks.push({x:center[0],z:center[1],w:w*.16,h:h*.12})
    for(let i=0;i<14;i++){
      const p=point(.15+random()*.68,.16+random()*.68)
      if(!pond||distance(p,center)>w*.19)tree(p,.55+random()*.56)
    }
  }
  if(!park){
    // 支路从院落延伸到街角
    alleys.push(path([point(.5,0),point(.5,1)]),path([point(0,.5),point(1,.5)]))
  }
  for(const plot of plots){
    const {site,floors}=plot
    house(blend(site[0],site[2],.5),distance(site[0],site[1]),floors,oldTown)
    if(random()<.57)tree(plot.tree)
  }
}
for(const {a,b,main,bridge,crossing} of roads){
  if(crossing)continue
  if(!near(a)&&!near(b)){
    if(!bridge)alleys.push(path([a,b]))
    continue
  }
  if(bridge)parapet(a,b)
  const list=bridge?bridges:main?highway:lanes
  list.push(path([a,b]))
  if(!main||bridge||random()<.36)continue
  for(let i=1;i<7;i++){
    const [x,z]=blend(a,b,i/7), s=23/distance(a,b)
    tree([x+(a[1]-b[1])*s,z+(b[0]-a[0])*s],.54)
  }
}
const neighborhood=nanshan?drawNeighborhood():null
if(!nanshan)for(const route of approach(campus))lanes.push(path(route))
if(nanshan){
  for(const [x,z,h] of neighborhood.trees)tree([x,z],h*.019)
  for(const [x,z,slope,count,w,floors] of housingRows){
    for(let i=0;i<count;i++){
      house([x+w*i,z+slope*w*i],w*.82,floors,true)
      tree([x+w*i-22,z+slope*w*i+26])
    }
  }
}
const south=[],north=[],boats=[],promenade=[],opposite=[],lights=[]
const pavilion=project(...waterfront().shore.at(-1),18)
const tea=project(1167,205)
for(const i of river){
  for(let j=0;j<12;j++){
    north.push(bank(i,j/12,-1))
    south.push(bank(i,j/12,1))
    promenade.push(bank(i,j/12,-1.24))
    opposite.push(bank(i,j/12,1.24))
    if(j%2===1&&near(north.at(-1)))for(const side of [-1,1]){
      const p=project(...bank(i,j/12,side*1.07),4)
      lights.push('M'+Math.round(p.x)+' '+Math.round(p.z)+'h.1')
    }
    if(j>1&&j<11&&near(north.at(-1)))tree(bank(i,j/12,j%2===0?1.52:-1.52),.69)
  }
  if(i%2===0)boats.push(project(...bank(i,.47,.23)))
}
water.push(path([...north,...south.slice().reverse()])+'Z')
riverWalk.push(path(promenade),path(opposite))
houses.sort((a,b)=>a.y-b.y)
const major=highway.join(''),minor=lanes.join(''),bridge=bridges.join('')

const source = ref(), canvas = ref(), fallback = ref(false)
const sprites = districtSprites(houses,treeLine)
let atlas, region
function paint(view) {
  if (!atlas || !view.w || !view.h) return
  const next = spriteWindow(view,region,window.devicePixelRatio || 1)
  if (next === region) return
  drawSprites(canvas.value,atlas,sprites.items,next)
  region = next
}
onMounted(() => {
  watch(() => camera.value, paint)
  watch([() => night,() => season], async (_, __, onCleanup) => {
    let stale = false
    onCleanup(() => { stale = true })
    try {
      const next = await makeAtlas(source.value,sprites.styles,night,season)
      if (stale) return
      atlas = next
      region = null
      paint(camera.value)
      fallback.value = false
    } catch {
      // 不支持离屏图集或本地图片被禁用时，仍能看到完整的矢量街区。
      if (!stale) {
        atlas = null
        fallback.value = true
      }
    }
  }, {immediate:true})
})
</script>

<template>
  <svg ref="source" class="drawing paper-layer" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <slot/>
    <g v-once class="paper-district" pointer-events="none">
      <defs>
        <pattern id="fields" patternUnits="userSpaceOnUse" width="105" height="105" patternTransform="rotate(16)">
          <rect width="105" height="105" fill="#c7d886"/>
          <path d="M0 10H105M0 30H105M0 50H105M0 70H105M0 90H105" stroke="#a7c26e" stroke-width="8"/>
        </pattern>
        <g id="hill-woods" stroke="#7fa668" stroke-width="2">
          <path d="M-137 17Q-152-46-66-86T92-63Q159-42 113 39T-23 85T-137 17" fill="#8dbc78"/>
          <path d="M-111 5Q-118-63-29-87T97-30Q121 32 40 44T-111 5" fill="#abd17d"/>
          <path d="M-84-6Q-83-68-12-72T81-25Q81 22 19 16T-84-6" fill="#bedf91"/>
          <use href="#cypress" x="-91" y="3"/><use href="#pine" x="37" y="-46"/>
          <use href="#elm" x="-72" y="24"/><use href="#pine" x="68" y="27"/><use href="#cypress" x="87" y="17"/>
        </g>
        <pattern id="town-window" patternUnits="userSpaceOnUse" width="10" height="11">
          <rect class="pane" x="2" y="1" width="6" height="7" rx=".8" fill="#74969a"/>
          <path d="M2 4H8M5 1V8M0 10H10" stroke="#f3ebd4" stroke-width=".9"/>
        </pattern>
        <pattern id="town-tiles" patternUnits="userSpaceOnUse" width="6" height="6">
          <path d="M2 0L0 6M0 5H6" stroke="#fcf4cc" stroke-width=".7" opacity=".44" fill="none"/>
        </pattern>
        <g id="tilehouse" stroke="#626859" stroke-width="1.4">
          <path d="M-38 2L22 16L44 6L34-17L-28-22Z" fill="#657457" opacity=".29" stroke="none"/>
          <path d="M-33-24L21-13V11L-33 0Z" fill="#fff8e1"/>
          <path d="M21 11V-14L28-34L37-26V-1Z" fill="#c4b394"/>
          <path d="M-37-23L-21-43L31-32L23-11Z" fill="currentColor"/>
          <path d="M-37-23L-21-43L31-32L23-11Z" fill="url(#town-tiles)"/>
          <path d="M-26-45L31-34L40-24M-37-22L23-10" fill="none" stroke="#42545a" stroke-width="3"/>
          <g transform="translate(-29 -20) skewY(11)">
            <rect width="46" height="18" fill="url(#town-window)" stroke="none"/>
            <path d="M18 20V8H28V20" fill="#936a4e"/>
          </g>
          <path d="M27-10L32-14V-7L27-4Z" fill="#796857"/>
        </g>
        <g id="teahouse">
          <use href="#tilehouse"/>
          <path d="M-33-11L20 0L14 6L-39-5Z" fill="#c77853" stroke="#8e6348" stroke-width="1.3"/>
          <path d="M-31-6L-27-10M-20-4L-16-8M-9-2L-5-6M2 1L6-3" stroke="#ffe8bc" stroke-width="4"/>
          <circle cx="-32" cy="-2" r="2.7" fill="#bc523e"/><circle cx="12" cy="7" r="2.7" fill="#bc523e"/>
        </g>
        <g id="flats" stroke="#767763" stroke-width="1.2">
          <path d="M-43 0L26 16L47 3L-21-14Z" opacity=".29" fill="#546750" stroke="none"/>
          <path d="M-38-42L22-29V11L-38-2Z" fill="currentColor"/>
          <path d="M22 11V-29L37-47V-7Z" fill="#bea288"/>
          <path d="M-40-43L22-30L38-46L-23-58Z" fill="#9a8173"/>
          <path d="M-40-43L22-30L38-46L-23-58Z" fill="url(#town-tiles)"/>
          <path d="M-29-46L-21-53L-4-50L-12-43Z" fill="#ebdfc4"/>
          <rect x="-34" y="-33" width="53" height="34" fill="url(#town-window)" stroke="none" transform="skewY(11)"/>
          <path d="M-36-19L20-7M-36-30L20-18" stroke="#fff3d5" stroke-width="2"/>
        </g>
        <g id="tower" stroke="#647668" stroke-width="1.4">
          <path d="M-37 2L28 15L51-4L-12-20Z" opacity=".28" fill="#546750" stroke="none"/>
          <path d="M-29-74L13-65V9L-29 0Z" fill="currentColor"/>
          <rect x="-26" y="-65" width="36" height="68" fill="url(#town-window)" stroke="none" transform="skewY(11)"/>
          <path d="M13 9V-65L32-83V-9Z" fill="#a6b8ae"/>
          <path d="M17 1V-64M23-4V-70M28-9V-75" stroke="#5a7882" stroke-width="3"/>
          <path d="M-29-74L13-65L32-83L-11-92Z" fill="#b4c1ba"/>
          <path d="M-16-83L0-80L6-86L-10-90Z" fill="#f0e8cb"/>
          <path d="M-25-73L10-66" stroke="#fff5de" stroke-width="3"/>
        </g>
      </defs>
      <g :transform="groundMatrix">
        <path v-for="(area,i) in farmland" :key="'far'+i" :d="area.d" :fill="area.woods?'#adca81':'url(#fields)'" stroke="#9cb679" stroke-width="5"/>
        <g class="neighborhood-plots" stroke="#acb984" stroke-width="3">
          <path v-for="(b,i) in blocks" :key="i" :d="b.d" :fill="b.park?'#a0c780':b.oldTown?'#d9d5a3':'#c3d2a0'"/>
        </g>
        <g fill="#78c8cb" stroke="#549e9d" stroke-width="9">
          <path :d="water[0]"/><path :d="water[0]" fill="url(#wave)" stroke="#bfead3" stroke-width="3"/>
          <ellipse v-for="(p,i) in parks" :key="i" :cx="p.x" :cy="p.z" :rx="p.w" :ry="p.h"/>
        </g>
        <g v-if="neighborhood">
          <path v-for="(p,i) in neighborhood.surfaces" :key="i" :d="p.d" :fill="p.ink"
            :stroke="p.kind==='garden'||p.kind==='field'?'#8eac7b':p.ink" stroke-width=".62"/>
          <path v-for="(c,i) in neighborhood.cars" :key="'c'+i" :d="c.d" stroke="#798887" stroke-width=".28" :fill="c.paint"/>
          <g v-for="r in neighborhood.roads" :key="r.width" fill="none">
            <path :d="r.d" :stroke-width="r.width+5" stroke="#c4bda3"/>
            <path :d="r.d" :stroke-width="r.width+3" stroke="#f7edce"/>
            <path :d="r.d" :stroke-width="r.width" stroke="#c5c1ac"/>
            <path :d="r.d" :stroke-width="r.width>20?1.5:.92" stroke="#fff5dc" stroke-dasharray="7 8"/>
          </g>
        </g>
        <g fill="none">
          <path :d="alleys.join('')" stroke="#f5eacd" stroke-width="7"/>
          <path :d="riverWalk.join('')" stroke="#97896b" stroke-width="16"/>
          <path :d="riverWalk.join('')" stroke="#ffe7bf" stroke-width="13"/>
          <path :d="riverWalk.join('')" stroke="#c9b38f" stroke-linecap="butt" stroke-dasharray="1.5 6" stroke-width="12"/>
          <path :d="trails.join('')" stroke="#efe4b5" stroke-width="6"/>
          <path :d="minor" stroke="#b7ab85" stroke-width="23"/>
          <path :d="minor" stroke="#f9ebc9" stroke-width="19"/>
          <path :d="major" stroke="#9da288" stroke-width="36"/>
          <path :d="major" stroke="#f7e9c8" stroke-width="32"/>
          <path :d="major" stroke="#b7b4a3" stroke-width="21"/>
          <path :d="major" stroke="#fff6d9" stroke-width="2.2" stroke-dasharray="11 12"/>
          <path :d="bridge" transform="translate(8 10)" stroke="#385955" opacity=".35" stroke-width="42"/>
          <path :d="bridge" stroke="#766852" stroke-width="38"/>
          <path :d="bridge" stroke="#f9da9e" stroke-width="33"/>
          <path :d="bridge" stroke="#b18b6d" stroke-width="25"/>
          <path :d="bridge" stroke="#ffedc8" stroke-width="23" stroke-linecap="butt" stroke-dasharray="7 1.5"/>
        </g>
      </g>
      <g v-if="neighborhood" stroke="#62786d" stroke-width=".65">
        <g v-for="(b,i) in neighborhood.rows" :key="i">
          <path :d="b.wall" fill="#f0d9b6"/>
          <path :d="b.windows" stroke="#6f9393" stroke-width="1.7" stroke-dasharray="1.74 1.82" fill="none"/>
          <path :d="b.roof" :fill="b.color"/>
          <path :d="b.ridge" stroke="#c1cac1" stroke-width="1.45" fill="none"/>
        </g>
      </g>
      <g class="bridge-rails">
        <path v-for="(p,i) in posts" :key="i" :d="'M'+p.x+' '+p.y+'v-'+p.h" stroke="#775642" stroke-width="4.2"/>
        <path :d="rails.join('')" stroke="#785340" stroke-width="4.2" fill="none"/>
        <path :d="rails.join('')" transform="translate(0 -1)" stroke="#fff3c4" stroke-width="1.8" fill="none"/>
      </g>
      <g class="river-lights" stroke-linecap="round">
        <path :d="lights.join('')" stroke="#ffa151" stroke-width="19" opacity=".17"/>
        <path :d="lights.join('')" stroke="#ffd37c" stroke-width="9" opacity=".52"/>
        <path :d="lights.join('')" stroke="#fff3cc" stroke-width="4"/>
      </g>
      <use v-for="(p,i) in groves" :key="'h'+i" href="#hill-woods" :transform="'translate('+p.x+' '+p.y+') scale('+p.w+' '+p.h+')'"/>
    </g>
  </svg>
  <canvas v-show="!fallback" ref="canvas" class="drawing district-sprites" aria-hidden="true"/>
  <svg class="drawing paper-layer" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="paper-district" pointer-events="none">
      <g v-if="fallback" class="town-houses">
        <use v-for="(b,i) in houses" :key="i" :href="'#'+b.kind" :color="b.color" :transform="'translate('+b.x+' '+b.y+') scale('+b.width+' '+b.height+')'"/>
      </g>
      <g v-if="fallback" class="trees">
        <use v-for="(p,i) in treeLine" :key="i" :href="'#'+p.kind" :transform="'translate('+p.x+' '+p.y+') scale('+p.scale+')'"/>
      </g>
      <g v-if="nanshan" :transform="'translate('+pavilion.x+' '+pavilion.z+')'" stroke-linejoin="round">
        <ellipse rx="44" ry="11" fill="#4d745b" opacity=".38"/>
        <path d="M-43-6L21 6L40-3L40 3L21 14L-43 1Z" fill="#9c7552" stroke="#725237" stroke-width="2"/>
        <path d="M-43-6L21 6L40-3L-19-14Z" fill="#ffdc9b" stroke="#a17952" stroke-width="2"/>
        <path d="M-32-6V-37M17 1V-30M30-4V-35M-18-10V-40" stroke="#964a39" stroke-width="5"/>
        <path d="M-44-40Q-23-37 0-65Q16-37 42-35L26-23Z" fill="#47616d" stroke="#314558" stroke-width="3"/>
        <path d="M-43-40Q-22-35-1-63Q6-36 26-23Z" fill="#779598" stroke="#415362" stroke-width="2"/>
        <path d="M-45-39L26-22L43-35" stroke="#ead29d" stroke-width="3" fill="none"/>
        <circle cy="-65" r="4" fill="#db9a4d"/>
        <ellipse cx="-23" cy="-24" rx="4" ry="6" fill="#e45830"/><ellipse cx="9" cy="-17" rx="4" ry="6" fill="#e45830"/>
      </g>
      <g v-if="nanshan" :transform="'translate('+tea.x+' '+tea.z+')'">
        <use href="#teahouse" color="#994f3d" transform="scale(1.38 1.24)"/>
        <path d="M41 10V-47H59" fill="none" stroke="#825638" stroke-width="3"/>
        <rect x="46" y="-44" width="21" height="29" rx="4" fill="#fbebbd" stroke="#a8693d" stroke-width="2"/>
        <text x="56.5" y="-24" fill="#9e4f38" font-size="16" text-anchor="middle">茶</text>
      </g>
      <use v-for="(p,i) in boats" :key="i" href="#boat" :transform="'translate('+p.x+' '+p.z+') scale(.82)'"/>
    </g>
  </svg>
</template>

<style lang="scss">
.district-sprites {position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none}
.paper-district,.district-sprites {opacity:.85}
.paper-map:not(.night) .river-lights {display:none}
.paper-map.night .paper-district .pane {fill:#ffdb88}
</style>
