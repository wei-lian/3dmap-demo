<script setup>
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  X, ChevronLeft, ChevronRight, Check, UserRound, UsersRound, Shirt, Glasses,
  Headphones, Ban, RotateCcw, Rotate3D, ScanFace, Fullscreen, Pause, Play, Download,
  ChevronsRight, PersonStanding, Footprints, Hand, FileBox, Archive, RefreshCw
} from 'lucide-vue-next'
import { people, exportChoices, personFor, wardrobe, remember, outfitsFor, accessories } from './roster.js'
import { portrait } from './sources.js'

defineProps({applyLabel:{type:String,default:'选用角色'}})
const emit=defineEmits(['close','apply'])
const state=reactive(wardrobe())
const current=computed(()=>personFor(state.active))
const look=computed(()=>state.looks[state.active])
const suit=computed(()=>outfitsFor(state.active))
const previews=import.meta.glob('../assets/outfits/*.webp',{eager:true,import:'default'})
const garment=id=>previews['../assets/outfits/'+state.active+'-'+id+'.webp']
const motion=inject('motion')
const modal=ref(),preview=ref(),busy=ref(true),error=ref('')
const zoomed=ref(false),playing=ref(motion.enabled.value),action=ref('Idle')
const exporting=ref(''),exportMenu=ref(false),message=ref('')
const accessoryIcons={none:Ban,glasses:Glasses,audio:Headphones}
const actions=[['Idle','站立',PersonStanding],['Walk','行走',Footprints],['Wave','挥手',Hand]]
let studio,disposed=false,order=0,job

// 连续快速换人时只接收最后一次选择，弹框关闭即取消未完成的加载。
async function select(){
  const seq=++order
  busy.value=true
  error.value=''
  try{
    if(!studio){
      const {createStudio}=await import('./studio.js')
      if(disposed||seq!==order)return
      studio=createStudio(preview.value,()=>{
        error.value='3D 预览已中断，请重试'
        studio?.destroy()
        studio=null
      })
    }
    studio.play(playing.value)
    studio.action(action.value)
    studio.zoom(Number(zoomed.value),false)
    await studio.select({...look.value})
  }catch(e){
    if(!disposed&&e.name!=='AbortError'&&seq===order)error.value='角色预览加载失败'
  }finally{if(seq===order)busy.value=false}
}
function choose(id){
  if(exporting.value)return
  exportMenu.value=false
  message.value=''
  state.active=id
}
function step(delta){
  const index=people.findIndex(p=>p.id===state.active)
  choose(people[(index+delta+people.length)%people.length].id)
}
function keys(e){
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    e.stopPropagation()
    step(e.key==='ArrowRight'?1:-1)
  }
}
function animate(name){
  action.value=name
  studio?.action(name)
  playing.value=true
}
function zoom(){
  zoomed.value=!zoomed.value
  studio?.zoom(Number(zoomed.value),motion.enabled.value)
}
function apply(){
  remember(state)
  emit('apply',{...look.value})
}
function cancel(){
  if(exportMenu.value){exportMenu.value=false;return}
  emit('close')
}

