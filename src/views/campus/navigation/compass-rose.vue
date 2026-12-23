<script setup>
import { computed } from 'vue'
import { compassDirections, paperDirections, headingName } from './streets.js'

const props=defineProps({heading:{type:Number,default:0},paper:Boolean})
const directions=computed(()=>compassDirections.map((name,i)=>{
  const angle=props.paper?paperDirections[i]:90*i-props.heading
  const a=angle*Math.PI/180
  return {name,angle,x:31*Math.sin(a),y:-31*Math.cos(a)}
}))
const description=computed(()=>props.paper?'手绘地图方位，北在右上方':
  '当前朝向'+headingName(props.heading)+'，'+Math.round(props.heading)%360+'度')
</script>
<template>
  <svg class="compass-rose" viewBox="-42 -42 84 84" role="img" :aria-label="description">
    <circle r="40" stroke="var(--rim)" fill="var(--glass)" stroke-width="1.4"/>
    <circle r="21.5" stroke="currentColor" opacity=".42" stroke-dasharray="1 4.63" fill="none"/>
    <g :transform="'rotate('+directions[0].angle+')'">
      <path d="M0-22L7 3L0 0L-7 3Z" fill="var(--north)"/>
      <path d="M0 20L7 3L0 0L-7 3Z" fill="currentColor" opacity=".8"/>
      <circle r="3" fill="var(--top)" stroke="currentColor"/>
    </g>
    <text v-for="d in directions" :key="d.name" :x="d.x" :y="d.y+4.5" text-anchor="middle"
      :fill="d.name==='北'?'var(--north)':'currentColor'">{{d.name}}</text>
  </svg>
</template>
<style lang="scss">
.atlas .compass-rose {
  --north:#ff8e73;
  display:block;width:78px;height:78px;filter:drop-shadow(0 2px 7px #061b3729);
  font:650 13px/1 'Microsoft YaHei',sans-serif;
}
.atlas.paper .compass-rose{--north:#bf3a25}
@media(max-width:760px){.atlas .compass-rose{width:64px;height:64px;font-size:14px}}
</style>
