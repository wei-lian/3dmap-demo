<script setup>
import { ref,computed,reactive,onMounted,onBeforeUnmount,watch,inject } from 'vue'
import { Layers,Sun,Moon,Orbit,Plane,Focus,ArrowLeft,ChevronRight,CloudSun,Activity,Users,PlugZap,Cpu,Pause,Play,Building2,X,TriangleAlert,Unplug } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import { useRoute,useRouter } from 'vue-router'
import { getCampus,summarize,reading,hourly } from './campus-data.js'
import { Hand,Rotate3D,MapPin,Route as RouteIcon,CarFront,Store,Package,ShieldCheck,ArrowUpRight } from 'lucide-vue-next'
import SpatialPanel from './spatial-panel.vue'
import BuildingDetail from './building-detail.vue'
import DeviceDetail from './device-detail.vue'
import { createExplorer,useCampusClock } from './spatial.js'
const route=useRoute(),router=useRouter()
const campus=getCampus(route.query.campus)
const {buildings}=campus
const floor=ref(0),panning=ref(false),angle=ref('')
import { statuses } from './models.js'
import { createScene } from './scene.js'

const shell=ref(),host=ref(),selected=ref(null),device=ref(null),popup=ref(''),error=ref('')
const deviceAction=ref('overview')
const motion=inject('motion'), day=ref(false),weather=ref('晴天'),camera=ref('free'),mode=ref('status')
const layers=reactive({buildings:true,roads:true,devices:true,pipes:true})
const layerNames={buildings:'建筑',roads:'道路',devices:'设备',pipes:'管线'}
const tick=useCampusClock()
let scene,timer,cycle
const explorer=createExplorer(campus,{focus:object=>{
  if(object.type==='floor'||object.type==='device'){
    const b=buildings.find(b=>b.id===object.building.id)
    if(b){selected.value=b;floor.value=object.level.floor}
    device.value=object.type==='device'?object.device:null
    scene?.focus(b);scene?.floor(b,object.level.floor)
    if(object.type==='device')scene?.device(b,object.device)
  }else if(object.type==='building'){
    selected.value=object.building;floor.value=0;device.value=null;scene?.focus(object.building)
  }else if(object.type==='hotspot'){
    selected.value=null;floor.value=0;device.value=null;scene?.hotspot(object.building)
  }else if(object.type==='road'){
    selected.value=null;floor.value=0;device.value=null;scene?.road(object.index)
  }else if(object.type==='facility'||object.type==='poi'){
    selected.value=null;floor.value=0;device.value=null
    scene?.focusPoint(object.position)
  }else if(object.type==='junction'){
    selected.value=null;floor.value=0;device.value=null;scene?.focusPoint(object.position)
  }
}})
const object=computed(()=>explorer.selected.value)
const objectParent=computed(()=>object.value&&explorer.getObjectInfo(object.value.parent))
const showDetail=computed(()=>Boolean(object.value))
const facilityIcons={shuttle:CarFront,shop:Store,parcel:Package}
const relatedMode=computed(()=>object.value?.type==='hotspot')
const routeName=computed(()=>object.value?.type==='road'?object.value.segment:'')
const all= computed(()=>selected.value?[selected.value]:buildings)
const stats=computed(()=>summarize(all.value.flatMap(b=>b.levels),tick.value))
const issues=computed(()=>stats.value.devices.filter(d=>d.state!=='在线')
  .map(d=>({...d,block:buildings.find(b=>b.id===d.building)})))
