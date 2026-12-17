<script setup>
import { ref,computed,onMounted,onBeforeUnmount,watch } from 'vue'
import { Search,X,ArrowUpDown,Play,Pause,RotateCcw,Route,Footprints,LocateFixed,ChevronRight,MapPin } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import Illustration from './illustration.vue'
import Walker from './walker.vue'
import { sites,places,routes } from './campus-data.js'
import { plan,locate } from './paths.js'
import { usePaperMap } from './use-paper-map.js'

const host=ref(),shell=ref(),input=ref(''),detail=ref(null)
const map=usePaperMap(shell,host)
const start=ref('gate'),end=ref('library'),kind=ref('visit'),tour=ref(false)
const distance=ref(0),playing=ref(false),locked=ref(false),speed=ref(1)
const line=computed(()=>plan(start.value,end.value,tour.value?'tour':kind.value))
const points=computed(()=>line.value.points.map(p=>p.x+','+p.z).join(' '))
const position=computed(()=>locate(line.value,distance.value))
const visited=computed(()=>line.value.visits.filter(p=>p.distance<=distance.value))
const current=computed(()=>places[visited.value.at(-1).site])
const done=computed(()=>distance.value>=line.value.distance)
const results=computed(()=>input.value.trim()?sites.filter(p=>p.name.includes(input.value.trim())):[])
const label=computed(()=>playing.value?'暂停行走':done.value?'重新行走':distance.value?'继续行走':'开始行走')
// 人物经过时把地名移到道路下方，避免重叠。
function labelY(p){
  return p.id==='gate'||(Math.abs(position.value.x-p.x)<76 && Math.abs(position.value.z-p.z)<38)?33:-41
}
let frame,last,stay
function pause(){playing.value=false;cancelAnimationFrame(frame)}
function reset(){
  pause();distance.value=0;stay=0;detail.value=null;locked.value=false;map.fly()
}
function change(a,b,type=kind.value){
  reset();tour.value=false;start.value=a;end.value=b;kind.value=type;input.value=''
}
function overview(){locked.value=false;map.fly()}
// 到达路口时保留上一段的朝向变化，过站稍作停留后继续沿道路前进。
function walk(now){
  // rAF 时间戳是帧起点，首帧可能早于点击事件。
  const dt=Math.max(0,Math.min(.1,(now-last)/1000))*speed.value;last=now
  if(!document.hidden){
    if(stay>0)stay-=dt
    else {
      const next=line.value.visits[visited.value.length]
      distance.value=Math.min(distance.value+dt*78,next.distance)
      if(distance.value===next.distance)stay=1.4
    }
    if(locked.value)map.follow(position.value)
    if(done.value){pause();return}
  }
  frame=requestAnimationFrame(walk)
}
function toggle(){
  if(playing.value){pause();return}
  if(done.value)reset()
  detail.value=null;input.value='';playing.value=true;last=performance.now()
  if(innerWidth<=760)shell.value.folded=true
  if(distance.value===0){
    locked.value=innerWidth<=760
    if(locked.value)map.fly(position.value.x,position.value.z-36,2.3)
    else map.fly()
  }else if(!locked.value)map.fly()
  frame=requestAnimationFrame(walk)
}
function playTour(){
  reset();tour.value=true;toggle()
}
function focus(p){
  pause();locked.value=false;detail.value=p;input.value=''
  if(innerWidth<=760)shell.value.folded=true
  map.fly(p.x,p.z-32,innerWidth<=760?2.55:1.65)
}
function destination(p){
  change(start.value===p.id?end.value:start.value,p.id)
  toggle()
}
function follow(){
  locked.value=!locked.value
  if(locked.value)map.fly(position.value.x,position.value.z-36,innerWidth<=760?2.4:1.65)
  else overview()
}
function ifDragged(){if(map.dragged())locked.value=false}
function key(e){
  if(e.key==='Escape'){
    if(input.value)input.value=''
    else if(detail.value){detail.value=null;overview()}
    else pause()
  }
}
watch(()=>shell.value?.folded,folded=>{if(!folded && innerWidth<=760)detail.value=null})
onMounted(()=>window.addEventListener('keydown',key))
onBeforeUnmount(()=>{pause();window.removeEventListener('keydown',key)})
</script>
<template>
  <MapShell ref="shell" paper @zoom="map.magnify" @reset="overview">
    <svg ref="host" class="paper-map" aria-label="绍兴大学插画地图" @wheel.prevent="map.wheel" @pointerdown="map.down"
      @pointermove="map.move($event);ifDragged()" @pointerup="map.up" @pointercancel="map.up" @lostpointercapture="map.up" @pointerleave="map.up">
      <g :transform="map.transform.value">
        <Illustration/>
        <polyline :points="points" stroke="#fffbed" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <polyline :points="points" stroke="#d95530" stroke-width="7" stroke-dasharray="9 11" stroke-linecap="round" fill="none"/>
        <polyline :points="points" stroke="#168975" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"
          :stroke-dasharray="distance+' '+(line.distance+1)"/>
        <g v-for="p in line.visits" :key="p.distance">
          <circle :cx="p.x" :cy="p.z" r="9" :fill="p.distance<=distance?'#187e67':'#d95530'" stroke="#fff6de" stroke-width="4"/>
        </g>
        <g v-for="p in sites" :key="p.id" class="spot" :class="{seen:visited.some(v=>v.site===p.id),here:current.id===p.id||detail?.id===p.id}"
          :transform="'translate('+p.x+' '+p.z+')'" @click="!map.dragged()&&focus(p)" role="button" tabindex="0" :aria-label="'探索'+p.name" @keydown.enter="focus(p)" @keydown.space.prevent="focus(p)">
          <rect x="-90" :y="p.id==='gate'?-84:-200" width="180" :height="p.id==='gate'?118:184" fill="transparent"/>
          <ellipse v-if="p.id!=='gate' && (current.id===p.id||detail?.id===p.id)" class="site-glow" cy="-101" rx="98" ry="81"/>
          <g :transform="'translate(0 '+labelY(p)+')'">
            <rect :x="-p.name.length*10-14" y="-16" :width="28+p.name.length*20" height="33" rx="15"/>
            <text y="7" font-size="19" font-weight="bold" text-anchor="middle">{{p.name}}</text>
          </g>
        </g>
        <Walker :position="position" :moving="playing" :stride="playing?Math.sin(distance/4):0"/>
      </g>
    </svg>
    <div class="compass" aria-label="上北下南">北<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24"/><path d="M30 2L40 39L30 32L20 39Z"/><path d="M30 2V32L20 39Z" fill="#ec9561"/></svg></div>
    <template #panel>
      <div class="row"><h2>校园漫游</h2><small>绍兴大学 · {{sites.length}} 处地点</small></div>
      <form class="search-place" @submit.prevent="results.length&&focus(results[0])">
        <Search :size="17"/><input v-model="input" placeholder="搜索地点，如图书馆" aria-label="搜索地点"/>
        <button v-if="input" type="button" title="清空搜索" @click="input=''"><X/></button>
        <ul v-if="input.trim()"><li v-if="!results.length">未找到地点，试试其他名称</li>
          <li v-for="p in results" :key="p.id"><button type="button" @click="focus(p)"><MapPin/>{{p.name}}</button></li>
        </ul>
      </form>
      <div class="directions">
        <label>起<select aria-label="起点" :value="tour?'gate':start" @change="change($event.target.value,tour?'gate':$event.target.value===end?start:end)">
          <option v-for="p in sites" :key="p.id" :value="p.id">{{p.name}}</option>
        </select></label>
        <label>终<select aria-label="终点" :value="tour?'gate':end" @change="change(tour?'gate':start,$event.target.value)">
          <option v-for="p in sites" :key="p.id" :value="p.id" :disabled="p.id===(tour?'gate':start)">{{p.name}}</option>
        </select></label>
        <button title="交换起终点" :disabled="tour" @click="change(end,start)"><ArrowUpDown/></button>
      </div>
      <div class="segments"><button v-for="(r,id) in routes" :key="id" :class="{chosen:!tour&&id===kind}" @click="change(start,end,id)">{{r.name}}</button></div>
      <div class="row trip">
        <b>{{line.meters}} 米</b><span>步行约 {{Math.ceil(line.meters/70)}} 分钟</span><small>{{line.visits.length}} 站</small>
      </div>
      <div class="actions">
        <button class="primary" @click="toggle"><Pause v-if="playing"/><Play v-else/>{{label}}</button>
        <button title="重置行程" @click="reset"><RotateCcw/></button>
        <button title="切换播放速度" @click="speed=speed===4?1:speed*2">{{speed}}×</button>
      </div>
      <button class="tour-play" @click="playTour"><Route/>{{tour?'重新播放完整导览':'一键播放校园全程导览'}}</button>
      <hr/>
      <div class="row"><h3>{{tour?'全程导览':'沿途故事'}}</h3><small>{{done?'已抵达':current.name}} · {{visited.length}} / {{line.visits.length}}</small></div>
      <p aria-live="polite">{{current.story}}</p>
      <ol class="stops">
        <li v-for="(stop,i) in line.visits" :key="stop.distance" :class="{past:stop.distance<=distance}">
          <button @click="focus(places[stop.site])"><b>{{i+1}}</b>{{places[stop.site].name}}<ChevronRight/></button>
        </li>
      </ol>
    </template>
    <template #tools><button title="跟随人物" :class="{following:locked}" @click="follow"><LocateFixed/></button></template>
    <article v-if="detail" class="glass place-card">
      <div class="row"><h2>{{detail.name}}</h2><button title="关闭介绍" @click="detail=null;overview()"><X/></button></div>
      <p>{{detail.story}}</p>
      <div class="row"><button @click="change(detail.id,detail.id===end?start:end)">设为起点</button>
        <button class="primary" @click="destination(detail)"><Footprints/>走到这里</button></div>
    </article>
    <div v-else-if="shell?.folded" class="glass mini-trip">
      <button @click="toggle"><Pause v-if="playing"/><Play v-else/>{{label}}</button>
      <small>{{done?'已抵达':current.name}} · {{visited.length}} / {{line.visits.length}} 站</small>
      <button title="打开路线" @click="shell.folded=false"><Route/></button>
    </div>
  </MapShell>
