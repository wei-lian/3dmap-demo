<script setup>
import { ref,computed,reactive,onMounted,onBeforeUnmount,watch,inject } from 'vue'
import { Layers,Sun,Moon,Orbit,Plane,Focus,ArrowLeft,ChevronRight,CloudSun,Activity,Users,PlugZap,Cpu,Pause,Play,Building2,X } from 'lucide-vue-next'
import MapShell from './map-shell.vue'
import { buildings } from './campus-data.js'
import { statuses } from './models.js'
import { createScene } from './scene.js'

const shell=ref(),host=ref(),selected=ref(null),device=ref(null),popup=ref(''),error=ref('')
const motion=inject('motion'), day=ref(false),weather=ref('晴天'),camera=ref('free'),mode=ref('status')
const layers=reactive({buildings:true,roads:true,devices:true,pipes:true})
const layerNames={buildings:'建筑',roads:'道路',devices:'设备',pipes:'管线'}
const tick=ref(0)
let scene,timer,cycle
const all= computed(()=>selected.value?[selected.value]:buildings)
const devices=computed(()=>all.value.flatMap(b=>b.devices))
const online=computed(()=>devices.value.filter(d=>d.state==='在线').length)
const metrics={status:'设备',people:'人流',kwh:'能耗'}
// 模拟每五秒一帧业务快照，颜色、楼宇数字和汇总取自同一时刻。
function value(b,key){
  if(key==='status')return b.devices.find(d=>d.state!=='在线')?.state||'正常'
  const n=Math.sin(tick.value*.7+b.x+b.center)
  return Math.round(b[key]*(1+.08*n))
}
function sum(key){return all.value.reduce((acc,b)=>acc+value(b,key),0)}
function color(b){
  const v=value(b,mode.value)
  if(mode.value==='status')return statuses[v]||'#5bcaff'
  const [low,high]=mode.value==='people'?[145,340]:[340,600]
  return v<low?'#55e6c3':v<high?'#ffbd55':'#ff647d'
}
const state=reactive({layers,day,weather,camera,mode,color,
  selected:computed(()=>selected.value?.id), motion:motion.active,folded:computed(()=>shell.value?.folded)})
function stop(){clearInterval(cycle);camera.value='free'}
function reset(){
  stop();selected.value=null;device.value=null;popup.value='';scene?.home()
}
// 点击建筑会自动恢复建筑及设备图层，同时取消上一段巡航。
function choose(b,automatic=false){
  if(!automatic)stop()
  layers.buildings=true;layers.devices=true;device.value=null
  selected.value=b;popup.value='';scene?.focus(b)
  if(innerWidth>760)shell.value.folded=false
  else if(!automatic)shell.value.folded=true
}
function inspect(d){
  device.value=d;layers.devices=true;shell.value.folded=false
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
  try {scene=createScene(host.value,state,choose,stop)}
  catch(e){error.value='3D 场景无法启动，请开启浏览器 WebGL 2 和硬件加速。';console.error(e)}
  timer=setInterval(()=>{if(!document.hidden)tick.value++},5000)
  window.addEventListener('keydown',hotkey)
})
function hotkey(e){if(e.key==='Escape')escape()}
onBeforeUnmount(()=>{stop();clearInterval(timer);scene?.destroy();window.removeEventListener('keydown',hotkey)})
</script>
<template>
  <MapShell ref="shell" @reset="reset" @zoom="scene?.zoom($event)">
    <div class="park-world" ref="host" @pointerdown="popup=''">
      <template v-if="!error">
        <template v-if="!selected && layers.buildings">
          <button v-for="b in buildings" :key="b.id" :data-mark="b.id" class="pin" :style="{'--pin':color(b)}" @click="choose(b)">
            <i v-if="layers.devices||mode!=='status'"></i>{{b.name}}<b v-if="mode!=='status'">{{value(b,mode)}}</b>
          </button>
        </template>
        <template v-else-if="selected && layers.devices">
          <button v-for="d in selected.devices" :key="d.id" :data-mark="d.id" class="pin machine" :class="{picked:device===d}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)">
            <i></i>{{d.floor}}F · {{d.name}}
          </button>
        </template>
      </template>
      <p v-else role="alert">{{error}}</p>
    </div>
    <template #panel>
      <div class="row">
        <button v-if="selected" @click="reset"><ArrowLeft/><h2>{{selected.name}}</h2></button>
        <h2 v-else>园区运行概览</h2>
        <small class="live"><Activity/>模拟监测</small>
      </div>
      <div class="metrics">
        <div><small><Users/>在楼人数</small><b>{{sum('people').toLocaleString()}}</b> 人</div>
        <div><small><PlugZap/>用电量</small><b>{{sum('kwh').toLocaleString()}}</b> kWh</div>
      </div>
      <div class="row"><span>设备在线率</span><b class="rate">{{(100*online/devices.length).toFixed(1)}}%</b></div>
      <div class="bar"><i v-for="d in devices" :key="d.id" :style="{'--state':statuses[d.state]}"></i></div>
      <div class="row"><small v-for="(c,s) in statuses" :key="s">{{s}} {{devices.filter(d=>d.state===s).length}}</small></div>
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
        <div class="row"><h3>楼层设备</h3><small>{{selected.floors}} 层 · 剖面示意</small></div>
        <div class="building-list devices">
          <button v-for="d in [...selected.devices].reverse()" :key="d.id" :class="{picked:d===device}" :style="{'--pin':statuses[d.state]}" @click="inspect(d)"><Cpu/>{{d.floor}}F · {{d.name}}<span>{{d.state}}</span></button>
        </div>
        <div class="readout" v-if="device"><div class="row"><b>{{device.name}}</b><button title="关闭设备详情" @click="device=null"><X/></button></div>
          {{device.id}} · {{selected.name}} {{device.floor}} 层<br/>{{device.state==='在线'?'采集正常':device.state==='预警'?'温度超出模拟阈值':'信号中断，暂无读数'}}</div>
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
    .park-camera{left:50%;bottom:33px}
    .environment {top:10px;right:9px;font-size:12px}
    .environment button,.park-camera button {padding:7px 9px}
    .pin {font-size:10px;padding:4px;gap:3px}
  }
}
</style>
