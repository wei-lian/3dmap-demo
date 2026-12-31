<script setup>
import { Compass, Focus, GalleryVerticalEnd, Hand, Orbit, Pause, Play, Plus, Minus, Maximize, Rotate3D } from 'lucide-vue-next'
import './map-controls.scss'

defineProps({
  districts: { type: Array, required: true }, activeDistrict: { type: String, default: '' },
  panning: Boolean, mode: { type: String, default: '' }, playing: Boolean,
  places: { type: Array, required: true }
})
const emit = defineEmits(['district', 'reset', 'pan', 'view', 'tour', 'orbit', 'motion', 'north', 'zoom'])

// 选择后立即恢复占位项，允许连续选择同一视角。
function selectView(event) {
  const value = event.target.value
  event.target.value = ''
  if (value) emit('view', value)
}
</script>

<template>
  <nav class="nc-district-tools nc-plate" aria-label="区县定位">
    <button :aria-pressed="!activeDistrict" @click="emit('reset')"><Compass/>全市</button>
    <button v-for="d in districts" :key="d.name" :aria-pressed="activeDistrict === d.name" @click="emit('district', d)">
      {{ d.name.replace(/区$|县$|管理局$/, '').slice(0, 2) }}
    </button>
  </nav>
  <nav class="nc-camera-tools nc-plate" aria-label="相机操作">
    <button :aria-pressed="panning" title="切换旋转或平移" @click="emit('pan')"><Hand v-if="panning"/><Rotate3D v-else/>{{ panning ? '平移' : '旋转' }}</button>
    <select aria-label="切换视角" @change="selectView">
      <option value="" disabled selected>视角</option>
      <option value="top">垂直俯瞰</option><option value="east">东侧</option><option value="south">南侧</option>
      <option value="west">西侧</option><option value="north">北侧</option><option value="walk">第一人称</option>
      <option v-for="p in places" :key="p.id" :value="p.id">{{ p.name }}</option>
    </select>
    <button :aria-pressed="mode === 'tour'" @click="emit('tour')"><GalleryVerticalEnd/>{{ mode === 'tour' ? '停止巡览' : '景区巡览' }}</button>
    <button :aria-pressed="mode === 'orbit'" @click="emit('orbit')"><Orbit/>环绕</button>
    <button @click="emit('reset')"><Focus/>全景</button>
    <button :aria-label="playing ? '暂停动效' : '开启动效'" @click="emit('motion')"><Pause v-if="playing"/><Play v-else/></button>
  </nav>
  <div class="nc-map-tools" aria-label="地图缩放">
    <button class="nc-plate nc-north" aria-label="恢复正北" @click="emit('north')"><span><b>北</b><i/></span></button>
    <div class="nc-plate">
      <button aria-label="放大" @click="emit('zoom', .67)"><Plus/></button>
      <button aria-label="缩小" @click="emit('zoom', 1.5)"><Minus/></button>
      <button aria-label="重置视角" @click="emit('reset')"><Maximize/></button>
    </div>
  </div>
</template>
