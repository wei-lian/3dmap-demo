<script setup>
import { computed, defineAsyncComponent, inject, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowUpRight, ChevronRight, ChevronsLeft, Compass, Expand, Focus, GraduationCap, Info,
  Layers, List, MapPin, Minus, Plus, Ruler, ScanEye, Search, X, Footprints, Sun, Moon, CloudSun,
  Rotate3D, Hand, GalleryVerticalEnd, Orbit, Pause, Play, Maximize, Volume2 } from 'lucide-vue-next'
import { primeNarration } from './tour/sound.js'
import { places, districts, panoramas, campus, project, modelFor } from './places.js'
import { viewer, release } from './viewer.js'
import { createTerrain } from './terrain.js'
import { mapLabels } from './labels.js'
import { localSites, planSize } from './local-sites.js'
import { oldWalk } from './models/old-walk.js'
import { gardenWalk } from './models/garden-walk.js'
import { townWalk } from './models/town-walk.js'
import { selectedLook,personFor } from '../campus/people/roster.js'
import { portrait } from '../campus/people/sources.js'
import { siteWalk } from './walk.js'
import WalkHud from './walk-hud.vue'
import { measureSite } from './measure.js'
import './atlas.scss'

const route=useRoute(),router=useRouter()
const host=ref(),markers=ref(),needle=ref(),ruler=ref()
const CharacterStudio=defineAsyncComponent(()=>import('../campus/people/character-studio.vue'))
const look=ref(selectedLook()),choosing=ref(false),walk=shallowRef(),state=shallowRef(),hud=ref()
const motion=inject('motion'),day=ref(true),weather=ref('晴天'),panning=ref(false),tour=ref(''),visiting=ref('')
const stops=shallowRef([]),modeStops={...oldWalk,...townWalk,...gardenWalk}
const site=computed(()=>places.find(p=>p.id===route.query.place)||(route.query.street?{
  id:'street',name:route.query.street,yaw:0,area:'绍兴市',pano:[],description:'沿着市域路网，近看沿街建筑、路口和滨水空间。',
  precision:'选取约 640 米见方的代表路段。路网、水系和植被参考公开地图，田块、补充民居、车辆及街景设施为示意。'
}:null))
const views=shallowRef([]),streets=shallowRef([]),view=ref(-1),section=ref('景区'),query=ref('')
const locations=shallowRef([]),selectedPoi=shallowRef()
const area=ref(''),road=shallowRef(),status=ref('正在加载绍兴地形…'),error=ref('')
const compactViewport=()=>innerWidth<=820||innerHeight<=535
const panel=ref(''),compact=ref(compactViewport()),collapsed=ref(compact.value)
const scale=ref(''),layers=ref({roads:true,areas:true,sites:true,borders:true,blocks:true})
const measuring=ref(false),measured=ref(null),overlay=ref()
let meter,timer,blockData,thirdOnArrival=false
let pressed
function down(e){
  stop()
  panel.value=''
  hideMobile()
  hud.value?.close()
  pressed=!site.value&&e.button===0&&e.isPrimary?[e.clientX,e.clientY]:null
}
function pick(e){
  if(!pressed||site.value||!e.isPrimary||Math.hypot(e.clientX-pressed[0],e.clientY-pressed[1])>4)return
  pressed=null
  const rect=host.value.getBoundingClientRect()
  const point={x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height}
  const hit=nearby?.pick(point,stage.camera)
  if(hit)choose(hit)
}
function toggleMeasure(active){
  panel.value=''
  measuring.value=active
  meter?.reset(active)
}
const layerLabels={roads:'道路与铁路',blocks:'街区建筑',areas:'区县名称',borders:'行政边界',sites:'景区与校园'}
const selectedPlaces=computed(()=>places.filter(p=>!area.value||p.area===area.value))
const phrase=computed(()=>query.value.trim())
const matches=computed(()=>[...places,campus,...districts,...locations.value,...streets.value]
  .filter(item=>item.name.includes(phrase.value))
  .sort((a,b)=>Number(b.name===phrase.value)-Number(a.name===phrase.value)).slice(0,36))
