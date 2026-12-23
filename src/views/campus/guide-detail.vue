<script setup>
import { computed, ref, watch } from 'vue'
import { ChevronRight, Footprints, MapPin, MapPinned, Route, Signpost, Flag, Milestone, Plus, Compass } from 'lucide-vue-next'
import { itineraries } from './campus-data.js'
import { nearbyPlaces } from './nearby.js'
import { segmentCourse } from './navigation/streets.js'
import SpatialPanel from './spatial-panel.vue'
import PaperBuilding from './paper-building.vue'
import { postcard } from './nanshan/paper-architecture.js'
import BuildingDetail from './building-detail.vue'
import DeviceDetail from './device-detail.vue'

const props = defineProps({
  object: Object, parent: Object, campus: Object, explorer: Object, tick: Number,
  available: Array, here: String, last: String, first: String
})
const emit = defineEmits(['close', 'back', 'locate', 'select', 'depart', 'via', 'start', 'end', 'tour'])
const around = ref(false)
const nearby = computed(() => nearbyPlaces(props.campus, props.explorer, props.object))
const site = computed(() => props.object.site)
const profile = computed(() => props.object.profile)
// 次要楼栋复用自身轮廓，不挂接其他楼宇的模拟监测。
const card = computed(() => {
  if (props.object.building?.wings) return postcard(props.object.building)
  if (site.value?.wing && props.object.type==='poi') {
    return postcard({id:site.value.id,wings:props.campus.wings.filter(v=>v.id===site.value.id)})
  }
  return null
})
const canPlan = computed(() => ['building','poi','facility'].includes(props.object.type))
const categories = { building: '校园建筑', facility: '校园服务', poi: '景点导览', road: '步行路网', junction: '步行路口', hotspot: '人员热区' }
const course=computed(()=>segmentCourse(props.campus,props.object.index))
const roadEnd = id => props.explorer.getObjectInfo(props.explorer.idOf(props.campus.places[id] ? id : 'junction:' + id))
watch(() => props.object.id, () => { around.value = false })
</script>
<template>
  <SpatialPanel :title="site?.outside ? object.name+' · 校外示意' : object.name" :category="card?'校园建筑':categories[object.type]"
    :back-label="parent ? '返回 ' + parent.name : '返回导览'" :locate="object.type !== 'device'"
    @close="emit('close')" @back="emit('back')" @locate="emit('locate')">
    <section class="guide-detail">
      <DeviceDetail v-if="object.type==='device'" paper :device="object.device" :building="object.building" :tick="tick"
        @locate="emit('locate')" @select="d=>emit('select',d.id)"/>
      <template v-else-if="object.type==='road'">
        <h3>{{ object.segment }}</h3>
        <p v-if="course">{{course.type}} · 路段走向 {{course.axis}}</p>
        <p>步行约 {{ object.meters }} 米 · {{ Math.max(1,Math.ceil(object.meters/70)) }} 分钟</p>
        <button v-for="id in object.ends" :key="id" class="near-place" @click="emit('select',roadEnd(id).id)">
          <MapPin/>{{ roadEnd(id).name }}<ChevronRight/>
        </button>
      </template>
      <template v-else>
        <div v-if="object.type==='building'||card" class="postcard">
          <svg v-if="card" :viewBox="card.viewBox" role="img" stroke-linejoin="round" stroke-linecap="round" :aria-label="object.name+'空间插画'">
            <g v-for="(b,i) in card.parts" :key="i"><path v-for="(part,j) in b.paths" :key="j" v-bind="part"/></g>
            <text v-if="card.sign" :x="card.sign[0]" :y="card.sign[1]" fill="#354647" font-size="3.5" text-anchor="middle">绍 兴 大 学</text>
          </svg>
          <svg v-else viewBox="-125 -142 250 207" role="img" :aria-label="object.name+'空间插画'">
            <PaperBuilding :block="object.building"/>
          </svg>
          <div><b>{{ card ? '南山校区 · '+site.category : object.building.type+' · '+object.building.floors+' 层' }}</b><p>{{ profile.tip }}</p></div>
        </div>
        <template v-else-if="!object.building">
          <div class="place-meta">
            <div><small>开放时间</small><b>{{ profile.hours }}</b></div>
            <div><small>{{ profile.service ? '导航停靠点' : '推荐停留' }}</small><b>{{ profile.service ? site.name : profile.stay }}</b></div>
          </div>
          <p class="place-tip"><MapPinned/>{{ profile.tip }}</p>
          <p v-if="profile.service">{{ profile.service }} · 与{{ site.name }}共用停靠点</p>
        </template>
        <template v-if="canPlan">
          <div class="route-edits" aria-label="自定义行走">
            <button :disabled="first===site.id||last===site.id" @click="emit('start',site.id)"><Flag/>设为起点</button>
            <button :disabled="!available.some(p=>p.id===site.id)" @click="emit('via',site.id)"><Plus/>加途经点</button>
            <button :disabled="here===site.id||last===site.id" @click="emit('end',site.id)"><Milestone/>设为终点</button>
          </div>
          <div class="place-nav">
            <button class="primary" :disabled="here===site.id" @click="emit('depart',site.id)"><Footprints/>{{ here===site.id ? '已在此处' : '走到这里' }}</button>
            <button :aria-expanded="around" aria-controls="nearby-list" @click="around=!around"><Compass/>{{ around ? '收起周边' : '查看周边' }}</button>
          </div>
          <section v-if="around" id="nearby-list" class="nearby">
            <div class="row"><h3>周边地点</h3><small>从{{ object.name }}步行</small></div>
            <button v-for="item in nearby" :key="item.id" class="near-place" @click="emit('select',item.id)">
              <MapPin/><strong>{{ item.name }}</strong>
              <small>{{ item.meters ? item.meters+' 米 · '+item.minutes+' 分钟' : '同一停靠点' }}</small><ChevronRight/>
            </button>
          </section>
          <button class="local-tour" @click="emit('tour',profile.tour,site.id)"><Route/>推荐导览 · {{ (campus.tours ?? itineraries)[profile.tour].name }}<ChevronRight/></button>
        </template>
        <BuildingDetail v-if="object.building" :object="object" :tick="tick" paper @select="emit('select',$event)"/>
        <small v-else>开放时间和位置为示意，距离沿示意路网估算</small>
      </template>
    </section>
  </SpatialPanel>
