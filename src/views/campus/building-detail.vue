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
    <p v-if="!level" class="visit-copy">{{ object.profile.tip }}</p>
    <div v-else class="level-tabs" aria-label="切换楼层">
      <button v-for="row in rows" :key="row.id" :aria-pressed="row.n === level.floor" :title="row.room" @click="$emit('select', row.id)">{{ row.n }}F</button>
    </div>
    <div class="building-kpis">
      <div><small><Users/>当前人数</small><b>{{ stats.people }}</b> 人</div>
      <div><small><Zap/>今日用电</small><b>{{ stats.kwh }}</b> kWh</div>
      <div><small><Cpu/>设备总数</small><b>{{ stats.devices.length }}</b> 台</div>
      <div><small><Gauge/>设备在线率</small><b>{{ stats.rate }}</b> %</div>
    </div>
    <template v-if="!level">
      <div class="row section-head"><h3><Layers3/>楼层分布</h3><small>{{ b.floors }} 层 · 点击探索</small></div>
      <button v-for="row in [...rows].reverse()" :key="row.id" class="building-subrow" @click="$emit('select', row.id)">
        <b>{{ row.n }}F</b>
        <span>{{ row.room }}<small>{{ row.people }} 人 · {{ row.kwh }} kWh · {{ row.devices.length }} 台</small></span>
        <strong :data-status="row.status">{{ row.status }}</strong><ChevronRight/>
      </button>
      <template v-if="issues.length && !paper">
        <div class="section-head"><h3><TriangleAlert/>需关注设备</h3></div>
        <button v-for="d in issues" :key="d.id" class="building-subrow" @click="$emit('select',d.id)">
          <span>{{ d.floor }}F · {{ d.name }}</span><strong :data-status="d.state">{{ d.state }}</strong><ChevronRight/>
        </button>
      </template>
    </template>
    <template v-else>
      <div class="row section-head"><h3><Cpu/>楼层设备分布</h3><small>{{ paper ? '点击进入 3D' : '点击定位设备' }}</small></div>
      <div class="type-breakdown">
        <span v-for="[name, count] in groups" :key="name">{{ name }} × {{ count }}</span>
      </div>
      <button v-for="d in level.devices" :key="d.id" class="building-subrow" @click="$emit('select',d.id)">
        <b :data-status="d.state"><component :is="icons[d.name]"/></b>
        <span>{{ d.name }}<small>{{ d.metric }} · {{ reading(d,tick) }}</small></span>
        <strong :data-status="d.state">{{ d.state }}</strong><ChevronRight/>
      </button>
    </template>
    <small class="sim-note">开放时间、空间分区及运行数据均为模拟</small>
  </section>
</template>

<style lang="scss">
.atlas .building-detail {
  --ok:#59e6bc;--warn:#ffb354;--muted:#b3c1d3;
  [data-status]{color:var(--ok);font-size:12px}
  [data-status="预警"]{color:var(--warn)}
  [data-status="离线"]{color:var(--muted)}
  [data-status="异常"]{color:#ff5168}
  .facility-meta small,.building-kpis small,h3 {display:flex;align-items:center;gap:5px}
  .facility-meta svg,.building-kpis svg {width:14px;height:14px}
  .visit-copy {margin:10px 0 13px;font-size:13px;line-height:1.7;color:var(--quiet)}
  .building-kpis {display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
  .building-kpis div {font-size:12px;color:var(--quiet);border:1px solid var(--rim);background:linear-gradient(128deg,var(--wash),transparent);padding:10px 12px;border-radius:10px}
  .building-kpis b {display:inline-block;font:600 23px/1.15 Arial;color:var(--ink);margin-top:6px}
  .section-head {margin:18px 0 6px}
  h3 svg {width:16px;height:16px;color:var(--tint)}
  .level-tabs {display:flex;gap:5px;margin:14px 0}
  .level-tabs button {flex:1;background:var(--wash);border:1px solid var(--rim);border-radius:7px;padding:8px 0;font-weight:600}
  .level-tabs [aria-pressed="true"] {color:white;background:var(--accent)}
  .building-subrow {width:100%;text-align:left;gap:10px;padding:10px 2px;border-bottom:1px solid var(--rim);font-size:13px}
  .building-subrow:hover {background:var(--wash)}
  .building-subrow b {display:grid;place-items:center;width:34px;height:34px;background:var(--wash);border-radius:9px}
  .building-subrow b:not([data-status]) {color:var(--tint)}
  .building-subrow span {flex:1}
  .building-subrow span small {display:block;margin-top:4px;font-size:11px;font-variant-numeric:tabular-nums}
  .building-subrow>svg {color:var(--quiet);width:14px}
  .type-breakdown {display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
  .type-breakdown span {padding:6px 9px;border-radius:6px;font-size:12px;background:var(--wash)}
  .sim-note {font-size:11px;display:block;margin-top:12px}
}
.atlas.paper .building-detail {--ok:#137255;--warn:#b45416;--muted:#525f6f}
</style>