const campusRoute=computed(()=>({name:'campus',query:{year:route.query.year}}))
let stage,terrain,buildings,renderLabels,model,nearby,disposed=false,token=0,observer,loadingBlocks,remember,locate
const inset=()=>!compact.value&&!collapsed.value?325:0
const foot=()=>compact.value?116:104
const datasets=()=>blockData??=Promise.all([terrain.load('buildings.json'),terrain.load('blocks.bin'),terrain.loadCover()])

// 市域总览与街道近景共用建筑数据，靠近时再生成细节。
function loadBlocks(){
  if(loadingBlocks)return
  loadingBlocks=Promise.all([import('./district-detail.js'),datasets(),
    terrain.load('woodland.bin').catch(e=>{console.warn('山林远景加载失败',e);return null})])
    .then(([m,[h,b],wood])=>{
      if(!disposed){
        buildings=m.cityScenery(h,terrain,b,stage.invalidate,wood)
        terrain.root.add(buildings.root)
        stage.invalidate()
      }
    }).catch(()=>{error.value='街区建筑加载失败，请刷新重试'})
}
function refresh(camera,controls,mode){
  const distance=controls.getDistance(),target=controls.target
  meter?.draw()
  if(mode==='city'&&terrain){
    terrain.update(target.x,target.z,distance,layers.value,road.value,camera.aspect)
    renderLabels(camera,distance,layers.value,inset(),foot(),road.value,selectedPoi.value)
    nearby.update(target.x,target.z,distance)
    if(layers.value.blocks)loadBlocks()
    if(layers.value.blocks){
      if(buildings?.update(target.x,target.z,distance,motion.active.value))stage?.invalidate()
    }
    else buildings?.hide()
  }
  if(!needle.value||!ruler.value)return
  needle.value.style.transform='rotate('+(controls.getAzimuthalAngle()+(mode==='site'?site.value?.yaw||0:0))+'rad)'
  const unit=mode==='city'?1000:1
  const m=distance*unit*2*Math.tan(camera.fov*Math.PI/360)/host.value.clientHeight
  const n=10**Math.floor(Math.log10(m*100)),length=[5,2,1].find(v=>v*n<=m*110)*n
  ruler.value.style.width=length/m+'px'
  scale.value=length>=1000?length/1000+' km':Number(length.toPrecision(2))+' m'
}
// 只跟随窗口重新构图预设机位。手动旋转、缩放或平移后保留用户的观察位置。
function manualView(){
  if(site.value&&!walk.value)view.value=-2
}
function layout(){
  stage?.resize(inset(),foot())
  if(walk.value)walk.value.resize()
  else if(views.value[view.value]&&!tour.value)stage.move(orbitView(view.value),false)
}
function hideMobile(){if(compact.value)collapsed.value=true}
function choose(item){
  stop()
  panel.value=''
  query.value=''
  hideMobile()
  if(item.id==='campus'){router.push(campusRoute.value);return}
  if(item.id){
    router.push({name:'shaoxing',query:{year:route.query.year,place:item.id}})
    return
  }
  if(!terrain)return
  selectedPoi.value=item.kind?item:null
  if(item.paths){
    area.value=''
    road.value=item
    layers.value.roads=true
    stage.move({target:[item.x,terrain.height(item.x,item.z),item.z],distance:Math.max(1.25,Math.min(18,item.size*(compact.value ? .0038 : .0018))),dir:[0,1,.7]})
  }else{
    road.value=null
    area.value=item.area||item.name
    const [x,z]=project(item)
    stage.move({target:[x,terrain.height(x,z),z],distance:item.kind?1.65:21,dir:[0,1,.68]})
  }
}
function reset(){
  stop()
  toggleMeasure(false)
  view.value=-1
  if(!site.value){area.value='';road.value=null;selectedPoi.value=null;query.value=''}
  stage?.home()
}
function goBack(){router.push({name:'shaoxing',query:{year:route.query.year}})}
function surrounding(){
  locate=site.value
  road.value=null
  selectedPoi.value=null
  area.value=locate.center?'':locate.area
  hideMobile()
  goBack()
}
function toDetail(i){
  stop()
  toggleMeasure(false)
  view.value=i
  hideMobile()
  if(i<0)stage.home()
  else stage.move(orbitView(i))
}
function orbitView(i){
  const v=views.value[i]
  const aspect=(host.value.clientWidth-inset())/Math.max(1,host.value.clientHeight)
  const factor=site.value?.id==='street'?Math.min(1.68,.85/aspect):Math.min(2.15,1.02/stage.camera.aspect)
  return {...v,distance:v.distance*Math.max(1,factor)}
}
function togglePanel(value){panel.value=panel.value===value?'':value}
function toggleList(){collapsed.value=!collapsed.value;panel.value=''}
function searchFirst(){if(phrase.value&&matches.value.length)choose(matches.value[0])}
function key(e){
  if(e.key==='Escape'&&!choosing.value){
    if(walk.value){if(!hud.value?.close())leaveWalk();return}
    if(tour.value){stop();return}
    if(panel.value)panel.value=''
    else if(measuring.value)toggleMeasure(false)
    else if(query.value)query.value=''
    else if(!collapsed.value&&compact.value)collapsed.value=true
    else if(site.value)goBack()
    else reset()
  }
}
function resize(){
  const mobile=compactViewport()
  if(mobile!==compact.value){compact.value=mobile;collapsed.value=mobile}
  layout()
}
function retry(){window.location.reload()}

