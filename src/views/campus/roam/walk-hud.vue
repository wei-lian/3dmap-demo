<script setup>
import { ref, computed, onBeforeUnmount, onMounted } from 'vue'
import { Eye, PersonStanding, X, MapPin, Footprints, Hand, ChevronDown, RotateCcw, CircleHelp, Camera, Sun, Moon, RefreshCw, Pause, Play, Check, Navigation, CornerUpRight, CornerUpLeft, HeartHandshake, ArrowUp, BriefcaseBusiness, BarChart3, ShieldCheck, Route as RouteIcon } from 'lucide-vue-next'
import LocalMap from './local-map.vue'
import RoamOverview from './roam-overview.vue'
import { headingName } from '../navigation/streets.js'
import { personFor } from '../people/roster.js'
import { portrait } from '../people/sources.js'
import { stopsFor } from './places.js'
import './walk.scss'

const props=defineProps({campus:Object,roads:Array,look:Object,walk:Object,day:Boolean})
const emit=defineEmits(['leave','choose','sun'])
const current=computed(()=>personFor(props.look.id))
const stops=stopsFor(props.campus)
const state=ref(),help=ref(false),menu=ref(false),product=ref(false),knob=ref(),hud=ref()
const nextMode=computed(()=>state.value?.first?'第三人称':'第一人称')
const trip=computed(()=>state.value?.trip)
const arrived=computed(()=>trip.value?.status==='arrived')
const running=computed(()=>trip.value?.status==='walking')
const guide=computed(()=>{
  const t=trip.value
  if(!t)return ''
  if(arrived.value)return '已到达'
  if(t.status==='blocked')return '路线受阻'
  if(!running.value)return '已暂停'
  return t.turn&&t.until<50?t.until+' 米后'+t.turn:'自动行走'
})
let drag
function setPosition(next){state.value=next}
function closeMenus(){
  if(!menu.value&&!help.value&&!product.value)return false
  menu.value=help.value=product.value=false
  props.walk.pause(false)
  return true
}
function toggle(name){
  const target=name==='help'?help:name==='product'?product:menu
  const open=!target.value
  closeMenus()
  if(open){target.value=true;props.walk.pause(true)}
}
function jump(id){closeMenus();props.walk.teleport(id)}
function outside(e){if(!hud.value?.contains(e.target))closeMenus()}