const metrics={status:'设备',people:'人流',kwh:'能耗'}
const levelStats=f=>summarize([f],tick.value)
const activeFloor=computed(()=>selected.value?.levels[floor.value-1])
const floorDeviceGroups=computed(()=>{
  if(!activeFloor.value)return []
  const groups=new Map()
  for(const d of activeFloor.value.devices)groups.set(d.name,(groups.get(d.name)||0)+1)
  return [...groups.entries()].map(([name,count])=>({name,count,icon:name==='智能电表'?'⌁':name==='新风机组'?'◒':name==='网络机柜'?'▦':'◌'}))
})
const floorOnlineRate=computed(()=>activeFloor.value?levelStats(activeFloor.value).rate:'0.0')
const deviceTrend=computed(()=>{
  if(!device.value)return []
  const base=device.value.state==='预警'?device.value.alarm:device.value.base
  return Array.from({length:12},(_,i)=>Math.max(0,base+Math.sin(i*.75+tick.value*.3+device.value.floor)*1.6+(i%4===0?.6:0)))
})
const deviceTrendPath=computed(()=>{
  const values=deviceTrend.value
  if(!values.length)return ''
  const min=Math.min(...values)-1,max=Math.max(...values)+1
  return values.map((v,i)=>`${i*20},${38-(v-min)/(max-min||1)*30}`).join(' ')
})
const value=(b,key)=>summarize(b.levels,tick.value)[key]
// 人流曲线显示当日各小时模拟值，图表与汇总随选中楼宇一起变化。
const trend=computed(()=>hourly.map((ratio,i)=>({x:i*10,y:50-44*ratio,count:Math.round(ratio*stats.value.people)})))
function pickFloor(n){
  if(!selected.value)return
  stop();deviceAction.value='overview';explorer.selectObject(explorer.idOf(selected.value.id)+':'+n)
  shell.value.folded=true
}
function view(e){
  stop();scene?.viewpoint(e.target.value);angle.value=''
  e.target.value=''
}
function toggleDrag(){
  panning.value=!panning.value
  scene?.pan(panning.value)
}
function color(b){
  const v=value(b,mode.value)
  if(mode.value==='status')return statuses[v]||'#5bcaff'
  const [low,high]=mode.value==='people'?[145,340]:[340,600]
  return v<low?'#55e6c3':v<high?'#ffbd55':'#ff647d'
}
const state=reactive({layers,day,weather,camera,mode,color,floor,activeDevice:computed(()=>device.value?.id),
  selected:computed(()=>selected.value?.id),highlight:computed(()=>explorer.highlighted.value?.type==='building'?explorer.highlighted.value.site.id:null),
  road:computed(()=>object.value?.type==='road'?object.value.index:-1),hotspot:computed(()=>object.value?.type==='hotspot'?object.value.site.id:null),
  detail:showDetail,motion:motion.active,folded:computed(()=>shell.value?.folded)})
