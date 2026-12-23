<script setup>
import { onMounted,onBeforeUnmount,ref } from 'vue'
import { campusNames } from './campus-data.js'
import { useRoute,useRouter } from 'vue-router'
import { ArrowLeft,Box,Map,Maximize,Minimize,Landmark,Plus,Minus,Scan,PanelLeft,LayoutGrid } from 'lucide-vue-next'
import './maps.scss'
const props=defineProps({paper:Boolean,campus:Object,objectId:String,detail:Boolean,walking:Boolean})
defineEmits(['zoom','reset'])
const route=useRoute(),router=useRouter()
function switchCampus(campus){router.push({name:route.name,query:{...route.query,campus,object:undefined,street:undefined}})}
// 从手绘图进入三维时，已选地点直达原校区。普通入口先展示校区总览。
function mapLink(name){
  if(name==='campus' && props.paper && !props.objectId && !route.query.street)return {name,query:{year:route.query.year}}
  return {name,query:{...route.query,campus:props.campus.key,object:name===route.name?route.query.object:props.objectId}}
}
const full=ref(false), warning=ref('')
const folded=ref(window.innerWidth<=760)
const compact=window.matchMedia('(max-width:760px)')
let widePanelFolded=false
// 进窄屏时收起南山数据面板，避免把取景和视角菜单一起挡住。横屏时恢复原选择。
function orient({matches}){
  if(matches){
    if(!props.detail)widePanelFolded=folded.value
    folded.value=true
  }else if(!props.detail)folded.value=widePanelFolded
}
const sync=()=>{full.value=!!document.fullscreenElement}
// 仅切换浏览器全屏，失败时保留可操作的原视图。
async function fullscreen(){
  try {
    if(full.value) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{warning.value='当前浏览器不支持全屏'}
}
onMounted(()=>{
  sync()
  document.addEventListener('fullscreenchange',sync)
  if(props.campus.wings||!props.paper)compact.addEventListener('change',orient)
})
onBeforeUnmount(()=>{
  document.removeEventListener('fullscreenchange',sync)
  compact.removeEventListener('change',orient)
})
defineExpose({folded})
</script>
<template>
  <main class="atlas" :class="{paper,folded,'has-detail':detail,'is-walking':walking}">
    <header>
      <div class="map-brand">
        <template v-if="paper"><Landmark :size="29"/><strong>绍兴大学</strong></template>
        <router-link v-else class="to-campuses" title="全部校区" aria-label="全部校区" :to="{name:'campus',query:{year:route.query.year}}" active-class="campus-route" exact-active-class="campus-route"><LayoutGrid :size="18"/><b>全部校区</b></router-link>
        <select :value="campus.key" aria-label="切换校区" @change="switchCampus($event.target.value)">
          <option v-for="(name,key) in campusNames" :key="key" :value="key">{{name}}校区</option>
        </select></div>
      <nav>
        <router-link v-for="(label,key) in {campus:'3D 智慧园区',guide:'2.5D 导览'}" :key="key" :to="mapLink(key)">
          <component :is="key==='campus'?Box:Map" :size="17"/>{{label}}
        </router-link>
      </nav>
      <div class="map-exit"><router-link aria-label="返回驾驶舱" :to="{name:'overview',query:{year:route.query.year}}"><ArrowLeft :size="17"/><span>返回驾驶舱</span></router-link>
        <button aria-label="切换全屏" :title="warning||'切换全屏'" @click="fullscreen"><Minimize v-if="full"/><Maximize v-else/></button>
      </div>
    </header>
    <section class="map-space">
      <slot/>
      <button v-if="!walking" class="map-fold glass" :aria-expanded="!folded" :title="folded?'展开面板':'收起面板'" @click="folded=!folded"><PanelLeft/></button>
      <aside v-show="!folded&&!walking" class="glass map-panel"><slot name="panel"/></aside>
      <div v-if="!walking" class="map-tools glass"><slot name="tools"/>
        <button title="放大" @click="$emit('zoom',1.25)"><Plus/></button>
        <button title="缩小" @click="$emit('zoom',.8)"><Minus/></button>
        <button title="全景复位" @click="$emit('reset')"><Scan/></button>
      </div>
      <small v-if="!walking&&campus.wings" class="map-source">南山 · 参考公开航拍与校园导图 · {{paper?'路线示意，勿作实地导航':'楼层、设备及校外街区为示意'}}</small>
      <small v-else-if="!walking" class="map-source">{{campus.name}} · {{campus.reference}} · {{paper?'校园与周边为插画示意，勿用于实地导航':'模拟数据 · 建筑、设备位置及周边街区为示意'}}</small>
    </section>
  </main>
</template>