// 摇杆相对圆心计算，支持左手持续行走、右手同时拖动视角。
function start(e){
  if(drag||e.button!==0)return
  closeMenus()
  const rect=e.currentTarget.getBoundingClientRect()
  drag={x:rect.left+rect.width/2,y:rect.top+rect.height/2,r:rect.width*.32,id:e.pointerId}
  e.currentTarget.setPointerCapture(e.pointerId)
  move(e)
}
function move(e){
  if(e.pointerId!==drag?.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,l=Math.max(drag.r,Math.hypot(dx,dy))
  const a=dx/l,b=dy/l
  knob.value.style.transform='translate('+a*drag.r+'px,'+b*drag.r+'px)'
  if(Math.hypot(a,b)<.07)props.walk.stick(0,0)
  else props.walk.stick(a,-b)
}
function release(e){
  if(e?.pointerId!=null&&e.pointerId!==drag?.id)return
  drag=null
  props.walk.stick(0,0)
  if(knob.value)knob.value.style.transform=''
}
onMounted(()=>{
  window.addEventListener('blur',release)
  window.addEventListener('pointerdown',outside,true)
})
onBeforeUnmount(()=>{
  window.removeEventListener('blur',release)
  window.removeEventListener('pointerdown',outside,true)
})
defineExpose({setPosition,closeMenus})
</script>
<template>
  <div v-if="state" class="roam-hud" ref="hud" :data-view="state.first?'first':'third'" :data-avatar="look.id">
    <div class="roam-location">
      <LocalMap :campus="campus" :roads="roads" :position="state" @north="closeMenus();walk.north()"/>
      <div class="roam-address glass">
        <b><MapPin/>{{state.name}}</b>
        <small>{{state.note}}</small>
        <span>朝{{headingName(state.heading)}} {{state.heading}}° <i/> 已走 {{state.meters}} m</span>
      </div>
    </div>
    <div class="roam-actions">
      <button class="glass" @click="closeMenus();walk.switchView()" :title="'切换到'+nextMode+' (C)'" :aria-label="'切换到'+nextMode">
        <PersonStanding v-if="state.first"/><Eye v-else/>{{nextMode}}
      </button>
      <button class="glass" title="退出漫游 (Esc)" aria-label="退出漫游" @click="emit('leave')"><X/><span>退出漫游</span></button>
    </div>
    <div class="roam-places">
      <button v-if="stops.length>1" class="glass" :aria-expanded="menu" @click="toggle('menu')"><MapPin/>选择目的地<ChevronDown/></button>
      <button class="glass" title="回到漫游起点 (R)" aria-label="回到漫游起点" @click="jump('gate')"><RotateCcw/></button>
      <button class="glass" :title="day?'切换夜晚':'切换白天'" :aria-label="day?'切换夜晚':'切换白天'" @click="emit('sun')"><Sun v-if="day"/><Moon v-else/></button>
      <button class="glass" title="操作说明" aria-label="操作说明" :aria-expanded="help" @click="toggle('help')"><CircleHelp/></button>
      <button class="glass" title="产品蓝图" aria-label="产品蓝图" :aria-expanded="product" @click="toggle('product')"><BriefcaseBusiness/></button>
    </div>
    <RoamOverview v-if="menu" :campus="campus" :roads="roads" :stops="stops" :position="state"
      @jump="jump" @go="closeMenus();walk.navigate($event)" @close="closeMenus"/>
    <div v-else-if="help" class="roam-help glass">
      <div class="row"><b>校园漫游</b><button aria-label="关闭操作说明" @click="closeMenus"><X/></button></div>
      <p>用左下摇杆或 WASD、方向键移动。按住 Shift {{current.guest?'快走':'跑步'}}，拖动画面转头，Q 和 E 左右转向。</p>
      <p>Space 跳跃，X 蹲下或起身。角色会避开建筑、树木和附近行人，跑步会自动匹配步幅。</p>
      <p>C 切换人称，{{current.guest?'F 点头':'F 挥手，B 鞠躬'}}，R 回到起点。第三人称可用滚轮拉近或拉远。点击小地图朝北，按 Esc 退出漫游。</p>
      <p v-if="campus.wings">选择目的地后沿路自动行走。P 暂停或继续，按方向键或推动摇杆接管。也可在目的地面板选择快速到达。</p>
      <small>小地图北朝上，箭头表示视线。位置与里程为模型估算，仅供体验。</small>
    </div>
    <div v-else-if="product" class="roam-product glass">
      <div class="row"><div><small class="eyebrow">3D CAMPUS PRODUCT BLUEPRINT</small><b>这张地图可以卖什么</b></div><button aria-label="关闭产品蓝图" @click="closeMenus"><X/></button></div>
      <p class="product-lead">把一次性三维展示，升级成可持续运营的园区数字底座。</p>
      <div class="product-grid">
        <article><BarChart3/><div><b>运营驾驶舱</b><small>接入能耗、设备和人流后，用楼层剖面快速定位异常。</small></div></article>
        <article><RouteIcon/><div><b>访客导览与招商</b><small>自动路线、角色漫游和场景讲解，让客户在浏览器里完成参观。</small></div></article>
        <article><ShieldCheck/><div><b>安全演练与应急指挥</b><small>复用路网和人流模型，模拟疏散、封控和设施巡检路径。</small></div></article>
      </div>
      <div class="product-stack"><span>可交付模块</span><div><i>三维底图</i><i>楼层剖面</i><i>设备档案</i><i>人流热区</i><i>路线导航</i></div></div>
      <div class="product-next"><strong>适合学校、园区、文旅和产业园</strong><small>先做一张可演示的场景，再按数据接入、权限和大屏端逐步扩展。</small></div>
    </div>
    <div v-if="trip" class="roam-guidance glass" :data-phase="trip.status" aria-label="自动行走">
      <div class="journey-icon">
        <Check v-if="arrived"/><Pause v-else-if="!running"/>
        <CornerUpRight v-else-if="trip.turn==='右转'&&trip.until<50"/>
        <CornerUpLeft v-else-if="trip.turn==='左转'&&trip.until<50"/>
        <Navigation v-else/>
      </div>
      <div class="journey-label">
        <small>{{guide}} <span v-if="!arrived&&trip.remain!=null">· 剩余 {{trip.remain}} m</span></small>
        <b :title="trip.name">{{trip.name}}</b>
      </div>
      <button v-if="!arrived" :aria-label="running?'暂停自动行走':trip.status==='blocked'?'重新规划':'继续自动行走'"
        :title="running?'暂停 (P)':'继续 (P)'" @click="closeMenus();walk.toggleTrip()">
        <Pause v-if="running"/><RefreshCw v-else-if="trip.status==='blocked'"/><Play v-else/>
      </button>
      <button :aria-label="arrived?'关闭到达提示':'结束自动行走'" @click="closeMenus();walk.cancelTrip()"><X/></button>
      <i :style="{width:100*(trip.progress||0)+'%'}"/>
    </div>
    <div v-if="state.first" class="roam-reticle"/>
    <div class="roam-notice" role="status">
      <span v-if="state.failed">角色未加载，可继续第一人称漫游 <button @click="walk.dress(look)"><RefreshCw/>重试</button></span>
      <span v-else-if="state.loading">正在准备{{current.name}}的造型…</span>
      <span v-else-if="state.blocked">前方无法通行，请转向</span>
    </div>
    <div class="roam-stick" role="group" aria-label="方向摇杆" @pointerdown.prevent="start" @pointermove="move"
      @lostpointercapture="release" @pointerup="release" @pointercancel="release">
      <i v-for="n in 4" :key="n" :style="{transform:'rotate('+n*90+'deg)'}"/><b ref="knob"/>
    </div>
    <div v-if="!trip" class="roam-keys glass"><kbd>W A S D</kbd> 移动 <Camera/> 拖动转向 <kbd>Shift</kbd> {{current.guest?'快走':'跑步'}} <kbd>C</kbd> 视角</div>
    <div class="roam-tools glass">
      <button class="roam-person" aria-label="更换漫游角色" @click="closeMenus();emit('choose')">
        <img :src="portrait(current.id)" alt=""/><span>{{current.name}}<small>{{current.guest?'换人':'换装'}}</small></span>
      </button>
      <button v-if="current.guest" title="点头 (F)" :disabled="state.failed||state.loading" :aria-pressed="state.waving" @click="closeMenus();walk.wave()"><HeartHandshake/>点头</button>
      <button v-else title="挥手 (F)" :disabled="state.failed||state.loading" :aria-pressed="state.waving" @click="closeMenus();walk.wave()"><Hand/>挥手</button>
      <button v-if="!current.guest" title="鞠躬 (B)" :disabled="state.failed||state.loading" :aria-pressed="state.bowing" @click="closeMenus();walk.wave('Bow')"><HeartHandshake/>鞠躬</button>
      <button :title="current.guest?'切换快走':'切换跑步'" :aria-pressed="state.fast" @click="closeMenus();walk.fast()"><Footprints/>{{current.guest?'快走':'跑步'}}</button>
      <button title="跳跃 (Space)" :disabled="state.failed||state.loading||state.jumping" :aria-pressed="state.jumping" @click="closeMenus();walk.jump()"><ArrowUp/>跳跃</button>
      <button title="蹲下 (X)" :aria-pressed="state.crouched" @click="closeMenus();walk.toggleCrouch()"><PersonStanding/>{{state.crouched?'起身':'蹲下'}}</button>
    </div>
  </div>
</template>
