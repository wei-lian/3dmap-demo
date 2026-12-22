<script setup>
import { groundMatrix, project } from '../paths.js'
import { entryBeds, streamMouth } from './grounds.js'
import { point, unit } from './buildings.js'
import { trails, garden } from './garden.js'
import { campusDrawing } from './paper-landscape.js'
import { shape } from './paper-architecture.js'
import PaperSports from './paper-sports.vue'

const {campus,active}=defineProps({campus:Object,active:String})
const {terrain,trees,roads,plazas,bridges,lawns}=campusDrawing(campus)
const outline=shape(campus.boundary)
// 只描绘外岸，避免主湖与支汊的公共边被画成一条堤。
const lakes=campus.water.map(shape)
const banks=new Map()
for(const outline of campus.water){
  outline.forEach((a,i)=>{
    const b=outline[(i+1)%outline.length]
    const key=[String(a),String(b)].sort().join('/')
    if (banks.has(key))banks.delete(key)
    else banks.set(key,'M'+a+'L'+b)
  })
}
banks.delete(streamMouth.map(p=>String(point(...p))).sort().join('/'))
const bankPath=[...banks.values()].join('')
const trailLines=trails.map(row=>'M'+row.join('L')).join('')
const deck='M'+garden.deck.join('L')
const hedges=entryBeds.map(line=>shape([
  ...line.map(([x,z,w])=>[x,z-w/2]), ...line.map(([x,z,w])=>[x,z+w/2]).reverse()
]))
const shelter=project(...point(...garden.pavilion))
const falls=project(...point(...garden.cascade))
const position=p=>'translate('+p.x+' '+p.z+')'
const hillColors=['#89b783','#81b988','#91c18b','#abd08d','#bfd98a']
const [x,z]=point(0,0)
const local='translate('+x+' '+z+') scale('+unit+')'
</script>
<template>
  <defs>
    <clipPath id="ns-land"><path :d="outline"/></clipPath>
    <linearGradient id="ns-water" x1="0" x2=".8" y1="0" y2="1">
      <stop stop-color="#8bddc8"/><stop offset=".45" stop-color="#65bbba"/><stop offset="1" stop-color="#589ea1"/>
    </linearGradient>
    <linearGradient id="ns-turf" x1="0" y1="0" x2=".7" y2="1">
      <stop stop-color="#e9efc2"/><stop offset=".42" stop-color="#d7eab5"/><stop offset="1" stop-color="#c6dea6"/>
    </linearGradient>
    <pattern id="ns-ripples" patternUnits="userSpaceOnUse" width="29" height="18" patternTransform="rotate(-11)">
      <path d="M2 4q3 -2 6 0t7 0 M13 13q4 -2 8 0t6 0" fill="none" stroke="#dcfae5" stroke-width="1.1" opacity=".78"/>
      <path d="M2 8h4 M21 2h4" stroke="#4c9699" stroke-width=".72"/>
    </pattern>
    <pattern id="ns-dashes" patternUnits="userSpaceOnUse" width="37" height="33" patternTransform="rotate(-22)">
      <path d="M2 11L6 9M12 22l3-2M20 3l6-2M33 25l3-1" fill="none" stroke="#4b896c" stroke-width=".93"/>
      <path d="M8 6l5-1M20 19l6-2M32 13l2-1" stroke="#fffcd1" stroke-width="1.5"/>
    </pattern>
    <g id="ns-broad" stroke="#437d6a" stroke-width=".81">
      <ellipse cx="2" cy="0" rx="6.9" ry="2.18" stroke="none" fill="#406e55" opacity=".21"/>
      <path d="M.3 -6L-.1 .5M0-2L2.5-4" stroke="#695b3e" stroke-width="1.33"/>
      <path d="M-1-3Q-7-1-6-7Q-9-10-5-12Q-4-17 0-15Q5-17 5-12C10-9 6-4 4-5Q2-2-1-3Z" fill="currentColor"/>
      <path d="M-5-9Q-3-13-1-12Q0-16 4-12Q1-12 0-9Z" fill="#e1efa0" stroke="none"/>
      <path d="M-3-5L0-3L0-8M.3-5L3-8" fill="none"/>
    </g>
    <g id="ns-lime"><use href="#ns-broad" color="#9fc968"/></g>
    <g id="ns-bloom"><use href="#ns-broad" color="#e99e88"/></g>
    <g id="ns-pine">
      <ellipse cy="1" rx="5.5" ry="1.8" fill="#437e69" opacity=".25"/>
      <path d="M0 0V-7" stroke="#725640" stroke-width="1.45"/>
      <path d="M0-18L5-9L3-9L6-4Q1-1-6-4L-3-9H-5Z" fill="#478977" stroke="#396f61" stroke-width=".86"/>
      <path d="M0-17L-4-10L0-11L-4-5L1-7Z" fill="#9cc978"/>
    </g>
    <g id="ns-cedar"><use href="#ns-pine" transform="scale(.69 1.16)"/></g>
    <g id="ns-willow">
      <path d="M0 0L-1-8L-4-11M-1-6L4-11" stroke="#665c48" stroke-width="1.3" fill="none"/>
      <path d="M-6-4C-7-18 7-20 6-6M-4-7Q-3-14 0-14Q4-11 3-4" fill="none" stroke="#709c50" stroke-width="2.86"/>
      <path d="M-5-7Q-4-15 0-14Q5-13 5-6M-2-6Q-3-13 0-13" stroke="#b4d766" stroke-width="1.2" fill="none"/>
    </g>
  </defs>
  <g :transform="groundMatrix">
    <path :d="outline" transform="translate(2 6)" fill="#87734f" stroke="#87734f" stroke-width="3" opacity=".3"/>
    <path :d="outline" fill="url(#ns-turf)" stroke="#fff5ce" stroke-width="6.1"/>
    <path :d="outline" fill="url(#ns-dashes)" fill-opacity=".18" stroke="#8da574" stroke-width="1.42"/>
    <g clip-path="url(#ns-land)" class="terrain" data-site="hill" :class="{selected:active==='hill'}">
      <path v-for="(d,i) in lawns" :key="i" :d="d" fill="#b6d988" opacity=".68"/>
      <path v-for="(t,i) in terrain" :key="'ridge-'+i" :d="t.d" :fill="hillColors[t.shade]" opacity=".84" stroke="#608e68" stroke-width=".62"/>
      <path v-for="(t,i) in terrain.filter(t=>t.shade===0)" :key="'grain-'+i" :d="t.d" fill="url(#ns-dashes)" opacity=".52"/>
      <path :d="trailLines" fill="none" stroke="#628151" stroke-width="3.4"/>
      <path :d="trailLines" fill="none" stroke="#f0deb0" stroke-width="2.1"/>
      <path :d="trailLines" fill="none" stroke="#af986e" stroke-dasharray=".33 2" stroke-width="1.36"/>
    </g>
    <path :d="bankPath" fill="none" stroke="#719e77" stroke-width="4.2"/>
    <g v-for="(d,i) in lakes" :key="i" :data-site="i<2?'lake':undefined" :class="{selected:i<2&&active==='lake'}">
      <path :d="d" fill="url(#ns-water)"/>
      <path :d="d" fill="url(#ns-ripples)" opacity=".84"/>
    </g>
    <path :d="bankPath" fill="none" stroke="#e7efbe" stroke-width="1.9"/>
    <path :d="bankPath" fill="none" stroke="#56998c" stroke-width=".7"/>
    <g :transform="local" data-site="lake" fill="none">
      <path :d="deck" stroke="#795740" stroke-width="5"/>
      <path :d="deck" stroke="#dfaf73" stroke-width="3.3"/>
      <path :d="deck" stroke="#885635" stroke-width="3.3" stroke-dasharray=".42 1.6"/>
      <path :d="'M'+garden.steps.join('L')" stroke="#a89870" stroke-width="1.18" stroke-dasharray=".75 1.13"/>
      <g v-for="([u,v,w,d,a],i) in garden.beds" :key="i" :transform="'translate('+u+' '+v+') rotate('+a+')'">
        <rect :x="-w/2" :y="-d/2" :width="w" :height="d" fill="#9eae53" stroke="#658451" stroke-width=".55"/>
        <path :d="'M'+(-w/2)+' 0h'+w" stroke="#ee8682" stroke-width="2.87" stroke-dasharray=".56 1.65"/>
        <path :d="'M'+(-w/2+1.16)+' .65h'+w" stroke="#ffdf77" stroke-width="1.26" stroke-dasharray=".36 1.77"/>
      </g>
    </g>
    <path :d="plazas.stone" fill="#f0e8c7"/>
    <path :d="plazas.plaza" fill="#f8e7c6" stroke="#dac49c" stroke-width=".59"/>
    <path :d="plazas.path" fill="#f7efd0" stroke="#dbc894" stroke-width=".6"/>
    <g fill="none">
      <path v-for="r in roads" :key="r.width" :d="r.d" stroke="#acaa80" :stroke-width="r.width+2.47"/>
      <path v-for="r in roads" :key="'lane'+r.width" :d="r.d" stroke="#fffae1" :stroke-width="r.width+1.08"/>
      <path v-for="r in roads" :key="'path'+r.width" :d="r.d" :stroke="r.width>4?'#e7cda1':'#f6dfb3'" :stroke-width="r.width-.73"/>
      <path v-for="r in roads.filter(r=>r.width>5.5)" :key="'mark'+r.width" :d="r.d" stroke="#fffce8" stroke-dasharray="3 6" stroke-width=".82"/>
    </g>
    <g :transform="local" data-site="gate">
      <g transform="translate(166 -41) rotate(135)">
        <path d="M2 -46 A46 46 0 0 1 2 46" fill="none" stroke="#bca279" stroke-width="8.3"/>
        <path d="M2 -46 A46 46 0 0 1 2 46" fill="none" stroke="#f2dfb3" stroke-width="6.7"/>
        <path d="M-22 -11 H33 V-19 H69 V19 H33 V11 H-22" fill="#ecd4a4" stroke="#bfa57a" stroke-width=".94"/>
        <rect x="-22" y="-2.6" width="46" height="5.2" fill="#95bd62" stroke="#769441" stroke-width=".55"/>
        <path v-for="(d,i) in hedges" :key="i" :d="d" fill="#bb6545" stroke="#985c42" stroke-width=".69"/>
        <circle v-for="v in [-8.64,8.64]" :key="v" cx="55" :cy="v" r="2.55" stroke="#b9ac88" fill="#ffebc8"/>
      </g>
    </g>
    <g v-for="(p,i) in bridges" :key="'bridge'+i">
      <path :d="p.d" fill="#f7e4bb" stroke="#aa9176" stroke-width=".77"/>
      <path :d="p.rails" fill="none" stroke="#7c7054" stroke-width="1.63"/>
      <path :d="p.rails" transform="translate(0 -1)" fill="none" stroke="#fffbe8" stroke-width="1.14"/>
    </g>
  </g>
  <PaperSports :campus="campus" :active="active"/>
  <g class="trees" color="#78b572" pointer-events="none" v-once>
    <use v-for="(t,i) in trees" :key="i" :href="'#ns-'+t.tone" :transform="t.transform"/>
  </g>
  <g data-site="lake">
    <g :transform="position(falls)" stroke="#426860" stroke-width=".65">
      <path d="M-7 2l.6-5 3-1L-3-9 2-10 4-6l2 1 .6 5-2 2Z" fill="#718e7d"/>
      <path d="M-3-7l3-2 2 1 1 6 2 2-1 1-4-2Z" fill="#bae8e9"/>
      <path d="M-1-7L1-3 3 0M0 2q4-1 6 0" stroke="#fffef0" fill="none"/>
    </g>
    <g :transform="position(shelter)" stroke="#655039" stroke-width=".8">
      <path d="M-8-1L3 .5 .5 2-8 0Z" fill="#d49b67"/>
      <path d="M-3 .4v-4M1 1v-4M3 0v-4M-3-.9L1-.3 3-1" fill="none"/>
      <path d="M-4-4 0-7 4-3 1-2Z" fill="#7c6355"/>
      <path d="M0-6L1-3 4-3Z" fill="#ce8c62" stroke="none"/>
    </g>
  </g>
</template>
