<script setup>
const emit=defineEmits(['click'])
defineProps({position:Object,moving:Boolean,stride:Number,character:Object,scale:{type:Number,default:1}})
</script>
<template>
  <g class="walker" :transform="'translate('+position.x+' '+position.z+') scale('+scale+')'" role="button" tabindex="0" aria-label="查看导览人物进度" @click.stop="emit('click')" @keydown.enter.stop="emit('click')" @keydown.space.prevent.stop="emit('click')" style="cursor:pointer">
    <ellipse cy="2" rx="18" ry="6" fill="#4b5747" opacity=".32"/>
    <g :transform="'scale('+(position.dx<0?-1:1)+' 1) translate(0 '+(moving?-Math.abs(stride)*2:0)+')'" stroke="#4a392f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <g v-for="s in [-1,1]" :key="s" :transform="'translate('+(position.dx?0:s*4)+' -15) rotate('+(position.dx?stride*s*36:stride*s*10)+')'">
        <path d="M0 0V12" stroke="#384966" stroke-width="7"/>
        <path d="M-3 8L4 8Q11 12 6 15H-3Z" fill="#fff8df"/>
      </g>
      <path d="M-10-32Q0-40 10-32L11-13Q0-8-11-13Z" :fill="character.shirt"/>
      <path v-for="s in [-1,1]" :key="s" d="M0 0V12" :transform="'translate('+(position.dx?0:s*11)+' -29) rotate('+(position.dx?-stride*s*40:-s*19)+')'" stroke="#f6be83" stroke-width="6"/>
      <circle cy="-45" r="17" fill="#ffcf98"/>
      <path d="M-16-38Q-24-54-10-60Q9-69 17-50Q1-56-4-46L-9-47V-37Z" fill="#533b34"/>
      <g v-if="position.dz!==-1" :transform="'translate('+(position.dx?8:1)+' 0)'" fill="#352e2c">
        <ellipse v-for="s in [-1,1]" :key="s" :cx="s*5" cy="-43" rx="1" ry="1.8"/>
        <path d="M-2-37Q0-35 3-37" fill="none" stroke-width="1.3"/>
      </g>
      <path v-else d="M-16-45Q-15-23 14-32L17-50Z" fill="#533b34"/>
      <path d="M-19-52Q-18-71-1-69Q16-68 18-51Z" :fill="character.hat"/>
      <path :d="position.dx?'M-6-53H24Q27-47 3-48Z':'M-19-53H19V-49H-19Z'" fill="#ef8736"/>
      <rect v-if="position.dz!==1" :x="position.dx?-16:-9" y="-31" :width="position.dx?11:18" height="18" rx="4" fill="#36a8a2"/>
    </g>
  </g>
</template>
