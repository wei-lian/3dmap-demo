<script setup>
import { terraces } from './grounds.js'
import { shape } from './paper-architecture.js'
import { groundMatrix } from '../paths.js'
import { unit, point } from './buildings.js'

defineProps({campus:Object,active:String})
const [x,z]=point(0,0)
const transform='translate('+x+' '+z+') scale('+unit+')'
// 将垂直高度反算为轴测平面内的偏移，投影后与 project() 使用的楼层高度一致。
const determinant=.97*.73+.31*.198
function roof([cx,cz,w,d,h],color){
  const base=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[cx+u*w/2,cz+v*d/2])
  const top=base.map(([a,b])=>[a-.31*h/determinant,b-.97*h/determinant])
  return {top:shape(top),wall:shape([base[1],base[2],base[3],top[3],top[2],top[1]]),color}
}
const decks=terraces.map(t=>roof(t,t[4]<8?'#75a75b':'#b9be76'))
decks.push(roof([192.95,258,22.9,16.03,11.92],'#569447'))
function field({x,z,w,d,game}){
  const length=Math.max(w,d),width=Math.min(w,d)
  const xScale=game==='football'?(length-3*unit)/105:length/33
  const zScale=game==='football'?(width-3*unit)/68:width/19
  return 'translate('+x+' '+z+') rotate('+(w<d?90:0)+') scale('+xScale+' '+zScale+')'
}
</script>

<template>
  <g class="ns-playing-fields">
    <defs>
      <pattern id="ns-pitch" patternUnits="userSpaceOnUse" width="64" height="15.1">
        <rect width="64" height="15.1" fill="#88be70"/>
        <rect width="64" height="7.6" fill="#78b170"/>
      </pattern>
      <pattern id="ns-stairs" width="2.2" height="8" patternUnits="userSpaceOnUse">
        <rect width="2.2" height="8" fill="#c7c697"/>
        <path d="M0 0V8" stroke="#faf1c7" stroke-width="1.5"/>
      </pattern>
      <g id="ns-soccer" stroke="#fffde8" fill="none" stroke-width=".84">
        <rect x="-34" y="-52.5" width="68" height="105" fill="url(#ns-pitch)"/>
        <path d="M-34 0H34"/><circle r="9.15"/><circle r=".9" fill="white"/>
        <g v-for="s in [-1,1]" :key="s" :transform="'scale(1 '+s+')'">
          <path d="M-20 52.5V36H20V52.5M-9 52.5V47H9V52.5M-8 36Q0 26 8 36"/>
          <path d="M-4 52V55H4V52" fill="#e0f4de88"/><circle cy="41.5" r=".87" fill="white"/>
        </g>
      </g>
    </defs>
    <g :transform="groundMatrix">
      <g :transform="transform">
        <g transform="translate(58 237)" data-site="field" :class="{selected:active==='field'}">
          <rect x="-47" y="-92" width="94" height="184" rx="4" fill="#a6bf73" stroke="#82a062"/>
          <rect x="-46.3" y="-88.5" width="92.6" height="177" rx="46.3" fill="#db7252" stroke="#99574a" stroke-width="1.4"/>
          <rect v-for="i in 8" :key="i" :x="-46.3+1.22*i" :y="-88.5+1.22*i" :width="92.6-i*2.44" :height="177-i*2.44"
            :rx="46.3-i*1.22" stroke="#fff0ce" fill="none" stroke-width=".48"/>
          <use href="#ns-soccer"/>
          <path d="M-46 22H-36M-46 24H-36M36 -25H46M36 -23H46" stroke-width=".92" stroke="#fff6d6"/>
          <path d="M0 56V77M-20 -61H20" stroke="#ecaa78" stroke-width="3.8"/>
          <path d="M-15 65H-9M14 -58H21" stroke="#557991" stroke-width="3.53"/>
        </g>
        <g data-site="sports" stroke="#586f6e" :class="{selected:active==='sports'}">
          <path d="M116 144H249V330H116Z" fill="#b8c4ac" stroke-width="1.5"/>
          <path d="M151 148H249V325H150Z" fill="#91a8a7"/>
          <path v-for="i in 10" :key="'tile'+i" :d="'M'+(149+i*9.55)+' 149V324'" stroke="#c6bb99" stroke-width="1.4"/>
          <g v-for="(deck,i) in decks" :key="'deck'+i">
            <path :d="deck.wall" fill="#647f83" stroke="#42626e" stroke-width="1.12"/>
            <path :d="deck.top" :fill="deck.color" stroke="#fff4d7" stroke-width="1.8"/>
          </g>
          <path d="M188 226L193 227L195 241L190 241Z" stroke="#e9eddc" stroke-width="1.31" fill="#a8b1a8"/>
          <path d="M191 228L193 240" stroke="#fff1d5" stroke-width="3.95" stroke-dasharray="1 2.5"/>
          <g v-for="t in [142,282]" :key="t" :transform="'translate(116 '+t+')'">
            <path d="M0 3L28 -3V36L0 44Z" fill="url(#ns-stairs)"/>
            <path d="M5 13L23 8M19 19L26 17M10 33L25 29" stroke="#9eb36b" stroke-width="2.8"/>
            <path d="M0 3L28 -3M0 44L28 36" stroke="#fdf8dc" stroke-width="2"/>
          </g>
          <path d="M115 187H139V280H115Z" fill="#e9e5d4" stroke-width="1.3"/>
          <g v-for="i in 5" :key="i" :transform="'translate(116 '+(171.9+17.95*i)+')'">
            <path d="M0 0H13V15H0Z" fill="#5484a2" stroke="#455c73"/>
            <path d="M2 0V15M5 0V15M8 0V15M11 0V15" stroke="#96bdcf" stroke-width=".73"/>
          </g>
          <path d="M125 181H143V277H125Z" fill="#475962"/>
          <path d="M120 178H148V274H120Z" fill="#c8c078" stroke="#fdf8e3" stroke-width="2.6"/>
          <rect x="130" y="205" width="5.4" height="33" fill="#6b9696" stroke="#fdf4dc"/>
          <path d="M158 191L168 191L164 170L156 170Z" fill="#eae9d0" stroke-width="1.3"/>
          <path d="M158 174H163M159 178H164M159 182H164M160 186H165" stroke="#436679" stroke-width="1.87"/>
        </g>
      </g>
    </g>
    <g v-for="(court,i) in campus.pitches" :key="i" :transform="'translate(0 '+(-court.level*unit)+')'" data-site="sports">
      <g :transform="groundMatrix">
        <g :transform="field(court)" fill="none" stroke="#fff8d6" stroke-width=".57">
          <use v-if="court.game==='football'" href="#ns-soccer" transform="rotate(90)"/>
          <g v-else>
            <rect x="-16.5" y="-9.4" width="33" height="18.8" fill="#d57558" stroke="#7e604f" stroke-width=".5"/>
            <rect x="-13.7" y="-7.5" width="27.4" height="15" fill="#469d8e"/>
            <path d="M0-7.5V7.5"/>
            <path v-if="court.game==='tennis'" d="M-13.7-5.7H13.7M-13.7 5.7H13.7M-7-5.7V5.7M7-5.7V5.7M-7 0H7"/>
            <g v-else>
              <circle r="1.84" fill="#d57558"/>
              <path v-for="s in [-1,1]" :key="s" :transform="'scale('+s+' 1)'" d="M13-6Q1 0 13 6M13-2.5H8V2.5H13Z" fill="#d57558"/>
            </g>
          </g>
        </g>
      </g>
    </g>
  </g>
</template>
