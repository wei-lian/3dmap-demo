<script setup>
import { onBeforeUnmount, onMounted, provide, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ChartColumn, ChevronLeft, ChevronRight, CircleAlert, Compass, Layers3, Map, MapPin,
  MessageCircle, Minus, Move3d, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, RotateCcw,
  Sparkles, Waypoints } from 'lucide-vue-next'
import { useTour } from './use-tour.js'
import MetricRibbon from './metric-ribbon.vue'
import StatisticsPanel from './statistics-panel.vue'
import RoutePanel from './route-panel.vue'
import SideDrawer from './side-drawer.vue'
import PlayerBar from './player-bar.vue'
import DriveHud from './drive-hud.vue'
import './exhibition.scss'
import './panels.scss'
import './playback.scss'

const route=useRoute()
const host=ref(),pins=ref(),clock=ref('')
const t=reactive(useTour(host,pins))
provide('cityTour',t)
const format=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
let timer
const now=()=>{clock.value=format.format(new Date())}
onMounted(()=>{now();timer=setInterval(now,1000)})
onBeforeUnmount(()=>clearInterval(timer))
</script>

<template>
  <main class="tour-screen" :class="{compact:t.compact,local:!t.isCity,stationary:!t.animated,still:!t.motion,
    'has-drawer':t.drawer,driving:t.node?.cameraType==='drive'}" :aria-busy="!!t.busy">
    <div class="tour-atmosphere" aria-hidden="true">
      <div class="plan-lines"/>
      <svg viewBox="-560 -560 1120 1120">
        <g v-for="r in [398,411,514]" :key="r" fill="none">
          <circle :r="r"/>
          <circle :r="r+6" stroke-dasharray="2 10" stroke-width="4"/>
        </g>
        <path d="M-548 0H-382 M548 0H382 M0 -548V-382 M0 548V382"/>
      </svg>
    </div>
    <div ref="host" class="tour-world" tabindex="0"/>
    <div class="tour-shade" aria-hidden="true"/>
    <div ref="pins" class="tour-markers"/>
    <template v-if="t.node&&!t.fatal">
      <header class="tour-mast">
        <div class="tour-brand">
          <svg viewBox="0 0 58 49" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true">
            <path d="M5 22V12L13 6l9 6v6 M2 14L13 5l11 8 M25 15V8l7-5 7 5v9 M42 20v-8l6-4 6 4v13 M22 10l10-8 10 8"/>
            <path stroke-width="2.8" d="M1 30Q29 6 57 30M2 35h12a15.3 15.3 0 0 1 30 0h12"/>
            <path d="M8 39q5-2 11 0t11 0 11 0 11 0M15 44q4-2 9 0t10 0 9 0"/>
          </svg>
          <div><h1>{{t.script.title}}</h1><small>SHAOXING · CITY TOUR</small></div>
        </div>
        <nav class="tour-topics" aria-label="数据主题">
          <button v-for="theme in t.city.themes" :key="theme.id" :aria-pressed="t.themeId===theme.id" @click="t.showTheme(theme.id)">{{theme.title}}</button>
        </nav>
        <div class="mast-end">
          <time>{{clock}}</time>
          <button @click="t.openDrawer('source')" class="data-badge">{{t.city.meta.year}} · {{t.city.meta.demo?'演示数据':'数据来源'}}</button>
          <router-link :to="{name:'shaoxing',query:{year:route.query.year}}" aria-label="返回绍兴地图" title="返回绍兴地图"><ArrowLeft :size="15"/><span>地图</span></router-link>
        </div>
      </header>
      <MetricRibbon v-if="!t.compact"/>
      <div v-if="!t.compact" class="main-sidebars">
        <StatisticsPanel/>
        <RoutePanel v-show="!t.drawer"/>
      </div>
      <DriveHud v-if="t.compact"/>
      <nav class="tour-quick" aria-label="展示操作">
        <button :title="t.compact?'展开数据面板':'沉浸观看'" :aria-label="t.compact?'展开数据面板':'沉浸观看'" @click="t.togglePanels">
          <component :is="t.compact?PanelLeftOpen:PanelLeftClose"/>
        </button>
        <button v-if="t.manual||t.area" title="回到当前镜头" aria-label="回到当前镜头" @click="t.resetView"><RotateCcw/></button>
        <button aria-label="放大" title="放大" @click="t.zoom(.78)"><Plus/></button>
        <button aria-label="缩小" title="缩小" @click="t.zoom(1.28)"><Minus/></button>
        <button aria-label="数据图层" title="数据图层" :aria-pressed="t.drawer==='layers'" @click="t.openDrawer('layers')"><Layers3/></button>
        <button class="mini-only" aria-label="查看指标" title="查看指标" @click="t.openDrawer('stats')"><ChartColumn/></button>
        <button class="mini-only" aria-label="路线列表" title="路线列表" @click="t.openDrawer('route')"><Waypoints/></button>
        <button aria-label="讲解问答" title="讲解问答" @click="t.openDrawer('guide')"><MessageCircle/></button>
        <button aria-label="画面动效" :title="t.motion?'关闭画面动效并暂停':'开启画面动效'" :aria-pressed="t.motion" @click="t.toggleMotion"><Sparkles/></button>
      </nav>
      <div class="tour-location" v-if="!t.drawer">
        <span class="mode-lamp" :class="{on:t.playing}"/>
        <strong>{{t.opening?'准备放映':t.manual?'手动':t.playing?(t.auto?'自动巡游':'单镜头'):'已暂停'}}</strong>
        <i/>{{t.mode}}
        <button v-if="t.area" @click="t.resetView">{{t.area}} · 全市</button>
      </div>
      <div class="map-compass" v-if="t.isCity&&!t.drawer">
        <span>N</span>
        <Compass :size="27" :stroke-width="1.35" :style="{transform:'rotate('+(-t.telemetry.heading-.785)+'rad)'}"/>
      </div>
      <div v-if="!t.isCity && t.stop && !t.drawer && t.node.frame!=='street'" class="tour-landmark">
        <div class="stop-switch">
          <button title="上一景点" aria-label="上一景点" @click="t.nextStop(-1)"><ChevronLeft :size="16"/></button>
          <button @click="t.openDrawer('detail')"><MapPin :size="17"/>{{t.stop.title}}</button>
          <button title="下一景点" aria-label="下一景点" @click="t.nextStop(1)"><ChevronRight :size="16"/></button>
        </div>
        <small v-if="t.manual&&t.telemetry.walking"><Move3d :size="14"/>WASD 移动 · 拖动环视</small>
        <small v-else-if="t.node.fact==='visitors'" class="site-fact">
          {{t.city.meta.year}} 年接待量 <b>{{t.stop.visitors}} 万人次</b>{{t.city.meta.demo?' · 演示':''}}
        </small>
        <small v-else>{{t.node.fact||t.stop.subtitle}}</small>
      </div>
      <SideDrawer v-if="t.drawer"/>
      <PlayerBar/>
      <div class="tour-foot">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
        <button @click="t.openDrawer('source')">{{t.city.meta.demo?'演示数据 · 来源待接入 · ':''}}{{t.city.meta.notice}}</button>
      </div>
    </template>
    <Transition name="notice">
      <div v-if="t.notice" class="tour-notice" role="status">{{t.notice}}</div>
    </Transition>
    <div v-if="t.busy||t.fatal" class="tour-loading" :class="{cold:!t.node,failed:t.fatal}" role="status">
      <CircleAlert v-if="t.fatal" :size="34"/>
      <div v-else class="loading-orbit"><Map :size="25"/></div>
      <strong>{{t.fatal?'暂时无法展示':t.busy}}</strong>
      <p v-if="t.fatal">{{t.fatal}}</p>
      <div v-if="t.fatal" class="recovery">
        <router-link :to="{name:'shaoxing',query:{year:route.query.year}}"><ArrowLeft :size="16"/>返回地图</router-link>
        <button @click="t.init"><RefreshCw :size="16"/>重试</button>
      </div>
    </div>
  </main>
</template>
