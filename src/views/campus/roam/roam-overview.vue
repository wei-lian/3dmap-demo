<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { X, Navigation2, Footprints, Zap, Search } from 'lucide-vue-next'
import MapGround from './map-ground.vue'
import StreetLabels from '../navigation/street-labels.vue'
import { arrangeStreets } from '../navigation/labels.js'
import { headingName } from '../navigation/streets.js'
import { searchNanshan } from '../nanshan/directory.js'

const props=defineProps({campus:Object,roads:Array,stops:Array,position:Object})
const emit=defineEmits(['close','jump','go'])
const panel=ref(),cursor=ref(''),instant=ref(false),query=ref('')
function pick(id){emit(instant.value?'jump':'go',id)}
// 正北始终在上，按同一比例投影角色、道路中心线与可站立的快捷位置。
const box='0 0 364 318'
const project=([x,z])=>[11+x*.312,31+z*.312]
const defaults=props.stops.map(([id,name,point],i)=>{
  const [x,y]=project(point)
  return {id,name,x,y,num:i+1}
})
// 路口仅在快速到达中出现。实际站点按搜索结果重新编号，地图与列表共用同一个序号。
const automatic=[
  ...defaults.map(m=>props.campus.places[m.id]).filter(Boolean),
  ...props.campus.sites.filter(p=>!defaults.some(m=>m.id===p.id))
]
const marks=computed(()=>{
  if(instant.value)return defaults
  const key=query.value.trim()
  const sites=key?searchNanshan(automatic,key):automatic
  return sites.map(({id,name,x,z},i)=>{
    const [u,v]=project(props.campus.entries?.[id]?.line.at(-1)??[x,z])
    return {id,name,x:u,y:v,num:i+1}
  })
})
// 密集组团只保留互不遮挡的点，键盘或鼠标指到的地点优先显示。
const pins=computed(()=>{
  if(instant.value)return defaults
  const selected=marks.value.find(m=>m.id===cursor.value)
  const visible=selected?[selected]:[]
  for(const m of marks.value){
    if(visible.length>=defaults.length)break
    if(visible.every(p=>Math.hypot(p.x-m.x,p.y-m.y)>=19))visible.push(m)
  }
  return visible
})
const here=computed(()=>project([props.position.x,props.position.z]))
const streets=computed(()=>{
  const areas=pins.value.map(m=>({x:m.x,z:m.y,rx:8,rz:8}))
  areas.push({x:here.value[0],z:here.value[1],rx:10,rz:10})
  return arrangeStreets(props.roads,project,{w:364,h:318},areas,'',{overview:true,local:false})
})
onMounted(()=>panel.value.showModal())
onBeforeUnmount(()=>panel.value.close())
</script>
<template>
  <dialog class="roam-overview" ref="panel" aria-labelledby="roam-spots-title" @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <div class="roam-sheet">
      <div class="row">
        <h2 id="roam-spots-title">南山校区 · 目的地</h2>
        <div class="trip-mode">
          <button :aria-pressed="!instant" @click="instant=false"><Footprints/>自动行走</button>
          <button :aria-pressed="instant" @click="instant=true;query=''"><Zap/>快速到达</button>
        </div>
        <button aria-label="关闭目的地"  @click="$emit('close')"><X :size="18"/></button>
      </div>
      <div class="roam-body">
        <div class="roam-area">
          <svg :viewBox="box" role="img" aria-label="南山校区道路与快捷地点，北朝上">
            <g transform="translate(11 31) scale(.312)">
              <MapGround :campus="campus" :roads="roads"/>
            </g>
            <g font-size="12" font-weight="bold" text-anchor="middle" fill="#e2f1ff">
              <text x="182" y="16" fill="#ff9c89">北</text><text x="182" y="312">南</text>
              <text x="352" y="164">东</text><text x="12" y="164">西</text>
            </g>
          </svg>
          <StreetLabels :frame="streets" :viewBox="box"/>
          <svg :viewBox="box" class="roam-points">
            <polyline v-if="position.trip?.line.length" :points="[here,...position.trip.line.map(project)].join(' ')"
              fill="none" stroke="#64fff2" stroke-width="2.6" stroke-linejoin="round" pointer-events="none"/>
            <g v-for="m in pins" :key="m.id" :transform="'translate('+m.x+' '+m.y+')'" aria-hidden="true"
              :class="{lit:cursor===m.id}" @click="pick(m.id)" @pointerenter="cursor=m.id" @pointerleave="cursor=''">
              <circle r="9"/>
              <text text-anchor="middle" y="3.8">{{m.num}}</text>
            </g>
            <g :transform="'translate('+here.join(' ')+') rotate('+position.heading+')'" pointer-events="none">
              <circle r="12" fill="none" stroke="#62f9f4" stroke-width="2"/>
              <path d="M0-23L7-12L0-15L-7-12Z" fill="#62f9f4" stroke="#0a3049"/>
              <circle v-if="!pins.some(m=>Math.hypot(m.x-here[0],m.y-here[1])<11)" r="4" fill="#62f9f4"/>
            </g>
          </svg>
        </div>
        <div class="destinations">
          <label v-if="!instant"><Search/><input v-model="query" type="search" aria-label="搜索目的地" placeholder="搜索教学楼、书院或公寓" @keydown.enter.prevent="!$event.isComposing&&marks.length&&pick(marks[0].id)"/></label>
          <div class="roam-menu" :class="{automatic:!instant}" aria-label="目的地列表" :key="instant+'-'+query">
          <small v-if="!marks.length">没有匹配地点，请更换关键词</small>
          <button v-for="m in marks" :key="m.id" :aria-label="m.name" :class="{lit:cursor===m.id}"
            @focus="cursor=m.id" @blur="cursor=''" @pointerenter="cursor=m.id" @pointerleave="cursor=''" @click="pick(m.id)">
            <i>{{m.num}}</i><span>{{m.name}}</span>
          </button>
          </div>
        </div>
      </div>
      <div class="roam-info"><Navigation2 :size="15" :style="{transform:'rotate('+position.heading+'deg)'}"/>
        <strong>朝{{headingName(position.heading)}} {{position.heading}}°</strong>
        <span>{{instant?'点击地点直接到达':'从当前位置沿路步行，可随时切换视角或手动接管'}}</span>
      </div>
    </div>
  </dialog>
