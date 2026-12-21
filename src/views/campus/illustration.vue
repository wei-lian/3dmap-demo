<script setup>
import { computed } from 'vue'
import { project,groundMatrix } from './paths.js'
import { roadWidth } from './campus-data.js'
import PaperBuilding from './paper-building.vue'
import PaperDistrict from './paper-district.vue'
import { riverBanks, townPlan } from './district-layout.js'
import NanshanDetails from './nanshan-details.vue'
const {campus,route,active,camera,night,season}=defineProps({
  campus:Object,route:Array,active:String,camera:Object,night:Boolean,season:String
})
const emit=defineEmits(['explore','hover'])
const [tx,tz,tw,td]=campus.track
const [gx,gz]=campus.nodes.gate
const detailed=campus.key==='nanshan'
const waterShapes=riverBanks(campus)
const neighborhood=townPlan(campus)
const crossings=neighborhood.roads.filter(r=>r.crossing).map(r=>'M'+r.a+'L'+r.b).join('')
const waterSite=i=>campus.key==='hexi'&&i===0?'hill':'lake'
// 所有地标共享命中逻辑。在同一建筑的窗、瓦片、立面之间移动只触发一次悬停。
let hovered=''
function siteId(e){
  const id=e.target.closest('[data-site]')?.dataset.site
  return id&&Object.hasOwn(campus.places,id)?id:''
}
function hover(id){
  if(hovered===id)return
  hovered=id
  emit('hover',id)
}
function explore(e){
  const id=siteId(e)
  if(id)emit('explore',id)
}
const primaryRoads=new Set(campus.ways.slice(0,4).flatMap(way=>{
  const ids=way.split(' ')
  return ids.slice(1).map((id,i)=>[ids[i],id].sort().join(':'))
}))
const majorRoad=i=>primaryRoads.has(campus.edges[i]?.slice().sort().join(':'))
const blocks=campus.buildings.slice().sort((a,b)=>project(a.x,a.center).z-project(b.x,b.center).z)
const locate=(x,z,h=0)=>{const pos=project(x,z,h);return 'translate('+pos.x+' '+pos.z+')'}
let seed=912
const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
const trees=[]
// 植被在道路和建筑物外生成，坡上树木按高度上移。
function inWater(x,z){
  return campus.water.some(poly=>{
    let inside=false
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[i],[c,d]=poly[j]
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
    }
    return inside
  })
}
// 路线经过建筑后侧时仅将该建筑压低并淡化，露出道路和行人。
function coversRoad(b){
  return route.slice(1).some((p,i)=>{
    const a=route[i]
    for(let j=0;j<=16;j++){
      const x=a.x+(p.x-a.x)*j/16,z=a.z+(p.z-a.z)*j/16
      const depth=b.center-z
      if(depth>b.d/2&&depth<125&&Math.abs(x-b.x+depth*.32)<b.w/2+8)return true
    }
    return false
  })
}
const cutaways=computed(()=>new Set(blocks.filter(coversRoad).map(b=>b.id)))
function byRoad(x,z){
  return campus.streets.some(([[a,b],[u,v]],i)=>{
    const dx=u-a,dz=v-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    return Math.hypot(x-a-t*dx,z-b-t*dz)<(majorRoad(i)?19:13)
  })
}
function tree(x,z,height=0,scale=.7+random()*.55){
  if(inWater(x,z)||Math.abs(x-tx)<tw/2+4&&Math.abs(z-tz)<td/2+4)return
  if(detailed){
    if(byRoad(x,z)||campus.buildings.some(b=>Math.abs(x-b.x)<b.w/2+9&&Math.abs(z-b.center)<b.d/2+9))return
    const [cx,cz,w,d]=campus.courts
    if(Math.abs(x-cx)<w/2+6&&Math.abs(z-cz)<d/2+6)return
  }
  const p=project(x,z,height)
  const n=random()
  const kind=detailed?(n>.93?'blossom':n>.81?'pine':n>.68?'cypress':n>.56?'willow':n>.43?'maple':n>.3?'lime':n>.18?'bush':'elm'):(n>.87?'blossom':n>.57?'pine':n>.33?'lime':'elm')
  trees.push({...p,scale,kind,rotation:detailed?Math.round((random()-.5)*(kind==='cypress'?14:54)):0,shade:detailed?Math.floor(random()*3):1})
}
for(let i=0;i<(detailed?55:152);i++){
  const x=random()*1140,z=random()*809
  if(x<65||x>1100||z<40||z>780)tree(x,z,0,detailed?.64+random()*.5:.7+random()*.55)
}
for(const [[x,z],[u,v]] of campus.streets){
  const len=Math.hypot(u-x,v-z)
  for(let a=22;a<len-14;a+=detailed?38:25){
    if(detailed&&random()>.62)continue
    const side=random()>.5?1:-1
    const dx=x+((u-x)*a-(v-z)*side*22)/len,dz=z+((v-z)*a+(u-x)*side*22)/len
    if(!blocks.some(b=>Math.abs(dx-b.x)<b.w/2+8&&Math.abs(dz-b.center)<b.d/2+10))tree(dx,dz,0,.67+random()*.32)
  }
}
for(const [x,z,w,d,h] of campus.hills){
  for(let i=0;i<Math.min(detailed?54:130,w*d/(detailed?470:200));i++){
    const a=random()*2-1,b=random()*2-1,r=1-a*a-b*b
    if(r>.02)tree(x+w*a,z+d*b,h*r*.78,detailed?.7+random()*.5:.7+random()*.55)
  }
}
trees.sort((a,b)=>a.z-b.z)
</script>
<template>
  <PaperDistrict :campus="campus" :layout="neighborhood" :camera="camera" :night="night" :season="season">
    <defs v-once>
      <g id="elm">
        <ellipse cy="2" rx="15" ry="5" fill="#458554" opacity=".34"/>
        <path d="M0 1V-20" stroke="#865537" stroke-width="4"/>
        <path d="M-3-8C-22-8-17-24-11-25C-15-38 8-44 10-29Q20-26 12-18Q16-5-3-8" fill="#67a96b" stroke="#397957" stroke-width="1.6"/>
        <path d="M-12-20Q-10-36 2-34L6-29Q-5-31-6-21Z" fill="#a9d56d"/>
        <path d="M0-5V-17M0-9L7-16M0-13L-5-18" stroke="#49794a" fill="none" stroke-width="1.7"/>
      </g>
      <g id="lime">
        <ellipse rx="16" ry="6" fill="#6d9757" opacity=".28"/>
        <path d="M0 0V-16" stroke="#815940" stroke-width="4"/>
        <path d="M-5-7Q-19-7-13-20Q-13-31-6-29Q-3-42 6-32Q15-31 12-20Q22-11 9-7Z" stroke="#65994d" stroke-width="1.6" fill="#9fc856"/>
        <path d="M-10-20Q-10-27-4-25Q-1-35 5-29" stroke="#e3ee8e" stroke-width="4" fill="none"/>
      </g>
      <g id="pine">
        <ellipse rx="11" ry="4" fill="#53743e" opacity=".32"/>
        <path d="M0 1V-20" stroke="#865537" stroke-width="4"/>
        <path d="M0-50L-10-26L-6-27L-14-8Q-4-3 14-8L7-26L10-24Z" fill="#488965" stroke="#386b53" stroke-width="1.6"/>
        <path d="M0-44L-7-26L-3-29L-10-12L-3-14Z" fill="#8bbd65"/>
      </g>
      <g id="cypress">
        <ellipse cy="1" rx="9" ry="4" fill="#4f7449" opacity=".3"/>
        <path d="M0 1V-22" stroke="#80523a" stroke-width="3.5"/>
        <path d="M0-55L-9-35L-5-36L-13-18L-7-20L-12-8Q0-4 12-8L7-20L13-18L5-36L9-35Z" fill="#397963" stroke="#2e6654" stroke-width="1.5"/>
        <path d="M0-49L-5-35L-2-37L-8-21L-3-23L-7-12L0-14Z" fill="#83b574"/>
      </g>
      <g id="willow">
        <ellipse cy="2" rx="17" ry="5" fill="#496d46" opacity=".3"/>
        <path d="M0 2V-25M0-15L-13-29M0-18L13-31" stroke="#80543c" stroke-width="4" fill="none"/>
        <path d="M-16-26Q-23-45-10-47Q-7-57 2-50Q15-58 17-45Q29-35 15-27Q3-20-16-26Z" fill="#8bbd69" stroke="#648e52" stroke-width="1.5"/>
        <path d="M-15-30L-19-14M-7-29L-9-10M4-30L5-9M14-30L18-14" stroke="#63945c" stroke-width="2.4"/>
      </g>
      <g id="maple">
        <ellipse cy="2" rx="17" ry="5" fill="#526d43" opacity=".28"/>
        <path d="M0 1V-22" stroke="#80563e" stroke-width="4"/>
        <path d="M-18-21Q-26-28-18-36Q-17-47-7-43Q-1-55 7-45Q18-49 20-38Q29-29 19-22Q20-12 9-13Q0-6-7-14Q-20-11-18-21Z" fill="#799f55" stroke="#587b49" stroke-width="1.6"/>
        <path d="M-17-31Q-12-40-6-35M-3-43Q4-48 9-39M8-29Q16-39 20-31M-10-20Q-3-29 2-23M4-18Q11-25 17-20" fill="none" stroke="#b8d47a" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g id="bush">
        <ellipse cy="1" rx="16" ry="5" fill="#536d46" opacity=".24"/>
        <path d="M-16 0Q-22-8-14-14Q-14-22-5-19Q0-28 7-20Q17-22 17-13Q23-7 16 0Z" fill="#6d9d59" stroke="#4d7d50" stroke-width="1.6"/>
        <path d="M-13-9Q-9-16-4-12M-2-16Q3-21 8-14M6-7Q12-15 16-9" fill="none" stroke="#b5cf7a" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="-7" cy="-7" r="1.7" fill="#efb0a0"/><circle cx="9" cy="-10" r="1.7" fill="#f2dc93"/>
      </g>
      <g id="blossom">
        <ellipse rx="16" ry="5" fill="#887348" opacity=".2"/>
        <path d="M0 0V-24M-9-17L0-9L9-18" stroke="#8d5a45" stroke-width="3" fill="none"/>
        <path d="M-13-12Q-24-19-14-25Q-18-36-7-33Q-2-46 7-34Q20-38 15-23Q24-13 7-10Q-6-7-13-12Z" fill="#f0a3a0" stroke="#cb7c77" stroke-width="1.5"/>
        <path d="M-11-24Q-15-33-6-30Q1-40 6-30M6-19L10-22" stroke="#ffdbcc" stroke-width="5" fill="none"/>
      </g>
      <g id="boat" stroke="#735344" stroke-width="2">
        <ellipse cy="10" rx="31" ry="5" fill="#245560" opacity=".3" stroke="none"/>
        <path d="M-35-3Q0 7 35-3L24 9H-20Z" fill="#b37645"/>
        <path d="M-28 1Q0 8 30 1" stroke="#ffdda3" fill="none"/>
        <path d="M-20 0Q-18-20-4-15L12-12Q19-10 20 0Z" fill="#40545c"/>
        <path d="M-20 0Q-15-21-7 0" fill="#342f2c"/>
        <path d="M-9-15Q-2-14 0 0M1-14Q8-13 9 0M11-12Q15-8 16-1" stroke="#a9b5ab" fill="none" stroke-width="1.6"/>
        <path d="M-24-4L-36 11" stroke="#875739"/>
        <path d="M-43 14H-17M-12 17H16M31 10H43" stroke="#e6f9ed"/>
      </g>
      <g id="cloud" fill="#fffef3" stroke="#e0e5c6" stroke-width="2">
        <path d="M-70 0Q-91-23-42-25Q-38-58-5-41Q16-66 38-32Q60-39 58-20Q94-15 69 0Z"/>
        <path d="M-42 9H31M42 9H55"/>
      </g>
      <pattern id="grass" width="84" height="64" patternUnits="userSpaceOnUse">
        <path d="M8 12l3 4 4-8M45 49l4 5 1-6m2 5 4-3M63 24l2-4" stroke="#94b962" stroke-width="2" fill="none"/>
        <circle cx="28" cy="26" r="2" fill="#fffada"/>
      </pattern>
      <pattern id="nanshan-grass" width="118" height="92" patternUnits="userSpaceOnUse">
        <path d="M10 19q5-13 9 1q5-11 8 1M58 67q5-14 9 1q5-12 8 1M93 26q4-11 8 1q5-13 9 0" fill="none" stroke="#85a95e" stroke-width="2.2"/>
        <path d="M33 53l4-8 4 8m-4-1v8M77 15l3-6 4 7m-4-1v7" fill="none" stroke="#a4bd6d" stroke-width="1.8"/>
        <circle cx="28" cy="29" r="2.2" fill="#f0e5a7"/><circle cx="104" cy="72" r="2" fill="#f3c4a7"/><circle cx="69" cy="37" r="1.8" fill="#f7efc7"/>
        <path d="M18 79q7-5 13 0m52-44q7-5 14 0" fill="none" stroke="#bad17a" stroke-width="2"/>
      </pattern>
      <pattern id="wave" width="89" height="29" patternUnits="userSpaceOnUse">
        <path d="M0 3H23M32 15H70M44 20H50" fill="none" stroke="#d3f5da" stroke-width="2"/>
      </pattern>
      <pattern id="tile" width="9" height="8" patternUnits="userSpaceOnUse">
        <path d="M3 0L0 8M0 7H9" stroke="#fff6df" opacity=".3" fill="none"/>
      </pattern>
      <g id="window"><rect width="12" height="14" rx="1" fill="#6da7b4" stroke="#555d60" stroke-width="1.5"/><path d="M2 12L10 3V12" fill="#b8d8d7"/><path d="M6 1V14M0 5H12" stroke="#fbf1da"/></g>
      <linearGradient id="meadow" x2=".2" y2="1"><stop stop-color="#b3d77a"/><stop offset="1" stop-color="#e1e99a"/></linearGradient>
      <linearGradient id="nanshan-lake" x1="0" y1="0" x2=".85" y2="1">
        <stop stop-color="#a6e2ce"/><stop offset=".5" stop-color="#63bfc4"/><stop offset="1" stop-color="#459fae"/>
      </linearGradient>
      <pattern id="pitch-grass" width="12" height="24" patternUnits="userSpaceOnUse">
        <rect width="12" height="12" fill="#66ab65"/><rect y="12" width="12" height="12" fill="#79bb70"/>
      </pattern>
    </defs>
  </PaperDistrict>
  <svg class="drawing paper-layer campus-layer" viewBox="0 0 1200 820" stroke-linecap="round" stroke-linejoin="round"
    @click="explore" @pointerover="hover(siteId($event))" @pointerleave="hover('')">
    <g class="terrain" :transform="groundMatrix">
      <polygon :points="campus.boundary.join(' ')" :fill="detailed?'#dce8b4':'url(#meadow)'" :stroke="detailed?'#7da15f':'#8ab064'" stroke-width="7"/>
      <polygon :points="campus.boundary.join(' ')" :fill="detailed?'url(#nanshan-grass)':'url(#grass)'" :opacity="detailed ? .46 : .65"/>
      <g v-for="(water,i) in waterShapes" :key="i" :data-site="waterSite(i)" :class="{selected:active===waterSite(i)}">
        <polygon :points="water.join(' ')" :fill="detailed?'url(#nanshan-lake)':'#74c7cb'" stroke="#4ba7a0" stroke-width="9"/>
        <polygon :points="water.join(' ')" fill="url(#wave)" stroke="#c2ebca" stroke-width="3"/>
      </g>
      <g v-if="crossings" fill="none" pointer-events="none">
        <path :d="crossings" stroke="#897762" stroke-width="26"/>
        <path :d="crossings" stroke="#eed5af" stroke-width="22"/>
        <path :d="crossings" stroke="#c9b18f" stroke-linecap="butt" stroke-width="19" stroke-dasharray="1 7"/>
      </g>
      <g v-for="([x,z,w,d,h],i) in campus.hills" :key="i" class="mountain" data-site="hill" :class="{selected:active==='hill'}">
        <ellipse v-for="j in 6" :key="j" :cx="x-j*h*.056" :cy="z-j*h*.11" :rx="w*(1.12-j*.135)" :ry="d*(1.12-j*.135)"
          :fill="['#74a765','#77af68','#86b664','#98c86c','#aad178','#bdde84'][j-1]" stroke="#629355" stroke-width="2"/>
      </g>
      <NanshanDetails v-if="detailed" :campus="campus" layer="ground"/>
      <g class="sports-field" data-site="field" :class="{selected:active==='field'}" :transform="'translate('+tx+' '+tz+')'">
        <rect v-for="i in 6" :key="i" :x="-tw/2+i*3" :y="-td/2+i*3" :width="tw-i*6" :height="td-i*6" :rx="tw/2-i*3" stroke="#fff3e1" :fill="i===6?'#76bc6a':'#e37155'"/>
        <g stroke="#fcffe4" stroke-width="1.8" fill="none">
          <rect :x="-tw*.25" :y="-td*.3" :width="tw*.5" :height="td*.6" :fill="detailed?'url(#pitch-grass)':'none'"/>
          <path :d="'M'+(-tw*.25)+' 0h'+tw*.5"/><circle r="12"/>
          <g v-if="detailed" v-for="side in [-1,1]" :key="side" :transform="'scale(1 '+side+')'">
            <path d="M-20 50V34H20V50M-10 50V44H10V50M-8 34Q0 26 8 34" stroke-width="1.25"/>
            <path d="M-6 50V55H6V50" fill="#e0f4de88"/><circle cy="39" r="1.5" fill="white" stroke="none"/>
          </g>
        </g>
      </g>
      <g v-if="campus.courts" data-site="field" :class="{selected:active==='field'}" :transform="'translate('+campus.courts[0]+' '+campus.courts[1]+')'">
        <g v-for="i in 6" :key="i" :transform="'translate('+((i%2)*62-31)+' '+(Math.floor((i-1)/2)*52-52)+')'">
          <rect x="-29" y="-24" width="58" height="48" fill="#da8561"/>
          <rect x="-25" y="-18" width="50" height="36" fill="#579f8b" stroke="#fff"/>
          <path d="M0-18V18" stroke="#fff"/><circle r="6" fill="none" stroke="white"/>
          <g v-for="side in [-1,1]" :key="side" :transform="'scale('+side+' 1)'" stroke="#fffaeb" fill="none">
            <rect x="14" y="-5" width="11" height="10" fill="#df9269"/>
            <path d="M25-13Q6 0 25 13M14-5A5 5 0 0 0 14 5M23-3V3"/>
          </g>
        </g>
      </g>
      <template v-if="!detailed">
        <g class="roads" v-for="(color,i) in ['#aeaa76','#fff6ce','#e9cf9e']" :key="i" :stroke="color" :stroke-width="roadWidth+[8,5,-1][i]">
          <path v-for="(segment,j) in campus.streets" :key="j" :d="'M'+segment.join('L')"/>
        </g>
      </template>
      <g v-else class="nanshan-roads" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path v-for="(segment,j) in campus.streets" :key="'edge'+j" :d="'M'+segment.join('L')" stroke="#a79d72" :stroke-width="majorRoad(j)?31:18"/>
        <path v-for="(segment,j) in campus.streets" :key="'pave'+j" :d="'M'+segment.join('L')" stroke="#fff0ce" :stroke-width="majorRoad(j)?25:13"/>
        <path v-for="(segment,j) in campus.streets" :key="'walk'+j" :d="'M'+segment.join('L')" stroke="#d4bd91" :stroke-width="majorRoad(j)?17:8"/>
        <path v-for="(segment,j) in campus.streets.filter((_,i)=>majorRoad(i))" :key="'inlay'+j" :d="'M'+segment.join('L')" stroke="#eddfbf" stroke-width="1.5" stroke-dasharray="3 11"/>
      </g>
      <NanshanDetails v-if="detailed" :campus="campus" layer="paths"/>
      <NanshanDetails v-if="detailed" :campus="campus" layer="furniture"/>
    </g>
    <g v-once pointer-events="none">
      <use v-for="([x,z,w,d],i) in campus.extras" :key="i" :href="d>32?'#flats':'#tilehouse'"
        :color="d>32?'#f5e0b7':'#638084'" :transform="locate(x,z+d*.16)+' scale('+(w/75)+' '+(d>32?.72:.61)+')'"/>
    </g>
    <g v-once class="trees" pointer-events="none">
      <use v-for="(t,i) in trees" :key="i" :href="'#'+t.kind" :transform="'translate('+t.x+' '+t.z+') rotate('+t.rotation+') scale('+t.scale+')'" :opacity="t.shade===0 ? .9 : 1"/>
    </g>
    <g v-if="detailed" data-site="lake" :class="{selected:active==='lake'}" :transform="locate(487,480)+' scale(.85)'"><use href="#boat"/></g>
  </svg>
  <slot/>
  <svg class="drawing paper-layer building-layer" viewBox="0 0 1200 820" stroke-linecap="round" stroke-linejoin="round"
    @click="explore" @pointerover="hover(siteId($event))" @pointerleave="hover('')">
    <g class="buildings">
      <g v-for="b in blocks" :key="b.id" :data-site="b.id" :class="{selected:active===b.id}" :transform="locate(b.x,b.center)">
        <rect v-if="active===b.id" transform="matrix(.97 .198 -.31 .73 0 0)" pointer-events="none"
          :x="-b.w/2-9" :y="-b.d/2-9" :width="b.w+18" :height="b.d+18" rx="9"
          fill="#ffeea666" stroke="#fff7bd" stroke-width="4"/>
        <PaperBuilding :block="b" :detailed="detailed" :class="{cutaway:active!==b.id&&cutaways.has(b.id)}"/>
      </g>
    </g>
    <g data-site="gate" :class="{selected:active==='gate'}" :transform="locate(gx,gz)+' skewY(11)'" stroke="#6b4f41" stroke-width="2">
      <path v-if="detailed" d="M-49-49L-42-57H55V-9L48 0H34L41-9V-30H-26V-9L-34 0Z" fill="#bc9469"/>
      <path d="M-48 0V-49H48V0H34V-27H-34V0Z" fill="#ffedbf"/>
      <path d="M-58-48Q-36-50-32-61H32Q36-50 58-48Q0-42-58-48Z" fill="#496078"/>
      <g v-if="detailed">
        <path d="M-35-62Q0-60 35-62M-49-47Q0-41 49-47" fill="none" stroke="#244b56" stroke-width="3"/>
        <path d="M-31-58H31M-36-54H36" stroke="#92b2b5" stroke-width="1.5"/>
        <g v-for="side in [-1,1]" :key="side" :transform="'scale('+side+' 1)'">
          <path d="M32 1V-5H50V1Z" fill="#888f7f"/>
          <path d="M38-25V-8M43-25V-8" stroke="#d09b60"/>
          <path d="M26-26V-21" stroke-width="1.5"/><ellipse cx="26" cy="-17" rx="4" ry="5" fill="#d9593f" stroke-width="1.3"/>
          <path d="M26-12V-8" stroke="#f4c364"/>
        </g>
      </g>
      <text y="-31" text-anchor="middle" font-size="15" fill="#7b4937" stroke="none" font-weight="bold">绍兴大学</text>
    </g>
    <g pointer-events="none"><use href="#cloud" x="1091" y="143"/><use href="#cloud" x="180" y="119"/><use href="#cloud" x="174" y="778"/></g>
  </svg>
</template>
<style lang="scss">
.drawing [data-site] {cursor:pointer}
.villa {transition:transform .35s,opacity .35s}
.drawing .cutaway {transform:scaleY(.53);opacity:.78}
.drawing .cutaway:hover {opacity:1}
.drawing [data-site]:hover {filter:drop-shadow(0 0 4px #ff9e34) brightness(1.08)}
.drawing [data-site].selected {filter:drop-shadow(0 0 2px #fff8bf) drop-shadow(0 0 6px #eb8716) brightness(1.07)}
.paper-map.autumn .trees{filter:hue-rotate(-49deg) saturate(1.45)}
.paper-map.autumn .terrain{filter:hue-rotate(-25deg)}
.paper-map.winter .terrain,.paper-map.winter .trees{filter:saturate(.45) brightness(1.1)}
.paper-map.night .drawing {filter:brightness(.63) saturate(.85) hue-rotate(34deg)}
.paper-map.night .window-pane {fill:#ffe654}
</style>
