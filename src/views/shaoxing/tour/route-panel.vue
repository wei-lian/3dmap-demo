<script setup>
import { inject } from 'vue'
import { ChevronRight, CircleCheck, Landmark, Layers3, MessagesSquare, Play, Waypoints } from 'lucide-vue-next'
import avatar from '../../campus/assets/portraits/whale-adult.webp'
const t=inject('cityTour')
</script>

<template>
  <aside class="tour-route tour-side" aria-label="古城游线">
    <h2><Waypoints/>古城游线<small>已打卡 {{ t.visited.length }} / {{ t.city.stops.length }}</small></h2>
    <div class="tour-stops">
      <article v-for="(s,i) in t.city.stops" :key="s.id" :class="{on:t.node.highlight.includes(s.id)}">
        <button class="stop-photo" :aria-label="'前往'+s.title" @click="t.jump(s.scene,true)">
          <img :src="'/shaoxing/tour/cards/'+s.id+'-overview.webp'" alt=""/>
          <span><small>0{{ i+1 }}</small><strong>{{ s.title }}</strong><span>{{ s.subtitle }}</span></span>
          <i><Play :size="14" fill="currentColor"/></i>
          <CircleCheck v-if="t.visited.includes(s.id)" class="checked" :size="18"/>
        </button>
        <button class="stop-info" @click="t.select({...s,layer:'scenic'})"><Landmark :size="14"/>{{s.title}}介绍<ChevronRight :size="14"/></button>
      </article>
    </div>
    <div class="guide-entry">
      <button class="guide-open" @click="t.openDrawer('guide')">
        <img :src="avatar" alt=""/>
        <span><b>随行讲解员</b><small>小蓝鲸 · 规则问答</small></span>
        <MessagesSquare :size="20"/>
      </button>
      <button class="rank-layers" @click="t.openDrawer('layers')">
        <Layers3 :size="16"/>地图图层<small>{{ t.layers.length }} 项开启</small><ChevronRight :size="14"/>
      </button>
    </div>
  </aside>
</template>