function stop(){clearInterval(cycle);camera.value='free'}
function reset(){
  stop();explorer.clearSelection();selected.value=null;floor.value=0;device.value=null;deviceAction.value='overview';popup.value='';scene?.home()
}
// 点击建筑会自动恢复建筑及设备图层，同时取消上一段巡航。
function choose(b,automatic=false){
  if(!automatic)stop()
  layers.buildings=true;layers.devices=true;floor.value=0;device.value=null;deviceAction.value='overview'
  selected.value=b;popup.value=''
  if(automatic)explorer.clearSelection()
  else explorer.selectObject(explorer.idOf(b.id))
  if(innerWidth>760)shell.value.folded=true
  else if(!automatic)shell.value.folded=true
}
function inspect(d){
  stop();deviceAction.value='overview';layers.devices=true;explorer.selectObject(d.id);shell.value.folded=true
}
function stepFloor(delta){
  if(!selected.value)return
  const next=Math.max(1,Math.min(selected.value.floors,(floor.value||1)+delta))
  pickFloor(next)
}
function locateDevice(){
  if(!selected.value||!device.value)return
  deviceAction.value='location';scene?.device(selected.value,device.value);floor.value=device.value.floor
}
function selectDeviceAction(action){
  deviceAction.value=action
}
// 从全园区异常列表直接定位到设备所在楼宇和楼层。
function openIssue(d){
  const b=d.block
  if(!b)return
  stop();layers.buildings=true;layers.devices=true;floor.value=0
  selected.value=b;deviceAction.value='overview';popup.value='';shell.value.folded=true
  explorer.selectObject(d.id);floor.value=d.floor
}
function chooseHotspot(b){
  stop();mode.value='people';layers.buildings=true;popup.value=''
  explorer.selectObject(explorer.idOf('people:'+b.id));shell.value.folded=true
}
function chooseRoad(index){
  const road=explorer.roads[index]
  if(!road)return
  stop();popup.value='';explorer.selectObject(road.id);shell.value.folded=true
}
function hoverBuilding(id){explorer.highlightObject(id?explorer.idOf(id):null)}
function selectSpatial(id){
  if(!id||!explorer.selectObject(id))return
  stop();popup.value='';layers.buildings=true;layers.devices=true;deviceAction.value='overview'
  if(innerWidth>760)shell.value.folded=true
}
function clearDetail(){if(object.value?.parent)returnToParent();else reset()}
function returnToParent(){
  const parent=object.value?.parent
  if(parent)selectSpatial(parent)
  else reset()
}
function selectFromDetail(id){
  const target=explorer.getObjectInfo(id)
  if(!target)return
  selectSpatial(id)
  if(target.type==='floor')floor.value=target.level.floor
  if(target.type==='device')floor.value=target.device.floor
}
function jumpGuide(){router.push({name:'guide',query:{...route.query,object:object.value?.id}})}
function cameraMode(next){
  if(camera.value===next){stop();return}
  stop();camera.value=next
  if(next==='fly'){
    let i=0
    choose(buildings[0],true)
    cycle=setInterval(()=>{
      if(document.hidden)return
      if(++i>=buildings.length)reset()
      else choose(buildings[i],true)
    },4800)
  }
}
function escape(){if(popup.value)popup.value='';else if(deviceAction.value==='history')deviceAction.value='overview';else if(object.value)returnToParent();else reset()}
watch(()=>shell.value?.folded,()=>scene?.resize())
watch(object,obj=>{if(obj)router.replace({query:{...route.query,object:obj.id}})})
watch(()=>layers.buildings,v=>{
  if(!v && selected.value){
    const open=popup.value
    reset();popup.value=open
  }
})
watch(()=>layers.devices,v=>{if(!v)device.value=null})
onMounted(()=>{
  try {scene=createScene(host.value,state,choose,stop,campus,inspect,pickFloor,{selectRoad:chooseRoad,hover:hoverBuilding})}
  catch(e){error.value='3D 场景无法启动，请开启浏览器 WebGL 2 和硬件加速。';console.error(e)}
  timer=setInterval(()=>{if(!document.hidden)tick.value++},5000)
  if(typeof route.query.object==='string')selectSpatial(route.query.object)
  window.addEventListener('keydown',hotkey)
})
function hotkey(e){if(e.key==='Escape')escape()}
onBeforeUnmount(()=>{stop();clearInterval(timer);scene?.destroy();window.removeEventListener('keydown',hotkey)})
</script>
<template>
  <MapShell :campus="campus" ref="shell" :object-id="object?.id" :detail="showDetail" @reset="reset" @zoom="scene?.zoom($event)">
    <div class="park-world" ref="host" @pointerdown="popup=''">
      <template v-if="!error">
        <template v-if="!selected && layers.buildings && !object">
          <button v-for="b in buildings" :key="b.id" :data-mark="b.id" class="pin" :style="{'--pin':color(b)}" @click="mode==='people'?chooseHotspot(b):choose(b)">
            <i v-if="layers.devices||mode!=='status'"></i>{{b.name}}<b v-if="mode!=='status'">{{value(b,mode)}}</b>
          </button>
          <button v-for="p in campus.sites.filter(p=>!buildings.some(b=>b.id===p.id))" :key="p.id" :data-mark="p.id" class="pin map-poi" @click="selectSpatial(explorer.idOf(p.id))"><MapPin/>{{p.name}}</button>
        </template>
        <template v-else-if="selected && layers.devices && !floor">
          <button v-for="f in selected.levels" :key="f.floor" :data-mark="'floor-'+f.floor" class="pin machine" :style="{'--pin':statuses[levelStats(f).status]||statuses.在线}" @click="pickFloor(f.floor)"><i/>{{f.floor}}F · {{f.devices.length}} 台设备</button>
        </template>
        <template v-else-if="activeFloor && layers.devices">
          <button v-for="d in activeFloor.devices" :key="d.id" :data-mark="d.id" class="pin machine" :class="{picked:device===d}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)">
            <i></i>{{d.name}}
          </button>
        </template>
      </template>
      <p v-else role="alert">{{error}}</p>
      <button v-if="object?.type==='road'" class="pin road-mark" :data-mark="'road-'+object.index" @click.stop="jumpGuide"><RouteIcon/>{{object.segment}}</button>
    </div>
    <SpatialPanel v-if="object" :title="object.type==='device'?object.name:object.type==='floor'?object.room:object.name"
      :category="object.type==='building'?'空间运行档案':object.type==='floor'?'楼层空间 / '+object.name:object.type==='device'?'设备运行档案':object.type==='road'?'园区道路 / 路段信息':object.type==='hotspot'?'人员分布 / 楼宇热区':object.type==='facility'?'园区服务设施':'校园场所 / 地点详情'"
      :back-label="object.parent?'返回 '+objectParent?.name:''" :locate="true"
      @close="clearDetail" @back="returnToParent" @locate="explorer.focusObject(object.id)">
      <BuildingDetail v-if="object.type==='building'||object.type==='floor'||object.type==='hotspot'" :object="object.type==='hotspot'?{...object,type:'building'}:object" :tick="tick" @select="selectFromDetail">
        <div v-if="object.type==='hotspot'" class="hotspot-card">
          <div class="hotspot-value"><Users/><b>{{value(object.building,'people')}}</b><span>人在楼</span></div>
          <small>人员热区由示意人流模型计算，可继续进入楼层查看分布。</small>
        </div>
      </BuildingDetail>
      <template v-else-if="object.type==='device'">
        <DeviceDetail :device="device" :building="selected" :tick="tick" @locate="locateDevice" @select="inspect"/>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 校园地图中查看所属建筑 <ArrowUpRight/></button>
      </template>
      <section v-else-if="object.type==='road'" class="road-detail">
        <div class="road-meter"><RouteIcon/><b>{{object.meters}}</b><span>米 · 估算路段</span></div>
        <div class="road-track"><i/><span>{{object.segment}}</span><i/></div>
        <div class="road-facts"><div><small>道路类别</small><b>园区人行支路</b></div><div><small>步行通行</small><b class="is-clear"><ShieldCheck/>畅通 · 模拟</b></div></div>
        <p>路段沿校内步行路网连接相邻地点，长度按当前示意地图估算。园区没有接入真实路况。</p>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 地图中探索这段校园道路 <ArrowUpRight/></button>
      </section>
      <section v-else class="poi-detail">
        <div class="poi-illustration"><MapPin/><span>{{object.type==='facility'?object.profile.service:'校园地点'}}</span></div>
        <div class="row"><span>开放时间</span><b>{{object.profile?.hours||'全天开放 · 示意'}}</b></div>
        <p>{{object.profile?.tip||object.site.story}}</p>
        <div class="row"><small>地图对象编号</small><code>{{object.id}}</code></div>
        <button class="bridge-action" @click="jumpGuide"><MapPin/>在 2.5D 地图中查看并规划路线 <ArrowUpRight/></button>
      </section>
    </SpatialPanel>
    <template #panel>
      <div class="row">
        <button v-if="selected" @click="reset"><ArrowLeft/><h2>{{selected.name}}</h2></button>
        <h2 v-else>{{campus.name}}运行概览</h2>
        <small class="live"><Activity/>模拟监测</small>
      </div>
      <small class="building-meta">{{selected? selected.type+' · '+selected.floors+' 层 · '+selected.w+' × '+selected.d+' 模型单位':campus.area+' · '+buildings.length+' 栋重点建筑'}}</small>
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
      <div v-if="!selected && issues.length" class="issue-summary">
        <div class="row"><b>异常设备</b><small>{{issues.length}} / {{stats.devices.length}} 台</small></div>
        <button v-for="d in issues" :key="d.id" :class="d.state==='预警'?'is-warning':'is-offline'" @click="openIssue(d)">
          <TriangleAlert v-if="d.state==='预警'"/><Unplug v-else/>
          <span>{{d.state==='预警'?'读数超阈值':'设备通信中断'}} · {{d.block.name}} · {{d.floor}}F {{d.name}}</span>
          <ChevronRight/>
        </button>
        <small>固定模拟状态 · 不代表实时告警</small>
      </div>
      <div v-if="!selected" class="traffic-trend">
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
      <template v-if="!selected">
        <div class="row"><h3>楼宇监测</h3><small>{{buildings.length}} 栋</small></div>
        <div class="segments"><button v-for="(text,key) in metrics" :key="key" :class="{chosen:mode===key}" @click="mode=key">{{text}}</button></div>
        <div class="building-list">
          <button v-for="b in buildings" :key="b.id" :style="{'--pin':color(b)}" @click="choose(b)">
            <Building2/>{{b.name}}<span>{{value(b,mode)}}{{mode==='people'?' 人':mode==='kwh'?' kWh':''}}</span><ChevronRight/>
          </button>
        </div>
      </template>
      <template v-else>
        <div class="row"><h3>{{floor?floor+' 层设备':'楼层分布'}}</h3>
          <div v-if="floor" class="floor-switcher">
            <button title="上一层" :disabled="floor<=1" @click="stepFloor(-1)">‹</button>
            <span>{{floor}} / {{selected.floors}}F</span>
            <button title="下一层" :disabled="floor>=selected.floors" @click="stepFloor(1)">›</button>
          </div>
          <button v-else>点击楼层查看设备</button></div>
        <div v-if="!floor" class="floor-rows">
          <button v-for="f in [...selected.levels].reverse()" :key="f.floor" @click="pickFloor(f.floor)">
            <strong>{{f.floor}}F</strong>
            <span>{{f.devices.length}} 台 · {{levelStats(f).people}} 人 · {{levelStats(f).kwh}} kWh
              <small :class="{fault:levelStats(f).status!=='正常'}">在线率 {{levelStats(f).rate}}% · {{levelStats(f).status}}</small>
            </span><ChevronRight/>
          </button>
        </div>
        <div v-else class="building-list devices">
          <div class="floor-summary">
            <div class="floor-summary-main"><b>{{activeFloor.people}}</b><small>当前人数</small></div>
            <div><b>{{activeFloor.devices.length}}</b><small>设备总数</small></div>
            <div><b>{{levelStats(activeFloor).kwh}}</b><small>今日 kWh</small></div>
            <div><b class="rate">{{floorOnlineRate}}%</b><small>在线率</small></div>
          </div>
          <div class="floor-groups" aria-label="楼层设备类型分布">
            <span v-for="group in floorDeviceGroups" :key="group.name"><i>{{group.icon}}</i>{{group.name}} <b>{{group.count}}</b></span>
          </div>
          <div class="floor-device-head"><small>设备清单</small><small>点击查看详情</small></div>
          <button v-for="d in activeFloor.devices" :key="d.id" :class="{picked:d===device}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)">
            <i class="device-glyph" :class="'glyph-'+d.name" aria-hidden="true"><Cpu/></i><span class="device-name">{{d.name}}<small>{{d.id}}</small></span><em>{{d.metric}}</em><strong>{{d.state}}</strong><ChevronRight/>
          </button>
        </div>
        <div class="readout" v-if="device">
          <div class="readout-head"><div><small>设备详情 · {{device.floor}}F</small><b>{{device.name}}</b></div><button title="关闭设备详情" @click="device=null"><X/></button></div>
          <div class="device-idline"><span>{{device.id}}</span><strong :style="{color:statuses[device.state]}"><i/>{{device.state}}</strong></div>
          <div class="device-kpis"><div><small>{{device.metric}}</small><b>{{reading(device,tick).split(' ')[0]}}</b><em>{{device.unit}}</em></div><div><small>今日累计用电</small><b>{{device.kwh}}</b><em>kWh</em></div></div>
          <div class="device-tabs"><button :class="{on:deviceAction==='overview'}" @click="selectDeviceAction('overview')">运行趋势</button><button :class="{on:deviceAction==='location'}" @click="locateDevice">设备位置</button><button :class="{on:deviceAction==='history'}" @click="selectDeviceAction('history')">历史数据</button></div>
          <template v-if="deviceAction==='overview'">
            <svg class="device-chart" viewBox="0 0 220 48" role="img" aria-label="设备模拟运行趋势"><polyline :points="deviceTrendPath" fill="none" stroke="#54e7c0" stroke-width="2"/><line x1="0" y1="39" x2="220" y2="39" stroke="#52778e" stroke-dasharray="2 5"/><circle v-for="(v,i) in deviceTrend" :key="i" :cx="i*20" :cy="38-(v-Math.min(...deviceTrend))/(Math.max(...deviceTrend)-Math.min(...deviceTrend)||1)*30" r="2" fill="#c5fff0"/></svg>
            <div class="chart-labels"><small>08:00</small><small>12:00</small><small>16:00</small><small>20:00</small></div>
          </template>
          <template v-else-if="deviceAction==='location'"><div class="location-note"><Focus/>已定位至 {{selected.name}} · {{device.floor}}F<br/><small>点击地图中的设备标记可持续查看状态。</small></div></template>
          <template v-else><div class="history-note"><Activity/>历史数据为本地模拟快照<br/><small>支持后续接入真实设备时序数据。</small></div></template>
          <div class="device-footer"><span>所属建筑 {{selected.name}}</span><span>第 {{device.floor}} 层</span></div>
          <small class="device-note">{{device.state==='离线'?'模拟通信中断 · 暂无实时读数':device.state==='预警'?'固定模拟预警 · 读数超过 '+device.limit+' '+device.unit:'模拟数据 · 仅用于交互演示'}}</small>
        </div>
        <div v-if="issues.length && !device" class="exceptions">
          <b>异常设备</b>
          <button v-for="d in issues" :key="d.id" @click="pickFloor(d.floor);inspect(d)">{{d.state==='预警'?'读数超阈值':'通信中断'}} · {{d.floor}}F {{d.name}} <ChevronRight/></button>
          <small>固定模拟状态 · 不代表实时告警</small>
        </div>
        <button class="primary" @click="reset">返回全景</button>
      </template>
    </template>
    <div class="environment glass">
      <button @click="day=!day"><Sun v-if="day"/><Moon v-else/>{{day?'白天':'夜晚'}}</button>
      <label><CloudSun/><select v-model="weather" aria-label="天气"><option>晴天</option><option>雨天</option><option>雾天</option></select></label>
      <button @click="popup=popup?'':'layers'"><Layers/>图层</button>
    </div>
    <div v-if="popup" class="layer-menu glass">
      <label v-for="(name,key) in layerNames" :key="key">{{name}}<input type="checkbox" v-model="layers[key]"/></label>
    </div>
    <div class="park-camera glass">
      <button @click="toggleDrag" :class="{on:panning}" :title="panning?'点击切换为旋转拖动':'点击切换为平移拖动'"><Hand v-if="panning"/><Rotate3D v-else/>{{panning?'平移':'旋转'}}</button>
      <select v-model="angle" aria-label="切换视角" @change="view"><option disabled value="">视角</option><option value="top">垂直俯瞰</option><option value="east">东侧</option><option value="south">南侧</option><option value="west">西侧</option></select>
      <button :class="{on:camera==='fly'}" @click="cameraMode('fly')"><Plane/>{{camera==='fly'?'停止飞行':'自动飞行'}}</button>
      <button :class="{on:camera==='orbit'}" @click="cameraMode('orbit')"><Orbit/>环绕</button>
      <button @click="reset"><Focus/>全景</button>
      <button :title="motion.enabled.value?'暂停动效':'开启动效'" @click="motion.enabled.value=!motion.enabled.value;stop()"><Pause v-if="motion.enabled.value"/><Play v-else/></button>
    </div>
  </MapShell>
