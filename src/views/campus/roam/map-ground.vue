<script setup>
import { footprint } from '../nanshan/buildings.js'
import { metre } from './ground.js'

// 两种漫游地图共用校界、路网、建筑基底与水域，保持正北在上。
const {campus,roads}=defineProps({campus:Object,roads:Array})
const scale=metre(campus)
const surface=area=>'M'+area.map(([x,z])=>x.toFixed(2)+' '+z.toFixed(2)).join('L')+'Z'
const site=surface(campus.boundary),water=campus.water.map(surface).join('')
const buildings=campus.wings?campus.wings.filter(w=>!w.base).map(wing=>surface(footprint(wing))).join(''):
  campus.buildings.map(({x,center:z,w,d})=>surface([[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]])).join('')
const segment=([a,b])=>'M'+a.join(' ')+'L'+b.join(' ')
const paths=campus.streets.map(segment).join('')
const streets=roads.filter(r=>r.type!=='path').map(road=>({...road,
  d:road.segments.map(({a,b})=>segment([a,b])).join('')
}))
const track=campus.track
</script>
<template>
  <g v-once>
    <path :d="site" fill="#275953" stroke="#489885"/>
    <path :d="water" fill="#0d6f9c"/>
    <rect :x="track[0]-track[2]/2" :y="track[1]-track[3]/2" :width="track[2]" :height="track[3]" :rx="track[2]/2" fill="#4d8360" stroke="#d38b64" :stroke-width="scale*6"/>
    <path :d="paths" fill="none" stroke="#a8bcb3" :stroke-width="scale*3.2"/>
    <path v-for="r in streets" :key="r.name" :d="r.d" fill="none"
      :stroke-dasharray="r.type==='planned'?'12 7':undefined"
      :stroke="r.type==='campus'?'#c8f3f2':'#e4b877'" :stroke-width="scale*(r.type==='campus'?6:10)"/>
    <path :d="buildings" fill="#638798" stroke="#b1cdd6" :stroke-width="scale*1.35"/>
  </g>
</template>
