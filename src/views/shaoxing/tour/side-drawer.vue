<script setup>
import { computed, defineAsyncComponent, inject, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowUpRight, Check, ChevronRight, CircleHelp, Headphones, Info, LocateFixed, MapPin, MicOff, Send, X } from 'lucide-vue-next'
import { places } from '../places.js'
import { amount } from './statistics.js'
import { timeLabel } from './itinerary.js'
import StatisticsPanel from './statistics-panel.vue'
import RoutePanel from './route-panel.vue'

const GuidePortrait=defineAsyncComponent(()=>import('./guide-portrait.vue'))
const t=inject('cityTour')
const route=useRoute()
const question=ref('')
const send=()=>{t.ask(question.value);question.value=''}
const titles={layers:'地图图层',guide:'随行讲解员',source:'数据说明',detail:'地点介绍',route:'游览路线',stats:'主题分析',chapters:'巡游目录'}
const item=computed(()=>t.selection||t.stop)
const spot=computed(()=>t.city.stops.find(s=>s.id===(item.value?.site||item.value?.id)))
const place=computed(()=>places.find(p=>p.id===(item.value?.place||item.value?.site||item.value?.id)))
const currentLayer=computed(()=>t.city.layers.find(l=>l.id===item.value?.layer))
const photo=computed(()=>{
  const spot=item.value
  if(spot?.photo)return spot.photo
  if(spot?.layer==='feature')return '/shaoxing/tour/cards/'+spot.site+'-'+spot.id+'.webp'
  if(t.city.stops.some(s=>s.id===spot?.id))return '/shaoxing/tour/cards/'+spot.id+'-overview.webp'
  return place.value?'/shaoxing/cards/'+place.value.id+'.webp':''
})
const hasLayer=id=>t.layers.includes(id)
</script>

