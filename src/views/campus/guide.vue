<script setup>
import {ref,computed,onMounted,onBeforeUnmount,watch} from 'vue'
import { useRoute } from 'vue-router'
import { Search,X,ArrowUpDown,Play,Pause,RotateCcw,Route,Footprints,LocateFixed,ChevronRight,MapPin,Sun,Moon } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import Illustration from './illustration.vue'
import PaperBuilding from './paper-building.vue'
import Walker from './walker.vue'
import { getCampus,characters,itineraries,modes } from './campus-data.js'
import { plan,locate,project,screenPosition,continueRoute,nextDestination } from './paths.js'
import { usePaperMap } from './use-paper-map.js'
const campus=getCampus(useRoute().query.campus)
const {sites,places,buildings}=campus
const host=ref(),shell=ref(),input=ref(''),detail=ref(null),interior=ref(false)
const map=usePaperMap(shell,host)
const season=ref('spring'),night=ref(false),avatar=ref(0),tour=ref('visit')
const stops=ref(['gate','hall','class','library']),origin=ref(null),kind=ref('visit')
const distance=ref(0),playing=ref(false),locked=ref(false),speed=ref(1)
const line=computed(()=>plan(campus,stops.value,origin.value))
const points=computed(()=>line.value.points.map(p=>project(p.x,p.z)))
const trace=computed(()=>points.value.map(p=>p.x+','+p.z).join(' '))
const world=computed(()=>locate(line.value,distance.value))
const position=computed(()=>screenPosition(world.value))
const covered=computed(()=>[...points.value.filter((p,i)=>line.value.points[i].distance<distance.value),position.value].map(p=>p.x+','+p.z).join(' '))
const visited=computed(()=>line.value.visits.filter(p=>p.distance<=distance.value))
const current=computed(()=>places[visited.value.at(-1)?.site]||{name:'途中',story:'从当前路段继续前往下一站。'})
const done=computed(()=>distance.value>=line.value.distance)
const results=computed(()=>input.value.trim()?sites.filter(p=>p.name.includes(input.value.trim())):[])
const label=computed(()=>playing.value?'暂停行走':done.value?'重新行走':distance.value?'继续行走':'开始行走')
const block=computed(()=>buildings.find(b=>b.id===detail.value?.id))
const first=computed(()=>origin.value?'here':stops.value[0]),lastStop=computed(()=>stops.value.at(-1))
const via=computed(()=>stops.value.slice(origin.value?0:1,-1))
const available=computed(()=>sites.filter(p=>!stops.value.includes(p.id)))
// 建筑标签放在门前；自然景点的图标独立于实际停靠点。
function anchor(p){
  const b=buildings.find(b=>b.id===p.id)
  if(b)return project(b.x,b.center+b.d/2+19)
  if(p.id==='gate')return project(p.x,p.z+32)
  if(p.id==='field')return project(campus.track[0],campus.track[1]+16)
  return project(p.x,p.z+(p.id==='hill'?-30:31))
}
function translate(p){return 'translate('+p.x+' '+p.z+')'}
let frame,last,stay=0
function pause(){playing.value=false;cancelAnimationFrame(frame)}
function overview(){locked.value=false;map.fly()}
function reset(){pause();distance.value=0;stay=0;detail.value=null;overview()}
function setRoute(ids,from=null,mode='custom'){
  reset();origin.value=from;stops.value=ids;kind.value=mode;input.value=''
}
function change(a,b,type='normal',from=null){
  if(a===b)return
  const between=type==='scenic'?['hill','lake']:type==='visit'?['hall','class']:[]
  const stops=[...between.filter(id=>id!==a&&id!==b),b]
  if(!from?.site) setRoute(stops,from,type)
  else setRoute([a,...stops],null,type)
}
// 切换终点时沿用行走进度。手动编辑起点则重新规划。
function changeEnd(id){
  if(distance.value>0||origin.value){
    const here=world.value
    if(here.site===id)return
    setRoute(here.site?[here.site,id]:[id],here.site?null:here)
  }else setRoute([first.value,...via.value.filter(v=>v!==id),id])
}
function selectMode(type){
  const from=distance.value>0||origin.value?world.value:null
  const a=from?(from.site||'here'):first.value
  let b=lastStop.value
  if(from?.site===b)b=nextDestination(sites,itineraries[type]?.stops||[],from.site,stops.value[0])
  if(!b||a===b)b=nextDestination(sites,itineraries[type]?.stops||[],from?.site||a,stops.value[0])
  change(a,b,type,from)
}
function addVia(id){
  const resume=playing.value
  if(distance.value>0||origin.value){
    const route=continueRoute(stops.value,world.value,visited.value.map(p=>p.site))
    const pending=route.stops.slice(0,-1).filter(stop=>stop!==id)
    setRoute([...pending,id,route.stops.at(-1)],route.origin,kind.value)
  }else setRoute([...stops.value.slice(0,-1),id,lastStop.value],origin.value,kind.value)
  if(resume)toggle()
}
function removeVia(index){
  const active=distance.value>0||origin.value
  const ids=stops.value.slice()
  const viaId=via.value[index]
  const removeIndex=ids.indexOf(viaId)
  if(removeIndex>=0)ids.splice(removeIndex,1)
  else ids.splice(index+(origin.value?0:1),1)
  const route=active?continueRoute(ids,world.value,visited.value.map(p=>p.site)):null
  const next=route?.stops||ids
  if(next.length===2&&next[0]===next[1])return
  const resume=playing.value
  setRoute(next,route?.origin??origin.value,kind.value)
  if(resume)toggle()
}
// 经过路边地点短暂停留，继续执行下一段，直到路程全部完成。
function walk(now){
  const dt=Math.max(0,Math.min(.12,(now-last)/1000))*speed.value
  last=now
  if(!document.hidden){
    if(stay>0)stay-=dt
    else{
      const next=line.value.visits[visited.value.length]
      distance.value=Math.min(distance.value+dt*characters[avatar.value].speed,next.distance)
      if(distance.value===next.distance)stay=1.25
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
  locked.value=true
  map.fly(position.value.x,position.value.z-36,innerWidth<=760?2.8:1.55)
  frame=requestAnimationFrame(walk)
}
function playTour(){
  setRoute([...itineraries[tour.value].stops],null,'tour')
  toggle()
}
function focus(p){
  pause();locked.value=false;detail.value=p;interior.value=false;input.value=''
  if(innerWidth<=760)shell.value.folded=true
  const point=anchor(p)
  map.fly(point.x,point.z-53,innerWidth<=760?2.7:1.8)
}
// 到站后以刚抵达的地点为起点。途中改道则原地拆分当前路段，避免跳回初始校门。
function destination(p){
  const here=world.value
  if(here.site===p.id)return
  if(here.site)setRoute([here.site,p.id])
  else setRoute([p.id],here)
  toggle()
}
function follow(){
  if(locked.value){overview();return}
  locked.value=true
  map.fly(position.value.x,position.value.z-36,innerWidth<=760?2.8:1.55)
}
function explore(id){if(!map.dragged())focus(places[id])}
function key(e){
  if(e.key!=='Escape')return
  if(input.value)input.value=''
  else if(detail.value){detail.value=null;overview()}
  else pause()
}
watch(()=>shell.value?.folded,f=>{if(!f&&innerWidth<=760)detail.value=null})
onMounted(()=>window.addEventListener('keydown',key))
onBeforeUnmount(()=>{pause();window.removeEventListener('keydown',key)})
</script>
<template>
  <MapShell ref="shell" :campus="campus" paper @zoom="map.magnify" @reset="overview">
    <svg ref="host" class="paper-map" :class="[season,{night}]" aria-label="绍兴大学轴测插画地图" @wheel.prevent="map.wheel" @pointerdown="map.down"
      @pointermove="map.move($event);if(map.dragged())locked=false" @pointerup="map.up" @pointercancel="map.up" @lostpointercapture="map.up" @pointerleave="map.up">
      <defs><marker id="arrowhead" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" refX="7" refY="7" orient="auto"><path d="M1 1L13 7L1 13L4 7Z" fill="#d24c28" stroke="white"/></marker></defs>
      <g :transform="map.transform.value">
        <Illustration :campus="campus" :route="line.points" @explore="explore">
        <g class="itinerary" stroke-linecap="round" stroke-linejoin="round" fill="none" pointer-events="none">
          <polyline :points="trace" stroke="#fffbed" stroke-width="12"/>
          <polyline :points="trace" stroke="#dd552e" stroke-width="6" stroke-dasharray="9 9" marker-mid="url(#arrowhead)" marker-end="url(#arrowhead)"/>
          <polyline :points="covered" stroke="#118773" stroke-width="6"/>
          <circle v-for="p in line.visits" :key="p.distance" :transform="translate(project(p.x,p.z))" r="7" :fill="p.distance<=distance?'#187e67':'#d95530'" stroke="#fff6de" stroke-width="3"/>
        </g>
        </Illustration>
        <g v-for="p in sites" :key="p.id" class="spot" :class="{seen:visited.some(v=>v.site===p.id),here:current.id===p.id||detail?.id===p.id}"
          :transform="translate(anchor(p))" @click="explore(p.id)" role="button" tabindex="0" :aria-label="'探索'+p.name" @keydown.enter="focus(p)" @keydown.space.prevent="focus(p)">
          <ellipse v-if="current.id===p.id||detail?.id===p.id" class="site-glow" cy="-49" rx="75" ry="57" pointer-events="none"/>
          <g :transform="p.id!=='gate'&&Math.hypot(anchor(p).x-position.x,anchor(p).z-position.z+25)<55?'translate(0 55)':''">
            <rect :x="-p.name.length*8-10" y="-14" :width="20+p.name.length*16" height="28" rx="10"/>
            <text y="5.5" font-size="16" font-weight="bold" text-anchor="middle">{{p.name}}</text>
          </g>
        </g>
        <Walker :position="position" :character="characters[avatar]" :moving="playing" :stride="playing?Math.sin(distance/4):0"/>
      </g>
    </svg>
    <div class="glass scenery">
      <button @click="night=!night"><Moon v-if="night"/><Sun v-else/>{{night?'夜晚':'白天'}}</button>
      <select v-model="season" aria-label="季节"><option value="spring">春日</option><option value="autumn">金秋</option><option value="winter">冬季</option></select>
      <select v-model="avatar" aria-label="漫游人物"><option v-for="(c,i) in characters" :key="c.name" :value="i">{{c.name}}</option></select>
    </div>
    <template #panel>
      <div class="row"><h2>{{campus.name}}漫游</h2><small>{{campus.reference}} · {{sites.length}} 个地点</small></div>
      <form class="search-place" @submit.prevent="results.length&&focus(results[0])">
        <Search :size="17"/><input v-model="input" placeholder="搜索地点，如图书馆" aria-label="搜索地点"/>
        <button v-if="input" type="button" title="清空搜索" @click="input=''"><X/></button>
        <ul v-if="input.trim()"><li v-if="!results.length">未找到地点，试试其他名称</li>
          <li v-for="p in results" :key="p.id"><button type="button" @click="focus(p)"><MapPin/>{{p.name}}</button></li>
        </ul>
      </form>

      <div class="directions">
        <label>起<select aria-label="起点" :value="first" @change="change($event.target.value,lastStop)">
          <option v-if="origin" value="here">当前位置</option>
          <option v-for="p in sites" :key="p.id" :value="p.id" :disabled="p.id===lastStop">{{p.name}}</option>
        </select></label>
        <label>终<select aria-label="终点" :value="lastStop" @change="changeEnd($event.target.value)">
          <option v-for="p in sites" :key="p.id" :value="p.id" :disabled="p.id===(distance>0?world.site:first)">{{p.name}}</option>
        </select></label>
        <button title="交换起终点" :disabled="!!origin" @click="setRoute([...stops].reverse())"><ArrowUpDown/></button>
      </div>
      <div class="segments"><button v-for="(name,id) in modes" :key="id" :class="{chosen:id===kind}" @click="selectMode(id)">{{name}}</button></div>
      <div class="waypoints">
        <button v-for="(id,i) in via" :key="i" :disabled="first===lastStop&&via.length===1" @click="removeVia(i)">{{places[id].name}}<X/></button>
        <select aria-label="添加途经点" value="" :disabled="!available.length" @change="addVia($event.target.value);$event.target.value=''">
          <option value="" disabled>＋ 添加途经点</option><option v-for="p in available" :key="p.id" :value="p.id">{{p.name}}</option>
        </select>
      </div>
      <small v-if="done" class="arrived">已到达{{current.name}}，点选新地点可继续行走</small>
      <div class="row trip">
        <b>{{line.meters}} 米</b><span>步行约 {{Math.ceil(line.meters/70)}} 分钟</span><small>{{line.visits.length}} 站</small>
      </div>
      <div class="actions">
        <button class="primary" @click="toggle"><Pause v-if="playing"/><Play v-else/>{{label}}</button>
        <button title="重置行程" @click="reset"><RotateCcw/></button>
        <button title="切换播放速度" @click="speed=speed===4?1:speed*2">{{speed}}×</button>
      </div>

      <div class="row tours">
        <select aria-label="预设导览" v-model="tour"><option v-for="(item,key) in itineraries" :key="key" :value="key">{{item.name}}</option></select>
        <button class="tour-play" @click="playTour"><Route/>自动导览</button>
      </div>
      <hr/>
      <div class="row"><h3>{{kind==='tour'?'全程导览':'沿途故事'}}</h3><small>{{done?'已抵达':current.name}} · {{visited.length}} / {{line.visits.length}}</small></div>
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

      <div class="postcard" v-if="block">
        <svg :key="block.id" viewBox="-130 -135 260 195" role="img" :aria-label="block.name+'插画'"><PaperBuilding :block="block"/></svg>
        <small>{{block.category}} · {{block.floors}} 层</small>
        <button @click="interior=!interior">{{interior?'收起':'查看'}}空间示意</button>
      </div>
      <div class="room-plan" v-if="interior&&block">
        <span>入口大厅</span><span>{{block.type}}区</span><span>楼梯</span><span>共享走廊</span>
      </div>
      <p>{{detail.story}}</p>
      <div class="row">
        <button :disabled="detail.id===lastStop" @click="change(detail.id,lastStop)">设为起点</button>
        <button :disabled="!available.some(p=>p.id===detail.id)" @click="addVia(detail.id)">加途经</button>
        <button class="primary" :disabled="world.site===detail.id" @click="destination(detail)"><Footprints/>{{world.site===detail.id?'已抵达':'走到这里'}}</button>
      </div>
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
  .place-card .primary {width:44%}
  .place-card{max-height:calc(100% - 120px);overflow:auto}
  .postcard{display:grid;grid-template-columns:1fr 1fr;align-items:center;margin:8px 0}
  .postcard svg{width:100%;grid-row:span 2;background:#dde9cd;border-radius:12px}
  .postcard small{text-align:center}
  .postcard button{font-size:13px;color:var(--accent)}
  .room-plan{display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:12px}
  .room-plan span{padding:7px;background:#e3ebdf;text-align:center;border:1px solid var(--rim)}
  .waypoints,.scenery{display:flex;flex-wrap:wrap;gap:5px}
  .waypoints button,.waypoints select{background:var(--wash);font-size:12px;border-radius:6px;padding:6px}
  .waypoints svg{width:12px;height:12px}
  .scenery{position:absolute;top:15px;right:15px;align-items:center;padding:6px 12px}
  .scenery select{padding:6px}
  .tours{margin:10px 0}
  .tours select{width:48%}
  .tours button{margin:0}
  .night{background:#1c3849}
  .arrived{display:block;margin-top:9px;color:var(--accent);font-weight:bold}
  @media(max-width:760px){.scenery{top:10px;right:7px;padding:4px 6px;font-size:12px}.scenery select{font-size:12px}}
  .mini-trip {display:flex;justify-content:space-between;align-items:center}
  @media(max-width:760px){
    .place-card,.mini-trip {bottom:32px;right:50%;transform:translateX(50%)}
    .compass {right:8px;top:8px}
    .compass svg {width:42px}
  }
}
</style>
