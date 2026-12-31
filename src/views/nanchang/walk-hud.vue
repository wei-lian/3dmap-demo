<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowLeft, Camera, ChevronDown, CircleHelp, Eye, Footprints, Hand, Map, MapPin, Moon, PersonStanding,
  RotateCcw, Sun, X } from 'lucide-vue-next'
import { portrait } from '../campus/people/sources.js'
import { drawWalkPlan, loadWalkPlan } from './walk-plan.js'
import './walk-hud.scss'

const props = defineProps({ place: Object, places: { type: Array, default: () => [] },
  stops: { type: Array, default: () => [] }, activeStop: Object, walk: Object,
  state: Object, look: Object, day: Boolean })
const emit = defineEmits(['leave', 'city', 'choose', 'sun', 'select', 'select-stop'])
const knob = ref(), map = ref(), menu = ref(false), help = ref(false), tip = ref(true)
const arrow = computed(() => ({ transform: `translate(-50%,-50%) rotate(${props.state?.yaw || 0}rad)` }))
const controller = new AbortController()
let drag, timer, data
function paint() {
  if (map.value && props.state) drawWalkPlan(map.value.getContext('2d'), data, props.state.x, props.state.z, props.places)
}
function close() {
  const open = menu.value || help.value
  menu.value = help.value = false
  return open
}
function select(place) { close(); emit('select', place) }
function start(e) {
  if (drag || e.button !== 0) return
  close()
  const box = e.currentTarget.getBoundingClientRect()
  drag = { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width * .315, id: e.pointerId }
  e.currentTarget.setPointerCapture(e.pointerId)
  move(e)
}
function move(e) {
  if (e.pointerId !== drag?.id) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, length = Math.max(drag.r, Math.hypot(dx, dy))
  const x = dx / length, y = dy / length
  if (knob.value) knob.value.style.transform = `translate(${x * drag.r}px,${y * drag.r}px)`
  props.walk?.stick(x, -y)
}
function release(e) {
  if (e?.pointerId != null && e.pointerId !== drag?.id) return
  drag = null
  props.walk?.stick(0, 0)
  if (knob.value) knob.value.style.transform = ''
}
watch(() => menu.value || help.value, open => props.walk?.pause(open))
watch([() => Math.floor((props.state?.x || 0) * 2), () => Math.floor((props.state?.z || 0) * 2), () => props.places], paint)
onMounted(async () => {
  paint()
  window.addEventListener('blur', release)
  timer = setTimeout(() => { tip.value = false }, 7200)
  try { data = await loadWalkPlan(controller.signal); paint() } catch (error) {
    if (!controller.signal.aborted) console.warn('南昌漫游小地图暂不可用', error)
  }
})
onBeforeUnmount(() => {
  controller.abort(); clearTimeout(timer); window.removeEventListener('blur', release)
  release(); props.walk?.pause(false)
})
defineExpose({ close })
</script>

<template>
  <div class="nanchang-walk" :data-view="state?.third ? 'third' : 'first'">
    <section class="nc-walk-place">
      <button class="nc-walk-map" aria-label="面向正北" title="面向正北" @click="walk.north()">
        <span><canvas ref="map" width="400" height="400"/><i :style="arrow"/></span><b>北</b>
      </button>
      <button class="nc-walk-glass nc-walk-address" :aria-expanded="menu" @click="help = false; menu = !menu">
        <strong><b>{{ place?.name || '南昌漫游' }}</b><ChevronDown/></strong>
        <span>{{ activeStop?.name || '南昌街区漫游' }}</span><small>{{ state?.bearing || 0 }}° · 已走 {{ state?.meters || 0 }} 米</small>
      </button>
    </section>
    <div class="nc-walk-actions">
      <button class="nc-walk-glass" aria-label="全市地图" title="全市地图" @click="emit('city')"><ArrowLeft/><span>全市地图</span></button>
      <button class="nc-walk-glass" aria-label="退出漫游" title="退出漫游" @click="emit('leave')"><Map/><span>退出漫游</span></button>
    </div>
    <div class="nc-walk-pad" aria-label="移动摇杆" @pointerdown="start" @pointermove="move" @pointerup="release" @pointercancel="release" @lostpointercapture="release"><i ref="knob"><Footprints/></i></div>
    <section class="nc-walk-switch">
      <button v-if="look" class="nc-walk-glass" aria-label="选择漫游角色" title="选择漫游角色" @click="emit('choose')"><img :src="portrait(look.id)" alt=""/></button>
      <button class="nc-walk-glass" @click="walk.switchView()" :aria-label="state?.third ? '第一人称' : '第三人称'">
        <Eye v-if="state?.third"/><PersonStanding v-else/>{{ state?.third ? '第一人称' : '第三人称' }}
      </button>
      <button v-if="state?.third" class="nc-walk-glass" aria-label="打招呼" title="打招呼" @click="walk.wave()"><Hand/></button>
      <button class="nc-walk-glass" :aria-pressed="state?.fast" @click="walk.fast()"><Footprints/>快走</button>
    </section>
    <nav class="nc-walk-stops nc-walk-glass" aria-label="漫游地点">
      <button v-for="item in places" :key="item.id" :aria-pressed="place?.id === item.id" @click="select(item)">{{ item.name }}</button>
    </nav>
    <div class="nc-walk-options nc-walk-glass">
      <button aria-label="回到入口" title="回到入口" @click="walk.jump()"><RotateCcw/></button>
      <button :aria-label="day ? '夜晚' : '白天'" :title="day ? '夜晚' : '白天'" @click="emit('sun')"><Sun v-if="day"/><Moon v-else/></button>
      <button aria-label="漫游说明" title="漫游说明" @click="menu = false; help = !help"><CircleHelp/></button>
    </div>
    <div v-if="state?.loading || state?.failed || state?.blocked || tip" class="nc-walk-hint" role="status">
      {{ state?.loading ? '正在准备角色…' : state?.failed ? '角色加载失败，可继续第一人称游览' : state?.blocked ? '前方无法通行，请转向' : 'WASD 或摇杆移动　拖动环顾　Shift 快走' }}
    </div>
    <aside v-if="menu || help" class="nc-walk-more nc-walk-glass">
      <button aria-label="关闭" @click="close"><X/></button><h3><MapPin/>{{ place?.name || '南昌漫游' }}</h3>
      <template v-if="menu">
        <p>{{ place?.description }}</p>
        <template v-if="stops.length">
          <h3>景区地点</h3>
          <p v-if="stops.some(stop => stop.mapPoint)">地图标注为附近参考点，可能位于景区外，入口尚未测绘。</p>
          <button v-for="stop in stops" :key="stop.name" :aria-pressed="activeStop === stop"
            @click="close(); emit('select-stop', stop)"><MapPin/>{{ stop.name }}</button>
        </template>
        <h3>其他景区</h3>
        <button v-for="item in places" :key="item.id" @click="select(item)"><Camera/>{{ item.name }}</button>
      </template>
      <template v-else>
        <p>用摇杆、WASD 或方向键走动。拖动画面环顾，Q / E 转向，Shift 快走，滚轮调节视野。</p>
        <p>C 切换人称，第三人称按 F 打招呼。R 回到入口，Esc 退出漫游。点小地图面向正北。</p>
      </template>
      <small>{{ place?.detail }}</small>
    </aside>
  </div>
</template>
