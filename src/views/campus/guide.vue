<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, X, ArrowUpDown, Play, Pause, RotateCcw, Route, Map, Landmark, LocateFixed, ChevronRight, MapPin, Sun, Moon, Store, BusFront, Package, PencilLine, Footprints } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import Illustration from './illustration.vue'
import GuideDetail from './guide-detail.vue'
import Walker from './walker.vue'
import { getCampus, characters, itineraries, modes } from './campus-data.js'
import { project, screenPosition } from './paths.js'
import { guideDistrict } from './guide-district.js'
import { usePaperMap } from './use-paper-map.js'
import { useItinerary } from './use-itinerary.js'
import { useGuideSelection } from './use-guide-selection.js'
import { useCampusClock } from './spatial.js'
import { callouts, roofNumbers, siteAnchor, scaleBar } from './nanshan/paper-labels.js'
import { searchNanshan } from './nanshan/directory.js'
import CompassRose from './navigation/compass-rose.vue'
import RoadBrowser from './navigation/road-browser.vue'
import StreetLabels from './navigation/street-labels.vue'
import { streetIndex, matchStreets, roadTypes } from './navigation/streets.js'
import { paperStreets } from './navigation/labels.js'
import { useStreetRoute } from './navigation/use-street-route.js'

const route=useRoute(), router=useRouter()
const grounds = getCampus(route.query.campus)
const nanshan=!!grounds.wings
const campus = guideDistrict(grounds)
const roads=streetIndex(grounds),roadNames=ref(true),street=ref('')
const initStreet=useStreetRoute(roads,street,locateStreet)
const tours = campus.tours ?? itineraries
const {sites, places, buildings} = campus
const host = ref(), shell = ref(), input = ref(''), walkerPanel = ref(false)
const season = ref('spring'), night = ref(false), avatar = ref(0), tour = ref('visit')
const playing = ref(false), locked = ref(false), speed = ref(1)
const tick = useCampusClock()
const {explorer, object, parent, select, selectStreet, close, back} = useGuideSelection(campus, focusObject, restoreMap)
const showDetail = computed(() => !!object.value)
const home=width=>width<=760 ? {x:588,z:430,zoom:1.23} : {x:620,z:430,zoom:1.16}
const map = usePaperMap(shell, host, showDetail, nanshan ? home : undefined)
const facilityIcons = {shuttle:BusFront, shop:Store, parcel:Package}
const modeOptions = {custom:'自定义', ...modes}
const itinerary = useItinerary(campus, {
  beforeChange() {
    const resume = playing.value
    pause()
    locked.value = false
    return resume
  },
  afterChange(resume) {
    dismiss()
    if (resume) play()
    else {
      shell.value.folded = false
      if (hasOutside.value) districtView()
      else map.fly()
    }
  }
})
const {origin, kind, distance, line, world, visited, done, first, lastStop, via, available,
  advance, change, changeEnd, addVia, removeVia, clearVia, selectMode, reverse, startTour, goTo} = itinerary
const points = computed(() => line.value.points.map(p => project(p.x, p.z)))
const hasOutside = computed(() => line.value.points.some(p => p.id !== 'here' && !Object.hasOwn(grounds.nodes, p.id)) ||
  line.value.origin?.edge.some(id => !Object.hasOwn(grounds.nodes,id)))
const trace = computed(() => points.value.map(p => p.x+','+p.z).join(' '))
const position = computed(() => screenPosition(world.value))
const covered = computed(() => [...points.value.filter((_,i) => line.value.points[i].distance < distance.value),position.value].map(p => p.x+','+p.z).join(' '))
const current = computed(() => places[visited.value.at(-1)?.site] || {name:'途中',story:'从当前路段继续前往下一站。'})
const nextStop = computed(() => places[line.value.visits[visited.value.length]?.site])
const searchable=[...sites,...explorer.facilities]
const results = computed(() => {
  const query=input.value.trim()
  if (!query)return []
  if(!nanshan)return searchable.filter(p=>p.name.includes(query))
  const hits=matchStreets(roads,query).map(road=>({
    road,id:'street-'+road.name,name:road.title+' · '+roadTypes[road.type]
  }))
  return [...searchNanshan(searchable,query),...hits]
})
const label = computed(() => playing.value ? '暂停行走' : done.value ? '重新行走' : distance.value ? '继续行走' : '开始行走')
const routeProgress = computed(() => Math.floor(distance.value / line.value.distance * 100))
const selectedId = computed(() => object.value?.type === 'facility' ? null : object.value?.site?.id)
const activeId = computed(() => object.value ? selectedId.value : distance.value > 0 ? current.value.id : null)

