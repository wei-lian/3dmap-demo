<script setup>
import { computed } from 'vue'
import { ChevronRight, Users, Zap, Gauge, Cpu, Fan, Server, Thermometer, Clock3, Layers3, TriangleAlert } from 'lucide-vue-next'
import { reading, summarize } from './campus-data.js'

const props = defineProps({ object: Object, tick: Number, paper: Boolean })
defineEmits(['select'])
const b = computed(() => props.object.building)
const level = computed(() => props.object.level)
const buildingId = computed(() => level.value ? props.object.parent : props.object.id)
const stats = computed(() => summarize(level.value ? [level.value] : b.value.levels, props.tick))
const rows = computed(() => b.value.levels.map(f => ({
  ...summarize([f], props.tick), n: f.floor, id: buildingId.value + ':' + f.floor, room: props.object.profile.rooms[f.floor - 1]
})))
const issues = computed(() => stats.value.devices.filter(d => d.state !== '在线'))
const groups = computed(() => {
  const result = new Map()
  for (const d of stats.value.devices) result.set(d.name, (result.get(d.name) || 0) + 1)
  return Array.from(result)
})
const icons = { 环境监测仪: Thermometer, 智能电表: Gauge, 新风机组: Fan, 网络机柜: Server }
</script>

<template>
  <section class="building-detail">
    <div class="row facility-meta">
      <strong :data-status="stats.status">{{ level ? object.room : b.type }} · {{ stats.status === '正常' ? '运行正常' : '设备' + stats.status }}</strong>
      <small><Clock3/>{{ object.profile.hours }}</small>
    </div>
    <slot/>
    <small v-if="b.wings&&b.id==='library'" class="sim-note">分馆在一、二层，监测数据为13号楼整楼演示。</small>
    <p v-if="!level && !paper" class="visit-copy">{{ object.profile.tip }}</p>
    <div v-if="level" class="level-tabs" aria-label="切换楼层">
      <button v-for="row in rows" :key="row.id" :aria-pressed="row.n === level.floor" :title="row.room" @click="$emit('select', row.id)">{{ row.n }}F</button>
    </div>
    <div class="building-kpis">
      <div><small><Users/>当前人数</small><b>{{ stats.people }}</b> 人</div>
      <div><small><Zap/>今日用电</small><b>{{ stats.kwh }}</b> kWh</div>
      <div><small><Cpu/>设备总数</small><b>{{ stats.devices.length }}</b> 台</div>
      <div><small><Gauge/>设备在线率</small><b>{{ stats.rate }}</b> %</div>
    </div>
    <template v-if="!level">
      <div class="row section-head"><h3><Layers3/>{{ b.wings ? '模拟楼层' : '楼层分布' }}</h3><small>{{ b.floors }} 层 · 点击探索</small></div>
      <button v-for="row in [...rows].reverse()" :key="row.id" class="building-subrow" @click="$emit('select', row.id)">
        <b>{{ row.n }}F</b>
        <span>{{ row.room }}<small>{{ row.people }} 人 · {{ row.kwh }} kWh · {{ row.devices.length }} 台</small></span>
        <strong :data-status="row.status">{{ row.status }}</strong><ChevronRight/>
      </button>
      <template v-if="issues.length">
        <div class="section-head"><h3><TriangleAlert/>需关注设备</h3></div>
        <button v-for="d in issues" :key="d.id" class="building-subrow" @click="$emit('select',d.id)">
          <span>{{ d.floor }}F · {{ d.name }}</span><strong :data-status="d.state">{{ d.state }}</strong><ChevronRight/>
        </button>
      </template>
    </template>
    <template v-else>
      <div class="row section-head"><h3><Cpu/>楼层设备分布</h3><small>{{ paper ? '点击查看设备' : '点击定位设备' }}</small></div>
      <div class="type-breakdown">
        <span v-for="[name, count] in groups" :key="name">{{ name }} × {{ count }}</span>
      </div>
      <button v-for="d in level.devices" :key="d.id" class="building-subrow" @click="$emit('select',d.id)">
        <b :data-status="d.state"><component :is="icons[d.name]"/></b>
        <span>{{ d.name }}<small>{{ d.metric }} · {{ reading(d,tick) }}</small></span>
        <strong :data-status="d.state">{{ d.state }}</strong><ChevronRight/>
      </button>
    </template>
    <small v-if="b.wings" class="sim-note">楼层、房间与设备均为模拟，实际使用以现场为准。</small>
    <small v-else class="sim-note">开放时间、空间分区及运行数据均为模拟</small>
  </section>