<template>
  <aside class="tour-drawer" :class="'mode-'+t.drawer" :aria-label="titles[t.drawer]">
    <header>
      <h2>{{titles[t.drawer]}}</h2>
      <button v-if="t.drawer==='guide'||t.drawer==='detail'" class="read-aloud" :aria-pressed="t.voice" @click="t.toggleSound('voice')">
        <component :is="t.voice?Headphones:MicOff" :size="14"/>{{t.voice?'语音开':'听讲解'}}
      </button>
      <button class="drawer-close" aria-label="关闭面板" @click="t.openDrawer('')"><X :size="18"/></button>
    </header>
    <div class="drawer-content">
      <template v-if="t.drawer==='layers'">
        <div class="layer-list">
          <button v-for="l in t.city.layers" :key="l.id" role="switch" :aria-checked="hasLayer(l.id)" @click="t.layer(l.id)">
            <i :style="{'--shade':l.color}"/>{{ l.name }}<span><b/></span>
          </button>
        </div>
        <div v-if="hasLayer('population')" class="heat-key">
          <span>少</span><i/><span>多</span>
        </div>
        <p v-if="hasLayer('population')" class="muted">热力按各区县常住人口总量示意，中心位置取区县驻地。</p>
        <p class="muted">图层显示代表性点位，产业园区与重点项目为演示位置。选择地图上的标记查看详情。</p>
      </template>
      <template v-else-if="t.drawer==='guide'">
        <div class="guide-head">
          <GuidePortrait/>
          <div><strong>小蓝鲸</strong><small>本地规则问答</small></div>
        </div>
        <p class="guide-reply" aria-live="polite">{{ t.answer||'想了解哪处景点？我可以带你走近古城建筑，也可以查询大屏上的城市指标。' }}</p>
        <form @submit.prevent="send">
          <input v-model="question" maxlength="100" aria-label="向讲解员提问" placeholder="输入景点或指标名称"/>
          <button aria-label="提问" type="submit" :disabled="!question.trim()"><Send :size="16"/></button>
        </form>
        <h3><CircleHelp :size="15"/>常见问题</h3>
        <div class="question-list">
          <button v-if="t.city.districts.length" @click="t.ask((t.area||t.city.districts[0])+'常住人口有多少？')">{{t.area||t.city.districts[0]}}常住人口有多少？<ChevronRight :size="14"/></button>
          <button v-for="g in t.city.guide" :key="g.question" @click="t.ask(g.question)">{{g.question}}<ChevronRight :size="14"/></button>
        </div>
      </template>
      <template v-else-if="t.drawer==='source'">
        <p class="muted">{{ t.city.meta.year }} 年 · {{t.city.meta.source}} · {{ t.city.meta.notice }}</p>
        <h3>指标口径</h3>
        <ul class="source-list">
          <li v-for="id in t.panel.metrics" :key="id">
            {{t.city.metrics.find(m=>m.id===id).title}}<small>{{t.city.metrics.find(m=>m.id===id).source}}</small>
          </li>
        </ul>
        <p>趋势为同比变化。开放时间、游客量、项目与园区位置仅用于演示，请以景区公告及官方发布为准。</p>
        <h3>地图与模型</h3>
        <p>道路、水系及部分建筑轮廓来自公开地图。地形有起伏增强，车道、立面、植被和景区局部尺寸包含推定，巡游不提供导航。</p>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors <ArrowUpRight :size="14"/></a>
        <router-link :to="{name:'shaoxing',query:{year:route.query.year}}">打开绍兴地图与全景参考<ArrowUpRight :size="14"/></router-link>
      </template>
      <template v-else-if="t.drawer==='detail'&&item">
        <img v-if="photo" class="detail-photo" :src="photo" :alt="(item.title||item.name)+'三维模型'"/>
        <small class="detail-place"><MapPin :size="14"/>{{item.area||'越城区'}} · {{place?.name||currentLayer?.name||'地图建筑'}}</small>
        <h3 class="detail-name">{{item.title||item.name}}</h3>
        <p>{{item.description||item.kind+'点位。可在市域地图中查看周边道路和水系。'}}</p>
        <div v-if="spot" class="detail-data">
          <div><small>{{t.city.meta.year}} 年接待量</small><b>{{amount(spot.visitors)}} 万人次</b></div>
          <div><small>开放时间</small><b>{{spot.hours}}</b></div>
          <small v-if="t.city.meta.demo"><Info :size="13"/>演示数据，出行请以景区公告为准</small>
        </div>
        <div v-if="spot" class="feature-list">
          <h3><LocateFixed :size="15"/>近看建筑</h3>
          <button v-for="f in spot.features" :key="f.id" :aria-pressed="item.id===f.id" @click="t.feature(f,spot.id)">{{f.title}}</button>
        </div>
        <p class="muted" v-if="place">{{place.precision}}</p>
        <a v-for="pano in place?.pano||[]" :key="pano.id" :href="pano.href" target="_blank" rel="noopener">
          {{pano.name}} · 720 云实景参考 <ArrowUpRight :size="14"/>
        </a>
        <router-link class="enter-map" v-if="place" :to="{name:'shaoxing',query:{year:route.query.year,place:place.id}}">
          自由漫游{{place.name}}<ArrowUpRight :size="15"/>
        </router-link>
        <router-link class="enter-map" v-if="item.campus" :to="{name:'campus',query:{year:route.query.year,campus:'nanshan'}}">
          进入绍兴大学南山校区<ArrowUpRight :size="15"/>
        </router-link>
      </template>
      <template v-else-if="t.drawer==='chapters'">
        <button v-if="t.reports.length" class="switch-program" @click="t.switchProgram">
          <Headphones :size="16"/>{{t.briefing?'只播放古城巡游':'先讲城市数据，再进古城'}}<ChevronRight :size="14"/>
        </button>
        <div class="chapter-list">
          <button v-for="n in t.tour.nodes" :key="n.id" :aria-current="n.id===t.node.id?'step':null" @click="t.jump(n.id,true)">
            <small>{{timeLabel(n.start)}}</small>{{n.name}}
            <Check v-if="t.visited.includes(n.checkIn)" :size="14"/>
            <ChevronRight v-else :size="14"/>
          </button>
        </div>
      </template>
      <StatisticsPanel v-else-if="t.drawer==='stats'"/>
      <RoutePanel v-else-if="t.drawer==='route'"/>
    </div>
  </aside>
</template>
