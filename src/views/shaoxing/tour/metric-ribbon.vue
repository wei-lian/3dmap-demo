<script setup>
import { inject } from 'vue'
import { Map, UsersRound, Landmark, Building2, GraduationCap, Route, TrendingUp, TrendingDown,
  Factory, Binoculars, BookOpen, TramFront, BriefcaseBusiness, ChartNoAxesCombined, School } from 'lucide-vue-next'
import { amount, useStatistics } from './statistics.js'
const t=inject('cityTour')
const {progress,metrics,emphasis,hovered,focused}=useStatistics()
const icons={area:Map,population:UsersRound,registered:BookOpen,gdp:ChartNoAxesCombined,
  spots:Binoculars,visitors:UsersRound,tourism:Building2,heritage:Landmark,schools:School,
  colleges:Landmark,students:GraduationCap,teachers:UsersRound,parks:Factory,industry:Factory,
  services:BriefcaseBusiness,roads:Route,stops:TramFront,transit:Route,rail:TramFront,
  projects:Building2,funds:Landmark,investment:BriefcaseBusiness,finished:ChartNoAxesCombined}
</script>

<template>
  <section class="tour-metrics" :aria-label="t.panel.title+'指标'" @pointerenter="hovered=true" @pointerleave="hovered=false"
    @focusin="focused=true" @focusout="focused=false">
    <button v-for="(m,i) in metrics" :key="m.id"
      :class="{emphasis:!t.summary && emphasis%metrics.length===i && t.motion, spotlight:t.summary?.spotlight.includes(m.id)}"
      :title="m.source" @click="t.openDrawer('source')">
      <span class="metric-glyph"><component :is="icons[m.id]||ChartNoAxesCombined" :size="21" :stroke-width="1.6"/></span>
      <span class="metric-text">
        <span>{{t.area?'全市 · ':''}}{{ m.title }}</span>
        <strong>{{ amount(m.value,progress) }}<small>{{ m.unit }}</small></strong>
      </span>
      <span v-if="m.trend!=null" class="trend" :class="{decline:m.trend<0}" :title="'同比 '+m.trend+'%'">
        <component :is="m.trend<0?TrendingDown:TrendingUp" :size="14"/>{{m.trend>0?'+':''}}{{m.trend}}%
      </span>
    </button>
  </section>
</template>