</template>

<style lang="scss">
.atlas .building-detail {
  container: building / inline-size;
  --ok: #59e6bc; --warn: #ffb354; --fault: #ff7184; --muted: #b3c1d3;
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  small { font-size: 14px }
  [data-status] { color: var(--ok); font-size: 15px }
  [data-status="预警"] { color: var(--warn) }
  [data-status="离线"] { color: var(--muted) }
  [data-status="异常"] { color: var(--fault) }
  .facility-meta, .section-head { flex-wrap: wrap }
  .facility-meta small, .building-kpis small, h3 { display: flex; align-items: center; gap: 6px }
  .facility-meta svg, .building-kpis svg { width: 17px; height: 17px }
  .visit-copy { margin: 12px 0; font-size: 15px; line-height: 1.7; color: var(--quiet) }
  .building-kpis {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 16px 0;
    div {
      border: 1px solid var(--rim); background: linear-gradient(128deg,var(--wash),transparent);
      padding: 13px 15px; border-radius: 12px; font-size: 14px; color: var(--quiet);
    }
    b { display: inline-block; font: 600 32px/1.1 Arial, sans-serif; color: var(--ink); margin: 7px 3px 0 0 }
  }
  .section-head { margin: 20px 0 5px }
  h3 { font-size: 18px }
  h3 svg { width: 19px; height: 19px; color: var(--tint) }
  .level-tabs {
    display: flex; gap: 6px; margin: 16px 0;
    button {
      flex: 1; background: var(--wash); border: 1px solid var(--rim); border-radius: 9px;
      min-height: 44px; font-size: 16px; font-weight: 600;
    }
    button:hover { border-color: var(--tint) }
    [aria-pressed="true"] { color: white; background: var(--accent) }
  }
  .building-subrow {
    width: 100%; text-align: left; gap: 12px; padding: 11px 3px; min-height: 46px;
    border-bottom: 1px solid var(--rim); font-size: 16px; line-height: 1.4;
    &:hover, &:focus-visible { background: var(--wash) }
    b {
      display: grid; place-items: center; flex: none; width: 42px; height: 42px;
      background: var(--wash); border-radius: 10px;
    }
    b:not([data-status]) { color: var(--tint) }
    b svg { width: 21px; height: 21px }
    span { flex: 1; font-weight: 600 }
    span small { display: block; margin-top: 3px; font-weight: 400 }
    strong { padding: 3px 8px; border-radius: 6px; background: color-mix(in srgb, currentColor 10%, transparent) }
    > svg { color: var(--quiet); width: 17px }
  }
  .type-breakdown {
    display: flex; gap: 7px; flex-wrap: wrap; margin: 12px 0 6px;
    span { padding: 7px 11px; border-radius: 7px; font-size: 14px; background: var(--wash) }
  }
  .sim-note { font-size: 13px; display: block; margin-top: 15px }
  @container building (max-width: 345px) {
    small, .type-breakdown span { font-size: 13px }
    .facility-meta strong, .visit-copy { font-size: 14px }
    .level-tabs { margin: 11px 0; gap: 4px }
    .level-tabs button { min-height: 40px; font-size: 15px }
    .building-kpis { gap: 7px; margin: 11px 0 }
    .building-kpis div { padding: 9px 10px; font-size: 13px }
    .building-kpis b { font-size: 27px; margin-top: 5px }
    .building-subrow { gap: 7px; padding: 9px 1px; font-size: 15px }
    .building-subrow b { width: 36px; height: 36px }
    .building-subrow strong { font-size: 13px; padding: 3px 5px }
    .section-head { margin-top: 16px }
    h3 { font-size: 16px }
    .sim-note { font-size: 12px }
  }
  @container building (max-width: 288px) {
    .building-subrow span small { font-size: 12px }
    .building-subrow > svg { width: 12px }
  }
}
.atlas.paper .building-detail { --ok: #10654b; --warn: #99420f; --fault: #b51e36; --muted: #465567 }
</style>
