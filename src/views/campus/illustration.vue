<script setup>
import { project,groundMatrix } from './paths.js'
import { roadWidth } from './campus-data.js'
import PaperBuilding from './paper-building.vue'
const {campus,route}=defineProps({campus:Object,route:Array})
const emit=defineEmits(['explore'])
const [tx,tz,tw,td]=campus.track
const [gx,gz]=campus.nodes.gate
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
function tree(x,z,height=0,scale=.7+random()*.55){
  if(inWater(x,z)||Math.abs(x-tx)<tw/2+4&&Math.abs(z-tz)<td/2+4)return
  const p=project(x,z,height)
  const n=random()
  trees.push({...p,scale,kind:n>.87?'blossom':n>.57?'pine':n>.33?'lime':'elm'})
}
for(let i=0;i<620;i++){
  const x=random()*2130-450,z=random()*1550-290
  if(x<65||x>1100||z<40||z>841)tree(x,z)
}
for(const [[x,z],[u,v]] of campus.streets){
  const len=Math.hypot(u-x,v-z)
  for(let a=22;a<len-14;a+=25){
    const side=random()>.5?1:-1
    const dx=x+((u-x)*a-(v-z)*side*22)/len,dz=z+((v-z)*a+(u-x)*side*22)/len
    if(!blocks.some(b=>Math.abs(dx-b.x)<b.w/2+8&&Math.abs(dz-b.center)<b.d/2+10))tree(dx,dz,0,.67+random()*.32)
  }
}
for(const [x,z,w,d,h] of campus.hills){
  for(let i=0;i<Math.min(130,w*d/200);i++){
    const a=random()*2-1,b=random()*2-1,r=1-a*a-b*b
    if(r>.02)tree(x+w*a,z+d*b,h*r*.78)
  }
}
trees.sort((a,b)=>a.z-b.z)
</script>
<template>
  <g class="drawing" stroke-linecap="round" stroke-linejoin="round">
    <defs>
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
      <g id="blossom">
        <ellipse rx="16" ry="5" fill="#887348" opacity=".2"/>
        <path d="M0 0V-24M-9-17L0-9L9-18" stroke="#8d5a45" stroke-width="3" fill="none"/>
        <path d="M-13-12Q-24-19-14-25Q-18-36-7-33Q-2-46 7-34Q20-38 15-23Q24-13 7-10Q-6-7-13-12Z" fill="#f0a3a0" stroke="#cb7c77" stroke-width="1.5"/>
        <path d="M-11-24Q-15-33-6-30Q1-40 6-30M6-19L10-22" stroke="#ffdbcc" stroke-width="5" fill="none"/>
      </g>
      <g id="boat" stroke="#735344" stroke-width="2">
        <path d="M-35 0Q0 6 35 0L24 9H-20Z" fill="#945d3e"/>
        <path d="M-20 0Q-10-24 0 0H19Q12-18-1-13Q-17-15-20 0" fill="#554747"/>
        <path d="M-43 14H20M31 10H49" stroke="#e6f9ed"/>
      </g>
      <g id="cloud" fill="#fffef3" stroke="#e0e5c6" stroke-width="2">
        <path d="M-70 0Q-91-23-42-25Q-38-58-5-41Q16-66 38-32Q60-39 58-20Q94-15 69 0Z"/>
        <path d="M-42 9H31M42 9H55"/>
      </g>
      <pattern id="grass" width="84" height="64" patternUnits="userSpaceOnUse">
        <path d="M8 12l3 4 4-8M45 49l4 5 1-6m2 5 4-3M63 24l2-4" stroke="#94b962" stroke-width="2" fill="none"/>
        <circle cx="28" cy="26" r="2" fill="#fffada"/>
      </pattern>
      <pattern id="wave" width="89" height="29" patternUnits="userSpaceOnUse">
        <path d="M0 3H23M32 15H70M44 20H50" fill="none" stroke="#d3f5da" stroke-width="2"/>
      </pattern>
      <pattern id="tile" width="9" height="8" patternUnits="userSpaceOnUse">
        <path d="M3 0L0 8M0 7H9" stroke="#fff6df" opacity=".3" fill="none"/>
      </pattern>
      <g id="window"><rect width="12" height="14" rx="1" fill="#6da7b4" stroke="#555d60" stroke-width="1.5"/><path d="M2 12L10 3V12" fill="#b8d8d7"/><path d="M6 1V14M0 5H12" stroke="#fbf1da"/></g>
      <linearGradient id="meadow" x2=".2" y2="1"><stop stop-color="#b3d77a"/><stop offset="1" stop-color="#e1e99a"/></linearGradient>

    </defs>
    <g class="terrain" :transform="groundMatrix">
      <rect x="-3000" y="-3000" width="7200" height="7500" fill="#dcebc2"/>
      <polygon :points="campus.boundary.join(' ')" fill="url(#meadow)" stroke="#8ab064" stroke-width="7"/>
      <rect x="-740" y="-620" width="2900" height="2100" fill="url(#grass)" opacity=".65"/>
      <g v-for="(water,i) in campus.water" :key="i">
        <polygon :points="water.join(' ')" fill="#74c7cb" stroke="#4ba7a0" stroke-width="9"/>
        <polygon :points="water.join(' ')" fill="url(#wave)" stroke="#c2ebca" stroke-width="3"/>
      </g>
      <g v-for="([x,z,w,d,h],i) in campus.hills" :key="i" class="mountain">
        <ellipse v-for="j in 6" :key="j" :cx="x-j*h*.056" :cy="z-j*h*.11" :rx="w*(1.12-j*.135)" :ry="d*(1.12-j*.135)"
          :fill="['#74a765','#77af68','#86b664','#98c86c','#aad178','#bdde84'][j-1]" stroke="#629355" stroke-width="2"/>
      </g>
      <g class="sports-field" :transform="'translate('+tx+' '+tz+')'">
        <rect v-for="i in 6" :key="i" :x="-tw/2+i*3" :y="-td/2+i*3" :width="tw-i*6" :height="td-i*6" :rx="tw/2-i*3" stroke="#fff3e1" :fill="i===6?'#76bc6a':'#e37155'"/>
        <g stroke="#fcffe4" stroke-width="1.8" fill="none">
          <rect :x="-tw*.25" :y="-td*.3" :width="tw*.5" :height="td*.6"/>
          <path :d="'M'+(-tw*.25)+' 0h'+tw*.5"/><circle r="12"/>
        </g>
      </g>
      <g v-if="campus.courts" :transform="'translate('+campus.courts[0]+' '+campus.courts[1]+')'">
        <g v-for="i in 6" :key="i" :transform="'translate('+((i%2)*62-31)+' '+(Math.floor((i-1)/2)*52-52)+')'">
          <rect x="-29" y="-24" width="58" height="48" fill="#da8561"/>
          <rect x="-25" y="-18" width="50" height="36" fill="#579f8b" stroke="#fff"/>
          <path d="M0-18V18" stroke="#fff"/><circle r="6" fill="none" stroke="white"/>
        </g>
      </g>
      <g v-for="([x,z,w,d],i) in campus.extras" :key="i" :transform="'translate('+x+' '+z+')'">
        <rect :x="-w/2" :y="-d/2" :width="w" :height="d" fill="#f9e9bd" stroke="#927858"/>
        <rect :x="-w/2-2" :y="-d/2-9" :width="w+4" :height="d" fill="#879f93" stroke="#536c60"/>
      </g>
      <g class="roads" v-for="(color,i) in ['#aeaa76','#fff6ce','#e9cf9e']" :key="i" :stroke="color" :stroke-width="roadWidth+[8,5,-1][i]">
        <path v-for="(segment,j) in campus.streets" :key="j" :d="'M'+segment.join('L')"/>
      </g>
    </g>
    <g class="trees">
      <use v-for="(t,i) in trees" :key="i" :href="'#'+t.kind" :transform="'translate('+t.x+' '+t.z+') scale('+t.scale+')'"/>
    </g>
    <g v-if="campus.key==='nanshan'" :transform="locate(486,468)"><use href="#boat"/></g>
    <slot/>
    <g class="buildings">
      <g v-for="b in blocks" :key="b.id" :data-site="b.id" :transform="locate(b.x,b.center)" @click="emit('explore',b.id)">
        <PaperBuilding :block="b" :class="{cutaway:coversRoad(b)}"/>
      </g>
    </g>
    <g :transform="locate(gx,gz)+' skewY(11)'" stroke="#6b4f41" stroke-width="2">
      <path d="M-48 0V-49H48V0H34V-27H-34V0Z" fill="#ffedbf"/>
      <path d="M-58-48Q-36-50-32-61H32Q36-50 58-48Q0-42-58-48Z" fill="#496078"/>
      <text y="-31" text-anchor="middle" font-size="15" fill="#7b4937" stroke="none" font-weight="bold">绍兴大学</text>
    </g>
    <use href="#cloud" x="1091" y="143"/><use href="#cloud" x="180" y="119"/><use href="#cloud" x="174" y="778"/>
  </g>
</template>
<style lang="scss">
.drawing .buildings {cursor:pointer}
.villa {transition:transform .35s,opacity .35s}
.drawing .cutaway {transform:scaleY(.53);opacity:.78}
.drawing .cutaway:hover {transform:none;opacity:1}
.drawing .buildings>g:hover,.villa.active {filter:drop-shadow(0 0 6px #ff8d24) brightness(1.13)}
.paper-map.autumn .trees{filter:hue-rotate(-49deg) saturate(1.45)}
.paper-map.autumn .terrain{filter:hue-rotate(-25deg)}
.paper-map.winter .terrain,.paper-map.winter .trees{filter:saturate(.45) brightness(1.1)}
.paper-map.night .drawing {filter:brightness(.63) saturate(.85) hue-rotate(34deg)}
.paper-map.night .window-pane {fill:#ffe654}
</style>