</template>

<style lang="scss">
.atlas.paper .guide-detail {
  container: guide-details / inline-size;
  .postcard {display:grid;grid-template-columns:34% 1fr;gap:14px;align-items:center}
  .postcard svg {width:100%;border-radius:12px;background:linear-gradient(145deg,#deedd0,#f5efd6)}
  .postcard b {font-size:15px;color:var(--tint)}
  p {font-size:15px;line-height:1.6;margin:6px 0;color:var(--quiet)}
  .place-meta {display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .place-meta>div,.place-tip {background:var(--wash);border-radius:10px;padding:13px}
  .place-meta b {display:block;margin-top:5px;font-size:17px}
  .place-tip {display:flex;align-items:flex-start;gap:10px;color:var(--ink);margin:12px 0}
  .place-tip svg {width:19px;height:19px;flex:none;color:var(--tint)}
  .route-edits,.place-nav {display:grid;gap:8px;grid-template-columns:repeat(3,1fr);margin:14px 0 9px}
  .place-nav {margin:0 0 10px;grid-template-columns:1.35fr 1fr}
  .route-edits button,.place-nav button {min-height:42px;border-radius:9px;border:1px solid var(--rim);font-size:15px;gap:5px}
  .route-edits button {font-size:14px}
  .route-edits button svg {width:15px}
  .place-nav button[aria-expanded=true],.route-edits button:hover:enabled {background:var(--wash);border-color:var(--tint)}
  .nearby {background:var(--wash);border-radius:10px;padding:12px;margin-top:10px}
  .near-place,.local-tour {width:100%;display:flex;justify-content:start;text-align:left;padding:12px 0;font-size:15px}
  .near-place {border-bottom:1px solid var(--rim)}
  .near-place:last-child {border:0;padding-bottom:3px}
  .near-place strong {flex:1;font-weight:500}
  .near-place svg,.local-tour svg {width:16px;color:var(--tint)}
  .near-place svg:last-child,.local-tour svg:last-child {margin-left:auto}
  .local-tour {color:var(--tint);border-bottom:1px solid var(--rim);margin-bottom:14px;padding-top:6px}
  @container guide-details (max-width:340px){
    .postcard b,.postcard p,.place-tip,.near-place,.local-tour {font-size:13px}
    .route-edits,.place-nav {gap:5px}
    .route-edits button,.place-nav button {font-size:13px;gap:3px}
    .place-meta b {font-size:14px}
    .near-place small {font-size:11px}
  }
}
</style>
