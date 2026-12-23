<script setup>
import { ref, computed, reactive, onMounted, onBeforeUnmount, watch, inject, shallowRef, nextTick, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Layers, Sun, Moon, Orbit, GalleryVerticalEnd, Focus, ChevronRight, CloudSun, Activity, Users, PlugZap,
  Pause, Play, Building2, TriangleAlert, Unplug, Hand, Rotate3D, MapPin, Route as RouteIcon,
  ShieldCheck, ArrowUpRight, Landmark, Footprints
} from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import SpatialPanel from './spatial-panel.vue'
import BuildingDetail from './building-detail.vue'
import DeviceDetail from './device-detail.vue'
import { getCampus, summarize, hourly } from './campus-data.js'
import { createExplorer, useCampusClock } from './spatial.js'
import { statuses } from './models.js'
import { createScene } from './scene.js'
import { loadCampusKit } from './blender-kit.js'
import { shortNames, viewpoints } from './nanshan/views.js'
import SceneCompass from './navigation/scene-compass.vue'
import WalkHud from './roam/walk-hud.vue'
import { selectedLook, personFor } from './people/roster.js'
import { portrait } from './people/sources.js'
import { streetIndex, segmentCourse } from './navigation/streets.js'
import { useStreetRoute } from './navigation/use-street-route.js'

const route = useRoute(), router = useRouter()
const campus = getCampus(route.query.campus)
const { buildings } = campus
const nanshan=campus.key==='nanshan'
const compass=ref(),street=ref('')
const streetsIndex=streetIndex(campus)
const initStreet=useStreetRoute(streetsIndex,street,locateStreet)
const walk=shallowRef(),hud=ref(),walkError=ref(''),choosing=ref(false),look=ref(selectedLook())
const CharacterStudio=defineAsyncComponent(()=>import('./people/character-studio.vue'))
const places = campus.sites.filter(p => !p.wing && !buildings.some(b => b.id === p.id))
const numbered = nanshan ? campus.sites.filter(p=>p.wing) : []
const shell = ref(), host = ref(), popup = ref(''), error = ref('')
const panning = ref(false), angle = ref(''), camera = ref('free'), mode = ref('status')
const motion = inject('motion'), day = ref(nanshan), weather = ref('晴天')
const layers = reactive({ buildings: true, roads: true, devices: true, pipes: !nanshan, places: false, district: true })
const layerNames = { buildings: '建筑', roads: '道路', devices: '设备', pipes: '管线', places: '景点标记', district: '周边街区' }
if(nanshan){
  layers.names=true
  layerNames.names='道路名称'
  layers.labels=true
  layerNames.labels='楼名标注'
}
const categories = {
  building: '空间运行档案', floor: '楼层空间', device: '设备运行档案', road: '园区道路 / 路段信息',
  hotspot: '人员分布 / 楼宇热区', facility: '园区服务设施', poi: '校园场所 / 地点详情', junction: '步行路口'
}
const metrics = { status: '设备', people: '人流', kwh: '能耗' }
const tick = useCampusClock()
let scene, cycle, foldedBeforeDetail
const lifetime = new AbortController()
const loading = ref(true)

// 物体、侧栏、镜头都取自同一个选中对象，避免关闭面板后仍停留在楼层剖面。
const explorer = createExplorer(campus, { focus })
const object = explorer.selected
const course=computed(()=>object.value?.type==='road'?segmentCourse(campus,object.value.index):null)
const exterior=ref(false)
const objectParent = computed(() => explorer.getObjectInfo(object.value?.parent))
const showDetail = computed(() => Boolean(object.value))
const selected = computed(() => exterior.value || object.value?.type === 'hotspot' ? null : object.value?.building)
const activeFloor = computed(() => object.value?.level)
const floor = computed(() => activeFloor.value?.floor)
const device = computed(() => object.value?.device)
const guideId = computed(() => explorer.linkedId.value ?? object.value?.id)
const stats = computed(() => summarize(buildings.flatMap(b => b.levels), tick.value))
const issues = computed(() => stats.value.devices.filter(d => d.state !== '在线'))
const trend = computed(() => hourly.map((ratio, i) => ({
  x: i * 10, y: 50 - 44 * ratio, count: Math.round(ratio * stats.value.people)
})))
const metricsByBuilding = computed(() => new Map(buildings.map(b => [b.id, summarize(b.levels, tick.value)])))
const value = (b, key) => metricsByBuilding.value.get(b.id)[key]
const levelStats = f => summarize([f], tick.value)

function color(b) {
  const v = value(b, mode.value)
  if (mode.value === 'status') return statuses[v] || '#5bcaff'
  const [low, high] = mode.value === 'people' ? [145, 340] : [340, 600]
  return v < low ? '#55e6c3' : v < high ? '#ffbd55' : '#ff647d'
}

