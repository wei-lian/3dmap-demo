<script setup>
import { computed } from 'vue'
import { project } from './paths.js'
const props=defineProps({block:Object,detailed:Boolean})
const b=props.block,w=b.w,d=b.d,h=b.floors*(props.detailed?14:12)
// 三个独立立面使用与地图一致的投影基向量。屋脊按建筑类别抬升。
const originalPalette={
  book:['#376e81','#224c64'],lab:['#6496a3','#3a6677'],school:['#c36b4f','#904e3f'],
  home:['#ba624d','#904439'],cafe:['#e39b4d','#ae552b'],hall:['#408988','#255569'],
  office:['#708cad','#3c5874'],bricks:['#92796a','#604e47']
}[b.style]
const nanshanPalette={
  library:['#3d7c83','#285560'],lab:['#72a2a1','#426f78'],class:['#cb7653','#94513f'],
  dorm:['#d39a6b','#976948'],food:['#e3a14c','#b65e32'],hall:['#4c8c88','#2d6563'],
  east:['#84a5b1','#516e7c'],west:['#ad775e','#754b40']
}
const palette=props.detailed?nanshanPalette[b.id]:originalPalette
const windows=Math.max(4,Math.floor(w/(props.detailed?13:16)))
const corner=(x,z,y=0)=>{const p=project(x+600,z+410,y);return [p.x-600,p.z-437]}
const a=corner(-w/2,d/2),c=corner(w/2,d/2)
const front='matrix(.97 .198 0 1 '+a.join(' ')+')'
const side='matrix(.31 -.73 0 1 '+c.join(' ')+')'
const ridge=props.detailed?({library:36,lab:15,class:21,dorm:10,food:7,hall:28,east:13,west:23}[b.id]||14):(b.id==='hall'?30:b.id==='library'?24:14)
const parapet=props.detailed?({library:7,lab:11,class:5,dorm:6,food:4,hall:13,east:12,west:4}[b.id]||4):0
const roof=computed(()=>{
  const u=w/2+5,v=d/2+5
  const ne=corner(u,-v,h+parapet),nw=corner(-u,-v,h+parapet),se=corner(u,v,h+parapet),sw=corner(-u,v,h+parapet)
  const l=corner(-u+18,0,h+parapet+ridge),r=corner(u-18,0,h+parapet+ridge)
  return [[nw,ne,r,l],[nw,l,sw],[sw,l,r,se],[r,ne,se]].map(face=>face.join(' '))
})
</script>
<template>
  <g class="villa" :class="{detailed}" stroke="#445547" stroke-width="1.6" stroke-linejoin="round">
    <path :d="'M'+a+'l-32 -8 0 -'+h+'L'+corner(w/2,-d/2)+'L'+c+'Z'" :opacity="detailed?.18:.25" fill="#243e36" stroke="none"/>
    <g :transform="side">
      <rect :width="d" :height="h" :y="-h" fill="#b8946c"/>
      <path v-if="detailed" :d="'M0 '+(-h+5)+'H'+d+'M0 '+(-h/3)+'H'+d+'M0 '+(-2*h/3)+'H'+d" fill="none" stroke="#f4dfb8" stroke-width="2.1" opacity=".66"/>
      <g v-for="row in b.floors" :key="row" :transform="'translate(0 '+(-12*row)+')'">
        <rect v-for="i in 4" :key="i" :x="d*i/5-4" :width="8" height="7" y="2" fill="#48646d" stroke-width=".8"/>
        <path :d="'M0 11h'+d" stroke="#ecd8aa"/>
      </g>
      <g v-if="detailed&&['lab','east'].includes(b.id)" opacity=".72">
        <path v-for="i in 5" :key="i" :d="'M'+(d*i/6)+' '+(-h)+'V0'" stroke="#e8f2dd" stroke-width="2.2"/>
      </g>
    </g>
    <g :transform="front">
      <rect :width="w" :height="h" :y="-h" :fill="b.id==='dorm'?'#ffc298':'#fff4cb'"/>
      <rect v-if="detailed" x="0" :y="-h" :width="w" height="5" :fill="palette[1]" opacity=".62"/>
      <g v-for="row in b.floors" :key="row" :transform="'translate(0 '+(-12*row)+')'">
        <g v-for="i in windows" :key="i" :transform="'translate('+((i-.5)*w/windows-5)+' 2)'">
          <rect width="10" height="8" rx=".7" stroke-width=".9" class="window-pane" fill="#6295a1"/>
          <path d="M1 7L5 1H9L5 7Z" stroke="none" fill="#fff8d6" opacity=".4"/>
          <path d="M5 0V8M0 3H10" stroke="#f6e6c7" stroke-width=".8"/>
        </g>
        <path :d="'M0 11h'+w" stroke="#c9a575"/>
        <path v-if="detailed&&['dorm','class'].includes(b.id)" :d="'M0 12H'+w" stroke="#f7e4bd" stroke-width="2.2" opacity=".8"/>
        <g v-if="detailed&&b.id==='dorm'" fill="none" stroke="#805c45" stroke-width="1.2">
          <path v-for="i in windows" :key="'balcony'+i" :d="'M'+((i-.5)*w/windows-7)+' 9v3h14v-3'"/>
        </g>
      </g>
      <g v-if="detailed&&['lab','east'].includes(b.id)" fill="none" stroke="#f8e7c1" stroke-width="2.4" opacity=".82">
        <path v-for="i in 5" :key="'fin'+i" :d="'M'+(i*w/6)+' '+(-h)+'V0'"/>
      </g>
      <g v-if="detailed&&b.id==='hall'" opacity=".8">
        <rect :x="w*.13" :y="-h+12" :width="w*.74" :height="h*.56" rx="5" fill="#94c5bd" stroke="#eef3d5" stroke-width="2"/>
        <path :d="'M'+(w*.5)+' '+(-h+12)+'V'+(-h*.44)+'M'+(w*.13)+' '+(-h*.68)+'H'+(w*.87)" stroke="#fff1cd" stroke-width="2.2"/>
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
      <g v-if="detailed&&b.id==='food'" :transform="'translate('+w*.78+' '+(-h+4)+')'" fill="#a75e40" stroke="#76503b" stroke-width="1.5">
        <path d="M-8 0V-30H8V0Z"/><path d="M-11-30H11L8-35H-8Z" fill="#ead1a5"/>
        <path d="M-7-24H7M-7-16H7M-7-8H7" stroke="#f0d8ab"/>
      </g>
      <g v-if="detailed&&b.id==='west'" :transform="'translate('+w*.2+' '+(-h*.2)+')'" fill="#fff0ca" stroke="#8b5b43" stroke-width="1.5">
        <path d="M-9 0V-20Q0-32 9-20V0Z"/><path d="M-14-27H14V-22H-14Z"/>
      </g>
    </g>
    <polygon v-for="(points,i) in roof" :key="i" :points="points" :fill="palette[i===2?0:1]"/>
    <polygon :points="roof[2]" fill="url(#tile)" stroke="none"/>
    <g v-if="detailed&&['lab','east','dorm'].includes(b.id)" opacity=".86">
      <g v-for="i in 3" :key="'solar'+i" :transform="'translate('+(-w*.34+i*w*.17)+' '+(-h-7)+') skewY(-8)'">
        <path d="M-13 0H13L10-10H-10Z" fill="#457b88" stroke="#d7e2d1" stroke-width="1.3"/>
        <path d="M0-9V-1M-10-5H11" stroke="#b8d9d2" stroke-width="1"/>
      </g>
    </g>
    <g v-if="b.id==='library'" :transform="'translate(0 '+(-h-14)+') skewY(11)'">
      <path d="M-17 9V-29H17V9Z" fill="#fff1c6"/>
      <circle r="11" cy="-10" fill="#fffdf3"/><path d="M0-18V-10L7-8" fill="none"/>
      <path d="M-24-28L0-48L24-28Z" :fill="palette[1]"/>
      <path d="M0-48V-63L19-58L0-53" fill="#e25f40"/>
    </g>
    <g v-if="b.id==='hall'" :transform="'translate(0 '+(-h+8)+') skewY(11)'">
      <path d="M-44 0L1-31L45 0Z" fill="#ffeabe"/><circle cy="-11" r="6" fill="#ebb054"/>
    </g>
    <g v-if="detailed&&b.id==='lab'" :transform="'translate('+(-w*.32)+' '+(-h-14)+') skewY(11)'">
      <path d="M-14 3V-25H14V3Z" fill="#8dbcb4" stroke="#f1ebd0" stroke-width="2"/>
      <path d="M-14-25L0-37L14-25Z" fill="#568b90" stroke="#e9e2c2" stroke-width="2"/>
      <path d="M0-32V2M-10-7H10" stroke="#e7f1d7" stroke-width="2"/>
    </g>
    <g v-if="detailed&&b.id==='dorm'" :transform="'translate('+w*.28+' '+(-h-17)+')'" fill="#c99056" stroke="#835b3b" stroke-width="1.5">
      <rect x="-11" y="-12" width="22" height="12" rx="2"/><path d="M-8-12V-20H8V-12Z" fill="#e4bd7c"/>
    </g>
  </g>
</template>
<style lang="scss">
.paper-map .villa.detailed{filter:drop-shadow(4px 7px 3px #33493c55)}
.paper-map .villa.detailed:hover{filter:drop-shadow(5px 8px 4px #34473b88) brightness(1.04)}
</style>
