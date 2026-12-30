<script setup>
import { computed, inject } from 'vue'
import { CornerUpLeft, CornerUpRight, Flag, MoveUp } from 'lucide-vue-next'
import { routeWindow } from './road-inset.js'
const t=inject('cityTour')
const route=computed(()=>t.node.route)
const car=computed(()=>Number.isFinite(t.telemetry.turn)?t.telemetry:{
  ...route.value.at(0),eye:t.node.position
})
const drawing=computed(()=>t.telemetry.inset)
const map=computed(()=>routeWindow(route.value.points))
const point=computed(()=>{
  const [x,,z]=car.value.eye||t.node.position
  return map.value.project([x,z])
})
const turn=computed(()=>route.value.rightTurn?'右转':'左转')
const icon=computed(()=>car.value.roadIndex===1?Flag:car.value.turn>80?MoveUp:route.value.rightTurn?CornerUpRight:CornerUpLeft)
const parked=computed(()=>car.value.speed<.07&&car.value.remaining<.1)
const direction=computed(()=>parked.value?'已停靠':car.value.roadIndex===1?'靠近景区':car.value.turn<.5?'正在'+turn.value:Math.round(car.value.turn)+' m 后'+turn.value)
</script>

<template>
  <div class="drive-hud" v-if="route">
    <aside class="road-inset">
      <div>
        <span><component :is="icon" :size="23"/></span>
        <div><strong>{{direction}}</strong><small>{{ t.script.frames.street.roads[car.roadIndex||0] }}</small></div>
        <b>{{parked?0:Math.max(1,Math.round(car.remaining||0))}}<small> m</small></b>
      </div>
      <svg viewBox="0 0 250 111" aria-label="行车路线进度" class="road-plot">
        <rect width="250" height="111" fill="#102b40"/>
        <g v-if="drawing" :transform="map.transform" fill="none" stroke-linecap="round">
          <path :d="drawing.blocks" fill="#294657" stroke="#35566a"/>
          <path :d="drawing.shops" fill="#315365" stroke="#152d44" stroke-width=".9"/>
          <path :d="drawing.water" fill="#10667f" fill-rule="evenodd"/>
          <path v-for="s in drawing.canals" :key="'c'+s.width" :d="s.d" stroke="#117894" :stroke-width="s.width"/>
          <path v-for="s in drawing.streets" :key="'s'+s.width" :d="s.d" stroke="#4b6a7c" :stroke-width="s.width"/>
        </g>
        <polyline :points="map.path" stroke="#5de3db" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline :points="map.path" stroke="#92acc0" fill="none" stroke-width="4" stroke-linecap="round" pathLength="100" :stroke-dasharray="(car.meters/route.length*100)+' 100'"/>
        <text :x="map.endX+(map.endX>125?-12:12)" :y="map.endY+4" :text-anchor="map.endX>125?'end':'start'"
          stroke="#102b40" paint-order="stroke" stroke-width="4">{{t.node.stop}}</text>
        <circle :cx="map.endX" :cy="map.endY" r="4" stroke="#f8d599" stroke-width="2.6" fill="#0a2738"/>
        <g :transform="'translate('+point[0]+' '+point[1]+') rotate('+(car.heading*180/Math.PI)+')'">
          <circle r="14" fill="#4ccccc" opacity=".3"/>
          <path d="M0 -9L7 7L0 4L-7 7Z" stroke="#073740" stroke-width=".94" fill="white"/>
        </g>
      </svg>
    </aside>
    <div class="car-speed">
      <svg viewBox="0 0 104 66" aria-hidden="true">
        <path d="M8 59 A45 45 0 1 1 96 59" fill="none" stroke="#cde9e879" stroke-width="4" stroke-dasharray="1 4"/>
        <path d="M8 59 A45 45 0 1 1 96 59" fill="none" stroke="#81f4dc" stroke-width="4" stroke-linecap="round" pathLength="60" :stroke-dasharray="(car.speed*3.6)+' 70'"/>
      </svg>
      <strong>{{Math.round(car.speed*3.6||0)}}</strong><small>km/h</small>
    </div>
  </div>
</template>