</template>
<style lang="scss">
.park-world {
  position:absolute;inset:0;overflow:hidden;
  canvas {display:block;cursor:grab;&:active{cursor:grabbing}}
  p {position:absolute;top:40%;left:35%;width:55%}
  .pin {position:absolute;top:0;left:0;border:1px solid color-mix(in srgb,var(--pin),transparent 40%);padding:6px 10px;font-size:13px;background:#071d38ea;color:#fff;border-radius:7px;box-shadow:0 3px 10px #06163366;white-space:nowrap}
  .pin[hidden]{display:none}
  .pin:after {content:'';position:absolute;top:100%;width:1px;height:14px;background:var(--pin)}
  .pin i {width:7px;height:7px;background:var(--pin);border-radius:50%;box-shadow:0 0 8px var(--pin)}
  .pin:hover,.picked {background:#045da7;z-index:1}
}
.park-world .pin[data-mark^='floor-']::after {top:50%;right:100%;left:auto;width:var(--leader,12px);height:1px}
.park-world .map-poi {display:flex;align-items:center;gap:5px;border-color:#59d8f2b0;--pin:#6ef0dd;z-index:1}
.park-world .map-poi svg {width:13px;height:13px}
.park-world .road-mark {position:absolute;left:0;top:0;z-index:2;border-color:#85e9ff;background:#062c48eF;--pin:#82edff}
.park-world .road-mark svg {width:14px;height:14px;margin-right:4px}
.atlas:not(.paper) {
  .building-meta{display:block;margin-top:7px}
  .traffic-trend{margin-top:12px}
  .traffic-trend svg{display:block;width:100%;height:51px}
  .floor-rows{margin:10px 0}
  .floor-rows button{display:flex;width:100%;gap:12px;text-align:left;padding:7px 0;border-bottom:1px solid var(--rim)}
  .floor-rows span{flex:1;font-size:13px}
  .floor-rows strong{color:var(--tint)}
  .floor-rows small{display:block;margin-top:2px}
  .floor-switcher{display:flex;align-items:center;gap:5px;color:var(--tint);font-weight:700}
  .floor-switcher button{width:23px;height:23px;border:1px solid var(--rim);border-radius:6px;font-size:18px;line-height:18px;color:var(--tint);background:var(--wash)}
  .floor-switcher button:disabled{opacity:.35}
  .floor-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:12px 0 9px}
  .floor-summary>div{padding:8px 5px;background:linear-gradient(135deg,#123553aa,#0a1e38);border:1px solid var(--rim);border-radius:8px;text-align:center}
  .floor-summary b{display:block;color:#e9fbff;font:600 16px Arial}.floor-summary small{display:block;margin-top:3px;font-size:9px;white-space:nowrap}
  .floor-groups{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 11px}.floor-groups span{display:inline-flex;align-items:center;gap:3px;padding:4px 5px;border-radius:5px;background:#0d2a43;color:#b4d8eb;font-size:10px}.floor-groups i{color:#5be7c2;font-style:normal;font-size:13px}.floor-groups b{color:#fff;font-size:10px}.floor-device-head{display:flex;justify-content:space-between;margin:7px 2px 2px;text-transform:uppercase;letter-spacing:.8px}
  .fault,.exceptions button{color:#ffb766}
  .exceptions{display:grid;gap:5px;margin:0 0 12px}
  .exceptions>b{font-size:12px;margin-bottom:3px}
  .exceptions button{width:100%;justify-content:start;text-align:left}
  .exceptions small{font-size:10px;color:var(--quiet)}
  .status-count{display:flex;align-items:center;gap:4px}
  .status-count svg,.issue-summary button svg{width:13px;height:13px}
  .status-warning,.issue-summary .is-warning{color:#ffb54f}
  .status-offline,.issue-summary .is-offline{color:#ff7487}
  .status-online{color:#55e7bf}
  .issue-summary{margin-top:11px;padding:9px 10px;border:1px solid var(--rim);border-radius:9px;background:var(--wash)}
  .issue-summary>small{display:block;margin-top:5px;font-size:10px}
  .issue-summary button{width:100%;justify-content:start;text-align:left;padding:6px 0;font-size:11px;gap:5px}
  .issue-summary button span{flex:1}
  .park-camera select{padding:7px;width:76px}
  .building-list:not(.devices) button{padding-block:7px}
  .live,.metrics small,.environment label {display:flex;align-items:center;gap:5px}
  .live,.rate {color:#52e7c0}
  small svg {width:15px;height:15px}
  .metrics {display:grid;grid-template-columns:1fr 1fr;margin:18px 0;gap:9px;color:var(--quiet);font-size:11px}
  .metrics div {background:var(--wash);border-radius:9px;padding:11px}
  .metrics b {display:inline-block;font:600 23px Arial;color:white;margin-top:7px}
  .bar {display:flex;height:6px;gap:1px;margin:10px 0 7px}
  .bar i {flex:1;background:var(--state)}
  .building-list button {width:100%;justify-content:start;padding:9px 4px;gap:10px;border-radius:6px}
  .building-list svg {color:var(--quiet);width:15px}
  .building-list span {margin-left:auto;color:var(--pin);font-size:13px}
  .building-list.devices button{display:grid;grid-template-columns:22px 1fr auto auto 14px;align-items:center;gap:6px;padding:8px 3px;border-bottom:1px solid #64a6c016;border-radius:0}.building-list.devices button:hover,.building-list.devices button.picked{background:linear-gradient(90deg,#37c5e414,#1e7ae022);border-left:2px solid var(--pin)}
  .device-glyph{display:grid;place-items:center;width:22px;height:22px;border:1px solid color-mix(in srgb,var(--pin),transparent 35%);border-radius:6px;background:color-mix(in srgb,var(--pin),transparent 85%);color:var(--pin)}.device-glyph svg{width:13px;height:13px}.device-name{display:flex;flex-direction:column;align-items:start;min-width:0;font-size:12px}.device-name small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:8px;color:#789bb3}.building-list.devices em{font-style:normal;color:#7da2b8;font-size:9px}.building-list.devices strong{font-size:10px;color:var(--pin);font-weight:500}
  .building-list button:hover,.building-list .picked,.readout {background:var(--wash)}
  .readout {padding:12px;font-size:13px;line-height:1.9;border-radius:10px;margin:12px 0;background:linear-gradient(135deg,#0d2d48,#081a32);border:1px solid #51cdeb48;box-shadow:inset 0 0 24px #27c6e40c,0 0 18px #1a92bd16}
  .readout-head{display:flex;justify-content:space-between;align-items:start}.readout-head small{display:block;color:#63d9da;font-size:9px;letter-spacing:1px;text-transform:uppercase}.readout-head b{display:block;font-size:16px;color:#f4ffff}.readout-head button{padding:3px;color:#8bb3c4}.readout-head button svg{width:15px}.device-idline{display:flex;justify-content:space-between;align-items:center;margin:4px 0 10px;color:#79a6bc;font:10px ui-monospace,monospace}.device-idline strong{font:600 11px 'Microsoft YaHei'}.device-idline strong i{display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor}.device-kpis{display:grid;grid-template-columns:1fr 1fr;gap:6px}.device-kpis>div{padding:7px 8px;border-radius:7px;background:#06162aa8;border:1px solid #72dff226}.device-kpis small{display:block;font-size:9px}.device-kpis b{font:600 20px Arial;color:#eaffff}.device-kpis em{font-style:normal;color:#86bdcb;font-size:10px;margin-left:3px}.device-tabs{display:flex;gap:4px;margin:10px 0 5px;border-bottom:1px solid #6fd9e320}.device-tabs button{padding:5px 3px;color:#80a8bc;font-size:10px;border-bottom:2px solid transparent}.device-tabs button.on{color:#5be7c2;border-color:#5be7c2}.device-chart{display:block;width:100%;height:51px;margin-top:3px;background:#05172a88;border-radius:6px}.chart-labels{display:flex;justify-content:space-between;font-size:9px}.location-note,.history-note{display:flex;align-items:start;gap:7px;min-height:52px;padding:8px;background:#071b31;border-radius:6px;color:#c1e3ed;font-size:11px}.location-note svg,.history-note svg{width:15px;color:#5be7c2;flex:none}.location-note small,.history-note small{color:#7da4b7;font-size:9px}.device-footer{display:flex;justify-content:space-between;color:#83aabd;font-size:10px;margin-top:8px}.device-note{display:block;margin-top:5px;font-size:9px;color:#7697aa}
  .devices {margin:10px 0}
  .environment,.park-camera,.layer-menu {position:absolute;padding:6px;display:flex;align-items:center;border-radius:12px}
  .environment {top:20px;right:20px}
  .environment svg {width:17px}
  .environment select {background:none;border:0;padding:0}
  .environment label {border-inline:1px solid var(--rim);padding:0 11px}
  .environment button,.park-camera button {padding:9px 14px;border-radius:8px;white-space:nowrap}
  .layer-menu {top:78px;right:20px;display:grid;width:152px;z-index:2}
  .layer-menu label {padding:9px;display:flex;justify-content:space-between;cursor:pointer}
  .park-camera {bottom:28px;left:calc(50% + 135px);transform:translateX(-50%)}
  .park-camera .on {background:var(--accent);color:white}
  &.has-detail .park-camera {left:calc((100% - var(--sheet))/2);max-width:calc(100% - var(--sheet) - 24px);flex-wrap:wrap;justify-content:center}
  .spatial-panel .building-detail .facility-meta strong{font-size:13px}
  .spatial-panel .building-detail .facility-meta small{display:flex;align-items:center;gap:5px}
  .spatial-panel .device-detail{margin-inline:-2px}
  .spatial-panel .history-dialog{position:fixed;inset:0}
  .building-detail .building-subrow[data-status='预警'],.road-detail .is-clear{color:#59e6bc}
  .hotspot-card{margin:2px 0 13px;padding:11px 13px;background:radial-gradient(ellipse at left,#158eab32,transparent 80%),#0d304622;border:1px solid #5bdcf038;border-radius:10px}
  .hotspot-value{display:flex;align-items:baseline;gap:8px;color:#8be9ff}.hotspot-value svg{width:16px}.hotspot-value b{font:600 25px Arial;color:#f0fcff}.hotspot-card>small{display:block;margin-top:7px;font-size:11px}
  .bridge-action{width:100%;justify-content:space-between;margin-top:14px;padding:10px 11px;border:1px solid #62d9f445;border-radius:9px;background:linear-gradient(90deg,#117d9c35,#153a5922);color:#b9f3ff;font-size:12px}
  .bridge-action:hover{border-color:#83ebff;box-shadow:0 0 18px #46d6ff1b}
  .bridge-action svg{width:16px;height:16px;flex:none}
  .road-detail,.poi-detail{color:#a6c6dc;font-size:13px;line-height:1.65}
  .road-meter{display:flex;align-items:center;gap:9px;padding:14px;border:1px solid #57cfe734;border-radius:11px;background:radial-gradient(ellipse at left,#1188a52b,transparent 75%),#0a294122;color:#80eaff}
  .road-meter svg{width:22px}.road-meter b{font:600 27px Arial;color:#f4fcff}.road-meter span{font-size:12px}
  .road-track{display:flex;align-items:center;gap:9px;margin:19px 1px;color:#e0f7ff;font-size:12px}.road-track i{width:8px;height:8px;border:2px solid #59e7c0;border-radius:50%;box-shadow:0 0 9px #59e7c0}
  .road-track i:last-child{border-color:#70dfff;box-shadow:0 0 9px #70dfff}.road-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.road-facts>div{padding:10px;border:1px solid var(--rim);border-radius:8px;background:var(--wash)}.road-facts small,.road-facts b{display:block}.road-facts b{margin-top:4px;font-size:12px}.road-facts .is-clear{display:flex;align-items:center;gap:4px;color:#59e6bc}.road-facts svg{width:14px}
  .poi-illustration{display:flex;align-items:center;gap:10px;margin:1px 0 14px;padding:19px;border:1px solid #5dd8e632;border-radius:12px;background:radial-gradient(ellipse at 20% 20%,#2aadc841,transparent 66%),linear-gradient(140deg,#133858,#0b1e36);color:#dffaff}.poi-illustration svg{width:30px;height:30px;color:#71e7ed}.poi-illustration span{font-size:14px;font-weight:600}.poi-detail>.row{padding:8px 2px;border-bottom:1px solid var(--rim)}.poi-detail code{font-size:10px;color:#76dff4;overflow-wrap:anywhere}.poi-detail p{padding:8px 1px;font-size:13px;line-height:1.8}
  &.folded .park-camera {left:50%}
  @media(max-width:760px){
    .park-camera{left:50%;bottom:33px;width:min(95%,450px);flex-wrap:wrap;justify-content:center;font-size:12px}
    &.has-detail .park-camera {bottom:calc(42% + 22px);left:50%;max-width:95%}
    .park-camera button svg{width:14px}
    .park-camera button:nth-child(4) svg,.park-camera button:nth-child(5) svg{display:none}
    .park-camera button:last-child{padding:7px 4px}
    .park-camera select{font-size:12px;padding:5px;width:62px}
    .environment {top:10px;right:9px;font-size:12px}
    .environment button,.park-camera button {padding:7px 9px}
    .pin {font-size:10px;padding:4px;gap:3px}
  }
}
</style>
