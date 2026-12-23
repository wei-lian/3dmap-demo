<script setup>
defineProps({frame:Object})
</script>
<template>
  <svg v-if="frame" class="street-labels" aria-label="道路名称">
    <g v-if="frame.segments.length" fill="none" stroke-linecap="round" stroke-linejoin="round"
      :stroke-dasharray="frame.labels.some(r=>r.selected&&r.type==='planned')?'12 9':undefined">
      <path :d="frame.segments.join(' ')" stroke="#fff5c9" stroke-width="9" opacity=".85"/>
      <path :d="frame.segments.join(' ')" stroke="#ef7628" stroke-width="4"/>
    </g>
    <g v-for="r in frame.labels" :key="r.name" :data-street="r.name" :class="[r.type,{selected:r.selected}]"
      :transform="'translate('+r.x+' '+r.y+') rotate('+r.angle+')'" :font-size="r.size">
      <g v-if="r.dx||r.dy">
        <path :d="'M0 0L'+(-r.dx)+' '+(-r.dy)" stroke="var(--line)" stroke-width="1.5"/>
        <circle :cx="-r.dx" :cy="-r.dy" r="2.5" fill="var(--line)" stroke="#ffffff"/>
      </g>
      <rect v-if="r.selected" :x="-(r.vertical?r.size+9:r.length+5)/2" :y="-(r.vertical?r.length+5:r.size+9)/2"
        :width="r.vertical?r.size+9:r.length+5" :height="r.vertical?r.length+5:r.size+9" rx="6" fill="#883917"/>
      <text :y="r.vertical?0:r.size*.36" :x="r.vertical?0:-.5" :writing-mode="r.vertical?'vertical-rl':'horizontal-tb'"
        text-anchor="middle" :dominant-baseline="r.vertical?'central':'alphabetic'">{{r.title}}</text>
    </g>
  </svg>
</template>
<style lang="scss">
.atlas .street-labels{
  --line:#ffe1a0;
  position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:hidden;
  text{font-weight:700;font-family:"Microsoft YaHei",sans-serif;letter-spacing:1px;paint-order:stroke;
    stroke:#062e3ff5;stroke-width:3.5px;stroke-linejoin:round;fill:#cafcff}
  .city text,.planned text{stroke:#442d1bf7;fill:#ffe8af}
  .planned text{fill:#ffefc8}
  .path text{fill:#f8fff3;stroke:#26483bf5;stroke-width:3px}
  .selected text{fill:#fff;stroke:none}
}
.atlas.paper .street-labels{
  --line:#8a4a26;
  g:not(.selected) text{stroke:#fffcec;stroke-width:3.8px;fill:#13555f}
  :is(.city,.planned):not(.selected) text{fill:#924315}
  .path:not(.selected) text{fill:#496043}
}
</style>
