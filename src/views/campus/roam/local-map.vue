<script setup>
import { computed } from 'vue'
import MapGround from './map-ground.vue'
import { metre } from './ground.js'
import { compassDirections } from '../navigation/streets.js'

const props=defineProps({campus:Object,roads:Array,position:Object})
defineEmits(['north'])
const {campus,roads}=props
const scale=metre(campus)
const k=campus.wings?.84:.57
const move=computed(()=>'scale('+k/scale+') translate('+(-props.position.x)+' '+(-props.position.z)+')')
const directions=[[0,-76],[76,0],[0,76],[-76,0]]
</script>
<template>
  <button class="roam-map" title="朝向正北" aria-label="朝向正北" @click="$emit('north')">
    <svg viewBox="-88 -88 176 176" aria-label="小地图，正北朝上，箭头为视线方向" role="img">
      <defs>
        <clipPath id="roam-bounds"><circle r="65"/></clipPath>
        <linearGradient id="sight" x1="0" y1="1" x2="0" y2="0">
          <stop stop-color="#80f7ff" stop-opacity=".78"/><stop offset="1" stop-color="#6de5ff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <circle r="86" fill="#081a30" fill-opacity=".92" stroke="#c3f2ff99" stroke-width="1.4"/>
      <g clip-path="url(#roam-bounds)">
        <circle r="65" fill="#273d4d"/>
        <g :transform="move">
          <MapGround :campus="campus" :roads="roads"/>
          <g v-if="position.trip?.line.length" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <polyline :points="[[position.x,position.z],...position.trip.line].join(' ')" stroke="#133755" :stroke-width="6*scale/k"/>
            <polyline :points="[[position.x,position.z],...position.trip.line].join(' ')" stroke="#65fff0" :stroke-width="3*scale/k"/>
            <circle :cx="position.trip.line.at(-1)[0]" :cy="position.trip.line.at(-1)[1]" :r="4*scale/k" fill="#ffc24b" stroke="white" :stroke-width="scale/k"/>
          </g>
        </g>
        <g :transform="'rotate('+position.heading+')'">
          <path d="M0 0L-44-60L44-60Z" fill="url(#sight)"/>
          <path d="M0-11L7 7L0 4L-7 7Z" fill="#4dedff" stroke="#04182b" stroke-width="2" stroke-linejoin="round"/>
        </g>
      </g>
      <circle r="65" fill="none" stroke="#fff6"/>
      <text v-for="([x,y],i) in directions" :key="i" :x="x" :y="y+5" text-anchor="middle"
        :fill="i?'#e3f8ff':'#ff947d'" font-size="14" font-weight="600">{{compassDirections[i]}}</text>
    </svg>
  </button>
</template>
