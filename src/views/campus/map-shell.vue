<script setup>
import { onMounted,onBeforeUnmount,ref } from 'vue'
import { campusNames } from './campus-data.js'
import { useRoute,useRouter } from 'vue-router'
import { ArrowLeft,Box,Map,Maximize,Minimize,Landmark,Plus,Minus,Scan,PanelLeft } from 'lucide-vue-next'
import './maps.scss'
defineProps({paper:Boolean,campus:Object,objectId:String,detail:Boolean})
defineEmits(['zoom','reset'])
const route=useRoute(),router=useRouter()
function switchCampus(campus){router.push({name:route.name,query:{...route.query,campus,object:undefined}})}
const full=ref(false), warning=ref('')
const folded=ref(window.innerWidth<=760)
const sync=()=>{full.value=!!document.fullscreenElement}
// 仅切换浏览器全屏，失败时保留可操作的原视图。
async function fullscreen(){
  try {
    if(full.value) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{warning.value='当前浏览器不支持全屏'}
}
onMounted(()=>{sync();document.addEventListener('fullscreenchange',sync)})
onBeforeUnmount(()=>document.removeEventListener('fullscreenchange',sync))
defineExpose({folded})
</script>
<template>
  <main class="atlas" :class="{paper,folded,'has-detail':detail}">
    <header>
      <div class="map-brand"><Landmark :size="29"/><strong>绍兴大学</strong><select :value="campus.key" aria-label="切换校区" @change="switchCampus($event.target.value)">
          <option v-for="(name,key) in campusNames" :key="key" :value="key">{{name}}校区</option>
        </select></div>
      <nav>
        <router-link v-for="(label,key) in {campus:'3D 智慧园区',guide:'2.5D 导览'}" :key="key" :to="{name:key,query:{...route.query,object:key===route.name?route.query.object:objectId}}">
          <component :is="key==='campus'?Box:Map" :size="17"/>{{label}}
        </router-link>
      </nav>
      <div class="map-exit"><router-link aria-label="返回驾驶舱" :to="{name:'overview',query:{year:route.query.year}}"><ArrowLeft :size="17"/><span>返回驾驶舱</span></router-link>
        <button aria-label="切换全屏" :title="warning||'切换全屏'" @click="fullscreen"><Minimize v-if="full"/><Maximize v-else/></button>
      </div>
    </header>
    <section class="map-space">
      <slot/>
      <button class="map-fold glass" :aria-expanded="!folded" :title="folded?'展开面板':'收起面板'" @click="folded=!folded"><PanelLeft/></button>
      <aside v-show="!folded" class="glass map-panel"><slot name="panel"/></aside>
      <div class="map-tools glass"><slot name="tools"/>
        <button title="放大" @click="$emit('zoom',1.25)"><Plus/></button>
        <button title="缩小" @click="$emit('zoom',.8)"><Minus/></button>
        <button title="全景复位" @click="$emit('reset')"><Scan/></button>
      </div>
      <small class="map-source">{{campus.name}} · {{campus.reference}} · {{paper?'插画示意 · 距离为估算值，请勿用于实地导航':'模拟数据 · 建筑尺寸、结构及设备位置均为示意'}}</small>
    </section>
  </main>
</template>
