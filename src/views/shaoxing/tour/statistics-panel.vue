<script setup>
import { computed, inject, ref } from 'vue'
import { ElEmpty } from 'element-plus'
import 'element-plus/es/components/empty/style/css'
import { ChartNoAxesCombined, MapPinned, ArrowUpRight } from 'lucide-vue-next'
import { amount, chartPoints, useStatistics } from './statistics.js'

const t=inject('cityTour')
const {progress,emphasis,chart,rankLabel,ranking,hovered,focused}=useStatistics()
const series=computed(()=>chartPoints(chart.value))
const index=ref(-1)
const current=computed(()=>index.value>=0?index.value:emphasis.value%(chart.value.values.length||1))
const points=computed(()=>series.value.points)
const line=computed(()=>points.value.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' '))
const tint=['#56dacf','#efc481','#689cdd','#da98bb']
const slices=computed(()=>{
  const total=chart.value.values.reduce((a,b)=>a+b,0)
  let start=0
  return chart.value.values.map((value,i)=>{
    const row={name:chart.value.labels[i],value,arc:total?value*100/total:0,start,color:tint[i%tint.length]}
    start+=row.arc
    return row
  })
})
const setActive=i=>{index.value=i}
</script>

<template>
  <aside class="tour-stats tour-side" :aria-label="t.panel.title+'图表'" @pointerenter="hovered=true"
    @pointerleave="hovered=false;setActive(-1)" @focusin="focused=true" @focusout="focused=false">
    <section class="tour-chart">
      <h2><ChartNoAxesCombined/>{{ chart.name }}<small>{{ chart.unit }}</small></h2>
      <ElEmpty v-if="!chart.values.length" description="暂无统计数据" :image-size="36"/>
      <div v-else-if="chart.type==='donut'" class="tour-donut">
        <svg viewBox="0 0 122 122" aria-hidden="true">
          <circle v-for="(s,i) in slices" :key="s.name" cx="61" cy="61" r="45" fill="none" pathLength="100"
            transform="rotate(-90 61 61)" :stroke="s.color" :stroke-width="i===current?15:10"
            :stroke-dasharray="Math.max(0,s.arc*progress-1)+' 100'" :stroke-dashoffset="-s.start"/>
          <text x="61" y="58">{{ amount(slices[current]?.value,progress) }}</text>
          <text x="61" y="75">{{ chart.unit }}</text>
        </svg>
        <ul>
          <li v-for="(s,i) in slices" :key="s.name" :class="{on:i===current}" @pointerenter="setActive(i)" @pointerleave="setActive(-1)">
            <i :style="{background:s.color}"/>{{s.name}}<strong>{{s.value}}{{chart.unit}}</strong>
          </li>
        </ul>
      </div>
      <svg v-else viewBox="0 0 320 156" class="tour-curve" role="img" tabindex="0"
        :aria-label="chart.labels.map((label,i)=>label+' '+chart.values[i]+chart.unit).join('，')" @pointerleave="setActive(-1)">
        <defs>
          <linearGradient id="shaoxing-fill" x2="0" y2="1">
            <stop stop-color="#47e1cf" stop-opacity=".41"/><stop offset="1" stop-color="#2dbbc5" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="shaoxing-bar" x2="0" y2="1">
            <stop stop-color="#74efe0"/><stop offset="1" stop-color="#1b7d9f" stop-opacity=".48"/>
          </linearGradient>
          <clipPath id="shaoxing-clip"><rect width="320" :y="122*(1-progress)" :height="122*progress"/></clipPath>
        </defs>
        <path v-for="y in [30,61,91,122]" :key="y" :d="'M8 '+y+'H311'" stroke="#76b6cf" opacity=".23" stroke-dasharray="3 4"/>
        <g v-if="chart.type==='line'" :transform="'translate(0 '+(122*(1-progress))+') scale(1 '+progress+')'">
          <path :d="line+' L'+points.at(-1).x+',122 L'+points[0].x+',122 Z'" fill="url(#shaoxing-fill)"/>
          <path :d="line" fill="none" stroke="#6aedde" stroke-width="2.6" stroke-linejoin="round"/>
        </g>
        <g v-for="(p,i) in points" :key="p.label" @pointerenter="setActive(i)" :class="{chosen:i===current}">
          <template v-if="chart.type==='line'">
            <line v-if="i===current" :x1="p.x" y1="25" :x2="p.x" y2="123" stroke="#ffe4a8" opacity=".53" stroke-dasharray="3 4"/>
            <circle :cx="p.x" :cy="122-(122-p.y)*progress" :r="i===current?5:3" stroke-width="2" fill="#10344a"/>
            <circle v-if="i===current" :cx="p.x" :cy="122-(122-p.y)*progress" r="10" fill="#f5c87c" stroke="none" opacity=".16"/>
          </template>
          <rect v-else :x="p.x-13" :y="122-(122-p.y)*progress" width="26" :height="(122-p.y)*progress"
            :fill="i===current?'#e7bd7e':'url(#shaoxing-bar)'" rx="2"/>
          <text :x="p.x" :y="109-(122-p.y)*progress" class="graph-value">{{amount(p.value,progress)}}</text>
          <text :x="p.x" y="144">{{ p.label }}</text>
          <rect :x="p.x-22" width="44" height="154" fill="transparent"/>
        </g>
      </svg>
    </section>
    <section class="tour-ranking">
      <h2><MapPinned/>区县{{ rankLabel.title }}<small>{{ rankLabel.unit }}</small></h2>
      <ElEmpty v-if="!ranking.length" description="暂无区县数据" :image-size="36"/>
      <ol v-else>
        <li v-for="(item,i) in ranking" :key="item.name">
          <button :aria-label="'定位'+item.name+'，'+item.value+rankLabel.unit" @click="t.district(item.name)"
            :class="{emphasis:t.area===item.name || (!t.area&&i===emphasis%ranking.length&&t.motion)}">
            <small>{{String(item.rank).padStart(2,'0')}}</small>
            <span>{{ item.name }}</span>
            <span class="rank-track"><i :style="{transform:'scaleX('+progress*item.value/(ranking[0].value||1)+')'}"/></span>
            <b>{{amount(item.value,progress)}}</b>
            <ArrowUpRight :size="13"/>
          </button>
        </li>
      </ol>
    </section>
  </aside>
</template>