</template>
<style lang="scss">
.atlas.paper {
  .paper-map {display:block;width:100%;height:100%;cursor:grab;touch-action:none;user-select:none;background:#d5e492}
  .paper-map:active {cursor:grabbing}
  .spot {cursor:pointer}
  .site-glow {stroke:#ffbc42;fill:#ffda5426;stroke-width:5;stroke-dasharray:10 9;filter:drop-shadow(0 0 4px white)}
  .spot g rect {stroke:#9b7853;stroke-width:1.7;fill:#fff9dc}
  .spot text {fill:#543f32}
  .spot.seen g rect {fill:#237761;stroke:white;stroke-width:3}
  .spot.seen text,.spot:hover text,.spot.here text {fill:white}
  .spot.here g rect,.spot:hover g rect {fill:#d65c30;stroke:white;stroke-width:3}
  .compass {position:absolute;top:20px;right:20px;font-size:14px;font-weight:700;text-align:center;color:#285747;pointer-events:none}
  .compass svg {width:58px;display:block;fill:#285747}
  .compass circle {fill:#fffbe8a8;stroke:#285747}
  .search-place {position:relative;display:flex;align-items:center;margin:16px 0}
  .search-place input {width:100%;padding:11px 31px 11px 36px}
  .search-place>svg {position:absolute;left:11px}
  .search-place>button {position:absolute;right:8px}
  .search-place ul {position:absolute;z-index:2;top:100%;background:var(--top);box-shadow:0 5px 10px #78613522;width:100%;border-radius:8px;border:1px solid var(--rim);padding:9px;max-height:220px;overflow:auto}
  .search-place li button {width:100%;padding:8px;justify-content:start}
  .directions {display:grid;grid-template-columns:1fr auto;gap:8px 11px;align-items:center}
  .directions label {display:flex;align-items:center;gap:10px;font-weight:600;color:var(--tint)}
  .directions label:nth-child(2) {color:#be5635}
  .directions select {flex:1;font-weight:400}
  .directions button {grid-column:2;grid-row:1/3;padding:8px}
  .trip {margin:17px 0 13px}
  .trip b {font-size:19px;color:var(--tint)}
  .actions {display:flex;gap:8px}
  .actions button:not(.primary) {flex:0 0 39px;border:1px solid var(--rim);border-radius:9px}
  .tour-play {width:100%;padding:10px 0;margin-top:9px;background:#f6edd6;color:#905028;border-radius:8px}
  .stops {padding:0;list-style:none;margin:13px 0 0}
  .stops li {margin-left:10px;padding:0 0 11px 20px;border-left:2px dashed #ccceae}
  .stops li:last-child {border-color:transparent;padding-bottom:0}
  .stops button {margin-left:-33px;gap:12px;width:calc(100% + 33px);justify-content:start}
  .stops b {display:grid;place-items:center;background:#e1e6cd;height:24px;width:24px;border-radius:50%;font-size:12px}
  .past b,.following {color:white;background:var(--accent)}
  .stops svg {margin-left:auto;color:var(--quiet);width:15px}
  p {line-height:1.75;font-size:13px;color:var(--quiet);margin:8px 0}
  .place-card,.mini-trip {position:absolute;bottom:43px;right:30px;width:min(330px,94%);padding:18px}
  .place-card .primary {width:55%}
  .mini-trip {display:flex;justify-content:space-between;align-items:center}
  @media(max-width:760px){
    .place-card,.mini-trip {bottom:32px;right:50%;transform:translateX(50%)}
    .compass {right:8px;top:8px}
    .compass svg {width:42px}
  }
}
</style>
