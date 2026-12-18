<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import {
  Activity, ArrowUpRight, Cable, ChevronRight, Focus, History, MapPin,
  Network, PlugZap, RadioTower, Unplug, Wrench, X,
} from 'lucide-vue-next'
import { samples, sampleInterval, trendOption, windows } from './device-history.js'

const ChartView = defineAsyncComponent(() => import('../../components/chart-view.vue'))
const props = defineProps({
  device: { type: Object, required: true },
  building: { type: Object, required: true },
  tick: { type: Number, required: true },
  paper: Boolean,
})
const emit = defineEmits(['locate', 'select'])
const offline = computed(() => props.device.state === '离线')
// 深浅底色分别使用高对比度色值，手绘模式无需加载三维模型。
const statuses = computed(() => props.paper
  ? { 在线: '#096d52', 预警: '#a7480d', 异常: '#b51e36', 离线: '#48596d' }
  : { 在线: '#35f3bd', 预警: '#ffae41', 异常: '#ff5168', 离线: '#b3c1d3' })
const color = computed(() => statuses.value[props.device.state])
const epoch = Date.now() - props.tick * sampleInterval
const live = computed(() => samples(props.device, offline.value ? 0 : props.tick, epoch))
const current = computed(() => live.value.at(-1))
function plotOptions(rows, expanded = false) {
  const option = trendOption(props.device, rows, color.value, expanded)
  const label = { fontSize: expanded ? 14 : 13, color: props.paper ? '#45675f' : '#acc6dd' }
  Object.assign(option.xAxis.axisLabel, label)
  Object.assign(option.yAxis.axisLabel, label)
  option.grid = { left: 43, right: 34, top: 14, bottom: 28 }
  option.tooltip.textStyle.fontSize = 14
  if (props.paper) option.yAxis.splitLine.lineStyle.color = '#45675f40'
  return option
}
const trend = computed(() => plotOptions(live.value))

const tabs = [
  { id: 'location', name: '设备位置', icon: MapPin },
  { id: 'circuit', name: '所属回路', icon: Cable },
  { id: 'service', name: '维修记录', icon: Wrench },
  { id: 'related', name: '关联设备', icon: Network },
]
const tab = ref('location')
const floor = computed(() => props.building.levels.find(f => f.floor === props.device.floor))
const circuit = computed(() => props.building.id.toUpperCase() + '-DB-' + String(props.device.floor).padStart(2, '0'))
const circuitKwh = computed(() => floor.value.devices.reduce((sum, d) => sum + d.kwh, 0))
const related = computed(() => props.building.devices.filter(d =>
  d.id !== props.device.id && (d.floor === props.device.floor || d.name === props.device.name)
).sort((a, b) => Math.abs(a.floor - props.device.floor) - Math.abs(b.floor - props.device.floor)))

// 模拟保养记录按设备类型生成，异常工单与当前状态对应。
const service = computed(() => {
  const d = props.device
  const items = {
    环境监测仪: '校准温度探头，复测通信质量',
    智能电表: '紧固接线端子，核对电表读数',
    新风机组: '更换滤芯，检查风机轴承',
    网络机柜: '清理风扇防尘网，检查接地',
  }
  const records = [
    { date: '7 天前', task: items[d.name] || '例行设备保养', state: '已完成' },
    { date: '30 天前', task: '检查供电和数据采集链路', state: '已完成' },
  ]
  if (d.state !== '在线') {
    records.unshift({ date: '今日', task: offline.value ? '恢复通信并核对采集记录' : '排查' + d.metric + '异常', state: '待处理' })
  }
  return records
})

const dialog = ref()
const snapshot = ref(null)
const selectedWindow = ref(0)
const history = computed(() => samples(props.device, snapshot.value, epoch, windows[selectedWindow.value]))
const chart = computed(() => plotOptions(history.value, true))
const summary = computed(() => {
  const values = history.value.map(row => row.value)
  return {
    最低: Math.min(...values), 平均: values.reduce((sum, val) => sum + val, 0) / values.length, 最高: Math.max(...values),
  }
})

// 打开时冻结采集时刻，切换统计区间时不随下一次刷新移动。
function openHistory() {
  selectedWindow.value = 0
  snapshot.value = props.tick
  dialog.value.showModal()
}

watch(() => props.device.id, () => {
  dialog.value?.close()
  tab.value = 'location'
})
</script>