function anchor(p) {
  if(nanshan&&!p.outside)return siteAnchor(grounds,p)
  const b = buildings.find(b => b.id === p.id)
  if (b) return project(b.x,b.center+b.d/2+19)
  if (p.id === 'gate') return project(p.x,p.z+32)
  if (p.id === 'field') return project(campus.track[0],campus.track[1]+16)
  return project(p.x,p.z+(p.id==='hill' ? -30 : 31))
}
function translate(p) { return 'translate('+p.x+' '+p.z+')' }
// 固定标签的命中区域，鼠标悬停和人物走动不改变位置。
const labels = sites.map(p=>({...p,title:p.name,anchor:anchor(p)}))
const numbers=nanshan ? roofNumbers(grounds) : []
const markers = explorer.facilities.map(f => {
  const p = anchor(f.site)
  if(nanshan)return {...f,anchor:p}
  const dx = f.key === 'shop' ? -105 : 111
  return {...f,anchor:p,dx,dz:f.key==='shuttle' ? -36 : 30}
})

const pins = computed(() => {
  if(map.distant.value)return {spots:labels.filter(p=>p.outside),services:[],roofs:[]}
  if(nanshan){
    const visible=map.outside.value||hasOutside.value||object.value?.site?.outside ? labels : labels.filter(p=>!p.outside)
    return callouts(visible,markers,numbers,map.view.value,activeId.value)
  }
  return {spots:labels,services:markers,roofs:[]}
})
const ruler=computed(()=>scaleBar(map.view.value.scale))
const roadFrame=computed(()=>{
  if(!nanshan||!roadNames.value||showDetail.value)return null
  const view=map.view.value
  const areas=pins.value.areas?.slice()||[]
  if(map.distant.value)areas.push({x:view.x+565*view.scale,z:view.y+185*view.scale,rx:65,rz:20})
  return paperStreets(roads,view,areas,street.value,!map.distant.value)
})
// 搜索街道只高亮道路，保留正在规划的起点、终点与途经点。
function locateStreet(road){
  if(!road){street.value='';return}
  pause()
  dismiss()
  locked.value=false
  street.value=road.name
  roadNames.value=true
  if(innerWidth<=760)shell.value.folded=true
  const p=project(...road.at)
  map.fly(p.x,p.z,innerWidth<=760?3.2:2)
}
function toggleNames(enabled){
  roadNames.value=enabled
  if(!enabled)street.value=''
}
function openResult(item){
  if(!item.road)return select(item.id)
  if(object.value)return selectStreet(item.road.name)
  locateStreet(item.road)
}
const pinScale = computed(() => Math.min(4, .85 / map.view.value.scale))
function labelTransform(p) {
  const size = p.scale ?? (p.outside ? pinScale.value : Math.min(1.28, Math.max(.78, pinScale.value)))
  return translate(p.anchor) + ' scale(' + size + ')'
}
function districtView() {
  map.fly(670, 700, innerWidth<=760 ? .65 : .51)
}
function toggleDistrict() {
  if (map.outside.value) return overview()
  dismiss()
  locked.value = false
  districtView()
}