const state = reactive({
  layers, day, weather, camera, mode, color, floor, street, choosing, detail: showDetail, motion: motion.active,
  player:computed(()=>look.value.id),
  selected: computed(() => selected.value?.id),
  highlight: computed(() => explorer.highlighted.value?.site?.id),
  activeDevice: computed(() => device.value?.id),
  activeSite: computed(() => nanshan && ['poi','facility'].includes(object.value?.type) ? object.value.site.id : null),
  road: computed(() => object.value?.type === 'road' ? object.value.index : -1),
  hotspot: computed(() => object.value?.type === 'hotspot' ? object.value.site.id : null),
  folded: computed(() => shell.value?.folded)
})

function focus(target) {
  switch (target.type) {
    case 'building': return exterior.value ? scene?.exterior(target.building) : scene?.focus(target.building)
    case 'floor': return scene?.floor(target.building, target.level.floor)
    case 'device': return scene?.device(target.building, target.device)
    case 'hotspot': return scene?.hotspot(target.building)
    case 'road': return scene?.road(target.index)
    default: return scene?.focusPoint(target.position, target.site)
  }
}
function stop() {
  clearInterval(cycle)
  camera.value = 'free'
  angle.value = ''
}
// 默认从第一人称进入。应用新造型时切到背后跟随，直接在原地看到新角色。
function startWalk(mode='first'){
  if(!scene||object.value||walk.value)return
  stop()
  popup.value=''
  walkError.value=''
  let last
  try{
    walk.value=scene.startWalk(look.value,data=>{
      last=data
      hud.value?.setPosition(data)
    },mode)
    nextTick(()=>hud.value?.setPosition(last))
  }catch(e){
    walkError.value='此处暂时无法开始漫游，请返回全景后重试。'
    console.error(e)
  }
}
function walkHere(id){
  if(!nanshan||!Object.hasOwn(campus.places,id))return
  reset()
  startWalk('third')
  walk.value?.navigate(id)
}
// 手绘地图沿用在途坐标与剩余经停顺序，只接受南山校内地点。消费一次参数，退出后不重复启动。
function resumeTrip(){
  if(!nanshan||typeof route.query.walk!=='string'||!scene)return
  const ids=route.query.walk.split(',')
  const raw=route.query.start
  if(raw!==undefined&&(typeof raw!=='string'||!/^\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(raw)))return
  const start=raw?.split(',').map(Number)
  if(!ids.length||ids.length>campus.sites.length+1||ids.some(id=>!Object.hasOwn(campus.places,id)))return
  if(start&&!start.every(n=>Number.isFinite(n)&&n<=1200))return
  startWalk('third')
  walk.value?.navigate(ids,start)
  router.replace({query:{...route.query,walk:undefined,start:undefined}})
}
function endWalk(){
  scene?.endWalk()
  walk.value=null
}
function applyLook(value){
  look.value=value
  choosing.value=false
  if(!walk.value)return startWalk('third')
  walk.value.dress(value)
  walk.value.showCharacter()
}
watch(choosing,open=>walk.value?.pause(open))
watch([()=>route.query.walk,()=>route.query.start],resumeTrip)
function reset() {
  if(walk.value)endWalk()
  street.value=''
  stop()
  exterior.value=false
  popup.value = ''
  if (object.value) shell.value.folded = (nanshan && window.innerWidth<=760) || foldedBeforeDetail
  explorer.clearSelection()
  scene?.home()
}
// 索引定位跟随道路中心线。校外路名与校内业务路段分开处理。
function locateStreet(road){
  if(!road){street.value='';return}
  stop()
  popup.value=''
  layers.names=true
  layers[road.type==='city'||road.type==='planned'?'district':'roads']=true
  street.value=road.name
  scene?.street(road)
}
function selectSpatial(id, automatic = false) {
  street.value=''
  const target = explorer.getObjectInfo(id)
  if (!target) return
  if(walk.value)endWalk()
  if (!automatic) stop()
  exterior.value=false
  if (!object.value) foldedBeforeDetail = shell.value.folded
  shell.value.folded = true
  popup.value = ''
  if (target.building || target.site?.wing) layers.buildings = true
  if (target.type === 'device' || target.type === 'building') layers.devices = true
  if (target.type === 'road') layers.roads = true
  explorer.selectObject(id)
}
// 在楼宇档案中原地切换外观与模拟剖面，不改变跨地图使用的业务 ID。
function toggleExterior(){
  if (object.value?.type!=='building')return
  stop()
  exterior.value=!exterior.value
  explorer.focusObject(object.value.id)
}
function choose(b) {
  const hot = mode.value === 'people' && !object.value
  selectSpatial(explorer.idOf(hot ? 'people:' + b.id : b.id))
}
function chooseRoad(index) {
  selectSpatial(explorer.roads[index]?.id)
}
function pickFloor(n) {
  if (selected.value) selectSpatial(explorer.idOf(selected.value.id) + ':' + n)
}
function inspect(d) { selectSpatial(d.id) }
function hoverBuilding(id) { explorer.highlightObject(id ? explorer.idOf(id) : null) }
function returnToParent() {
  if (object.value?.parent) selectSpatial(object.value.parent)
  else reset()
}
function jumpGuide() {
  router.push({ name: 'guide', query: { ...route.query, object: guideId.value } })
}
function view(event) {
  street.value=''
  const name = event.target.value
  stop()
  if (name === 'district' || name === 'neighborhood') layers.district = true
  if (name === 'clock' || name === 'postcard' || (nanshan && viewpoints[name])) layers.buildings = true
  scene?.viewpoint(name)
  if (name === 'walker') camera.value = angle.value = name
  else event.target.value = ''
}
function toggleDrag() {
  panning.value = !panning.value
  scene?.pan(panning.value)
}
function cameraMode(next) {
  if (camera.value === next) return stop()
  stop()
  camera.value = next
  if (next === 'fly') {
    let i = 0
    const visit = () => selectSpatial(explorer.idOf(buildings[i].id), true)
    visit()
    cycle = setInterval(() => {
      if (document.hidden) return
      if (++i >= buildings.length) reset()
      else visit()
    }, 4800)
  }
}
function hotkey(event) {
  if (event.key !== 'Escape' || choosing.value || document.querySelector('dialog[open]')) return
  if(walk.value){
    if(!hud.value?.closeMenus())endWalk()
    return
  }
  if (popup.value) popup.value = ''
  else if(street.value)street.value=''
  else returnToParent()
}

