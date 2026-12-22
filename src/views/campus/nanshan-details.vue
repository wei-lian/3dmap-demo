<script setup>
import { groundMatrix, project } from './paths.js'
import PaperTerrain from './nanshan/paper-terrain.vue'
import { inkBuilding } from './nanshan/paper-architecture.js'
import { point, unit } from './nanshan/buildings.js'

const {campus,active}=defineProps({campus:Object,active:String})
const emit=defineEmits(['explore','hover'])
const groups=campus.wings.map(v=>{
  const part=inkBuilding(v)
  part.site=campus.places[v.id]?.id
  if(v.kind==='highrise')part.group='newlyBuilt'
  if(v.number>=15)part.group='wenlan'
  if(v.kind==='portal')part.site='gate'
  return part
}).sort((a,b)=>a.depth-b.depth)
const [x,z]=point(0,0)
const local='translate('+x+' '+z+') scale('+unit+')'
const streetNames=[
  [-205,0,'寅 初 路',11.54], [0,233,'元 培 南 路',-67],
  [116,69,'景 岳 路',-67], [140,-133,'城 南 大 道',54.66],
  [267,519,'坡 塘 路',-42]
].map(([a,b,title,angle])=>{
  const p=project(...point(a,b))
  return {title,transform:'translate('+p.x+' '+p.z+') rotate('+angle+')'}
})
let over=''
function hit(e){
  const id=e.target.closest('[data-site]')?.dataset.site
  return id&&campus.places[id]?id:''
}
function choose(e){
  const id=hit(e)
  if(id)emit('explore',id)
}
function preview(e){
  const id=e?hit(e):''
  if(over!==id)emit('hover',over=id)
}
</script>
<template>
  <svg class="drawing paper-layer campus-layer ns-sketch" viewBox="0 0 1200 820" stroke-linecap="round" stroke-linejoin="round"
    @click="choose" @pointerover="preview" @pointerleave="preview()">
    <PaperTerrain :campus="campus" :active="active"/>
    <g v-once fill="#406955" opacity=".26" pointer-events="none">
      <path v-for="(b,i) in groups" :key="i" :d="b.shadow"/>
    </g>
    <g class="ns-structures">
      <g v-for="(b,i) in groups" :key="i" :data-site="b.site" :class="{selected:active&&(active===b.site||active===b.group)}"
        v-memo="[active===b.site,active===b.group]">
        <path v-for="(part,k) in b.paths" :key="k" v-bind="part"/>
      </g>
    </g>
    <g v-once pointer-events="none" class="ns-typography">
      <text v-for="s in streetNames" :key="s.title" :transform="s.transform">{{s.title}}</text>
      <g :transform="groundMatrix" fill="#fff5d4">
        <g :transform="local">
          <path d="M-446 242l-5-6-3 6-3-3-3 3M-450 244l-3-4-3 4" stroke="#436e60" stroke-width=".97"/>
          <path d="M-296 367q3-6 8 1 6-7 9-2M-307 355q3-5 9 1 4-7 10-3M-321 369q2-5 8 0 3-5 7-1" stroke="#486d62" fill="none" stroke-width="1.16"/>
        </g>
      </g>
    </g>
  </svg>
  <slot/>
</template>
<style lang="scss">
.ns-sketch {
  .ns-typography {text-anchor:middle;font-size:6.7px;fill:#776b52;stroke:#fff7d8;stroke-width:1.69px;font-weight:700;paint-order:stroke}
  .ns-structures [data-site] {transition:filter .18s}
}
</style>