// 选中街道时直接进入该路段。市域全景按当前区县或相机中心选最近的一条市街。
function launch(third=false){
  if(status.value)return
  stop()
  if(site.value){enterWalk(third);return}
  const {x,z}=stage.controls.target
  const center=area.value?project(districts.find(d=>d.name===area.value)||districts[0]):[x,z]
  const dist=s=>Math.hypot(s.x-center[0],s.z-center[1])
  const chosen=road.value||(!area.value&&stage.controls.getDistance()>80?streets.value.find(s=>s.name==='鲁迅中路'):null)||
    streets.value.filter(s=>s.rank<7&&s.size>160&&!/高速|铁路/.test(s.name)).sort((a,b)=>dist(a)-dist(b))[0]
  if(chosen){
    thirdOnArrival=third
    router.push({name:'shaoxing',query:{year:route.query.year,street:chosen.name}})
  }
}
function dress(next){
  look.value=next
  choosing.value=false
  if(walk.value)walk.value.dress(next)
  else launch(true)
}
function enterWalk(third=false){
  if(!model||walk.value)return
  toggleMeasure(false)
  stage.walk(true)
  try {
    walk.value=siteWalk(stage,model,site.value,stops.value,s=>{state.value=s},look.value)
    if(third)walk.value.switchView()
  } catch(e){
    stage.walk(false)
    throw e
  }
}
function leaveWalk(){
  if(!walk.value)return
  walk.value.dispose()
  walk.value=null
  stage.walk(false)
  if(views.value[view.value])stage.move(orbitView(view.value),false)
}
function stop(){
  clearInterval(timer)
  if(tour.value)stage?.spin(false)
  tour.value=visiting.value=''
}
function cameraMode(next){
  const active=tour.value===next
  stop()
  if(active)return
  toggleMeasure(false)
  motion.enabled.value=true
  tour.value=next
  if(next==='orbit'){manualView();stage.spin(true);return}
  const list=site.value?views.value:selectedPlaces.value
  let i=0
  function visit(){
    if(!motion.active.value||choosing.value)return
    if(i>=list.length){stop();return}
    const entry=list[i++]
    visiting.value=entry.name
    if(site.value){view.value=i-1;stage.move(orbitView(i-1))}
    else{
      const [x,z]=project(entry)
      stage.move({target:[x,terrain.height(x,z),z],distance:(entry.id==='luxun'?.64:.32)*(compact.value?1.8:1),dir:[.35,.92,1]})
    }
  }
  visit()
  timer=setInterval(visit,5200)
}
function viewpoint(event){
  stop()
  const option=event.target.value
  event.target.value=''
  if(option==='walk')return launch()
  const dirs={top:[0,1,.006],east:[1,.44,0],south:[0,.44,1],west:[-1,.44,0],north:[0,.44,-1]}
  if(option in dirs){
    manualView()
    const {controls}=stage
    stage.move({target:controls.target.toArray(),dir:dirs[option],distance:controls.getDistance()})
  }else if(site.value)toDetail(Number(option))
  else choose(places.find(p=>p.id===option))
}
function light(){
  stage?.environment({day:day.value,weather:weather.value,playing:motion.active.value})
  walk.value?.resize()
}
watch([day,weather,motion.active],light)
watch(choosing,v=>walk.value?.pause(v))