// 批量下载一次生成一个 ZIP。其他人的衣服使用本次编辑过的款式，未编辑时为上次选择。
async function save(mode){
  if(exporting.value)return
  job=new AbortController()
  exportMenu.value=false
  exporting.value='准备模型…'
  message.value=''
  const choices=exportChoices(mode,state)
  try{
    const {download,exportLooks}=await import('./export.js')
    const result=await exportLooks(choices,job.signal,(i,n)=>{exporting.value='生成中 '+i+' / '+n})
    if(!disposed&&!job.signal.aborted){
      download(result)
      message.value='已生成 '+choices.length+' 个模型'
    }
  }catch(e){
    if(e.name!=='AbortError')message.value='生成失败，请检查网络后重试'
  }finally{exporting.value=''}
}
watch(()=>state.active,select)
watch(()=>[look.value.outfit,look.value.accessory],()=>{
  studio?.dress(look.value)
  message.value=''
})
watch(playing,value=>studio?.play(value))
onMounted(()=>{
  modal.value.showModal()
  select()
})
onBeforeUnmount(()=>{
  disposed=true
  order++
  job?.abort()
  studio?.destroy()
  modal.value.close()
})
</script>
<template>
  <dialog ref="modal" aria-labelledby="studio-name" class="character-studio" @keydown="keys" @cancel.prevent="cancel"
    @click.self="cancel">
    <div class="studio-frame" @click="exportMenu=false">
      <div class="studio-top">
        <h2 id="studio-name"><UsersRound/>选择漫游角色</h2>
        <div class="studio-output" @click.stop>
          <span v-if="message" role="status">{{message}}</span>
          <button v-if="exporting" @click="job?.abort()">{{exporting}}<X/></button>
          <button v-else :aria-expanded="exportMenu" @click="exportMenu=!exportMenu"><Download/>导出模型</button>
          <div v-if="exportMenu" class="studio-download">
            <button @click="save('single')"><FileBox/>当前造型 <small>GLB</small></button>
            <button @click="save('outfits')"><Shirt/>当前角色 3 套服装 <small>ZIP</small></button>
            <button @click="save('all')"><Archive/>三男三女共 6 人 <small>ZIP</small></button>
            <button @click="save('wardrobes')"><Archive/>六人全套 18 款 <small>ZIP</small></button>
          </div>
        </div>
        <button class="studio-close" aria-label="关闭选角" @click="$emit('close')"><X/></button>
      </div>
      <div class="studio-layout">
        <section class="studio-roster" aria-label="可用角色">
          <div class="studio-grid">
            <button v-for="p in people" :key="p.id" :aria-pressed="state.active===p.id" :disabled="!!exporting"
              :class="{'studio-mascot':!p.gender}" :aria-label="'选择'+p.name" @click="choose(p.id)">
              <img :src="portrait(p.id)" alt="" draggable="false"/>
              <span>{{p.name}}</span>
              <small v-if="!p.gender">{{p.group}}</small>
              <i v-if="state.active===p.id"><Check/></i>
            </button>
          </div>
        </section>
        <section class="studio-scene" aria-label="3D 角色预览">
          <div class="studio-grid-lines"></div>
          <div ref="preview" class="studio-preview" :aria-busy="busy"></div>
          <div class="studio-pending" v-if="busy||error" role="status">
            <img :src="portrait(state.active)" alt=""/>{{error||'正在加载角色…'}}
            <button v-if="error" @click="select"><RefreshCw/>重试</button>
          </div>
          <button aria-label="上一个角色" class="studio-prev" @click="step(-1)"><ChevronLeft/></button>
          <button aria-label="下一个角色" class="studio-next" @click="step(1)"><ChevronRight/></button>
          <div class="studio-rotate">
            <span><Rotate3D/>拖动旋转</span>
            <button @click="zoom"><Fullscreen v-if="zoomed"/><ScanFace v-else/>{{zoomed?'全身':'近看'}}</button>
            <button aria-label="查看背面" title="正背面切换" @click="studio?.turn(Math.PI)"><Rotate3D/></button>
            <button aria-label="角色复位" title="角色复位" @click="studio?.reset()"><RotateCcw/></button>
          </div>
        </section>
        <section class="studio-choices">
          <div class="studio-id" aria-live="polite">
            <div><h3>{{current.name}}</h3><span>{{current.group}}</span></div>
            <p v-if="current.gender">{{current.gender}}<b></b>{{current.height}} cm<b></b>{{current.hair}}</p>
            <p v-else>蓝鲸帽<b></b>浅蓝长发<b></b>黄领巾</p>
          </div>
          <div class="studio-style">
            <h4><Shirt/>服装</h4>
            <div class="studio-clothes">
              <button v-for="(name,id) in suit" :key="id" :aria-pressed="look.outfit===id" :disabled="!!exporting"
                @click="look.outfit=id">
                <img :src="garment(id)" draggable="false" alt=""/>{{name}}
              </button>
            </div>
          </div>
          <div v-if="current.gender" class="studio-style">
            <h4><Glasses/>配饰</h4>
            <div>
              <button v-for="(name,id) in accessories" :key="id" :aria-pressed="look.accessory===id" :disabled="!!exporting"
                @click="look.accessory=id">
                <component :is="accessoryIcons[id]"/>{{name}}
              </button>
            </div>
          </div>
          <div class="studio-style">
            <h4><UserRound/>动作预览</h4>
            <div class="studio-acts">
              <button v-for="[id,name,icon] in actions" :key="id" :aria-pressed="action===id" @click="animate(id)">
                <component :is="icon"/>{{name}}
              </button>
              <button :aria-label="playing?'暂停动作':'播放动作'" @click="playing=!playing">
                <Pause v-if="playing"/><Play v-else/>
              </button>
            </div>
          </div>
          <button class="studio-apply" :disabled="busy||!!error||!!exporting" @click="apply">{{applyLabel}}<ChevronsRight/></button>
        </section>
      </div>
    </div>
  </dialog>
</template>
<style lang="scss" src="./studio.scss"></style>
