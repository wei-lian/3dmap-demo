<script setup>
import { computed } from 'vue'
import { project } from './paths.js'
const props=defineProps({block:Object})
const b=props.block,w=b.w,d=b.d,h=b.floors*12
// 三个独立立面使用与地图一致的投影基向量。屋脊按建筑类别抬升。
const palette={
  book:['#376e81','#224c64'],lab:['#6496a3','#3a6677'],school:['#c36b4f','#904e3f'],
  home:['#ba624d','#904439'],cafe:['#e39b4d','#ae552b'],hall:['#408988','#255569'],
  office:['#708cad','#3c5874'],bricks:['#92796a','#604e47']
}[b.style]
const windows=Math.max(4,Math.floor(w/16))
const corner=(x,z,y=0)=>{const p=project(x+600,z+410,y);return [p.x-600,p.z-437]}
const a=corner(-w/2,d/2),c=corner(w/2,d/2)
const front='matrix(.97 .198 0 1 '+a.join(' ')+')'
const side='matrix(.31 -.73 0 1 '+c.join(' ')+')'
const ridge=b.id==='hall'?30:b.id==='library'?24:14
const roof=computed(()=>{
  const u=w/2+5,v=d/2+5
  const ne=corner(u,-v,h),nw=corner(-u,-v,h),se=corner(u,v,h),sw=corner(-u,v,h)
  const l=corner(-u+18,0,h+ridge),r=corner(u-18,0,h+ridge)
  return [[nw,ne,r,l],[nw,l,sw],[sw,l,r,se],[r,ne,se]].map(face=>face.join(' '))
})
</script>
<template>
  <g class="villa" stroke="#445547" stroke-width="1.6" stroke-linejoin="round">
    <path :d="'M'+a+'l-32 -8 0 -'+h+'L'+corner(w/2,-d/2)+'L'+c+'Z'" opacity=".25" fill="#34593e" stroke="none"/>
    <g :transform="side">
      <rect :width="d" :height="h" :y="-h" fill="#b8946c"/>
      <g v-for="row in b.floors" :key="row" :transform="'translate(0 '+(-12*row)+')'">
        <rect v-for="i in 4" :key="i" :x="d*i/5-4" :width="8" height="7" y="2" fill="#48646d" stroke-width=".8"/>
        <path :d="'M0 11h'+d" stroke="#ecd8aa"/>
      </g>
    </g>
    <g :transform="front">
      <rect :width="w" :height="h" :y="-h" :fill="b.id==='dorm'?'#ffc298':'#fff4cb'"/>
      <g v-for="row in b.floors" :key="row" :transform="'translate(0 '+(-12*row)+')'">
        <g v-for="i in windows" :key="i" :transform="'translate('+((i-.5)*w/windows-5)+' 2)'">
          <rect width="10" height="8" rx=".7" stroke-width=".9" class="window-pane" fill="#6295a1"/>
          <path d="M1 7L5 1H9L5 7Z" stroke="none" fill="#fff8d6" opacity=".4"/>
          <path d="M5 0V8M0 3H10" stroke="#f6e6c7" stroke-width=".8"/>
        </g>
        <path :d="'M0 11h'+w" stroke="#c9a575"/>
      </g>
      <g :transform="'translate('+w/2+' 0)'">
        <path d="M-15 0V-17H15V0" fill="#31536a"/>
        <path d="M0 0V-17M-11-5H11" stroke="#dbecdd"/>
        <path d="M-20 0H20L18 5H-24Z" fill="#d7cfbe"/>
        <g v-if="['library','hall','west'].includes(b.id)">
          <rect v-for="x in [-27,-18,14,23]" :key="x" :x="x" :y="-h" width="5" :height="h" fill="#fff6ca" stroke-width=".9"/>
        </g>
        <path v-else d="M-20-16H20L17-11H-23Z" :fill="palette[0]"/>
      </g>
    </g>
    <polygon v-for="(points,i) in roof" :key="i" :points="points" :fill="palette[i===2?0:1]"/>
    <polygon :points="roof[2]" fill="url(#tile)" stroke="none"/>
    <g v-if="b.id==='library'" :transform="'translate(0 '+(-h-14)+') skewY(11)'">
      <path d="M-17 9V-29H17V9Z" fill="#fff1c6"/>
      <circle r="11" cy="-10" fill="#fffdf3"/><path d="M0-18V-10L7-8" fill="none"/>
      <path d="M-24-28L0-48L24-28Z" :fill="palette[1]"/>
      <path d="M0-48V-63L19-58L0-53" fill="#e25f40"/>
    </g>
    <g v-if="b.id==='hall'" :transform="'translate(0 '+(-h+8)+') skewY(11)'">
      <path d="M-44 0L1-31L45 0Z" fill="#ffeabe"/><circle cy="-11" r="6" fill="#ebb054"/>
    </g>
  </g>
</template>
