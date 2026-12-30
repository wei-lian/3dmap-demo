<script setup>
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ChevronRight } from 'lucide-vue-next'
import ScreenHeader from './components/screen-header.vue'
import DetailDialog from './components/detail-dialog.vue'
import { loadDashboard } from './services/dashboard-service'
import { loadTopic } from './services/topic-service'
import { useMotion } from './composables/use-motion'
const route = useRoute(), router = useRouter()
const year = computed(() => Number(route.query.year) || 2026)
const data = ref(null), loading = ref(false), error = ref(''), replay = ref(0), kind = ref(''), selected = ref(null)
const motion = useMotion(computed(() => Boolean(kind.value)))
const fullscreen = ref(false), date = ref(''), notice = ref(''), currentRequest = ref('')
provide('motion', motion); provide('replay', replay)
let controller, sequence = 0, clock, cooldown, lastTrigger
const requestKey = computed(() => `${route.name}-${year.value}`)
const ready = computed(() => data.value && currentRequest.value === requestKey.value)

// 切页和学年变化取消旧请求；同页刷新防重，错误保持可重试。
async function refresh(force = false) {
  if (!route.name || route.meta.map) return
  if (loading.value && !force) return
  clearTimeout(cooldown); controller?.abort(); controller = new AbortController()
  const requestId = ++sequence, key = requestKey.value, name = route.name
  loading.value = true; error.value = ''
  try {
    const loader = name === 'overview' ? loadDashboard({ year: year.value }, { signal: controller.signal }) : loadTopic(name, { year: year.value }, { signal: controller.signal })
    const result = await loader
    if (requestId !== sequence) return
    data.value = result; currentRequest.value = key; replay.value++
  } catch (cause) { if (cause.name !== 'AbortError' && requestId === sequence) error.value = '数据加载失败，请重试。' }
  finally { if (requestId === sequence) cooldown = setTimeout(() => { loading.value = false }, 350) }
}
// 公共头部与各业务页面使用完全相同的逻辑画布规则。
function resize() {
  const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
  document.documentElement.style.setProperty('--screen-scale', scale)
  document.documentElement.style.setProperty('--screen-width', `${window.innerWidth / scale}px`)
  document.documentElement.style.setProperty('--screen-height', `${window.innerHeight / scale}px`)
}
function updateClock() { date.value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date()) + '  ' + new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'long' }).format(new Date()) }
function navigate(name) { router.push({ name, query: { year: year.value } }) }
function changeYear(value) { if (!loading.value) router.push({ name: route.name, query: { year: value } }) }
function openDetail(target, item = null) { lastTrigger = document.activeElement; selected.value = item; kind.value = 'activities' }
function closeDetail() { kind.value = ''; selected.value = null; lastTrigger?.focus() }
async function toggleFullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen() } catch { notice.value = '当前预览窗口不支持原生全屏，请在独立浏览器中打开页面后使用。' }
}
function fullscreenChanged() { fullscreen.value = Boolean(document.fullscreenElement) }
watch(requestKey, () => {
  kind.value = ''; selected.value = null; notice.value = ''
  document.title = route.meta.map && ['shaoxing', 'shaoxing-show', 'nanchang'].includes(route.name) ? route.meta.title : route.meta.map ? '绍兴大学 · ' + route.meta.title : '绍兴大学 · 统计学院学生发展数据驾驶舱'
  if (route.meta.map) {
    sequence++; controller?.abort(); clearTimeout(cooldown); loading.value = false
    return
  }
  refresh(true)
}, { immediate: true })
onMounted(() => { resize(); updateClock(); clock = setInterval(updateClock, 1000); window.addEventListener('resize', resize); document.addEventListener('fullscreenchange', fullscreenChanged) })
onBeforeUnmount(() => { sequence++; controller?.abort(); clearInterval(clock); clearTimeout(cooldown); window.removeEventListener('resize', resize); document.removeEventListener('fullscreenchange', fullscreenChanged) })
</script>

<template>
  <router-view v-if="route.meta.map" :key="route.name + '-' + route.query.campus"/>
  <main v-else class="dashboard" :class="{ 'motion-disabled': !motion.enabled.value, 'motion-paused': !motion.active.value }" :aria-busy="loading">
    <ScreenHeader :year="year" :date="date" :enabled="motion.enabled.value" :loading="loading" :fullscreen="fullscreen" :active="String(route.name || 'overview')" @update:year="changeYear" @toggle-motion="motion.enabled.value = !motion.enabled.value" @fullscreen="toggleFullscreen" @refresh="refresh()" @navigate="navigate"/>
    <div v-if="error" class="screen-error" role="alert">{{ error }}<button :disabled="loading" @click="refresh()">{{ loading ? '加载中…' : '重新加载' }}</button><button @click="error = ''">关闭</button></div>
    <div v-if="notice" class="screen-error screen-notice" role="status">{{ notice }}<button @click="notice = ''">关闭提示</button></div>
    <div v-if="route.name !== 'overview'" class="topic-breadcrumb"><button @click="navigate('overview')"><ArrowLeft :size="15"/>学生概况</button><ChevronRight :size="13"/><strong>{{ route.meta.title }}</strong><span>{{ route.meta.eyebrow }}</span><small>统计学院 · {{ year }}–{{ year + 1 }}学年 · 示例数据</small></div>
    <router-view v-if="ready" v-slot="{ Component }"><component :is="Component" :key="String(route.name)" :data="data" @detail="openDetail"/></router-view>
    <div v-else class="screen-loading" role="status"><i v-if="!error"></i>{{ error ? '暂时无法加载数据' : '正在加载学生发展数据…' }}</div>
    <div class="screen-footnote"><span><i></i>{{ error ? '数据服务异常' : '数据服务正常' }} · DEMO</span><span>学生发展数据驾驶舱 <b>·</b> 数据让成长被看见</span><span>统计周期：{{ year }}学年</span></div>
  </main>
  <DetailDialog v-if="data" :kind="kind" :data="data.base || data" :selected="selected" @close="closeDetail"/>
</template>
