<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, ChevronsRight, MapPin, Rotate3D, CirclePause, CirclePlay, RotateCcw } from 'lucide-vue-next'

const props=defineProps({cards:{type:Array,required:true},active:Number,paused:Boolean})
const emit=defineEmits(['choose'])
const route=useRoute(),router=useRouter(),motion=inject('motion')
const container=ref(),failed=ref(false),ready=ref(false),spin=ref(true)
const animated=computed(()=>motion.active.value&&spin.value)
const count=props.cards.length
const current=computed(()=>props.cards[props.active])
const prev=computed(()=>props.cards[(props.active+count-1)%count])
const next=computed(()=>props.cards[(props.active+1)%count])
let deck,disposed=false,gesture,dragged=false

// 相邻校区移到正中，点击中心或激活主按钮才加载整校地图。
function go(delta){emit('choose',(props.active+delta+count)%count)}
function enter(){
  if(!props.paused)router.push({name:'campus',query:{year:route.query.year,campus:current.value.key}})
}
function keys(e){
  if(props.paused||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,select,textarea,dialog'))return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    go(e.key==='ArrowLeft'?-1:1)
  }else if(e.key==='Enter'&&e.target===document.body){
    e.preventDefault()
    enter()
  }
}
// 在沙盘上慢拖旋转，触屏快速横扫切换。鼠标拖动结束不误入校区。
function start(e){
  if(e.button!==0||!e.isPrimary)return
  dragged=false
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,mx:e.clientX,my:e.clientY,t:e.timeStamp}
  e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e){
  const g=gesture
  if(!g||g.id!==e.pointerId)return
  if(!dragged&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)return
  dragged=true
  deck?.drag(e.clientX-g.mx,e.clientY-g.my)
  g.mx=e.clientX;g.my=e.clientY
}
function end(e){
  const g=gesture
  if(!g||g.id!==e.pointerId)return
  gesture=null
  deck?.release()
  const x=e.clientX-g.x
  if(e.type==='pointerup'&&e.pointerType==='touch'&&e.timeStamp-g.t<420&&Math.abs(x)>58&&Math.abs(x)>2*Math.abs(e.clientY-g.y)){
    dragged=true
    go(x>0?-1:1)
  }
}
function selectCenter(e){
  if(!dragged||!e.detail)enter()
  dragged=false
}
function reset(){deck?.choose(props.active)}
function fallback(){
  failed.value=true
  deck?.destroy()
  deck=null
}
watch(()=>props.active,reset)
watch(()=>props.paused,v=>deck?.pause(v))
watch(animated,()=>deck?.request())
onMounted(async()=>{
  window.addEventListener('keydown',keys)
  try{
    const {createDeck}=await import('./deck.js')
    if(disposed)return
    deck=createDeck(container.value,props.cards.map(c=>c.key),props.active,()=>animated.value,fallback)
    deck.pause(props.paused)
    ready.value=true
  }catch{fallback()}
})
onBeforeUnmount(()=>{
  disposed=true
  window.removeEventListener('keydown',keys)
  deck?.destroy()
})
</script>
<template>
  <section class="campus-stage" aria-label="立体校区选择" aria-roledescription="轮播">
    <div class="starfield"></div>
    <div class="horizon"></div>
    <div class="holo-floor" aria-hidden="true"><span></span><span></span><span></span></div>
    <div class="carousel-space">
      <div ref="container" class="deck-world" aria-hidden="true"></div>
      <div v-if="!ready&&!failed" class="deck-loading" role="status">正在搭建校区沙盘…</div>
      <button class="deck-hit" :aria-label="'进入'+current.name+'校区立体地图'" @click="selectCenter"
        @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end"
        @wheel.prevent="deck?.scale(-Math.sign($event.deltaY)*.065)">
        <img v-if="failed" :src="current.cover" :alt="current.name+'校区'"/>
      </button>
      <button v-for="(card,i) in [prev,next]" :key="i" class="deck-wing" :class="i?'east':'west'"
        :aria-label="'切换到'+card.name+'校区'" @click="go(i?1:-1)">
        <img v-if="failed" :src="card.cover" alt=""/><span>{{card.name}}校区</span>
      </button>
      <button class="deck-arrow west" aria-label="上一个校区" @click="go(-1)"><ChevronLeft/></button>
      <button class="deck-arrow east" aria-label="下一个校区" @click="go(1)"><ChevronRight/></button>
    </div>
    <div v-if="!failed" class="deck-help">
      <Rotate3D/>拖动旋转<span>·</span>左右切换
      <button title="复位模型" aria-label="复位模型" @click="reset"><RotateCcw/></button>
      <button v-if="motion.enabled.value" :aria-label="spin?'暂停旋转':'开始旋转'" :title="spin?'暂停旋转':'开始旋转'" @click="spin=!spin">
        <CirclePause v-if="spin"/><CirclePlay v-else/>
      </button>
    </div>
    <p v-else class="deck-help" role="status">当前为静态预览，进入 3D 地图需要 WebGL 2</p>
    <div class="deck-choice">
      <div aria-live="polite" aria-atomic="true" class="deck-title" :key="current.key">
        <h2>{{current.name}}校区</h2>
        <p><MapPin :size="15"/>{{current.area}}<i></i>{{current.reference}}</p>
      </div>
      <button class="deck-enter" @click="enter">进入校区<ChevronsRight/></button>
    </div>
    <div class="deck-tray" aria-label="快速选择校区">
      <button v-for="(card,i) in cards" :key="card.key" :aria-label="'选择'+card.name+'校区'" :aria-pressed="i===active"
        @click="$emit('choose',i)">
        <img :src="card.cover" :alt="card.name+'模型缩略图'" draggable="false"/>
        <strong>{{card.name}}</strong>
      </button>
    </div>
  </section>
</template>
<style lang="scss" src="./stage.scss"></style>