let savedView, frame, last
function focusObject(target) {
  street.value=''
  if (!savedView) savedView = {...map.snapshot(),folded:shell.value.folded}
  pause()
  locked.value = false
  walkerPanel.value = false
  input.value = ''
  if (innerWidth < 1300) shell.value.folded = true
  const point = target.site ? anchor(target.site) : project(target.position.x, target.position.z)
  if(nanshan && !target.site?.outside)map.fly(point.x,point.z+6,innerWidth<=760?4.6:2.64)
  else map.fly(point.x, point.z-(target.building ? 54 : 18), innerWidth<=760 ? 2.8 : 1.8)
}
function restoreMap() {
  if (!savedView) return
  shell.value.folded = (nanshan && innerWidth<=760) || savedView.folded
  map.fly(savedView.x, savedView.z, savedView.zoom)
  savedView = null
}
function dismiss() {
  input.value = ''
  walkerPanel.value = false
  savedView = null
  close()
}
function explore(id) { if (!map.dragged()) select(id) }
function continue3D(){
  if(hasOutside.value||done.value)return
  pause()
  const ids=[...via.value,lastStop.value]
  const start=[world.value.x,world.value.z]
  router.push({name:'campus',query:{year:route.query.year,campus:'nanshan',walk:ids.join(','),start:start.join(',')}})
}
function openRoute() {
  dismiss()
  shell.value.folded = false
}
function overview() {
  street.value=''
  restoreMap()
  dismiss()
  locked.value = false
  map.fly()
}
function reset() {
  pause()
  distance.value = 0
  overview()
}
function pause() {
  playing.value = false
  cancelAnimationFrame(frame)
}
function walk(now) {
  const dt = Math.max(0,Math.min(.12,(now-last)/1000)) * speed.value
  last = now
  if (!document.hidden) {
    advance(dt * characters[avatar.value].speed)
    if (locked.value) map.follow(position.value)
    if (done.value) { pause();return }
  }
  frame = requestAnimationFrame(walk)
}
function followWalker() {
  locked.value = true
  map.fly(position.value.x, position.value.z-36, innerWidth<=760 ? 2.8 : 1.55)
}
function play() {
  if (done.value) distance.value = 0
  if (innerWidth<=760) shell.value.folded = true
  playing.value = true
  last = performance.now()
  followWalker()
  frame = requestAnimationFrame(walk)
}
function toggle() {
  if (playing.value) return pause()
  if (object.value) dismiss()
  play()
}
function follow() {
  if (locked.value) return overview()
  dismiss()
  followWalker()
}
function showWalker() {
  dismiss()
  walkerPanel.value = true
  followWalker()
}
function recommended(key,id) {
  tour.value = key
  startTour(key,id)
}
function key(e) {
  if (e.key!=='Escape' || document.querySelector('dialog[open]')) return
  if (input.value) input.value = ''
  else if (street.value) street.value=''
  else if (object.value) back()
  else if (walkerPanel.value) walkerPanel.value = false
  else pause()
}
watch(()=>shell.value?.folded,folded=>{
  if (!folded && innerWidth < 1300 && savedView && object.value) openRoute()
})
onMounted(()=>{
  initStreet()
  window.addEventListener('keydown',key)
})
onBeforeUnmount(()=>{ pause();window.removeEventListener('keydown',key) })
</script>
<template>
  <MapShell ref="shell" :campus="campus" :object-id="object?.site?.outside ? undefined : object?.id" :detail="showDetail" paper @zoom="map.magnify" @reset="overview">
    <div ref="host" class="paper-map" :class="[season,{night,'nanshan-map':nanshan,'district-view':map.outside.value}]" role="region" aria-label="绍兴大学轴测插画地图"
      @wheel.prevent="map.wheel($event) && (locked=false)" @pointerdown="map.down"
      @pointermove="map.move($event) && (locked=false)" @pointerup="map.up" @pointercancel="map.up" @lostpointercapture.self="map.up" @pointerleave="map.up">
      <div class="drawing paper-base"/>
      <div class="paper-world" :style="{transform:map.view.value.transform,'--detail':map.detailScale.value}">
        <Illustration :campus="grounds" :route="line.points" :active="activeId" :camera="map.view" :night="night" :season="season"
          @explore="explore" @hover="id=>explorer.highlightObject(id?explorer.idOf(id):null)">
          <svg class="paper-layer route-layer" viewBox="0 0 1200 820" aria-hidden="true">
            <defs>
              <marker id="arrowhead" :markerWidth="nanshan?8:14" :markerHeight="nanshan?8:14" viewBox="0 0 14 14"
                markerUnits="userSpaceOnUse" refX="7" refY="7" orient="auto">
                <path d="M1 1L13 7L1 13L4 7Z" fill="#d24c28" stroke="white"/>
              </marker>
            </defs>
            <g class="itinerary" stroke-linecap="round" stroke-linejoin="round" fill="none" pointer-events="none">
              <polyline :points="trace" stroke="#fffbed" stroke-width="12"/>
              <polyline :points="trace" stroke="#dd552e" stroke-width="6" stroke-dasharray="9 9" marker-mid="url(#arrowhead)" marker-end="url(#arrowhead)"/>
              <polyline :points="covered" stroke="#118773" stroke-width="6"/>
              <circle v-for="p in line.visits" :key="p.distance" :transform="translate(project(p.x,p.z))" r="7" :fill="p.distance<=distance?'#187e67':'#d95530'" stroke="#fff6de" stroke-width="3"/>
            </g>
          </svg>
        </Illustration>
      </div>
      <StreetLabels :frame="roadFrame"/>
      <svg class="paper-overlay">
        <g :transform="map.view.value.overlay">
          <g v-if="map.distant.value" class="spot campus-label" role="button" tabindex="0"
            :aria-label="'返回'+campus.name+'校区'" :transform="'translate(565 185) scale('+pinScale+')'"
            @click="!map.dragged() && overview()" @keydown.enter="overview" @keydown.space.prevent="overview">
            <path d="M-10 12L0 27L10 12" fill="#146452" stroke="#fffce5" stroke-width="2"/>
            <rect x="-66" y="-21" width="132" height="40" rx="18"/>
            <Landmark x="-53" y="-12" width="22" height="22"/>
            <text x="11" y="5.5" font-size="17" font-weight="bold" text-anchor="middle">{{campus.name}}校区</text>
          </g>
          <g v-for="p in pins.spots" :key="p.id" class="spot"
            :class="{outside:p.outside,seen:visited.some(v=>v.site===p.id),here:activeId===p.id,hovered:explorer.highlighted.value?.site?.id===p.id}"
            :transform="labelTransform(p)" @click="explore(p.id)" role="button" tabindex="0" :aria-label="'探索'+p.name"
            @keydown.enter="select(p.id)" @keydown.space.prevent="select(p.id)">
            <g v-if="p.line" class="ns-leader" pointer-events="none">
              <path :d="'M0 0L'+p.line" stroke="#fff8df" stroke-width="3.4"/>
              <path :d="'M0 0L'+p.line" stroke="#447061" stroke-width="1.2"/>
              <circle :cx="p.line[0]" :cy="p.line[1]" r="3.12" fill="#397764" stroke="#fffae5" stroke-width="1.2"/>
            </g>
            <rect :x="-p.title.length*8-10" y="-14" :width="20+p.title.length*16" height="28" :rx="p.line?7:10"/>
            <text y="5.5" font-size="16" font-weight="bold" text-anchor="middle">{{p.title}}</text>
          </g>
          <g v-for="f in pins.services" :key="f.id" :transform="translate(f.anchor)+(nanshan?' scale('+f.scale+')':'')">
            <path :d="(nanshan?'M0 0':'M'+Math.sign(f.dx)*35+' 10')+' L'+f.dx+' '+f.dz" stroke="#267658" stroke-width="1.6" stroke-dasharray="3 3" pointer-events="none"/>
            <g class="service-pin" :class="{active:object?.id===f.id}" :transform="'translate('+f.dx+' '+f.dz+')'"
              @click.stop="explore(f.id)" role="button" tabindex="0" :aria-label="'探索'+f.name"
              @keydown.enter.stop="select(f.id)" @keydown.space.prevent="select(f.id)">
              <rect x="-54" y="-15" width="108" height="30" rx="15"/>
              <component :is="facilityIcons[f.key]" x="-45" y="-9" width="18" height="18"/>
              <text x="11" y="5" text-anchor="middle">{{ f.name }}</text>
            </g>
          </g>
          <g v-for="p in pins.roofs" :key="'roof-'+p.id" class="roof-pin" :class="{housing:p.housing,here:activeId===p.id}"
            :transform="labelTransform(p)" @click="explore(p.id)" role="button" tabindex="0" :aria-label="'楼号 '+p.name"
            @keydown.enter="select(p.id)" @keydown.space.prevent="select(p.id)">
            <rect :x="-p.rx" y="-9" :width="p.rx*2" height="18" rx="6"/>
            <text y="4" text-anchor="middle">{{p.title}}</text>
          </g>
          <Walker :scale="nanshan ? .63 : 1" :position="position" :character="characters[avatar]" :moving="playing" :stride="playing?Math.sin(distance/4):0" @click="showWalker"/>
        </g>
      </svg>
      <div v-if="!showDetail&&!walkerPanel" class="ns-key" aria-label="指北针和示意比例尺" @pointerdown.stop @wheel.stop>
        <CompassRose paper/>
        <RoadBrowser v-if="nanshan" :roads="roads" :active="street" :enabled="roadNames" @locate="locateStreet" @toggle="toggleNames"/>
        <span v-if="nanshan&&!map.distant.value&&!street">约 {{ruler.metres}} 米<svg :width="ruler.width" height="7" aria-hidden="true">
          <path :d="'M1 0V6H'+(ruler.width-1)+'V0'" stroke="currentColor" fill="none" stroke-width="2"/>
        </svg></span>
      </div>
    </div>
    <div class="glass scenery">
      <button class="range-switch" :aria-pressed="map.outside.value" @click="toggleDistrict">
        <Landmark v-if="map.outside.value"/><Map v-else/>{{map.outside.value?'返回校园':'校园周边'}}
      </button>
      <button @click="night=!night"><Moon v-if="night"/><Sun v-else/>{{night?'夜晚':'白天'}}</button>
      <select v-model="season" aria-label="季节"><option value="spring">春日</option><option value="autumn">金秋</option><option value="winter">冬季</option></select>
      <select v-model="avatar" aria-label="漫游人物"><option v-for="(c,i) in characters" :key="c.name" :value="i">{{c.name}}</option></select>
    </div>
    <template #panel>
      <div class="row"><h2>{{campus.name}}漫游</h2><small>{{sites.length}} 个地点 · {{markers.length}} 处服务</small></div>

      <form class="search-place" @submit.prevent="results.length&&openResult(results[0])">
        <Search :size="17"/><input v-model="input" :placeholder="nanshan?'搜索建筑、道路、景点或服务':'搜索建筑、景点或服务'" aria-label="搜索地点"/>
        <button v-if="input" type="button" title="清空搜索" @click="input=''"><X/></button>
        <ul v-if="input.trim()"><li v-if="!results.length">未找到地点，试试其他名称</li>
          <li v-for="p in results" :key="p.id"><button type="button" @click="openResult(p)"><Route v-if="p.road"/><MapPin v-else/>{{p.name}}</button></li>
        </ul>
      </form>

      <div class="row route-title"><h3><PencilLine/>自定义行走</h3><small>{{hasOutside?'含校外示意路段':'沿校园道路规划'}}</small></div>
      <div class="segments"><button v-for="(name,id) in modeOptions" :key="id" :class="{chosen:id===kind}" :aria-pressed="id===kind" @click="selectMode(id)">{{name}}</button></div>
      <div class="directions">
        <label>起点<select aria-label="起点" :value="first" @change="change($event.target.value,lastStop,'custom')">
          <option v-if="origin" value="here">当前位置</option>
          <option v-for="p in sites" :key="p.id" :value="p.id" :disabled="p.id===lastStop">{{p.name}}</option>
        </select></label>
        <label>终点<select aria-label="终点" :value="lastStop" @change="changeEnd($event.target.value)">
          <option v-for="p in sites" :key="p.id" :value="p.id" :disabled="p.id===(distance>0?world.site:first)">{{p.name}}</option>
        </select></label>
        <button title="交换起终点" :disabled="!!origin" @click="reverse()"><ArrowUpDown/></button>
      </div>
      <div class="waypoints">
        <button v-for="(id,i) in via" :key="i" :aria-label="'移除途经点'+places[id].name" :disabled="world.site===lastStop&&via.length===1" @click="removeVia(i)">{{places[id].name}}<X/></button>
        <select aria-label="添加途经点" value="" :disabled="!available.length" @change="addVia($event.target.value);$event.target.value=''">
          <option value="" disabled>＋ 添加途经点</option><option v-for="p in available" :key="p.id" :value="p.id">{{p.name}}</option>
        </select>
        <button v-if="via.length" class="clear-via" :disabled="world.site===lastStop" @click="clearVia">清空途经点</button>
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

      <button v-if="nanshan&&!hasOutside&&!done" class="walking-link" @click="continue3D"><Footprints/>{{distance?'在 3D 中继续行走':'在 3D 中自动行走'}}<ChevronRight/></button>
      <div class="row tours">
        <select aria-label="预设导览" v-model="tour"><option v-for="(item,key) in tours" :key="key" :value="key">{{item.name}}</option></select>
        <button class="tour-play" @click="startTour(tour)"><Route/>自动导览</button>
      </div>
      <hr/>
      <div class="row"><h3>{{kind==='tour'?'全程导览':'沿途故事'}}</h3><small>{{done?'已抵达':current.name}} · {{visited.length}} / {{line.visits.length}}</small></div>
      <p aria-live="polite">{{current.story}}</p>
      <ol class="stops">
        <li v-for="(stop,i) in line.visits" :key="stop.distance" :class="{past:stop.distance<=distance}">
          <button @click="select(stop.site)"><b>{{i+1}}</b>{{places[stop.site].name}}<ChevronRight/></button>
        </li>
      </ol>
    </template>
    <template #tools><button title="跟随人物" :class="{following:locked}" @click="follow"><LocateFixed/></button></template>
    <GuideDetail v-if="object" :object="object" :parent="parent" :explorer="explorer" :campus="campus"
      :tick="tick" :available="available" :here="world.site" :last="lastStop" :first="first"
      @close="close" @back="back" @select="select" @locate="explorer.focusObject(object.id)"
      @start="change($event,lastStop,'custom')" @via="addVia" @end="changeEnd" @depart="goTo" @tour="recommended"/>
    <article v-else-if="walkerPanel" class="glass walker-card">
      <div class="row">
        <h2>{{characters[avatar].name}} · {{done?'已抵达':playing?'行走中':distance?'已暂停':'待出发'}}</h2>
        <button title="关闭人物信息" @click="walkerPanel=false"><X/></button>
      </div>
      <div class="row walker-location">
        <b>{{world.site ? current.name : '步行途中'}}{{nextStop?' → '+nextStop.name:''}}</b><strong>{{routeProgress}}%</strong>
      </div>
      <div class="progress-track"><i :style="{width:routeProgress+'%'}"/></div>
      <div class="row"><small>终点 · {{places[lastStop].name}}</small><small>剩余 {{Math.round((line.distance-distance)*campus.scale)}} 米</small></div>
      <p>{{current.story}}</p>
      <button class="primary" @click="toggle"><Pause v-if="playing"/><Play v-else/>{{label}}</button>
    </article>
    <div v-else-if="shell?.folded" class="glass mini-trip">
      <button @click="toggle"><Pause v-if="playing"/><Play v-else/>{{label}}</button>
      <small>{{routeProgress}}% · {{done?'已抵达':nextStop?.name}}</small>
      <button title="打开路线" @click="openRoute"><Route/>路线</button>
    </div>
  </MapShell>
