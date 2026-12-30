<script setup>
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createStudio } from '../../campus/people/studio.js'
import { normalizeLook } from '../../campus/people/roster.js'
import avatar from '../../campus/assets/portraits/whale-adult.webp'
const t=inject('cityTour')
const host=ref(),status=ref('准备中')
let studio,timer
function greet(){
  clearTimeout(timer)
  if(!t.motion)return
  studio?.action('Wave')
  timer=setTimeout(()=>studio?.action('Idle'),1720)
}
onMounted(async()=>{
  try{
    studio=createStudio(host.value,()=>{status.value='静态头像'},()=>{})
    studio.play(t.motion)
    if(await studio.select(normalizeLook({id:'whale-adult',outfit:'ribbon'}))){
      studio.focus('face',false)
      status.value=''
      greet()
    }
  }catch(e){if(e.name!=='AbortError')status.value='静态头像'}
})
watch(()=>t.motion,enabled=>studio?.play(enabled))
watch(()=>t.answer,greet)
onBeforeUnmount(()=>{clearTimeout(timer);studio?.destroy()})
</script>

<template>
  <div ref="host" class="tour-portrait" title="小蓝鲸 · 拖动旋转">
    <img v-if="status" :src="avatar" alt="小蓝鲸"/>
  </div>
</template>