</template>
<style lang="scss">
.atlas .roam-hud .roam-overview{
  pointer-events:auto;position:fixed;inset:0;margin:auto;border:1px solid #699bc65c;
  border-radius:20px;color:#ecf7ff;background:#0b213aec;padding:0;width:min(862px,95vw);
  max-width:96vw;max-height:94dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
  box-shadow:0 24px 80px #00112670;backdrop-filter:blur(20px);
  &::backdrop{background:#04122580}
  .roam-sheet{padding:18px}
  h2{font-size:18px;letter-spacing:.5px}
  .row>button{height:32px;width:32px;border-radius:50%;background:var(--wash)}
  .trip-mode{
    display:flex;gap:3px;background:#04172d8a;padding:3px;border-radius:10px;margin-left:auto;margin-right:12px;
    button{font-size:13px;padding:6px 10px;border-radius:8px}
    svg{width:15px;height:15px}
  }
  .destinations{
    min-width:0;display:flex;flex-direction:column;gap:8px;
    label{display:flex;align-items:center;gap:8px;padding:0 12px;border:1px solid var(--rim);border-radius:10px;background:#02172c6b}
    svg{width:16px;color:#8ccfe3}
    input{width:100%;min-width:0;padding:9px 0;color:inherit;background:none;border:none;outline:none;font-size:14px}
    label:focus-within{border-color:#88eff7}
    input::placeholder{color:#a7c6da}
    .roam-menu{flex-grow:1}
    .automatic{overflow:auto;max-height:min(40dvh,340px);align-content:start;grid-template-columns:1fr;scrollbar-width:thin;touch-action:pan-y;padding-right:4px}
    .automatic button{height:auto;touch-action:pan-y}
  }
  .roam-body{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(300px,1fr);gap:16px;margin:13px 0}
  .roam-area{
    position:relative;width:100%;aspect-ratio:364/318;align-self:center;border-radius:15px;
    overflow:hidden;background:radial-gradient(ellipse,#163e52,#0a1a30);border:1px solid var(--rim);
    >svg{position:absolute;inset:0;width:100%;height:100%}
  }
  .roam-points{
    g[aria-hidden]{cursor:pointer}
    circle[r="9"]{fill:#193d69;stroke:#e2f9ff;stroke-width:1.2px}
    text{fill:white;font:bold 11px Arial}
    .lit circle{fill:#007bff;stroke:#99f3ff}
  }
  .roam-menu{
    position:static;max-height:none;align-self:stretch;width:auto;padding:0;overflow:visible;gap:7px;
    button{justify-content:flex-start;gap:6px;min-height:41px;height:100%;padding:6px 8px;font-size:13px}
    i{display:grid;place-items:center;width:21px;height:21px;border-radius:50%;border:1px solid #aeddec80;font:600 12px Arial}
    .lit{background:#1363a8;color:white}
  }
  .roam-info{display:flex;gap:8px;align-items:center;color:#7dfbf2;font-size:13px}
  .roam-info span{white-space:normal;color:#c3d9e8}
  @media(max-width:730px) and (orientation:portrait){
    width:min(95vw,425px);
    .row{flex-wrap:wrap}
    .trip-mode{margin:0;order:3;width:100%;margin-top:6px}
    .trip-mode button{flex:1}
    .destinations .automatic{max-height:23dvh;grid-template-columns:1fr 1fr}
    .automatic span{white-space:normal;text-align:left}
    .roam-area{max-height:36dvh}
    .destinations input{font-size:16px;padding:6px 0}
    .roam-sheet{padding:12px}
    .roam-body{grid-template-columns:100%;gap:10px;margin:9px 0}
    .roam-menu{gap:5px}
    .roam-menu button{font-size:12px;min-height:34px;padding:4px 6px}
    .roam-info{font-size:12px}
    h2{font-size:15px}
  }
  @media(orientation:landscape) and (max-height:510px){
    .destinations .automatic{max-height:42dvh;grid-template-columns:1fr 1fr}
    .automatic span{white-space:normal;text-align:left}
    .destinations input{padding:5px 0}
    .roam-sheet{padding:7px 12px}
    h2{font-size:15px}
    .roam-body{margin:6px 0;grid-template-columns:1fr minmax(265px,1.13fr);gap:9px}
    .roam-menu{gap:4px}
    .roam-menu button{font-size:12px;min-height:31px;padding:3px 5px}
    .roam-area{width:auto;height:min(61dvh,280px);max-width:100%;justify-self:center}
    .roam-info{font-size:12px}
  }
}
</style>