</template>
<style lang="scss">
.atlas.paper {
  .paper-map {scroll-padding-left:var(--panel);scroll-padding-right:var(--sheet);position:relative;overflow:clip;width:100%;height:100%;cursor:grab;touch-action:none;user-select:none;background:#cbdca0;contain:strict}
  .paper-base {position:absolute;inset:0;pointer-events:none;background:#dcebc2}
  @media(min-width:761px) {
    &.folded .nanshan-map .ns-key {right:auto;left:22px;bottom:46px}
    @media(max-height:540px){
      &:not(.folded) .ns-key{right:85px;bottom:27px}
    }
  }
  .ns-key {
    position:absolute;right:23px;bottom:34px;display:flex;align-items:center;gap:7px;pointer-events:none;
    color:#184f42;font-size:12px;cursor:default;
    >span {display:grid;text-align:center;gap:3px;padding:3px 4px;background:#fffbeddf;border-radius:5px;font-weight:bold}
    @media(max-width:760px){
      top:69px;bottom:auto;right:auto;left:10px;align-items:center;gap:2px;
      >span{display:none}
      .road-browser button.road-toggle{font-size:12px;padding:5px 7px}
      @media(max-width:405px){
        .road-browser:has(.road-clear){position:absolute;left:0;top:68px}
      }
    }
  }
  &.folded .ns-key{align-items:center}
  .nanshan-map {
    .paper-base {background:radial-gradient(ellipse at 58% 45%,#edf0d4,#f4ebd4 80%)}
    .paper-district,.district-sprites {opacity:.47}
    &.district-view :is(.paper-district,.district-sprites) {opacity:.8}
    .roof-pin {
      pointer-events:visiblePainted;cursor:pointer;font-size:11px;font-weight:700;
      rect {stroke:#f8f9e8;stroke-width:1.2;fill:#204d59}
      text {fill:white;pointer-events:none}
      &.housing rect {fill:#81543a}
      &:is(.here,:hover,:focus-visible) rect {fill:#cb5229}
    }
    .itinerary {
      polyline:first-child {stroke-width:7.25}
      polyline:not(:first-child) {stroke-width:3.69;stroke-dasharray:7 5}
      circle {r:4.7px;stroke-width:2}
    }
    .spot:not(.outside,.seen,.here,.hovered,:hover,:focus-visible,.campus-label) {
      rect {stroke:#638673;stroke-width:1.48;fill:#fffdf0}
      text {fill:#284e45}
    }
  }
  .paper-world {position:absolute;inset:0;transform-origin:0 0;will-change:transform}
  .paper-layer {position:absolute;top:0;left:0;width:1200px;height:820px;overflow:visible;pointer-events:none}
  .campus-layer,.route-layer,.building-layer {
    width:calc(1200px * var(--detail));height:calc(820px * var(--detail));
    transform-origin:0 0;transform:scale(calc(1 / var(--detail)));will-change:transform
  }
  .paper-overlay {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transform:translateZ(0)}
  .paper-overlay :is(.spot,.service-pin,.walker),.drawing [data-site] {pointer-events:visiblePainted}
  .glass {backdrop-filter:none;background:#fffdf6}
  .paper-map:active {cursor:grabbing}
  .spot,.service-pin {cursor:pointer}
  .spot rect {stroke:#9b7853;stroke-width:1.7;fill:#fff9dc}
  .spot text {fill:#543f32}
  .spot.outside rect {fill:#f0fcf5;stroke:#177768;stroke-width:2}
  .spot.outside text {fill:#156451}
  .spot.campus-label {color:#fff6d9}
  .spot.campus-label text {fill:#fffce5}
  .spot.campus-label rect {fill:#146452;stroke:#fffce5;stroke-width:2.5}
  .spot.seen rect {fill:#237761;stroke:white;stroke-width:2}
  .spot:is(.seen,.here,.hovered,:hover,:focus-visible) text {fill:white}
  .spot:is(.here,.hovered,:hover,:focus-visible) rect {fill:#cb5229;stroke:white;stroke-width:2}
  .service-pin {color:#146452}
  .service-pin rect {fill:#fffdf0;stroke:currentColor;stroke-width:1.7}
  .service-pin text {font-size:14px;font-weight:600;fill:currentColor}
  .service-pin:is(.active,:hover,:focus-visible) {color:white}
  .service-pin:is(.active,:hover,:focus-visible) rect {fill:#136957}
  .service-pin>*:not(rect),.spot text {pointer-events:none}
  .search-place {position:relative;display:flex;align-items:center;margin:16px 0}
  .search-place input {width:100%;padding:11px 31px 11px 36px}
  .search-place>svg {position:absolute;left:11px}
  .search-place>button {position:absolute;right:8px}
  .search-place ul {position:absolute;z-index:2;top:100%;background:var(--top);box-shadow:0 5px 10px #78613522;width:100%;border-radius:8px;border:1px solid var(--rim);padding:9px;max-height:220px;overflow:auto}
  .search-place li button {width:100%;padding:8px;justify-content:start}
  .route-title h3 {display:flex;align-items:center;gap:7px}
  .route-title svg {width:17px;height:17px;color:var(--tint)}
  .segments button {white-space:nowrap;font-size:12px}
  .directions {display:grid;grid-template-columns:1fr auto;gap:8px 11px;align-items:center}
  .directions label {display:flex;align-items:center;gap:10px;font-weight:600;color:var(--tint)}
  .directions label:nth-child(2) {color:#be5635}
  .directions select {flex:1;font-weight:400}
  .directions button {grid-column:2;grid-row:1/3;padding:8px}
  .trip {margin:17px 0 13px}
  .trip b {font-size:clamp(22px,1.5vw,29px);color:var(--tint)}
  .actions {display:flex;gap:8px}
  .walking-link{display:flex;align-items:center;gap:8px;width:100%;border:1px solid var(--tint);color:var(--tint);
    font-weight:600;min-height:40px;margin-top:9px;border-radius:10px}
  .walking-link svg{width:16px}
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
  .waypoints,.scenery {display:flex;flex-wrap:wrap;gap:6px}
  .waypoints {margin-top:13px}
  .waypoints button,.waypoints select {background:var(--wash);font-size:13px;border-radius:7px;padding:7px 9px}
  .waypoints button {gap:4px}
  .waypoints .clear-via {color:var(--tint);background:none}
  .waypoints svg {width:14px;height:14px}
  .scenery {position:absolute;top:20px;right:20px;align-items:center;padding:7px 12px}
  .scenery select {padding:6px}
  .scenery .range-switch {color:var(--tint);font-weight:600;border-right:1px solid var(--rim);padding:5px 12px 5px 0;margin-right:4px}
  @media(max-width:400px){
    .scenery,.scenery button {gap:4px}
    .scenery .range-switch {padding-right:6px;margin:0}
    .scenery .range-switch svg {display:none}
    .scenery select {padding:5px 2px}
  }
  .tours {margin:11px 0}
  .tours select {width:48%}
  .tours button {margin:0}
  .night {background:#1c3849}
  .arrived {display:block;margin-top:10px;color:var(--accent);font-weight:bold}
  .walker-card,.mini-trip {position:absolute;bottom:42px;right:22px;width:min(380px,calc(100% - 24px));padding:18px}
  .walker-location {margin-top:16px;color:var(--tint)}
  .walker-location strong {font:600 21px Arial}
  .progress-track {height:7px;background:#dce6cf;border-radius:99px;margin:12px 0;overflow:hidden}
  .progress-track i {display:block;height:100%;background:linear-gradient(90deg,#1d8b70,#62c09b)}
  .mini-trip {display:flex;justify-content:space-between;align-items:center;padding:13px}
  .mini-trip button {color:var(--tint);font-weight:600}
  @media(min-width:1400px){
    .waypoints button,.waypoints select,.map-panel p {font-size:15px}
    .map-panel .waypoints select {font-size:15px}
    .map-panel .actions button {min-height:47px}
    .stops b {width:29px;height:29px;font-size:14px}
    .stops button {margin-left:-36px}
  }
  @media(max-width:760px){
    .scenery {top:10px;right:8px;padding:5px 7px;font-size:12px}
    .scenery select {font-size:12px}
    .walker-card,.mini-trip {bottom:33px;right:50%;transform:translateX(50%)}
    .route-title small {display:none}
    .segments button {font-size:11px}
  }
}
</style>
