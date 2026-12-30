<script setup>
import { computed, inject, ref } from 'vue'
import { AudioLines, CarFront, ChevronUp, Eye, Footprints, Maximize, Minimize, Music2, Pause, Play,
  Repeat2, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-vue-next'
import { timeLabel } from './itinerary.js'
const t=inject('cityTour')
const hover=ref(null)
const timeline=computed(()=>t.tour.nodes.map(n=>({id:n.id,name:n.name,start:n.start,x:100*n.start/t.tour.total})))
const views=[['aerial','航拍',Eye],['drive','行车',CarFront],['walk','步行',Footprints]]
const addedTime=computed(()=>timeLabel(t.reports.reduce((total,n)=>total+n.duration+n.hold,0)))
function preview(e){
  const rect=e.target.getBoundingClientRect()
  const p=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))
  const time=p*t.tour.total
  hover.value={x:100*p,text:timeLabel(time)+' · '+t.tour.locate(time).node.name}
}
</script>

<template>
  <div v-if="t.opening" class="tour-player opening">
    <p>
      <Volume2 :size="17"/>普通话讲解 <i/> {{t.tour.nodes.length}} 个镜头 <i/> 全程 {{timeLabel(t.tour.total)}}
      <button v-if="t.reports.length" type="button" role="switch" :aria-checked="t.briefing"
        class="briefing-option" aria-label="先讲城市数据" :title="'先讲城市数据，增加 '+addedTime"
        :disabled="!!t.busy" @click="t.switchProgram"><span/>先讲城市数据</button>
    </p>
    <div>
      <button :disabled="!!t.busy" @click="t.present(true)"><Maximize :size="19"/>全屏开讲</button>
      <button :disabled="!!t.busy" @click="t.present(false)"><Play :size="16"/>窗口播放</button>
    </div>
  </div>
  <div v-else class="tour-player">
    <div v-if="t.districtInfo&&!t.selection&&!t.answer" class="tour-subtitle district-summary" aria-live="polite">
      <b>{{t.area}}</b>
      <span>{{t.districtInfo.name}} <strong v-if="t.districtInfo.rank">{{t.districtInfo.value}} {{t.districtInfo.unit}}</strong>
        <template v-else>暂无分区数据</template>
      </span>
      <span v-if="t.districtInfo.share">占全市 {{t.districtInfo.share}}</span>
      <span v-if="t.districtInfo.rank">全市第 {{t.districtInfo.rank}} 位</span>
    </div>
    <div v-else-if="t.subtitle&&!t.selection&&!t.answer" class="tour-subtitle">
      <AudioLines v-if="t.voice" :size="18"/><span>{{t.subtitle}}</span>
    </div>
    <div class="player-rail">
      <button class="chapter-title" aria-label="巡游目录" :aria-expanded="t.drawer==='chapters'" @click="t.openDrawer('chapters')">
        <b>{{String(t.node.index+1).padStart(2,'0')}}</b>{{ t.node.name }}<ChevronUp :size="14"/>
      </button>
      <div class="scrub">
        <span :style="{width:100*t.elapsed/t.tour.total+'%'}"/>
        <i v-for="n in timeline" :key="n.id" :style="{left:n.x+'%'}" :class="{passed:n.start<=t.elapsed}"/>
        <input type="range" aria-label="巡游进度" :aria-valuetext="t.node.name+' '+timeLabel(t.elapsed)"
          min="0" :max="t.tour.total" step="0.05" :value="t.elapsed"
          @pointerdown="t.beginSeek" @input="t.setTime($event.target.value)" @pointermove="preview"
          @pointerleave="hover=null" @blur="hover=null"/>
        <em v-if="hover" :style="{left:Math.min(92,Math.max(8,hover.x))+'%'}">{{hover.text}}</em>
      </div>
      <span class="timecode">{{timeLabel(t.elapsed)}} <i>/</i> {{timeLabel(t.tour.total)}}</span>
    </div>
    <div class="transport">
      <div class="modes">
        <button v-for="[id,label,icon] in views" :key="id" :aria-label="label" :aria-pressed="id===t.node.cameraType || id==='aerial'&&t.isCity"
          @click="t.view(id)"><component :is="icon"/>{{label}}</button>
      </div>
      <div class="play-tools">
        <button aria-label="上一镜头" title="上一镜头 ←" @click="t.relative(-1)"><SkipBack/></button>
        <button class="main-play" :aria-label="t.playing?'暂停巡游':'播放巡游'" :title="t.playing?'暂停巡游（空格）':'播放巡游（空格）'" @click="t.play()">
          <component :is="t.playing?Pause:Play" fill="currentColor"/>
        </button>
        <button aria-label="下一镜头" title="下一镜头 →" @click="t.relative(1)"><SkipForward/></button>
      </div>
      <div class="audio-tools">
        <button title="自动连续巡游" aria-label="自动巡游" :aria-pressed="t.auto" @click="t.toggleAuto"><Repeat2/><span>自动巡游</span></button>
        <button :title="t.voice?'关闭语音讲解':'从当前句开始讲解'" aria-label="语音讲解" :aria-pressed="t.voice" @click="t.toggleSound('voice')">
          <component :is="t.voice?Volume2:VolumeX"/><span>{{ t.voice?'讲解开':'听讲解' }}</span>
        </button>
        <button title="背景配乐" aria-label="背景配乐" :aria-pressed="t.music" @click="t.toggleSound('music')"><Music2/></button>
        <button :title="t.fullscreen?'退出全屏':'全屏'" :aria-label="t.fullscreen?'退出全屏':'全屏'" @click="t.full">
          <component :is="t.fullscreen?Minimize:Maximize"/>
        </button>
      </div>
    </div>
  </div>
</template>