<template>
  <section class="device-detail" :class="{ 'paper-device': paper }">
    <div class="identity">
      <code>{{ device.id }}</code>
      <b class="signal">{{ device.state }}</b>
    </div>
    <div class="address">
      <span><MapPin/>{{ building.name }} · {{ device.floor }}F</span>
      <button class="locate" @click="emit('locate')"><Focus/>{{ paper ? '定位建筑' : '定位设备' }}</button>
    </div>

    <div class="readings">
      <div>
        <span><Unplug v-if="offline"/><Activity v-else/>{{ device.metric }}</span>
        <b v-if="offline" class="missing">暂无读数</b>
        <div v-else><b>{{ current.value.toFixed(1) }}</b> {{ device.unit }}</div>
      </div>
      <div>
        <span><PlugZap/>今日累计用电</span>
        <b>{{ device.kwh }}</b> kWh
      </div>
    </div>
    <p class="note">
      <template v-if="offline">通信中断，保留上次累计电量和离线前记录</template>
      <template v-else>预警阈值 {{ device.limit }} {{ device.unit }} · {{ current.value > device.limit ? '读数超限' : '读数正常' }}</template>
    </p>

    <div class="trend-heading">
      <strong>{{ offline ? '离线前趋势' : '运行趋势' }} <small>/ {{ device.unit }}</small></strong>
      <button @click="openHistory"><History/>历史数据<ArrowUpRight/></button>
    </div>
    <div class="plot">
      <ChartView :option="trend" :label="device.name + device.metric + '模拟趋势'"/>
    </div>
    <small class="caption"><RadioTower/>模拟数据 · {{ offline ? '归档于 ' + current.time : '近 1 分钟 · 每 5 秒采样' }}</small>

    <div class="detail-tabs" role="group" aria-label="设备档案">
      <button v-for="item in tabs" :key="item.id" :aria-pressed="tab === item.id" @click="tab = item.id">
        <component :is="item.icon"/>{{ item.name }}
      </button>
    </div>
    <div v-if="tab === 'location'" class="location">
      <svg viewBox="0 0 120 68" role="img" :aria-label="device.floor + ' 层设备位置示意'">
        <rect x="2" y="2" width="116" height="64" rx="4" fill="var(--wash)" stroke="var(--quiet)"/>
        <path d="M2 28H25M35 28H54M66 28H85M95 28H118M42 2V28M78 2V28M60 42V66" stroke="var(--quiet)" opacity=".65" fill="none" stroke-width="2"/>
        <path d="M8 35H112" stroke="var(--quiet)" stroke-dasharray="2 4"/>
        <g v-for="d in floor.devices" :key="d.id"
          :transform="'translate(' + (60 + 116 * d.x / building.w) + ' ' + (34 + 64 * d.z / building.d) + ')'">
          <circle v-if="device.id === d.id" r="9" fill="none" :stroke="color"/>
          <circle r="4" :fill="statuses[d.state]" :stroke="device.id === d.id ? 'white' : 'none'"/>
        </g>
      </svg>
      <div>
        <strong>{{ device.floor }}F · {{ device.x < 0 ? '西' : '东' }}侧机位</strong>
        <small>楼层局部坐标示意</small>
        <code>X {{ device.x.toFixed(1) }}　Z {{ device.z.toFixed(1) }}</code>
      </div>
    </div>
    <div v-else-if="tab === 'circuit'" class="circuit">
      <strong>{{ circuit }}</strong>
      <small>{{ device.floor }}F 配电箱 · {{ floor.devices.length }} 台 · 累计 {{ circuitKwh }} kWh</small>
      <ul>
        <li v-for="d in floor.devices" :key="d.id">
          <span>{{ d.name }}{{ d.id === device.id ? '（当前）' : '' }}</span>
          <span>{{ d.kwh }} kWh</span>
        </li>
      </ul>
    </div>
    <ul v-else-if="tab === 'service'" class="service">
      <li v-for="item in service" :key="item.date">
        <small>{{ item.date }}</small>
        <span>{{ item.task }}</span>
        <span :class="{ pending: item.state === '待处理' }">{{ item.state }}</span>
      </li>
    </ul>
    <div v-else class="related">
      <button v-for="d in related" :key="d.id" @click="emit('select', d)">
        <span>{{ d.name }} · {{ d.floor }}F<code>{{ d.id }}</code></span>
        <small :style="{ color: statuses[d.state] }">{{ d.state }}</small><ChevronRight/>
      </button>
      <small v-if="!related.length">楼内暂无同层或同类设备</small>
    </div>

    <dialog ref="dialog" class="history-dialog" aria-labelledby="history-title" @close="snapshot = null">
      <div class="dialog-title">
        <h2 id="history-title">{{ device.name }} · 历史数据</h2>
        <button aria-label="关闭历史数据" @click="dialog.close()"><X/></button>
      </div>
      <small>{{ building.name }} · {{ device.floor }}F　{{ device.id }}</small>
      <template v-if="snapshot !== null">
        <div class="filter">
          <strong>{{ device.metric }} / {{ device.unit }}</strong>
          <div role="group" aria-label="历史时间范围">
            <button v-for="(item, i) in windows" :key="item.label" :aria-pressed="i === selectedWindow" @click="selectedWindow = i">{{ item.label }}</button>
          </div>
        </div>
        <div class="summary">
          <div v-for="(val, key) in summary" :key="key">{{ key }} <b>{{ val.toFixed(1) }}</b></div>
        </div>
        <div class="history-plot">
          <ChartView :option="chart" :label="device.name + '历史' + device.metric + '曲线'"/>
        </div>
        <p class="caption">模拟{{ offline ? '离线前存档' : '快照' }} · 截至 {{ history.at(-1).time }} · {{ history.length }} 条</p>
        <div class="table-scroll" tabindex="0" role="region" aria-label="历史读数">
          <table>
            <thead><tr><th>采样时间</th><th>读数 / {{ device.unit }}</th><th>阈值</th><th>判断</th></tr></thead>
            <tbody>
              <tr v-for="row in history.slice().reverse()" :key="row.time">
                <td>{{ row.time }}</td><td>{{ row.value.toFixed(1) }}</td><td>{{ device.limit }}</td>
                <td :class="{ pending: row.value > device.limit }">{{ row.value > device.limit ? '超限' : '正常' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </dialog>
  </section>
</template>

<style scoped lang="scss">
.device-detail {
  container: device / inline-size;
  --led: v-bind(color);
  --muted: #acc6dd;
  --success: #6de6c1;
  --warning: #ffbb6b;
  --dialog: #091b31;
  --table-heading: #143553;
  &.paper-device {
    --muted: #466960;
    --success: #096d52;
    --warning: #a7480d;
    --dialog: #fffdf4;
    --table-heading: #e9efde;
  }
  color: var(--ink);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
  code { color: var(--muted); font: 14px/1.5 Consolas, monospace; overflow-wrap: anywhere }
  small { font-size: 14px; color: var(--muted) }
  button { background: transparent; font-size: 15px; gap: 6px; color: var(--tint) }
  button:hover { color: var(--ink) }
  button svg, span svg, .caption svg { width: 17px; height: 17px; flex: none }
  .identity, .address, .trend-heading, .dialog-title, .filter, .circuit li {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .signal {
    display: flex; align-items: center; color: var(--led); gap: 7px; flex: none;
    &::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor }
  }
  .address {
    margin: 10px 0 14px;
    span { display: flex; align-items: center; gap: 6px; font-size: 15px }
    svg { color: var(--tint) }
    .locate { min-height: 40px; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--rim); background: var(--wash); flex: none }
    .locate:hover { border-color: var(--tint) }
  }
  .readings {
    display: grid; grid-template-columns: 1fr 1.15fr; padding: 15px 0 13px;
    border: 1px solid var(--rim); border-radius: 12px;
    background: radial-gradient(ellipse at 0 0, var(--wash), transparent 85%), var(--wash);
    > div { font: 15px/1.3 Arial, sans-serif; color: var(--muted); padding-left: 15px }
    > div + div { border-left: 1px solid var(--rim) }
    > div:first-child b { color: var(--led) }
    span { display: flex; align-items: center; gap: 5px; margin-bottom: 7px; font-family: 'Microsoft YaHei', sans-serif }
    b { color: var(--ink); font: 600 34px/1.15 Arial, sans-serif; letter-spacing: -.5px; margin-right: 3px }
    b.missing { font: 500 18px/39px 'Microsoft YaHei', sans-serif }
  }
  .note { font-size: 15px; color: var(--led); margin: 9px 0 16px }
  .trend-heading {
    border-top: 1px solid var(--rim); padding-top: 8px;
    strong { font-size: 18px }
    small { font-weight: 400 }
    button { min-height: 40px; padding: 5px 0 }
  }
  .plot { height: 145px; margin-top: 3px }
  .caption { display: flex; align-items: center; gap: 6px; margin: 7px 0 16px; color: var(--muted); font-size: 14px }
  .detail-tabs {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-block: 1px solid var(--rim);
    button { flex-direction: column; gap: 6px; padding: 12px 0 10px; color: var(--muted); border-bottom: 2px solid transparent }
    button svg { width: 21px; height: 21px }
    button[aria-pressed="true"] { background: linear-gradient(transparent, var(--wash)); border-bottom-color: var(--tint); color: var(--tint) }
    button:hover { color: var(--ink) }
  }
  .location {
    padding-top: 16px; display: flex; align-items: center; gap: 16px;
    svg { width: 39%; flex: none }
    small, code { display: block; margin-top: 4px }
  }
  .circuit {
    padding-top: 15px;
    strong { display: block; font-family: Consolas, monospace; color: var(--tint) }
    ul { margin-top: 9px; padding-left: 10px; border-left: 2px solid var(--tint) }
    li { padding: 5px 0 }
  }
  .service {
    li { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; padding: 12px 0; font-size: 15px }
    li + li { border-top: 1px solid var(--rim) }
    span:last-child { color: var(--success) }
    span.pending { color: var(--warning) }
  }
  .related {
    button { display: flex; width: 100%; text-align: left; justify-content: flex-start; padding: 12px 1px; color: var(--ink); font-size: 16px }
    button + button { border-top: 1px solid var(--rim) }
    button:hover { color: var(--tint); background: var(--wash) }
    code { display: block; margin-top: 3px }
    small { margin-left: auto; flex: none }
  }
  @container device (max-width: 345px) {
    .identity code, .location code, .related code { font-size: 13px }
    .identity .signal, .address span, .address .locate, .note, .caption, .trend-heading button,
    .service li, .detail-tabs button, .circuit, .location, .related button { font-size: 14px }
    .address .locate { padding: 6px 8px; min-height: 38px }
    .readings > div { font-size: 13px; padding-left: 10px }
    .readings b { font-size: 28px }
    .readings b.missing { font-size: 16px; line-height: 32px }
    .trend-heading strong { font-size: 16px }
    .plot { height: 122px }
    .detail-tabs button { padding: 10px 0 8px; gap: 5px }
    .location { gap: 10px }
  }
  @container device (max-width: 288px) {
    .detail-tabs button, .address span, .address .locate { font-size: 13px }
    .location code { font-size: 12px }
  }
  .history-dialog {
    position: fixed; inset: 0; background: linear-gradient(130deg, var(--wash), transparent 55%), var(--dialog);
    color: var(--ink); padding: 24px 28px; border-radius: 18px; border: 1px solid var(--rim);
    width: min(720px, calc(100vw - 24px)); max-height: 92dvh; overflow: auto; margin: auto;
    box-shadow: 0 16px 72px #04112780; scrollbar-width: thin; scrollbar-color: var(--rim) transparent;
    &::backdrop { background: #020b1aa6; backdrop-filter: blur(4px) }
    .dialog-title { margin-bottom: 5px }
    .dialog-title button { width: 38px; height: 38px; border-radius: 9px; background: var(--wash); color: var(--ink) }
    .dialog-title button:hover { color: var(--tint) }
    h2 { font-size: 22px }
    .filter {
      margin: 20px 0 15px; flex-wrap: wrap;
      div { display: flex; border-radius: 10px; padding: 3px; background: var(--wash) }
      button { min-height: 38px; padding: 6px 13px; color: var(--muted); border-radius: 7px }
      button:hover { color: var(--ink) }
      button[aria-pressed="true"] { background: var(--accent); color: white }
    }
    .summary {
      display: grid; grid-template-columns: repeat(3, 1fr); background: var(--wash); color: var(--muted);
      border-block: 1px solid var(--rim); text-align: center; padding: 12px 0;
      > div + div { border-left: 1px solid var(--rim) }
      b { font: 600 25px/1.4 Arial, sans-serif; color: var(--ink); margin-left: 5px }
    }
    .history-plot { height: clamp(140px, 24dvh, 240px); margin: 14px 0 0 }
    .table-scroll { max-height: 25dvh; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--rim) transparent }
    table { width: 100%; border-spacing: 0; text-align: right; white-space: nowrap; font-size: 15px }
    th, td { padding: 9px 11px; font-weight: 400; border-bottom: 1px solid var(--rim) }
    th { color: var(--muted); position: sticky; top: 0; background: var(--table-heading) }
    td:first-child, th:first-child { text-align: left }
    tbody tr:hover { background: var(--wash) }
    td:last-child { color: var(--success) }
    td.pending { color: var(--warning) }
  }
  @media (max-width: 490px) {
    .history-dialog {
      padding: 13px;
      h2 { font-size: 17px }
      .filter button { font-size: 14px; padding: 5px 9px }
      .summary { font-size: 13px; padding: 8px 0 }
      .summary b { display: block; margin-left: 0; font-size: 20px }
      table { font-size: 13px }
      th, td { padding: 7px 3px }
    }
  }
}
</style>
