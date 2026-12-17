<script setup>
import { ref,computed,reactive,onMounted,onBeforeUnmount,watch,inject } from 'vue'
import { Layers,Sun,Moon,Orbit,Plane,Focus,ArrowLeft,ChevronRight,CloudSun,Activity,Users,PlugZap,Cpu,Pause,Play,Building2,X,TriangleAlert,Unplug } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import { useRoute } from 'vue-router'
import { getCampus,summarize,reading,hourly } from './campus-data.js'
import { Hand,Rotate3D } from 'lucide-vue-next'
const campus=getCampus(useRoute().query.campus)
const {buildings}=campus
const floor=ref(0),panning=ref(false),angle=ref('')
import { statuses } from './models.js'
import { createScene } from './scene.js'

const shell=ref(),host=ref(),selected=ref(null),device=ref(null),popup=ref(''),error=ref('')
const motion=inject('motion'), day=ref(false),weather=ref('晴天'),camera=ref('free'),mode=ref('status')
const layers=reactive({buildings:true,roads:true,devices:true,pipes:true})
const layerNames={buildings:'建筑',roads:'道路',devices:'设备',pipes:'管线'}
const tick=ref(0)
let scene,timer,cycle
const all= computed(()=>selected.value?[selected.value]:buildings)
const stats=computed(()=>summarize(all.value.flatMap(b=>b.levels),tick.value))
const issues=computed(()=>stats.value.devices.filter(d=>d.state!=='在线')
  .map(d=>({...d,block:buildings.find(b=>b.id===d.building)})))
const metrics={status:'设备',people:'人流',kwh:'能耗'}
const levelStats=f=>summarize([f],tick.value)
const activeFloor=computed(()=>selected.value?.levels[floor.value-1])
const value=(b,key)=>summarize(b.levels,tick.value)[key]
// 人流曲线显示当日各小时模拟值，图表与汇总随选中楼宇一起变化。
const trend=computed(()=>hourly.map((ratio,i)=>({x:i*10,y:50-44*ratio,count:Math.round(ratio*stats.value.people)})))
function pickFloor(n){
  stop();floor.value=n;device.value=null;scene?.floor(selected.value,n)
  if(innerWidth<=760)shell.value.folded=false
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
  selected:computed(()=>selected.value?.id), motion:motion.active,folded:computed(()=>shell.value?.folded)})
function stop(){clearInterval(cycle);camera.value='free'}
function reset(){
  stop();selected.value=null;floor.value=0;device.value=null;popup.value='';scene?.home()
}
// 点击建筑会自动恢复建筑及设备图层，同时取消上一段巡航。
function choose(b,automatic=false){
  if(!automatic)stop()
  layers.buildings=true;layers.devices=true;floor.value=0;device.value=null
  selected.value=b;popup.value='';scene?.focus(b)
  if(innerWidth>760)shell.value.folded=false
  else if(!automatic)shell.value.folded=true
}
function inspect(d){
  stop();device.value=d;layers.devices=true;shell.value.folded=false
}
// 从全园区异常列表直接定位到设备所在楼宇和楼层。
function openIssue(d){
  const b=d.block
  if(!b)return
  stop();layers.buildings=true;layers.devices=true;floor.value=0
  selected.value=b;device.value=d;popup.value='';shell.value.folded=false
  scene?.focus(b);scene?.floor(b,d.floor);floor.value=d.floor
}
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
function escape(){if(popup.value)popup.value='';else reset()}
watch(()=>shell.value?.folded,()=>scene?.resize())
watch(()=>layers.buildings,v=>{
  if(!v && selected.value){
    const open=popup.value
    reset();popup.value=open
  }
})
watch(()=>layers.devices,v=>{if(!v)device.value=null})
onMounted(()=>{
  try {scene=createScene(host.value,state,choose,stop,campus,inspect,pickFloor)}
  catch(e){error.value='3D 场景无法启动，请开启浏览器 WebGL 2 和硬件加速。';console.error(e)}
  timer=setInterval(()=>{if(!document.hidden)tick.value++},5000)
  window.addEventListener('keydown',hotkey)
})
function hotkey(e){if(e.key==='Escape')escape()}
onBeforeUnmount(()=>{stop();clearInterval(timer);scene?.destroy();window.removeEventListener('keydown',hotkey)})
</script>
<template>
  <MapShell :campus="campus" ref="shell" @reset="reset" @zoom="scene?.zoom($event)">
    <div class="park-world" ref="host" @pointerdown="popup=''">
      <template v-if="!error">
        <template v-if="!selected && layers.buildings">
          <button v-for="b in buildings" :key="b.id" :data-mark="b.id" class="pin" :style="{'--pin':color(b)}" @click="choose(b)">
            <i v-if="layers.devices||mode!=='status'"></i>{{b.name}}<b v-if="mode!=='status'">{{value(b,mode)}}</b>
          </button>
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
    </div>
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
          <button v-if="floor" @click="pickFloor(0)">展开全部楼层</button><small v-else>点击查看设备</small></div>
        <div v-if="!floor" class="floor-rows">
          <button v-for="f in [...selected.levels].reverse()" :key="f.floor" @click="pickFloor(f.floor)">
            <strong>{{f.floor}}F</strong>
            <span>{{f.devices.length}} 台 · {{levelStats(f).people}} 人 · {{levelStats(f).kwh}} kWh
              <small :class="{fault:levelStats(f).status!=='正常'}">在线率 {{levelStats(f).rate}}% · {{levelStats(f).status}}</small>
            </span><ChevronRight/>
          </button>
        </div>
        <div v-else class="building-list devices">
          <small>{{levelStats(activeFloor).people}} 人 · {{levelStats(activeFloor).kwh}} kWh · 在线 {{levelStats(activeFloor).rate}}%</small>
          <button v-for="d in activeFloor.devices" :key="d.id" :class="{picked:d===device}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)"><Cpu/>{{d.name}}<span>{{d.state}}</span></button>
        </div>
        <div class="readout" v-if="device"><div class="row"><b>{{device.name}}</b><button title="关闭设备详情" @click="device=null"><X/></button></div>
          <small>{{device.id}}</small><br/>{{selected.name}} · {{device.floor}} 层 · {{device.state}}<br/>
          {{device.metric}}　<b>{{reading(device,tick)}}</b><br/>
          今日累计用电　{{device.kwh}} kWh<br/>
          <small>{{device.state==='离线'?'模拟通信中断 · 暂无实时读数':'固定模拟预警 · 读数超过 '+device.limit+' '+device.unit}}</small>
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
.atlas:not(.paper) {
  .building-meta{display:block;margin-top:7px}
  .traffic-trend{margin-top:12px}
  .traffic-trend svg{display:block;width:100%;height:51px}
  .floor-rows{margin:10px 0}
  .floor-rows button{display:flex;width:100%;gap:12px;text-align:left;padding:7px 0;border-bottom:1px solid var(--rim)}
  .floor-rows span{flex:1;font-size:13px}
  .floor-rows strong{color:var(--tint)}
  .floor-rows small{display:block;margin-top:2px}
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
  .building-list button:hover,.building-list .picked,.readout {background:var(--wash)}
  .readout {padding:12px;font-size:13px;line-height:1.9;border-radius:10px;margin-bottom:12px}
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
  &.folded .park-camera {left:50%}
  @media(max-width:760px){
    .park-camera{left:50%;bottom:33px;width:min(95%,450px);flex-wrap:wrap;justify-content:center;font-size:12px}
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