watch(() => shell.value?.folded, folded => {
  if (!folded && object.value) {
    foldedBeforeDetail = false
    reset()
  }
  scene?.resize()
})
watch(object, obj => {
  if (route.name === 'campus' && route.query.object !== obj?.id) {
    router.replace({ query: { ...route.query, object: obj?.id, street:undefined } })
  }
})
watch(() => route.query.object, id => {
  if (route.name !== 'campus' || id === object.value?.id) return
  if (explorer.getObjectInfo(id)) selectSpatial(id)
  else reset()
})
watch(layers, () => {
  const open = popup.value
  if(street.value){
    const road=streetsIndex.find(r=>r.name===street.value)
    if(!layers.names||!(road?.type==='city'||road?.type==='planned'?layers.district:layers.roads))street.value=''
  }
  if (!layers.roads && camera.value === 'walker') reset()
  if ((!layers.buildings && (object.value?.building||object.value?.site?.wing)) || (!layers.roads && object.value?.type === 'road')) reset()
  else if (!layers.devices && device.value) returnToParent()
  popup.value = open
})
onMounted(async () => {
  let kit
  try {
    kit = await loadCampusKit(lifetime.signal,campus.key)
  } catch (e) {
    if (lifetime.signal.aborted) return
    console.warn('已启用基础地图', e)
  }
  if (lifetime.signal.aborted) return
  try {
    scene = createScene(host.value, state, choose, stop, campus, inspect, pickFloor, {
      selectRoad: chooseRoad, selectSite: id=>selectSpatial(explorer.idOf(id)), hover: hoverBuilding, kit,
      streetsIndex,publishView:(angle,labels)=>compass.value?.setView(angle,labels)
    })
  } catch (e) {
    kit?.dispose()
    error.value = '3D 场景无法启动，请开启浏览器 WebGL 2 和硬件加速。'
    console.error(e)
  } finally {
    loading.value = false
  }
  if (object.value) focus(object.value)
  else if (typeof route.query.object === 'string') selectSpatial(route.query.object)
  initStreet()
  resumeTrip()
  window.addEventListener('keydown', hotkey)
})
onBeforeUnmount(() => {
  lifetime.abort()
  stop()
  scene?.destroy()
  window.removeEventListener('keydown', hotkey)
})
</script>
<template>
  <MapShell :campus="campus" ref="shell" :walking="!!walk" :object-id="guideId" :detail="showDetail" @reset="reset" @zoom="scene?.zoom($event)">
    <div class="park-world" :class="{'nanshan-world':nanshan}" ref="host" @pointerdown="popup=''">
      <p v-if="loading" role="status">正在加载校园地图…</p>
      <template v-if="!error&&!walk">
        <template v-if="!object">
          <template v-if="layers.buildings&&(!nanshan||layers.labels)">
            <button class="pin campus-pin" data-mark="campus" title="返回校园全景" @click="reset"><Landmark/>{{ campus.name }}校区<Focus/></button>
            <button v-for="b in buildings" :key="b.id" :data-mark="b.id" class="pin building-pin" :title="b.name" :style="{'--pin':color(b)}" @click="choose(b)" @pointerenter="hoverBuilding(b.id)" @pointerleave="hoverBuilding('')">
              <i v-if="layers.devices||mode!=='status'"></i><span>{{nanshan?shortNames[b.id]:b.name}}</span><b v-if="mode!=='status'">{{value(b,mode)}}</b>
            </button>
            <button v-for="p in numbered" :key="p.id" :data-roof="p.id" class="pin number-pin" :class="{housing:p.category==='生活'}"
              :title="p.name" :aria-label="'楼号 '+p.name" @click="selectSpatial(explorer.idOf(p.id))">
              {{p.number}}{{p.category==='生活'?'幢':'号楼'}}
            </button>
          </template>
          <template v-if="layers.places">
            <button v-for="p in places" :key="p.id" :data-mark="p.id" class="pin map-poi" @click="selectSpatial(explorer.idOf(p.id))">
              <MapPin/>{{p.name}}
            </button>
          </template>
        </template>
        <template v-else-if="selected && !floor">
          <button v-for="f in selected.levels" :key="f.floor" :data-mark="'floor-'+f.floor" class="pin machine" :style="{'--pin':statuses[levelStats(f).status]||statuses.在线}" @click="pickFloor(f.floor)"><i/>{{f.floor}}F · {{f.devices.length}} 台设备</button>
        </template>
        <template v-else-if="activeFloor && layers.devices">
          <button v-for="d in activeFloor.devices" :key="d.id" :data-mark="d.id" class="pin machine" :class="{picked:device===d}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)">
            <i></i>{{d.name}}
          </button>
        </template>
      </template>
      <p v-else-if="error" role="alert">{{error}}</p>
      <button v-if="object?.type==='road'" class="pin road-mark" :data-mark="'road-'+object.index" @click.stop="jumpGuide"><RouteIcon/>{{object.segment}}</button>
      <button v-if="state.activeSite&&layers.buildings" class="pin site-pin" data-mark="active-place" @click.stop="jumpGuide">
        <MapPin/>{{object.name}}
      </button>
    </div>
    <SpatialPanel v-if="object" :key="object.id" :title="object.name" :category="categories[object.type]"
      :back-label="object.parent?'返回 '+objectParent?.name:''" :locate="true"
      @close="reset" @back="returnToParent" @locate="stop(); explorer.focusObject(object.id)">
      <button v-if="nanshan&&object.site&&campus.places[object.site.id]" class="bridge-action walking-link" @click="walkHere(object.site.id)">
        <Footprints/>自动走到这里<ChevronRight/>
      </button>
      <BuildingDetail v-if="object.type==='building'||object.type==='floor'||object.type==='hotspot'" :object="explorer.getObjectInfo(guideId)" :tick="tick" @select="selectSpatial">
        <button v-if="nanshan&&object.type==='building'" class="bridge-action exterior-action" :aria-pressed="exterior" @click="toggleExterior">
          <GalleryVerticalEnd v-if="exterior"/><Building2 v-else/>
          {{exterior?'查看模拟楼层':'查看建筑外观'}}<ChevronRight/>
        </button>
        <div v-if="object.type==='hotspot'" class="hotspot-card">
          <div class="hotspot-value"><Users/><b>{{value(object.building,'people')}}</b><span>人在楼</span></div>
          <small>人员热区由示意人流模型计算，可继续进入楼层查看分布。</small>
        </div>
      </BuildingDetail>
      <template v-else-if="object.type==='device'">
        <DeviceDetail :device="device" :building="selected" :tick="tick" @locate="stop(); explorer.focusObject(object.id)" @select="inspect"/>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 校园地图中查看所属建筑 <ArrowUpRight/></button>
      </template>
      <section v-else-if="object.type==='road'" class="road-detail">
        <div class="road-meter"><RouteIcon/><b>{{object.meters}}</b><span>米 · 估算路段</span></div>
        <div class="road-track"><i/><span>{{object.segment}}</span><i/></div>
        <div class="road-facts">
          <div><small>道路类别</small><b>{{course?.type||'园区人行支路'}}</b></div>
          <div v-if="course"><small>路段走向</small><b>{{course.axis}}</b></div>
          <div><small>步行通行</small><b class="is-clear"><ShieldCheck/>畅通 · 模拟</b></div>
        </div>
        <p>路段沿校内步行路网连接相邻地点，长度按当前示意地图估算。园区没有接入真实路况。</p>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 地图中探索这段校园道路 <ArrowUpRight/></button>
      </section>
      <section v-else class="poi-detail">
        <div class="poi-illustration"><MapPin/><span>{{object.type==='facility'?object.profile.service:object.site?.wing?object.site.category+'建筑':'校园地点'}}</span></div>
        <div class="row"><span>开放时间</span><b>{{object.profile?.hours||'全天开放 · 示意'}}</b></div>
        <p>{{object.profile?.tip||object.site.story}}</p>
        <div class="row"><small>地图对象编号</small><code>{{object.id}}</code></div>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 地图中查看并规划路线 <ArrowUpRight/></button>
      </section>
    </SpatialPanel>
    <template #panel>
      <div class="row">
        <h2>{{campus.name}}运行概览</h2>
        <small class="live"><Activity/>模拟监测</small>
      </div>
      <small class="building-meta">{{campus.area}} · {{buildings.length}} 栋重点建筑</small>
      <div class="metrics">
        <div><small><Users/>在楼人数</small><b>{{stats.people.toLocaleString()}}</b> 人</div>
        <div><small><PlugZap/>用电量</small><b>{{stats.kwh.toLocaleString()}}</b> kWh</div>
      </div>
      <div class="row"><span>设备在线率 · 共 {{stats.devices.length}} 台</span><b class="rate">{{stats.rate}}%</b></div>
      <div class="bar"><i v-for="d in stats.devices" :key="d.id" :style="{'--state':statuses[d.state]}"></i></div>
      <div class="row" aria-label="互斥设备状态及设备数量">
        <small class="status-count status-online">在线 {{stats.online}}</small>
        <small class="status-count status-warning"><TriangleAlert/>预警 {{stats.alerts}}</small>
        <small class="status-count status-offline"><Unplug/>离线 {{stats.offline}}</small>
      </div>
      <div v-if="issues.length" class="issue-summary">
        <div class="row"><b>异常设备</b><small>{{issues.length}} / {{stats.devices.length}} 台</small></div>
        <button v-for="d in issues" :key="d.id" :class="d.state==='预警'?'is-warning':'is-offline'" @click="inspect(d)">
          <TriangleAlert v-if="d.state==='预警'"/><Unplug v-else/>
          <span>{{d.state==='预警'?'读数超阈值':'设备通信中断'}} · {{nanshan&&d.building==='library'?'13号楼':campus.places[d.building].name}} · {{d.floor}}F {{d.name}}</span>
          <ChevronRight/>
        </button>
        <small>固定模拟状态 · 不代表实时告警</small>
      </div>
      <div class="traffic-trend">
        <div class="row"><small>分时人流 · 人</small><small>峰值 {{stats.people}}</small></div>
        <svg viewBox="0 0 230 54" role="img" aria-label="分时人流折线图">
          <defs><linearGradient id="traffic" x2="0" y2="1"><stop stop-color="#34dafe" stop-opacity=".42"/><stop offset="1" stop-color="#34dafe" stop-opacity="0"/></linearGradient></defs>
          <path :d="'M0 54 L'+trend.map(t=>t.x+','+t.y).join(' ')+'V54Z'" fill="url(#traffic)"/>
          <polyline :points="trend.map(t=>t.x+','+t.y).join(' ')" fill="none" stroke="#42d6ff" stroke-width="2"/>
          <circle v-for="(p,i) in trend" :key="i" :cx="p.x" :cy="p.y" r="2" fill="#c8f8ff"><title>{{i}} 时 · {{p.count}} 人</title></circle>
        </svg>
        <div class="row"><small v-for="h in ['00','06','12','18','23']" :key="h">{{h}} 时</small></div>
      </div>
      <hr/>
      <div class="row"><h3>楼宇监测</h3><small>{{buildings.length}} 栋</small></div>
      <div class="segments"><button v-for="(text,key) in metrics" :key="key" :class="{chosen:mode===key}" @click="mode=key">{{text}}</button></div>
      <div class="building-list">
        <button v-for="b in buildings" :key="b.id" :style="{'--pin':color(b)}" @click="choose(b)" @pointerenter="hoverBuilding(b.id)" @pointerleave="hoverBuilding('')">
          <Building2/>{{b.name}}<span>{{value(b,mode)}}{{mode==='people'?' 人':mode==='kwh'?' kWh':''}}</span><ChevronRight/>
        </button>
      </div>
    </template>
    <CharacterStudio v-if="choosing" :apply-label="walk?'应用造型':'选好去漫游'" @close="choosing=false" @apply="applyLook"/>
    <WalkHud v-if="walk" ref="hud" :walk="walk" :campus="campus" :roads="streetsIndex" :look="look" :day="day"
      @leave="endWalk" @choose="choosing=true" @sun="day=!day"/>
    <div v-if="!object&&!walk&&!error&&!loading" class="walk-launch glass">
      <button aria-label="选择漫游角色" :title="'选择漫游角色 · '+personFor(look.id).name" @click="popup='';choosing=true">
        <img :src="portrait(look.id)" alt=""/><span>{{personFor(look.id).name}}</span>
      </button>
      <button @click="startWalk()"><Footprints/>校园漫游</button>
    </div>
    <div v-if="walkError" class="walk-error glass" role="alert">{{walkError}}</div>
    <SceneCompass ref="compass" v-if="!error" :hidden="!!walk" :roads="streetsIndex" :active="street" :enabled="layers.names" :detail="showDetail"
      @locate="locateStreet" @toggle="layers.names=$event" @north="stop();scene?.north()"/>
    <div v-if="!walk" class="environment glass">
      <button @click="day=!day"><Sun v-if="day"/><Moon v-else/>{{day?'白天':'夜晚'}}</button>
      <label><CloudSun/><select v-model="weather" aria-label="天气"><option>晴天</option><option>雨天</option><option>雾天</option></select></label>
      <button @click="popup=popup?'':'layers'"><Layers/>图层</button>
    </div>
    <div v-if="popup" class="layer-menu glass">
      <label v-for="(name,key) in layerNames" :key="key">{{name}}<input type="checkbox" v-model="layers[key]"/></label>
    </div>
    <div v-if="!walk" class="park-camera glass">
      <button @click="toggleDrag" :class="{on:panning}" :title="panning?'点击切换为旋转拖动':'点击切换为平移拖动'"><Hand v-if="panning"/><Rotate3D v-else/>{{panning?'平移':'旋转'}}</button>
      <select v-model="angle" :class="{tracking:camera==='walker'}" aria-label="切换视角" @change="view">
        <option disabled value="">视角</option>
        <option v-if="!object" value="postcard">校区特写</option>
        <option v-if="!object" value="district">周边鸟瞰</option>
        <option v-if="!object && !nanshan" value="clock">钟楼近景</option>
        <template v-if="!object && nanshan">
          <option v-for="(preset,key) in viewpoints" :key="key" :value="key">{{preset.name}}</option>
        </template>
        <option v-if="!object && campus.key==='nanshan'" value="neighborhood">沿街住宅</option>
        <option v-if="!object && layers.roads" value="walker">行人近景</option>
        <option value="top">垂直俯瞰</option><option value="east">东侧</option><option value="south">南侧</option><option value="west">西侧</option>
      </select>
      <button :class="{on:camera==='fly'}" :title="camera==='fly'?'停止巡览并停留在当前楼宇':'自动依次查看楼宇剖面'" @click="cameraMode('fly')">
        <GalleryVerticalEnd/>{{camera==='fly'?'停止巡览':'楼宇巡览'}}
      </button>
      <button :class="{on:camera==='orbit'}" @click="cameraMode('orbit')"><Orbit/>环绕</button>
      <button @click="reset"><Focus/>全景</button>
      <button :title="motion.enabled.value?'暂停动效':'开启动效'" @click="motion.enabled.value=!motion.enabled.value; if(camera!=='walker')stop()"><Pause v-if="motion.enabled.value"/><Play v-else/></button>
    </div>
  </MapShell>
