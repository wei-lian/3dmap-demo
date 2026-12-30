<script setup>
import { computed, ref, onBeforeUnmount, onMounted, watch } from 'vue'
import { ArrowLeft, Camera, ChevronDown, CircleHelp, Eye, Footprints, Hand, Map, MapPin, Moon, PersonStanding,
  RotateCcw, ScanEye, Sun, X } from 'lucide-vue-next'
import { portrait } from '../campus/people/sources.js'
import { planSize } from './local-sites.js'
import './walk.scss'

const props=defineProps({place:Object,stops:Array,walk:Object,state:Object,look:Object,day:Boolean,model:Object})
const emit=defineEmits(['leave','city','choose','sun','select'])
const knob=ref(),map=ref(),menu=ref(false),help=ref(false),tip=ref(true)
const span=planSize(props.place.id)
const size=Math.max(...span)*1.12
const arrow=computed(()=>({
  left:50+props.state.x/size*100+'%',top:50+props.state.z/size*100+'%',
  transform:'translate(-50%,-50%) rotate('+props.state.yaw+'rad)'
}))
const aligned=computed(()=>({transform:'rotate('+(-props.model.rotation.y-props.place.yaw)+'rad)'}))
let drag,timer

// 从场景自身的朝上三角面生成平面导览，保留真实门洞、院落与桥梁位置。
function drawPlan(){
  const ctx=map.value.getContext('2d')
  ctx.translate(200,200)
  ctx.scale(400/size,400/size)
  const roofs=[]
  for(const mesh of props.model.children){
    if(!mesh.isMesh||!mesh.visible)continue
    const {position,normal,color}=mesh.geometry.attributes
    const p=position.array,c=color.array,n=normal.array
    for(let i=0;i<p.length;i+=9){
      if(n[i+1]<.38||p[i+1]<-.05)continue
      const a=(p[i+3]-p[i])*(p[i+8]-p[i+2])-(p[i+6]-p[i])*(p[i+5]-p[i+2])
      if(Math.abs(a)<size*size/95000)continue
      roofs.push({p,i,h:p[i+1],ink:p[i+1]<.08?'#77c1c5':c[i+1]>c[i]*1.09?'#78a273':p[i+1]<1.55?'#e7dfc8':c[i]<.19?'#536660':'#ab9271'})
    }
  }
  roofs.sort((a,b)=>a.h-b.h)
  ctx.lineWidth=size/520
  for(const {p,i,ink} of roofs){
    ctx.fillStyle=ctx.strokeStyle=ink
    ctx.beginPath()
    ctx.moveTo(p[i],p[i+2]);ctx.lineTo(p[i+3],p[i+5]);ctx.lineTo(p[i+6],p[i+8])
    ctx.closePath();ctx.fill();ctx.stroke()
  }
  ctx.lineWidth=size/175
  for(const [,x,,z] of props.stops){
    ctx.beginPath();ctx.arc(x,z,size/70,0,2*Math.PI)
    ctx.fillStyle='#bc572d';ctx.strokeStyle='#fff'
    ctx.fill();ctx.stroke()
  }
}
function close(){
  const open=menu.value||help.value
  menu.value=help.value=false
  return open
}
function jump(i){close();props.walk.jump(i)}
function start(e){
  if(drag||e.button!==0)return
  close()
  const box=e.currentTarget.getBoundingClientRect()
  drag={x:box.left+box.width/2,y:box.top+box.height/2,r:box.width*.315,id:e.pointerId}
  e.currentTarget.setPointerCapture(e.pointerId)
  move(e)
}
function move(e){
  if(e.pointerId!==drag?.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,l=Math.max(drag.r,Math.hypot(dx,dy))
  const x=dx/l,y=dy/l
  knob.value.style.transform='translate('+x*drag.r+'px,'+y*drag.r+'px)'
  props.walk.stick(x,-y)
}
function release(e){
  if(e?.pointerId!=null&&e.pointerId!==drag?.id)return
  drag=null
  props.walk.stick(0,0)
  if(knob.value)knob.value.style.transform=''
}
watch(()=>menu.value||help.value,open=>props.walk.pause(open))
onMounted(()=>{
  drawPlan()
  window.addEventListener('blur',release)
  timer=setTimeout(()=>{tip.value=false},7200)
})
onBeforeUnmount(()=>{clearTimeout(timer);window.removeEventListener('blur',release)})
defineExpose({close})
</script>

<template>
  <div class="sx-walk" :data-view="state.third?'third':'first'">
    <section class="walk-place">
      <button class="walk-map" @click="walk.north()" aria-label="面向正北">
        <span :style="aligned"><canvas ref="map" width="400" height="400"/><i :style="arrow"/></span><b>北</b>
      </button>
      <button class="walk-glass walk-address" :aria-expanded="menu" @click="help=false;menu=!menu">
        <strong><b>{{place.name}}</b><ChevronDown/></strong>
        <span>{{stops[state.index][0]}}</span>
        <small>{{state.bearing}}° · 已走 {{state.meters}} 米</small>
      </button>
    </section>
    <div class="walk-actions">
      <button class="walk-glass" @click="emit('city')" aria-label="全市地图"><ArrowLeft/><span>全市地图</span></button>
      <button class="walk-glass" @click="emit('leave')" aria-label="退出漫游"><Map/><span>退出漫游</span></button>
    </div>
    <div class="walk-pad" aria-label="移动摇杆" @pointerdown="start" @pointermove="move" @pointerup="release" @pointercancel="release" @lostpointercapture="release"><i ref="knob"><Footprints/></i></div>
    <section class="walk-switch">
      <button class="walk-glass" aria-label="选择漫游角色" @click="emit('choose')"><img :src="portrait(look.id)" alt=""/></button>
      <button class="walk-glass" @click="walk.switchView()" :aria-label="state.third?'第一人称':'第三人称'">
        <Eye v-if="state.third"/><PersonStanding v-else/>{{state.third?'第一人称':'第三人称'}}
      </button>
      <button v-if="state.third" class="walk-glass" @click="walk.wave()" aria-label="打招呼"><Hand/></button>
      <button class="walk-glass" @click="walk.fast()" :aria-pressed="state.fast"><Footprints/>快走</button>
    </section>
    <nav class="walk-stops walk-glass" aria-label="漫游地点">
      <button v-for="(s,i) in stops" :key="s[0]" :aria-pressed="state.index===i" @click="jump(i)">{{s[0]}}</button>
    </nav>
    <div class="walk-options walk-glass">
      <button @click="jump(0)" aria-label="回到入口"><RotateCcw/></button>
      <button @click="emit('sun')" :aria-label="day?'夜晚':'白天'"><Sun v-if="day"/><Moon v-else/></button>
      <a v-if="place.pano?.length" :href="place.pano[0].href" target="_blank" rel="noopener" aria-label="360° 实景"><ScanEye/></a>
      <button @click="menu=false;help=!help" aria-label="漫游说明"><CircleHelp/></button>
    </div>
    <div v-if="state.loading||state.failed||state.blocked||tip" class="walk-hint" role="status">
      {{state.loading?'正在准备角色…':state.failed?'角色加载失败，可继续第一人称游览':state.blocked?'前方无法通行，请转向': 'WASD 或摇杆移动　拖动环顾　Shift 快走'}}
    </div>
    <aside v-if="menu||help" class="walk-more walk-glass">
      <button aria-label="关闭" @click="close"><X/></button>
      <h3><MapPin/>{{place.name}}</h3>
      <template v-if="menu">
        <p>{{place.description}}</p>
        <button v-for="(s,i) in stops" :key="s[0]" @click="jump(i)"><Camera/>{{s[0]}}</button>
        <a v-for="a in place.pano" :key="a.id" :href="a.href" target="_blank" rel="noopener"><ScanEye/>{{a.name}} · 360° 实景 ↗</a>
      </template>
      <template v-else>
        <p>用摇杆、WASD 或方向键走动。拖动画面环顾，Q / E 转向，Shift 快走，滚轮调节视野。</p>
        <p>C 切换人称，第三人称按 F 打招呼。R 回到入口，Esc 退出漫游。点小地图面向正北。</p>
      </template>
      <small>{{place.precision}}</small>
    </aside>
  </div>
</template>