// Stale async work is released even when navigation changes during compilation.
async function navigate(){
  if(!stage)return
  stop()
  leaveWalk()
  const id=++token
  toggleMeasure(false)
  const place=site.value
  panel.value='';error.value='';view.value=-1;views.value=[]
  if(place&&!model&&terrain&&!remember){
    const {camera,controls}=stage
    remember={target:controls.target.toArray(),distance:controls.getDistance(),dir:camera.position.clone().sub(controls.target).toArray()}
  }
  if(model){release(model);model=null}
  status.value=place?'正在构建'+place.name+'…':'正在加载绍兴地形…'
  try{
    layout()
    if(place){
      buildings?.hide()
      nearby.clear()
      const [[homes,blocks],{surroundings}]=await Promise.all([datasets(),import('./surroundings.js')])
      if(disposed||token!==id)return
      const street=streets.value.find(s=>s.name===place.name)
      if(place.id==='street'&&!street){goBack();return}
      const detail=place.id==='street'?(await import('./street.js')).buildStreet(street,terrain.data,homes,blocks):await modelFor(place.id)
      if(disposed||token!==id){release(detail.root);return}
      model=detail.root
      views.value=detail.views
      stops.value=detail.stops||modeStops[place.id]
      if(detail.center)place.center=detail.center
      stage.show(model,place.id,surroundings(place,model,planSize(place.id),terrain.data,homes,blocks),stops.value)
      view.value=0
      stage.move(orbitView(0),false)
      enterWalk(thirdOnArrival)
      thirdOnArrival=false
    }else{
      stage.show(terrain.root)
      if(locate){
        const [x,z]=locate.center||project(locate)
        stage.move({target:[x,terrain.height(x,z),z],distance:(locate.id==='luxun' ? .72 : .45)*(compact.value?1.8:1),dir:[.25,1,.83]},false)
        locate=null
      }else if(remember)stage.move(remember,false)
      remember=null
    }
  }catch(e){
    console.error(e)
    if(id===token)error.value='地图未能加载，请重试'
  }finally{if(token===id)status.value=''}
}
watch(site,()=>{if(terrain)navigate()})
watch(layers,()=>stage?.invalidate(),{deep:true})
watch(collapsed,()=>layout())
onMounted(async()=>{
  try{
    stage=viewer(host.value,refresh)
    stage.controls.addEventListener('start',manualView)
    light()
    meter=measureSite(stage.renderer.domElement,stage.camera,()=>model,overlay.value,value=>{measured.value=value})
    observer=new ResizeObserver(resize)
    observer.observe(host.value)
    window.addEventListener('keydown',key)
    const map=await createTerrain()
    if(disposed){map.dispose();release(map.root);return}
    terrain=map
    locations.value=map.locations
    nearby=localSites(map,stage.invalidate)
    streets.value=terrain.names
    renderLabels=mapLabels(markers.value,terrain,choose)
    navigate()
  }catch(e){
    console.error(e)
    status.value=''
    error.value=stage?'地图数据加载失败，请刷新重试':'三维视图需要 WebGL 2，请开启浏览器图形加速'
  }
})
onBeforeUnmount(()=>{
  disposed=true;token++
  stop();walk.value?.dispose()
  observer?.disconnect();window.removeEventListener('keydown',key)
  stage?.controls.removeEventListener('start',manualView)
  meter?.destroy();nearby?.clear();buildings?.dispose();terrain?.dispose()
  release(terrain?.root);release(model);stage?.destroy()
})
</script>

