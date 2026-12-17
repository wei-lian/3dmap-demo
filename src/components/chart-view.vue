<script setup>
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, BarChart, PieChart, RadarChart, HeatmapChart, GaugeChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, RadarComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([LineChart, BarChart, PieChart, RadarChart, HeatmapChart, GaugeChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, RadarComponent, CanvasRenderer])
const props = defineProps({ option: Object, label: String })
const motion = inject('motion')
const replay = inject('replay')
const element = ref()
let chart, observer, timer, index = -1, hovered = false, focused = false, width = 0, height = 0, enteringUntil = 0

// 原实例更新图形，保留真实的绘制入场与轮流强调。
function render() {
  if (!chart) return
  chart.clear()
  chart.setOption({ ...props.option, animation: motion.enabled.value, animationDuration: 2100, animationDurationUpdate: 450 }, { notMerge: true })
  index = -1
  enteringUntil = Date.now() + (motion.enabled.value ? 2200 : 0)
}
function pause(value, source = 'pointer') {
  if (source === 'focus') focused = value
  else hovered = value
  if (chart && (hovered || focused)) chart.dispatchAction({ type: 'downplay' })
}
onMounted(() => {
  chart = echarts.init(element.value, null, { renderer: 'canvas', devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2) })
  width = element.value.clientWidth; height = element.value.clientHeight
  render()
  observer = new ResizeObserver(() => {
    if (width === element.value.clientWidth && height === element.value.clientHeight) return
    width = element.value.clientWidth; height = element.value.clientHeight
    chart.resize()
  })
  observer.observe(element.value)
  timer = setInterval(() => {
    if (!motion.active.value || hovered || focused || Date.now() < enteringUntil) return
    const series = props.option.series?.[0]
    if (!series?.data?.length || series.type === 'gauge') return
    chart.dispatchAction({ type: 'downplay' })
    index = (index + 1) % series.data.length
    chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: index })
  }, 2400)
})
watch([() => props.option, replay, motion.enabled], render, { flush: 'post' })
watch(motion.active, active => { if (!chart) return; if (active) chart.getZr().animation.start(); else chart.getZr().animation.stop() })
onBeforeUnmount(() => { clearInterval(timer); observer?.disconnect(); chart?.dispose() })
</script>

<template><div ref="element" class="chart-view" role="img" :aria-label="label" tabindex="0" @mouseenter="pause(true)" @mouseleave="pause(false)" @focus="pause(true, 'focus')" @blur="pause(false, 'focus')"></div></template>
