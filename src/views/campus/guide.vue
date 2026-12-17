<script setup>
import {ref,computed,onMounted,onBeforeUnmount,watch,nextTick} from 'vue'
import { useRoute,useRouter } from 'vue-router'
import { Search,X,ArrowUpDown,Play,Pause,RotateCcw,Route,Footprints,LocateFixed,ChevronRight,MapPin,Sun,Moon,Clock3,UsersRound,Navigation,Info,Compass,MapPinned,ArrowUpRight,Store,CarFront,Package } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import Illustration from './illustration.vue'
import PaperBuilding from './paper-building.vue'
import Walker from './walker.vue'
import { getCampus,characters,itineraries,modes } from './campus-data.js'
import { project,screenPosition } from './paths.js'
import { usePaperMap } from './use-paper-map.js'
import { useItinerary } from './use-itinerary.js'
import SpatialPanel from './spatial-panel.vue'
import BuildingDetail from './building-detail.vue'
import { createExplorer,useCampusClock } from './spatial.js'
const route=useRoute(),router=useRouter()
const campus=getCampus(route.query.campus)
const {sites,places,buildings}=campus
const host=ref(),shell=ref(),input=ref(''),detail=ref(null),interior=ref(false),walkerPanel=ref(false),floorFocus=ref(null)
const map=usePaperMap(shell,host)
const season=ref('spring'),night=ref(false),avatar=ref(0),tour=ref('visit')
const playing=ref(false),locked=ref(false),speed=ref(1)
let stay=0
const itinerary=useItinerary(campus,{
  beforeChange(){const resume=playing.value;pause();stay=0;locked.value=false;return resume},
  afterChange(resume){if(resume)requestAnimationFrame(toggle)}
})
const {stops,origin,kind,distance,line,world,visited,done,first,lastStop,via,available}=itinerary
const points=computed(()=>line.value.points.map(p=>project(p.x,p.z)))
const trace=computed(()=>points.value.map(p=>p.x+','+p.z).join(' '))
const position=computed(()=>screenPosition(world.value))
const covered=computed(()=>[...points.value.filter((p,i)=>line.value.points[i].distance<distance.value),position.value].map(p=>p.x+','+p.z).join(' '))
const current=computed(()=>places[visited.value.at(-1)?.site]||{name:'途中',story:'从当前路段继续前往下一站。'})
const results=computed(()=>input.value.trim()?sites.filter(p=>p.name.includes(input.value.trim())):[])
const label=computed(()=>playing.value?'暂停行走':done.value?'重新行走':distance.value?'继续行走':'开始行走')
const routeProgress=computed(()=>line.value.distance?Math.round(distance.value/line.value.distance*100):0)
// 建筑标签放在门前；自然景点的图标独立于实际停靠点。
function anchor(p){
  const b=buildings.find(b=>b.id===p.id)
  if(b)return project(b.x,b.center+b.d/2+19)
  if(p.id==='gate')return project(p.x,p.z+32)
  if(p.id==='field')return project(campus.track[0],campus.track[1]+16)
  return project(p.x,p.z+(p.id==='hill'?-30:31))
}
const explorer=createExplorer(campus,{focus:object=>{
  const place=object.site||places[object.id]
  if(!place)return
  pause();locked.value=false;detail.value=null;walkerPanel.value=false;interior.value=false;floorFocus.value=object.level?.floor||null
  if(shell.value)shell.value.folded=true
  nextTick(()=>{const point=anchor(place);map.fly(point.x,point.z-51,innerWidth<=760?2.7:1.75)})
}})
const object=computed(()=>explorer.selected.value)
const objectParent=computed(()=>object.value&&explorer.getObjectInfo(object.value.parent))
const facilityObjects=explorer.facilities
const showDetail=computed(()=>Boolean(object.value))
const tick=useCampusClock()
const facilityIcons={shuttle:CarFront,shop:Store,parcel:Package}
function facilityPoint(f){
  const p=anchor(f.site)
  return {x:p.x+28,z:p.z-25}
}
function translate(p){return 'translate('+p.x+' '+p.z+')'}
let frame,last
function pause(){playing.value=false;cancelAnimationFrame(frame)}
function overview(){locked.value=false;map.fly()}
function reset(){pause();distance.value=0;stay=0;detail.value=null;walkerPanel.value=false;overview()}
function setRoute(ids,from=null,mode='custom'){
  const pending=ids.filter(id=>id!=='here')
  const start=from || {site:pending[0]}
  itinerary.setStops(pending,start,mode,mode==='custom'?pending.slice(1,-1):[])
  input.value=''
}
function change(a,b,type='normal',from=null){
  if(a===b)return
  if(from){setRoute([a,b],from,type);return}
  if(type==='normal'||type==='scenic'||type==='visit')itinerary.change(a,b,type)
  else setRoute([a,b],null,'custom')
}
function changeEnd(id){itinerary.changeEnd(id)}
function selectMode(type){itinerary.selectMode(type)}
function addVia(id){itinerary.addVia(id)}
function removeVia(index){itinerary.removeVia(index)}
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
  itinerary.startTour(tour.value)
}
function focus(p){
  if(p)selectSpatial(p.id)
}
// 到站后以刚抵达的地点为起点。途中改道则原地拆分当前路段，避免跳回初始校门。
function destination(p){
  itinerary.goTo(p.id)
}
function follow(){
  if(locked.value){overview();return}
  locked.value=true
  map.fly(position.value.x,position.value.z-36,innerWidth<=760?2.8:1.55)
}
function showWalker(){
  detail.value=null;walkerPanel.value=true;locked.value=false
  map.fly(position.value.x,position.value.z-46,innerWidth<=760?2.7:1.8)
}
function spatialId(id){return String(id).includes(':')?id:explorer.idOf(id)}
function selectSpatial(id){
  const target=spatialId(id)
  if(!explorer.selectObject(target))return false
  detail.value=null;input.value='';return true
}
function explore(id){if(!map.dragged())selectSpatial(id)}
function closeDetail(){if(object.value?.parent)explorer.back();else explorer.clearSelection()}
function returnToParent(){explorer.back()}
function chooseChild(id){
  if(id.startsWith(campus.key+':'))router.push({name:'campus',query:{...route.query,object:id}})
  else selectSpatial(id)
}
function goToObject(){if(object.value?.site)destination(object.value.site)}
function recommendTour(){
  const key=object.value?.profile?.tour||'visit'
  tour.value=key;itinerary.startTour(key,object.value?.site?.id)
}
function key(e){
  if(e.key!=='Escape')return
  if(document.querySelector('.history-dialog[open]'))return
  if(input.value)input.value=''
  else if(object.value)closeDetail()
  else if(detail.value||walkerPanel.value){detail.value=null;walkerPanel.value=false;overview()}
  else pause()
}
watch(()=>shell.value?.folded,f=>{if(!f&&innerWidth<=760)detail.value=null})
onMounted(()=>window.addEventListener('keydown',key))
onBeforeUnmount(()=>{pause();window.removeEventListener('keydown',key)})
watch(object,obj=>{if(obj)router.replace({query:{...route.query,object:obj.id}})})
onMounted(()=>{if(typeof route.query.object==='string')selectSpatial(route.query.object)})
</script>
<template>
  <MapShell ref="shell" :campus="campus" :object-id="object?.id" :detail="showDetail" paper @zoom="map.magnify" @reset="overview">
    <svg ref="host" class="paper-map" :class="[season,{night}]" aria-label="绍兴大学轴测插画地图" @wheel.prevent="map.wheel" @pointerdown="map.down"
      @pointermove="map.move($event);if(map.dragged())locked=false" @pointerup="map.up" @pointercancel="map.up" @lostpointercapture="map.up" @pointerleave="map.up">
      <defs><marker id="arrowhead" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" refX="7" refY="7" orient="auto"><path d="M1 1L13 7L1 13L4 7Z" fill="#d24c28" stroke="white"/></marker></defs>
      <g :transform="map.transform.value">
        <Illustration :campus="campus" :route="line.points" :active="object?.site?.id" @explore="explore" @hover="id=>explorer.highlightObject(id?spatialId(id):null)">
        <g class="itinerary" stroke-linecap="round" stroke-linejoin="round" fill="none" pointer-events="none">
          <polyline :points="trace" stroke="#fffbed" stroke-width="12"/>
          <polyline :points="trace" stroke="#dd552e" stroke-width="6" stroke-dasharray="9 9" marker-mid="url(#arrowhead)" marker-end="url(#arrowhead)"/>
          <polyline :points="covered" stroke="#118773" stroke-width="6"/>
          <circle v-for="p in line.visits" :key="p.distance" :transform="translate(project(p.x,p.z))" r="7" :fill="p.distance<=distance?'#187e67':'#d95530'" stroke="#fff6de" stroke-width="3"/>
        </g>
        </Illustration>
        <g v-for="f in facilityObjects" :key="f.id" class="service-pin" :class="{active:object?.id===f.id}"
          :transform="translate(facilityPoint(f))" @click.stop="explore(f.id)" role="button" tabindex="0" :aria-label="'探索'+f.name" @keydown.enter.stop="explore(f.id)">
          <circle r="23"/><component :is="facilityIcons[f.key]" x="-10" y="-13" width="20" height="20"/><text y="34" text-anchor="middle">{{f.name}}</text>
        </g>
        <g v-for="p in sites" :key="p.id" class="spot" :class="{seen:visited.some(v=>v.site===p.id),here:current.id===p.id||object?.site?.id===p.id}"
          :transform="translate(anchor(p))" @click="explore(p.id)" role="button" tabindex="0" :aria-label="'探索'+p.name" @keydown.enter="focus(p)" @keydown.space.prevent="focus(p)">
          <ellipse v-if="current.id===p.id||object?.site?.id===p.id" class="site-glow" cy="-49" rx="75" ry="57" pointer-events="none"/>
          <g :transform="p.id!=='gate'&&Math.hypot(anchor(p).x-position.x,anchor(p).z-position.z+25)<55?'translate(0 55)':''">
            <rect :x="-p.name.length*8-10" y="-14" :width="20+p.name.length*16" height="28" rx="10"/>
            <text y="5.5" font-size="16" font-weight="bold" text-anchor="middle">{{p.name}}</text>
          </g>
        </g>
        <Walker :position="position" :character="characters[avatar]" :moving="playing" :stride="playing?Math.sin(distance/4):0" @click="showWalker"/>
      </g>
    </svg>
    <div class="glass scenery">
      <button @click="night=!night"><Moon v-if="night"/><Sun v-else/>{{night?'夜晚':'白天'}}</button>
      <select v-model="season" aria-label="季节"><option value="spring">春日</option><option value="autumn">金秋</option><option value="winter">冬季</option></select>
      <select v-model="avatar" aria-label="漫游人物"><option v-for="(c,i) in characters" :key="c.name" :value="i">{{c.name}}</option></select>
    </div>
    <template #panel>
      <div class="row"><h2>{{campus.name}}漫游</h2><small>{{campus.reference}} · {{sites.length}} 个地点</small></div>
      <div class="map-hint"><Info :size="14"/> 点击建筑、地点或人物查看详情</div>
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
        <button title="交换起终点" :disabled="!!origin" @click="itinerary.reverse()"><ArrowUpDown/></button>
      </div>
      <div class="segments"><button v-for="(name,id) in modes" :key="id" :class="{chosen:id===kind}" @click="selectMode(id)">{{name}}</button></div>
      <div class="waypoints">
        <button v-for="(id,i) in via" :key="i" :disabled="world.site===lastStop&&via.length===1" @click="removeVia(i)">{{places[id].name}}<X/></button>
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
    <SpatialPanel v-if="object" :title="object.type==='floor'?object.room:object.name"
      :category="object.type==='building'?'校园建筑 / 楼宇档案':object.type==='floor'?'建筑楼层 / 空间分区':object.type==='device'?'数字孪生 / 设备档案':object.type==='facility'?'校园服务 / 设施导览':object.type==='road'?'校园道路 / 步行路网':'校园地点 / 导览信息'"
      :back-label="object.parent?'返回 '+objectParent?.name:''" :locate="true" @close="closeDetail" @back="returnToParent" @locate="explorer.focusObject(object.id)">
      <template v-if="object.type==='building'||object.type==='floor'">
        <div class="guide-object-hero">
          <svg viewBox="-130 -135 260 195" role="img" :aria-label="object.building.name+'空间插画'"><PaperBuilding :block="object.building" :detailed="campus.key==='nanshan'"/></svg>
          <div><small>{{object.building.category}} · {{object.building.type}}</small><p>{{object.profile.tip}}</p></div>
        </div>
        <BuildingDetail :object="object" :tick="tick" :paper="true" @select="chooseChild"/>
      </template>
      <section v-else-if="object.type==='facility'||object.type==='poi'" class="place-explorer">
        <div class="explorer-kpis"><div><small>推荐停留</small><b>{{object.profile?.stay||'8–12 分钟'}}</b></div><div><small>开放时间</small><b>{{object.profile?.hours||'全天开放 · 示意'}}</b></div><div><small>所属区域</small><b>{{object.site.name}}</b></div></div>
        <div class="explorer-story"><MapPinned/><p>{{object.profile?.tip||object.site.story}}</p></div>
        <div v-if="object.profile?.service" class="service-summary"><component :is="facilityIcons[object.key]"/>{{object.profile.service}} <span>校园服务 · 示意</span></div>
        <div class="detail-actions">
          <button :disabled="world.site===object.site.id" @click="goToObject"><Footprints/>{{world.site===object.site.id?'已抵达':'走到这里'}}</button>
          <button @click="recommendTour"><Route/>规划推荐路线</button>
          <button class="primary" @click="selectSpatial(object.site.id)"><LocateFixed/>查看周边</button>
        </div>
      </section>
      <section v-else-if="object.type==='road'" class="place-explorer">
        <div class="explorer-kpis"><div><small>路段长度</small><b>{{object.meters}} 米</b></div><div><small>步行耗时</small><b>{{Math.max(1,Math.ceil(object.meters/70))}} 分钟</b></div><div><small>路段属性</small><b>人行支路</b></div></div>
        <div class="explorer-story"><Route/><p>{{object.segment}}。长度依据示意校园路网估算，请勿用于现场导航。</p></div>
        <div class="detail-actions"><button @click="selectSpatial(explorer.idOf(object.ends[0]))"><MapPin/>定位起点</button><button class="primary" @click="selectSpatial(explorer.idOf(object.ends[1]))"><MapPin/>定位终点</button></div>
      </section>
      <section v-else class="place-explorer">
        <div class="explorer-story"><UsersRound/><p>{{object.type==='device'?'设备详情在 3D 园区视图中继续查看。':object.site?.story||'沿路探索地点，点击下方入口进入对应地图。'}}</p></div>
        <button class="primary bridge-action" @click="chooseChild(object.id)"><MapPin/>在 3D 智慧园区打开对象 <ArrowUpRight/></button>
      </section>
      <small class="guide-demo-note">校园位置、开放时间、分区与业务读数均为演示数据</small>
    </SpatialPanel>
    <article v-else-if="walkerPanel" class="glass place-card walker-card" @click.stop>
      <div class="detail-header"><div><small class="detail-eyebrow">导览人物 · {{characters[avatar].name}}</small><h2>{{playing?'正在行走':'已暂停'}}</h2></div><button class="icon-close" title="关闭人物信息" @click="walkerPanel=false;overview()"><X/></button></div>
      <div class="walker-hero"><div class="walker-avatar" :style="{'--shirt':characters[avatar].shirt,'--hat':characters[avatar].hat}">●</div><div><b>{{current.name}}</b><small>{{done?'已完成本次路线':'正在前往下一站'}}</small></div><strong>{{routeProgress}}%</strong></div>
      <div class="progress-track"><i :style="{width:routeProgress+'%'}"></i></div>
      <div class="walker-stats"><span><MapPin :size="14"/>已到 {{visited.length}} / {{line.visits.length}} 站</span><span><Footprints :size="14"/>剩余 {{Math.max(0,Math.round(line.meters-distance*campus.scale))}} m</span></div>
      <p>{{current.story}}</p>
      <div class="detail-actions"><button class="primary" @click="toggle"><Pause v-if="playing" :size="15"/><Play v-else :size="15"/>{{playing?'暂停行走':done?'重新行走':'继续行走'}}</button><button @click="follow"><LocateFixed :size="15"/>跟随镜头</button></div>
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
  .service-pin {cursor:pointer;transform-box:fill-box;transform-origin:center;transition:filter .2s,scale .2s}
  .service-pin circle {fill:#fff8db;stroke:#307964;stroke-width:2.5;filter:drop-shadow(0 3px 4px #344b3144)}
  .service-pin svg {color:#1a826d;overflow:visible}
  .service-pin text {font-size:12px;fill:#315b4d;paint-order:stroke;stroke:#fff9e6;stroke-width:5px;stroke-linejoin:round;font-weight:700}
  .service-pin:hover,.service-pin.active {scale:1.08;filter:drop-shadow(0 0 5px #ef9b34)}
  .site-glow {stroke:#ffbc42;fill:#ffda5426;stroke-width:5;stroke-dasharray:10 9;filter:drop-shadow(0 0 4px white)}
  .spot g rect {stroke:#9b7853;stroke-width:1.7;fill:#fff9dc}
  .spot text {fill:#543f32}
  .spot.seen g rect {fill:#237761;stroke:white;stroke-width:3}
  .spot.seen text,.spot:hover text,.spot.here text {fill:white}
  .spot.here g rect,.spot:hover g rect {fill:#d65c30;stroke:white;stroke-width:3}
  .spot {transition:filter .2s,transform .2s}
  .spot:hover {filter:drop-shadow(0 3px 4px #3a604a55)}
  .map-hint {display:flex;align-items:center;gap:6px;padding:7px 9px;margin:11px 0 3px;border:1px solid #4d927e44;border-radius:8px;background:linear-gradient(90deg,#eaf3d2,#fff8e6);color:#4b7565;font-size:11px}
  .map-hint svg {color:#16816b;flex:none}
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
  .place-card,.mini-trip {position:absolute;bottom:43px;right:30px;width:min(380px,94%);padding:18px}
  .place-card .primary {width:auto;flex:1}
  .place-card{max-height:calc(100% - 120px);overflow:auto}
  .detail-header {display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .detail-header h2 {margin:3px 0 0;font-size:20px}
  .detail-eyebrow {display:block;color:#16816b;text-transform:uppercase;letter-spacing:.08em;font-size:10px;font-weight:700}
  .icon-close {width:28px;height:28px;border-radius:8px;background:#427d6511}
  .icon-close svg {width:15px;height:15px}
  .status-line {display:flex;align-items:center;gap:6px;margin:9px 0 12px;color:#437261;font-size:12px}
  .status-line small {display:flex;align-items:center;gap:4px}
  .status-line small svg {width:13px;height:13px}
  .status-rule {flex:1;height:1px;background:#b0b29270}
  .status-dot {width:8px;height:8px;border-radius:99px;background:#22a778;box-shadow:0 0 0 4px #22a77822}
  .status-dot.warn {background:#e79336;box-shadow:0 0 0 4px #e7933622}
  .detail-metrics {display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:5px 0 12px}
  .detail-metrics div {padding:9px 8px;border-radius:9px;background:linear-gradient(135deg,#f2f5df,#fff8e9);border:1px solid #b0b29255}
  .detail-metrics small,.detail-metrics b {display:block}
  .detail-metrics small {font-size:10px;color:#739082}
  .detail-metrics b {margin-top:3px;color:#267560;font-size:14px}
  .postcard{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:10px;margin:8px 0}
  .postcard svg{width:100%;grid-row:span 2;background:#dde9cd;border-radius:12px}
  .detail-copy small {display:block;color:#66857a;font-size:11px}
  .detail-copy p {font-size:12px;line-height:1.55;margin:7px 0;color:#57756e}
  .link-button {font-size:12px;color:#11745f;background:#eaf3d2;border-radius:7px;padding:6px 8px}
  .room-plan {display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin:4px 0 12px}
  .room-plan button {display:block;text-align:left;padding:7px;border-radius:8px;background:#edf2df;border:1px solid #b0b29270;color:#365f53}
  .room-plan button.active {background:#d7ecdd;border-color:#329878;box-shadow:inset 0 0 0 1px #329878}
  .room-plan b,.room-plan small {display:block}
  .room-plan b {font-size:12px}.room-plan small {font-size:10px;margin-top:3px;color:#6b887c}
  .detail-chart {padding:10px 10px 8px;margin:2px 0 12px;border-radius:9px;background:#f2f5df;border:1px solid #b0b29255}
  .detail-chart .row {font-size:11px;color:#4f7466}.detail-chart .row small {font-size:10px}
  .chart-bars {height:48px;display:flex;align-items:end;gap:7px;margin-top:9px;padding:0 5px;border-bottom:1px solid #b0b29270;background:repeating-linear-gradient(to bottom,transparent 0 15px,#d6dfc4 16px)}
  .chart-bars i {display:block;flex:1;border-radius:4px 4px 0 0;background:linear-gradient(#2ea986,#7cc8a1);min-height:7px}
  .chart-axis {display:flex;justify-content:space-between;margin-top:4px}.chart-axis small {font-size:9px}
  .poi-story {display:flex;gap:7px;align-items:flex-start;margin:4px 0 13px}.poi-story svg {color:#16816b;flex:none;margin-top:3px}.poi-story p {margin:0}
  .detail-actions {display:flex;gap:6px;flex-wrap:wrap}.detail-actions button {padding:8px 9px;border:1px solid #b0b29270;border-radius:8px;background:#fff9ea;color:#447263;font-size:11px}.detail-actions button:disabled {opacity:.5}.detail-actions button.primary {border:0;background:#147a63;color:white!important}
  .walker-hero {display:grid;grid-template-columns:42px 1fr auto;align-items:center;gap:10px;padding:11px;border-radius:11px;background:linear-gradient(135deg,#eaf3d2,#fff8e6);border:1px solid #b0b29255}
  .walker-avatar {display:grid;place-items:center;width:38px;height:38px;border-radius:50%;color:var(--hat);background:var(--shirt);font-size:22px;box-shadow:0 0 0 5px #16816b18}
  .walker-hero b,.walker-hero small {display:block}.walker-hero b {font-size:13px;color:#376b5b}.walker-hero small {font-size:10px;margin-top:3px;color:#6e8a7e}.walker-hero strong {font-size:18px;color:#16816b}
  .progress-track {height:7px;background:#dce6cf;border-radius:99px;margin:12px 0 9px;overflow:hidden}.progress-track i {display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#1d8b70,#62c09b);transition:width .3s}
  .walker-stats {display:flex;justify-content:space-between;gap:8px;color:#5a7a6d;font-size:10px}.walker-stats span {display:flex;align-items:center;gap:4px}.walker-stats svg {color:#16816b}
  .guide-object-hero{display:grid;grid-template-columns:114px 1fr;gap:10px;align-items:center;margin:-3px 0 13px;padding:8px;border:1px solid #b0b29255;border-radius:11px;background:linear-gradient(140deg,#e4ebd5,#fff9e9)}
  .guide-object-hero svg{width:114px;height:91px;border-radius:8px;background:linear-gradient(#cee2d1,#e8eed3)}
  .guide-object-hero small{font-size:10px;color:#588071}.guide-object-hero p{font-size:11px;line-height:1.6;color:#4e6d60;margin:5px 0}
  .place-explorer{color:#527268}.explorer-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:2px 0 12px}.explorer-kpis>div{min-width:0;padding:9px 8px;border:1px solid #b0b29255;border-radius:9px;background:linear-gradient(135deg,#edf2dc,#fff9e9)}.explorer-kpis small,.explorer-kpis b{display:block}.explorer-kpis small{font-size:9px}.explorer-kpis b{margin-top:4px;color:#286c58;font-size:12px;line-height:1.4}
  .explorer-story{display:flex;gap:9px;align-items:flex-start;padding:12px;border-radius:9px;background:#e8efd9;color:#416f5e}.explorer-story svg{width:17px;height:17px;flex:none;color:#178368}.explorer-story p{font-size:12px;line-height:1.8;color:#496f5f;margin:0}.service-summary{display:flex;align-items:center;gap:7px;padding:10px 2px;color:#27735c;font-size:12px}.service-summary>svg{width:17px;height:17px}.service-summary span{margin-left:auto;color:#789083;font-size:10px}.guide-demo-note{display:block;margin-top:12px;font-size:10px}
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
    .place-card,.mini-trip {bottom:32px;right:50%;transform:translateX(50%);width:min(380px,calc(100% - 24px))}
    .compass {right:8px;top:8px}
    .compass svg {width:42px}
  }
}
</style>
