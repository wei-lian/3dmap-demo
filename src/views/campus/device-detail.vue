<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import {
  Activity, ArrowUpRight, Cable, ChevronRight, Focus, History, MapPin,
  Network, PlugZap, RadioTower, Unplug, Wrench, X,
} from 'lucide-vue-next'
import { statuses } from './models.js'
import { samples, sampleInterval, trendOption, windows } from './device-history.js'

const ChartView = defineAsyncComponent(() => import('../../components/chart-view.vue'))
const props = defineProps({
  device: { type: Object, required: true },
  building: { type: Object, required: true },
  tick: { type: Number, required: true },
})
const emit = defineEmits(['locate', 'select'])
const offline = computed(() => props.device.state === '离线')
const color = computed(() => statuses[props.device.state])
const epoch = Date.now() - props.tick * sampleInterval
const live = computed(() => samples(props.device, offline.value ? 0 : props.tick, epoch))
const current = computed(() => live.value.at(-1))
const trend = computed(() => trendOption(props.device, live.value, color.value))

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
const chart = computed(() => trendOption(props.device, history.value, color.value, true))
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
  <section class="device-detail">
    <div class="identity">
      <code>{{ device.id }}</code>
      <b class="signal">{{ device.state }}</b>
    </div>
    <div class="address">
      <span><MapPin/>{{ building.name }} · {{ device.floor }}F</span>
      <button class="locate" @click="emit('locate')"><Focus/>定位设备</button>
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
        <rect x="2" y="2" width="116" height="64" rx="4" fill="#113856" stroke="#6599b7"/>
        <path d="M2 28H25M35 28H54M66 28H85M95 28H118M42 2V28M78 2V28M60 42V66" stroke="#517fa1" fill="none" stroke-width="2"/>
        <path d="M8 35H112" stroke="#81abc2" stroke-dasharray="2 4"/>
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
        <small>{{ d.state }}</small><ChevronRight/>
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
  --led: v-bind(color);
  --link: #78e4ff;
  --line: #89caf02e;
  color: #e6f6ff;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
  padding-top: 8px;
  code { color: #a3c5dc; font: 12px/1.5 Consolas, monospace; overflow-wrap: anywhere }
  small { font-size: 12px; color: #9fbfd7 }
  button { background: transparent; font-size: 12px; gap: 5px; color: var(--link) }
  button:hover { color: white }
  button svg, span svg, .caption svg { width: 15px; height: 15px; flex: none }
  .identity, .address, .trend-heading, .dialog-title, .filter, .circuit li {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .signal {
    display: flex; align-items: center; color: var(--led); gap: 6px; flex: none;
    &::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; box-shadow: 0 0 9px currentColor }
  }
  .address {
    margin: 9px 0 12px;
    span { display: flex; align-items: center; gap: 5px; font-size: 12px }
    svg { color: var(--link) }
    .locate { padding: 6px 8px; border-radius: 7px; border: 1px solid #55c8ed50; background: #108cb22b; flex: none }
    .locate:hover { background: #1492c059 }
  }
  .readings {
    display: grid; grid-template-columns: 1fr 1.15fr; padding: 13px 0 10px;
    border: 1px solid var(--line); border-radius: 10px;
    background: radial-gradient(ellipse at 0 0, #199cb529, transparent 85%), #1c4e7926;
    > div { font: 12px/1.2 Arial, sans-serif; color: #9fc1d8; padding-left: 12px }
    > div + div { border-left: 1px solid var(--line) }
    > div:first-child b { color: var(--led) }
    span { display: flex; align-items: center; gap: 4px; margin-bottom: 7px; font-family: 'Microsoft YaHei', sans-serif }
    b { color: white; font: 600 26px/32px Arial, sans-serif; letter-spacing: -.6px; margin-right: 2px }
    b.missing { font: 500 15px/32px 'Microsoft YaHei', sans-serif }
  }
  .note { font-size: 12px; color: var(--led); margin: 7px 0 15px }
  .trend-heading {
    border-top: 1px solid var(--line); padding-top: 11px;
    strong { font-size: 14px }
    small { font-weight: 400 }
    button { padding: 5px 0 }
  }
  .plot { height: 106px; margin-top: 3px }
  .caption { display: flex; align-items: center; gap: 6px; margin: 7px 0 15px; color: #9fbfd7; font-size: 12px }
  .detail-tabs {
    display: grid; grid-template-columns: repeat(4, 1fr); border-block: 1px solid var(--line);
    button { flex-direction: column; gap: 5px; padding: 10px 0 8px; color: #9ebdd6; border-bottom: 2px solid transparent }
    button svg { width: 18px; height: 18px }
    button[aria-pressed="true"] { background: linear-gradient(transparent, #28c5eb1c); border-bottom-color: #5ee7ff; color: #7ae7ff }
    button:hover { color: #fff }
  }
  .location {
    padding-top: 14px; display: flex; align-items: center; gap: 13px;
    svg { width: 39%; flex: none }
    small, code { display: block; margin-top: 3px }
  }
  .circuit {
    padding-top: 13px;
    strong { display: block; font-family: Consolas, monospace; color: var(--link) }
    ul { margin-top: 9px; padding-left: 8px; border-left: 1px solid #59b6d4 }
    li { padding: 4px 0 }
  }
  .service {
    li { display: grid; grid-template-columns: 44px 1fr auto; align-items: center; gap: 8px; padding: 11px 0; font-size: 12px }
    li + li { border-top: 1px solid var(--line) }
    span:last-child { color: #6de6c1 }
    span.pending { color: #ffbb6b }
  }
  .related {
    button { display: flex; width: 100%; text-align: left; justify-content: flex-start; padding: 10px 1px; color: #e1f1ff; font-size: 13px }
    button + button { border-top: 1px solid var(--line) }
    button:hover { color: var(--link); background: #72d6eb0c }
    code { display: block; font-size: 11px }
    small { margin-left: auto; flex: none }
  }
  .history-dialog {
    background: radial-gradient(ellipse at 15% -15%, #133c5d, transparent 65%), #091b31;
    color: #e7f7ff; padding: 22px 25px; border-radius: 18px; border: 1px solid #75d6fa5e;
    width: min(640px, calc(100vw - 24px)); max-height: 92dvh; overflow: auto; margin: auto;
    box-shadow: 0 16px 72px #041127ab; scrollbar-width: thin; scrollbar-color: #396780 transparent;
    &::backdrop { background: #020b1ad1; backdrop-filter: blur(4px) }
    .dialog-title { margin-bottom: 4px }
    .dialog-title button { width: 32px; height: 32px; border-radius: 8px; background: #92ccff12; color: #daedfa }
    .dialog-title button:hover { background: #92ccff30 }
    h2 { font-size: 19px }
    .filter {
      margin: 20px 0 15px; flex-wrap: wrap;
      div { display: flex; border-radius: 8px; padding: 3px; background: #030c2159 }
      button { padding: 5px 12px; color: #bbd2e5; border-radius: 6px }
      button:hover { color: white }
      button[aria-pressed="true"] { background: #156c9a; color: white }
    }
    .summary {
      display: grid; grid-template-columns: repeat(3, 1fr); background: #61c8ef0d; color: #adc2d7;
      border-block: 1px solid var(--line); text-align: center; padding: 12px 0;
      > div + div { border-left: 1px solid var(--line) }
      b { font: 600 20px/1.4 Arial, sans-serif; color: #f1faff; margin-left: 4px }
    }
    .history-plot { height: clamp(110px, 23dvh, 200px); margin: 12px 0 0 }
    .table-scroll { max-height: 24dvh; overflow: auto; scrollbar-width: thin; scrollbar-color: #396780 transparent }
    table { width: 100%; border-spacing: 0; text-align: right; white-space: nowrap }
    th, td { padding: 8px 9px; font-weight: 400; border-bottom: 1px solid var(--line) }
    th { color: #bad8ef; position: sticky; top: 0; background: #143553 }
    td:first-child, th:first-child { text-align: left }
    tbody tr:hover { background: #1a52724f }
    td:last-child { color: #69eac1 }
    td.pending { color: #ffbb6b }
  }
  @media (max-width: 490px) {
    .history-dialog {
      padding: 13px;
      h2 { font-size: 16px }
      .summary { font-size: 12px; padding: 8px 0 }
      .summary b { display: block; margin-left: 0; font-size: 18px }
      table { font-size: 11px }
      th, td { padding: 7px 3px }
    }
  }
}
</style>