<template>
  <main class="sx" :class="{collapsed,detail:site,night:!day,rainy:weather==='雨天',mist:weather==='雾天'}">
    <div ref="host" class="sx-canvas" :class="{measuring}" aria-label="绍兴三维地图" @wheel="stop" @pointerdown="down" @pointerup="pick"></div>
    <WalkHud v-if="walk&&site" ref="hud" :place="site" :stops="stops" :state="state" :walk="walk" :day="day" :model="model" :look="look"
      @choose="choosing=true" @sun="day=!day" @leave="leaveWalk" @city="goBack"/>
    <CharacterStudio v-if="choosing" apply-label="选好去漫游" @apply="dress" @close="choosing=false"/>
    <div v-show="!walk" class="sx-controls">
    <svg ref="overlay" v-show="measuring" class="sx-measure" aria-hidden="true"><line/><circle r="5"/><circle r="5"/></svg>
    <div v-if="measuring" class="sx-result plate" role="status">
      {{measured===null?'点选模型上的起点':measured===''?'点选终点':'模型直线距离 '+measured+' 米'}}
      <button v-if="measured!==null" @click="toggleMeasure(true)">重测</button>
      <button aria-label="退出测距" @click="toggleMeasure(false)"><X :size="16"/></button>
    </div>
    <div ref="markers" class="sx-markers" v-show="!site&&!status"></div>
    <button v-if="collapsed" class="sx-open plate" @click="toggleList"><List :size="19"/><span>{{site?.name||'绍兴三维地图'}}</span><ChevronRight :size="16"/></button>
    <aside v-show="!collapsed" class="sx-side plate" aria-label="地图导览">
      <header>
        <div class="sx-logo" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <circle cx="33" cy="12" r="4.5" fill="#e9a378" stroke="none"/>
            <path d="M4 27q20-23 40 0M4 31h11a9 9 0 0 1 18 0h11M10 21v-4m7 0v-4m7 3v-5m6 6v-2m8 6v-4M6 36h16m3 0h14m-24 4h18"/>
          </svg>
        </div>
        <div><h1>绍兴三维地图</h1><small>SHAOXING · ZHEJIANG</small></div>
        <button class="sx-hide" aria-label="收起导览" @click="toggleList"><ChevronsLeft :size="18"/></button>
      </header>
      <nav class="sx-city-switch" aria-label="城市地图切换">
        <router-link class="is-active" :to="{name:'shaoxing',query:{year:route.query.year}}">绍兴</router-link>
        <router-link :to="{name:'nanchang',query:{year:route.query.year}}">南昌</router-link>
        <router-link class="sx-show" title="进入城市巡游并播放普通话讲解" :to="{name:'shaoxing-show',query:{year:route.query.year}}" @click="primeNarration">
          <Volume2 :size="14"/>城市巡游
        </router-link>
      </nav>
      <template v-if="!site">
        <div class="sx-search">
          <Search :size="18"/><input v-model="query" aria-label="搜索景区、区县或街道" placeholder="搜索景区、街道、车站或区县" @keydown.enter="searchFirst"/>
          <button v-if="query" aria-label="清空搜索" @click="query=''"><X :size="16"/></button>
        </div>
        <div class="sx-tabs" v-if="!phrase">
          <button v-for="t in ['景区','实景全景']" :key="t" :aria-pressed="section===t" @click="section=t">
            {{t==='景区'?(area||'全部')+'景区':t}}<small>{{t==='景区'?selectedPlaces.length:panoramas.length}}</small>
          </button>
        </div>
        <div v-if="phrase" class="sx-scroll sx-results">
          <button v-for="item in matches" :key="item.name+(item.id||item.kind||'')" @click="choose(item)">
            <MapPin :size="17"/><b>{{item.name}}</b><small>{{item.paths?'街道':item.kind||item.area||'区县'}}</small>
          </button>
          <p v-if="!matches.length">未找到这个地点，请试试简称。</p>
        </div>
        <div v-else-if="section==='景区'" class="sx-scroll sx-index">
          <button v-for="p in selectedPlaces" :key="p.id" @click="choose(p)">
            <img :src="'/shaoxing/cards/'+p.id+'.webp'" alt="" loading="lazy"/>
            <span><b>{{p.name}}</b><small><MapPin :size="12"/>{{p.area}}</small></span>
            <ChevronRight :size="17"/>
          </button>
        </div>
        <div v-else class="sx-scroll sx-results">
          <a v-for="p in panoramas" :key="p.id" :href="p.href" target="_blank" rel="noopener"><ScanEye :size="18"/><b>{{p.name}}</b><ArrowUpRight :size="15"/></a>
          <small>720 云 · 闪念无极《浙江绍兴掠影720VR全景》</small>
        </div>
        <router-link class="sx-school" :to="campusRoute"><GraduationCap :size="20"/>绍兴大学 · 智慧园区<ArrowUpRight :size="16"/></router-link>
      </template>
      <div v-else class="sx-scroll sx-guide">
        <button class="sx-back" @click="goBack"><ArrowLeft :size="16"/>返回绍兴地图</button>
        <div class="sx-head"><small>{{site.area}}</small><h2>{{site.name}}</h2></div>
        <p>{{site.description}}</p>
        <button class="sx-back" @click="surrounding"><MapPin :size="16"/>在市域地图查看周边</button>
        <h3>观景位置</h3>
        <button class="sx-spot" :aria-pressed="view===-1" @click="toDetail(-1)"><Expand :size="16"/>{{site.id==='street'?'街区总览':'景区总览'}}</button>
        <button v-for="(s,i) in views" :key="s.name" class="sx-spot" :aria-pressed="view===i" @click="toDetail(i)"><span>{{String(i+1).padStart(2,'0')}}</span>{{s.name}}<Focus :size="15"/></button>
        <a v-for="p in site.pano" :key="p.id" :href="p.href" target="_blank" rel="noopener" class="sx-pano"><ScanEye :size="19"/>{{p.name}} · 360° 实景<ArrowUpRight :size="16"/></a>
        <p class="sx-accuracy">米制局部模型 · {{site.precision}}</p>
      </div>
    </aside>

    <div class="sx-top">
      <div class="sx-weather plate">
        <button @click="day=!day"><Sun v-if="day"/><Moon v-else/>{{day?'白天':'夜晚'}}</button>
        <label><CloudSun/><select v-model="weather" aria-label="天气"><option>晴天</option><option>雨天</option><option>雾天</option></select></label>
        <button v-if="!site" :aria-expanded="panel==='layers'" @click="togglePanel('layers')"><Layers/>图层</button>
      </div>
      <button v-if="site" class="plate" @click="goBack"><ArrowLeft :size="16"/>全市地图</button>
      <button v-if="site" class="plate" aria-label="模型测距" title="测量两点之间的模型直线距离" :aria-pressed="measuring" @click="toggleMeasure(!measuring)"><Ruler :size="17"/><span v-if="!compact">测距</span></button>
      <button class="plate" aria-label="地图说明" @click="togglePanel('info')"><Info :size="17"/></button>
    </div>
    <div class="sx-launch plate">
      <button aria-label="选择漫游角色" @click="stop();choosing=true"><img :src="portrait(look.id)" alt=""/>{{personFor(look.id).name}}</button>
      <button :disabled="!!status" @click="launch()"><Footprints :size="17"/>{{site&&site.id!=='street'?'景区漫游':road||site?'街道漫游':'城市漫游'}}</button>
    </div>
    <aside v-if="panel" class="sx-pop plate">
      <button class="close" aria-label="关闭" @click="panel=''"><X :size="17"/></button>
      <template v-if="panel==='layers'">
        <h3>地图图层</h3>
        <label v-for="(label,k) in layerLabels" :key="k"><input type="checkbox" v-model="layers[k]"/>{{label}}</label>
        <small>放大后显示街区和路名</small>
      </template>
      <template v-else>
        <h3>地图说明</h3>
        <p>拖动旋转，右键拖动平移，滚轮缩放。点景区进入漫游。搜索街道后点“街道漫游”查看代表路段。</p>
        <p>市域地势做了纵向夸张。普通街区混合公开轮廓和示意建筑，楼高有推定。景区按米制单独建模，未逐栋实测。仅供游览参考。</p>
        <p>地形来自 AWS Terrain Tiles，区划来自阿里云 DataV。道路、水系和部分建筑来自 OpenFreeMap 与 OpenStreetMap 贡献者。</p>
        <a href="https://chl.cn/ditu/?sw=496" target="_blank" rel="noopener">绍兴平面图 ↗</a>
        <a href="https://street.456ss.com/jiejing/c-90.html" target="_blank" rel="noopener">街景地图 ↗</a>
        <a :href="panoramas[0].href" target="_blank" rel="noopener">鸟瞰绍兴 ↗</a>
      </template>
    </aside>
    <div class="sx-tools">
      <button class="plate north" @click="manualView();stage.north()" title="恢复正北" aria-label="恢复正北"><span ref="needle"><b>北</b><i></i></span></button>
      <div class="plate">
        <button @click="manualView();stage.zoom(.67)" title="放大" aria-label="放大"><Plus/></button>
        <button @click="manualView();stage.zoom(1.5)" title="缩小" aria-label="缩小"><Minus/></button>
        <button @click="reset" title="重置视角" aria-label="重置视角"><Maximize :size="18"/></button>
      </div>
    </div>
    <div v-if="visiting" class="sx-selected plate"><GalleryVerticalEnd :size="17"/>{{visiting}}</div>
    <div v-else-if="road&&!site" class="sx-selected plate"><MapPin :size="16"/><span>{{road.name}}</span><button aria-label="取消道路高亮" @click="road=null;stage.invalidate()"><X :size="16"/></button></div>
    <div v-else-if="selectedPoi&&!site" class="sx-selected plate"><MapPin :size="16"/><span>{{selectedPoi.name}}</span><button aria-label="取消地点标注" @click="selectedPoi=null;stage.invalidate()"><X :size="16"/></button></div>
    <nav v-if="!site" class="sx-areas plate" aria-label="区县定位">
      <button :aria-pressed="!area&&!road" @click="reset"><Compass :size="16"/>全市</button>
      <button v-for="d in districts" :key="d.name" :aria-pressed="area===d.name" @click="choose(d)">{{d.name.slice(0,2)}}</button>
    </nav>
    <nav class="sx-camera plate" aria-label="相机操作">
      <button @click="panning=!panning;stage.pan(panning)" :aria-pressed="panning" title="切换拖动方式"><Hand v-if="panning"/><Rotate3D v-else/>{{panning?'平移':'旋转'}}</button>
      <select aria-label="切换视角" @change="viewpoint">
        <option disabled value="" selected>视角</option>
        <option value="top">垂直俯瞰</option><option value="east">东侧</option><option value="south">南侧</option><option value="west">西侧</option><option value="north">北侧</option>
        <option value="walk">第一人称</option>
        <template v-if="site"><option v-for="(s,i) in views" :key="i" :value="i">{{s.name}}</option></template>
        <template v-else><option v-for="s in selectedPlaces" :key="s.id" :value="s.id">{{s.name}}</option></template>
      </select>
      <button :aria-pressed="tour==='fly'" @click="cameraMode('fly')"><GalleryVerticalEnd/>{{tour==='fly'?'停止巡览':site?'景点巡览':'景区巡览'}}</button>
      <button :aria-pressed="tour==='orbit'" @click="cameraMode('orbit')"><Orbit/>环绕</button>
      <button @click="reset"><Focus/>全景</button>
      <button @click="motion.enabled.value=!motion.enabled.value" :aria-label="motion.enabled.value?'暂停动效':'开启动效'" :title="motion.enabled.value?'暂停动效':'开启动效'">
        <Pause v-if="motion.enabled.value"/><Play v-else/>
      </button>
    </nav>
    <nav v-if="site" class="sx-areas plate sx-local" aria-label="观景位置快捷切换">
      <button :aria-pressed="view===-1" @click="toDetail(-1)">总览</button>
      <button v-for="(s,i) in views" :key="s.name" :aria-pressed="view===i" @click="toDetail(i)">{{s.name}}</button>
    </nav>
    <div class="sx-scale"><span>{{scale}}</span><i ref="ruler"></i></div>
    <footer v-if="!site"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap 贡献者</a> · <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a></footer>
    </div>
    <div v-if="status||error" class="sx-status plate" role="status">{{error||status}}<button v-if="error" @click="retry">重试</button></div>
  </main>
</template>