</template>
<style lang="scss">
.park-world {
  position:absolute;inset:0;overflow:hidden;scroll-padding-inline:var(--panel) var(--sheet);
  canvas {display:block;cursor:grab;&:active{cursor:grabbing}}
  p {position:absolute;top:40%;left:35%;width:55%}
  .pin {visibility:hidden;position:absolute;top:0;left:0;border:1px solid color-mix(in srgb,var(--pin),transparent 40%);padding:6px 10px;font-size:13px;background:#071d38ea;color:#fff;border-radius:7px;box-shadow:0 3px 10px #06163366;white-space:nowrap}
  .pin[hidden]{display:none}
  .pin:after {content:'';position:absolute;top:100%;width:1px;height:var(--leader,14px);background:var(--pin);pointer-events:none}
  // 路名引线与高亮从业务标签下方通过，保留楼名的文字与点击区域。
  &.nanshan-world .pin{z-index:1}
  &.nanshan-world .building-pin::after {left:50%;transform-origin:top;transform:rotate(var(--tilt,0rad))}
  .site-pin {--pin:#74e8fc;background:#0a3656ed}
  .site-pin svg {width:15px;height:15px}
  .pin.number-pin {
    --pin:#9ce8f1;--leader:10px;background:#0b3547ea;font-size:12px;font-weight:600;
    height:23px;padding:0 6px;border-radius:6px;box-shadow:0 1px 5px #06163348;
    &.housing{--pin:#ffdea5;background:#65402bed}
    &::after{left:50%}
    &:is(:hover,:focus-visible){background:#0069a5}
    @media(max-width:760px){font-size:10px;padding:0 4px;height:20px;--leader:5px}
  }
  .pin i {width:7px;height:7px;background:var(--pin);border-radius:50%;box-shadow:0 0 8px var(--pin)}
  .pin:hover,.picked {background:#045da7;z-index:1}
  .pin.campus-pin {--pin:#72e4ff;padding:8px 13px;gap:9px;font-size:15px;font-weight:600;box-shadow:0 2px 16px #0a223f80}
  .campus-pin svg {color:var(--pin);width:15px;height:15px}
  .building-pin.compact-pin:not(:hover,:focus-visible) {
    width:15px;height:15px;padding:0;background:#082538;border:2px solid var(--pin);border-radius:50%;
    span,b {position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
  }
  .building-pin.compact-pin:is(:hover,:focus-visible) {z-index:2}
}
.park-world .pin[data-mark^='floor-']::after {top:50%;right:100%;left:auto;width:var(--leader,12px);height:1px}
.park-world .map-poi {display:flex;align-items:center;gap:5px;border-color:#59d8f2b0;--pin:#6ef0dd;z-index:1}
.park-world .map-poi svg {width:13px;height:13px}
.park-world .road-mark {position:absolute;left:0;top:0;z-index:2;border-color:#85e9ff;background:#062c48eF;--pin:#82edff}
.park-world .road-mark svg {width:14px;height:14px;margin-right:4px}
.atlas:not(.paper) {
  .map-panel {
    font-size:clamp(14px, .95vw, 17px);
    font-variant-numeric:tabular-nums;
    container: park-overview / inline-size;
    h2 {font-size:1.4em}
    h3 {font-size:1.12em}
    small {font-size:.9em}
    .segments {margin:11px 0}
    .segments button {font-size:.95em;line-height:2.15}
    .building-meta {display:block;margin-top:5px}
    .live,.metrics small,.status-count {display:flex;align-items:center;gap:5px}
    .live,.rate,.status-online {color:#62ecc7}
    .rate {font-size:1.15em}
    .status-warning,.issue-summary .is-warning {color:#ffbd64}
    .status-offline,.issue-summary .is-offline {color:#b8cae0}
    .status-count {font-weight:600}
    small svg,.issue-summary button svg {width:1.08em;height:1.08em}
    .metrics {display:grid;grid-template-columns:1fr 1fr;margin:15px 0;gap:10px}
    .metrics div {
      border:1px solid var(--rim);border-radius:11px;padding:11px 13px;
      background:linear-gradient(120deg,#2074b532,#2c72a517);
      color:#c4d9eb;font-size:.92em;white-space:nowrap;
    }
    .metrics small {font-size:.98em;color:#c4d9eb}
    .metrics b {display:inline-block;margin-top:6px;color:#f4fbff;font:600 2.1em/1.1 Arial;letter-spacing:-.3px}
    .bar {display:flex;height:8px;gap:1px;margin:9px 0 8px;border-radius:3px;overflow:hidden}
    .bar i {flex:1;background:var(--state)}
    .issue-summary {
      margin:14px 0;padding:11px 12px;background:var(--wash);
      border:1px solid var(--rim);border-radius:11px;
    }
    .issue-summary .row {margin-bottom:4px}
    .issue-summary>small {display:block;margin-top:6px;font-size:.82em}
    .issue-summary button {
      width:100%;justify-content:start;text-align:left;padding:7px 0;gap:7px;
      font-size:clamp(13px,.8vw,15px);line-height:1.4;
      &:hover {color:white;background:var(--wash)}
    }
    .issue-summary button span {flex:1}
    .traffic-trend svg {display:block;width:100%;height:auto;margin:3px 0;overflow:visible}
    .traffic-trend .row:last-child {font-size:.92em}
    .building-list {display:grid;gap:3px}
    .building-list button {
      width:100%;justify-content:start;padding:9px 6px;gap:8px;
      font-size:.96em;text-align:left;border-radius:8px;
      &:hover {background:var(--wash)}
    }
    .building-list svg {color:var(--quiet);width:16px;height:16px}
    .building-list span {margin-left:auto;color:var(--pin);white-space:nowrap;font-size:.94em;font-weight:600}
    @container park-overview (min-width:360px) {
      .building-list {grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      .building-list button {background:var(--wash);gap:4px;padding:10px 7px;font-size:.89em}
      .building-list button:hover {background:#225379}
      .building-list svg {display:none}
    }
    @container park-overview (max-width:285px) {
      .metrics div {padding:10px}
      .metrics b {font-size:1.85em}
      .issue-summary {padding-inline:9px}
      .issue-summary button {gap:5px}
    }
  }
  .park-camera select {padding:7px;width:76px}
  .park-camera select.tracking {width:105px;color:var(--tint)}
  .environment label {display:flex;align-items:center;gap:5px}
  .environment,.park-camera,.layer-menu {position:absolute;padding:6px;display:flex;align-items:center;border-radius:12px}
  .environment,.park-camera {z-index:1}
  .environment {top:20px;right:20px}
  &.has-detail .environment,&.has-detail .layer-menu {right:calc(var(--sheet) + 30px)}
  &.folded:not(.has-detail) .park-camera {left:50%}
  .environment svg {width:17px}
  .environment select {background:none;border:0;padding:0}
  .environment label {border-inline:1px solid var(--rim);padding:0 11px}
  .environment button,.park-camera button {padding:9px 14px;border-radius:8px;white-space:nowrap}
  .layer-menu {top:78px;right:20px;display:grid;width:152px;z-index:2}
  .layer-menu label {padding:9px;display:flex;justify-content:space-between;cursor:pointer}
  .park-camera {
    bottom:36px;left:calc((100% + var(--panel) + 20px)/2);transform:translateX(-50%);
    width:max-content;max-width:calc(100% - var(--panel) - 50px);justify-content:center;flex-wrap:wrap;
  }
  &.folded:not(.has-detail) .park-camera {max-width:calc(100% - 24px)}
  &.has-detail .map-source {max-width:calc(100% - var(--sheet) - 40px)}
  @media(max-width:1100px) {
    .environment button,.park-camera button {padding-inline:10px}
    .park-camera {font-size:13px}
    .park-camera button {gap:5px}
    .park-camera select {font-size:13px;width:70px}
  }
  .park-camera .on {background:var(--accent);color:white}
  &.has-detail .park-camera {left:calc((100% - var(--sheet) - 20px)/2);max-width:calc(100% - var(--sheet) - 44px)}
  @media (min-width:761px) and (max-width:975px) {
    .park-camera button svg {width:15px;height:15px}
    .park-camera button {padding-inline:7px}
    .park-camera select {width:58px;padding:6px 2px}
  }
  .spatial-panel .device-detail{margin-inline:-2px}
  .spatial-panel .history-dialog{position:fixed;inset:0}
  .building-detail .building-subrow[data-status='预警'],.road-detail .is-clear{color:#59e6bc}
  .hotspot-card{margin:2px 0 13px;padding:11px 13px;background:radial-gradient(ellipse at left,#158eab32,transparent 80%),#0d304622;border:1px solid #5bdcf038;border-radius:10px}
  .hotspot-value{display:flex;align-items:baseline;gap:8px;color:#8be9ff}.hotspot-value svg{width:16px}.hotspot-value b{font:600 clamp(25px,1.7vw,33px) Arial;color:#f0fcff}.hotspot-card>small{display:block;margin-top:7px;font-size:clamp(13px,.83vw,16px)}
  .bridge-action{width:100%;justify-content:space-between;margin-top:14px;padding:10px 11px;border:1px solid #62d9f445;border-radius:9px;background:linear-gradient(90deg,#117d9c35,#153a5922);color:#b9f3ff;font-size:clamp(13px,.83vw,16px)}
  .bridge-action:hover{border-color:#83ebff;box-shadow:0 0 18px #46d6ff1b}
  .bridge-action svg{width:16px;height:16px;flex:none}
  .building-detail .exterior-action{margin:9px 0;color:#c6f7ff;background:#124369;border-color:#6cd5ff70}
  .exterior-action svg:last-child{margin-left:auto}
  .road-detail,.poi-detail{color:#a6c6dc;font-size:clamp(14px,.9vw,17px);line-height:1.65}
  .road-meter{display:flex;align-items:center;gap:9px;padding:14px;border:1px solid #57cfe734;border-radius:11px;background:radial-gradient(ellipse at left,#1188a52b,transparent 75%),#0a294122;color:#80eaff}
  .road-meter svg{width:22px}.road-meter b{font:600 1.9em Arial;color:#f4fcff}.road-meter span{font-size:.92em}
  .road-track{display:flex;align-items:center;gap:9px;margin:19px 1px;color:#e0f7ff;font-size:.97em}.road-track i{width:8px;height:8px;border:2px solid #59e7c0;border-radius:50%;box-shadow:0 0 9px #59e7c0}
  .road-track i:last-child{border-color:#70dfff;box-shadow:0 0 9px #70dfff}.road-facts{display:flex;flex-wrap:wrap;gap:8px}.road-facts>div{flex:1 0 84px}.road-facts>div{padding:10px;border:1px solid var(--rim);border-radius:8px;background:var(--wash)}.road-facts small,.road-facts b{display:block}.road-facts b{margin-top:4px;font-size:.95em}.road-facts .is-clear{display:flex;align-items:center;gap:4px;color:#59e6bc}.road-facts svg{width:14px}
  .poi-illustration{display:flex;align-items:center;gap:10px;margin:1px 0 14px;padding:19px;border:1px solid #5dd8e632;border-radius:12px;background:radial-gradient(ellipse at 20% 20%,#2aadc841,transparent 66%),linear-gradient(140deg,#133858,#0b1e36);color:#dffaff}.poi-illustration svg{width:30px;height:30px;color:#71e7ed}.poi-illustration span{font-size:14px;font-weight:600}.poi-detail>.row{padding:8px 2px;border-bottom:1px solid var(--rim)}.poi-detail code{font-size:.9em;color:#76dff4;overflow-wrap:anywhere}.poi-detail p{padding:8px 1px;font-size:1em;line-height:1.8}
  @media(max-width:760px){
    .map-tools {top:10px;left:57px;right:auto!important;width:max-content;padding:3px}
    .map-tools button {width:32px;height:32px}
    .map-tools button:last-child {display:none}
    .park-camera{left:50%;bottom:33px;max-width:95%;width:min(95%,500px);font-size:12px}
    &.has-detail .park-camera {bottom:calc(42% + 22px);left:50%;max-width:95%}
    .park-camera button svg{width:14px}
    .park-camera button:nth-child(4) svg,.park-camera button:nth-child(5) svg{display:none}
    .park-camera button:last-child{padding:7px 4px}
    .park-camera select{font-size:12px;padding:5px;width:62px}
    .park-camera select.tracking{width:86px}
    .environment {top:10px;right:9px;font-size:12px}
    &.has-detail .environment,&.has-detail .layer-menu {right:9px}
    .environment button,.park-camera button {padding:7px 9px}
    .pin {font-size:10px;padding:4px;gap:3px}
  }
  @media(max-width:378px){
    .environment button {padding-inline:5px}
    .environment label {padding-inline:6px}
    .environment label svg,.environment button:last-child svg {display:none}
    .park-camera button {padding-inline:6px}
    .park-camera button svg {display:none}
    .park-camera button:last-child svg {display:block}
  }
}
</style>
