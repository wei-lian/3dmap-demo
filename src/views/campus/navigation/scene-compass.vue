<script setup>
import { ref, shallowRef } from 'vue'
import { headingName } from './streets.js'
import CompassRose from './compass-rose.vue'
import StreetLabels from './street-labels.vue'
import RoadBrowser from './road-browser.vue'

defineProps({roads:Array,active:String,enabled:Boolean,detail:Boolean,hidden:Boolean})
defineEmits(['locate','north','toggle'])
const heading=ref(0),frame=shallowRef()
function setView(angle,labels){
  heading.value=angle
  frame.value=labels
}
defineExpose({setView})
</script>
<template>
  <StreetLabels v-if="!hidden" :frame="frame"/>
  <div v-if="!hidden" class="scene-compass">
    <button title="将地图转向正北" aria-label="将地图转向正北" @click="$emit('north')">
      <CompassRose :heading="heading"/>
      <span>朝{{headingName(heading)}} {{Math.round(heading)%360}}°</span>
    </button>
    <RoadBrowser v-if="roads.length&&!detail" :roads="roads" :active="active" :enabled="enabled"
      @locate="$emit('locate',$event)" @toggle="$emit('toggle',$event)"/>
  </div>
</template>
<style lang="scss">
.atlas .scene-compass{
  position:absolute;top:78px;left:calc(var(--panel) + 31px);display:grid;gap:7px;
  justify-items:start;pointer-events:none;z-index:1;
  >button{display:flex;flex-direction:column;gap:2px;pointer-events:auto;min-width:76px;
    span{font:600 11px/1.6 'Microsoft YaHei',sans-serif;background:var(--glass);padding:1px 9px;border-radius:12px}
    &:hover .compass-rose{filter:drop-shadow(0 0 6px #7addff)}
  }
}
.atlas.folded .scene-compass{left:15px}
@media(max-width:760px){
  .atlas.folded .scene-compass{top:62px;left:6px;gap:5px}
  .atlas .scene-compass .road-browser{margin-left:4px}
  .atlas .scene-compass button.road-toggle{padding:5px 9px;min-height:31px}
  .atlas:not(.folded) .scene-compass{display:none}
}
</style>
