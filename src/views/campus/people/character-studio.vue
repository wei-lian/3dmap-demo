<script setup>
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  X, ChevronLeft, ChevronRight, Check, UserRound, UsersRound, Shirt, Glasses,
  Headphones, Ban, RotateCcw, Rotate3D, ScanFace, Fullscreen, Pause, Play, Download,
  ChevronsRight, PersonStanding, Footprints, Hand, FileBox, Archive, RefreshCw,
  Star, Ribbon, HeartHandshake, Rabbit, IdCard, BookOpen, Smile
} from 'lucide-vue-next'
import { people, exportChoices, personFor, wardrobe, remember, outfitsFor, accessoriesFor, whales, isWhale, characters } from './roster.js'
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
const focus=ref('full'),playing=ref(motion.enabled.value),action=ref('Idle')
const exporting=ref(''),exportMenu=ref(false),message=ref('')
const accessoryIcons={none:Ban,glasses:Glasses,audio:Headphones,star:Star,bow:Ribbon,badge:IdCard}
const regularActions=[['Idle','站立',PersonStanding],['Walk','行走',Footprints],['Run','跑步',Rabbit],
  ['Wave','挥手',Hand],['Bow','鞠躬',HeartHandshake]]
const actions=computed(()=>current.value.guest?[...regularActions.slice(0,2),['Nod','点头',Smile]]:regularActions)
const count=characters.reduce((n,p)=>n+Object.keys(outfitsFor(p.id)).length,0)
const views=[['正面',0],['侧面',Math.PI/2],['背面',Math.PI]]
const activeView=ref('')
const accessories=computed(()=>accessoriesFor(state.active))
const chosen=p=>p.form?isWhale(state.active):state.active===p.id
const pickId=p=>p.form?state.whale:p.id
function face(name,angle){
  activeView.value=name
  studio?.view(angle)
}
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
        activeView.value=''
      },()=>{activeView.value=''})
    }
    studio.play(playing.value)
    studio.action(action.value)
    studio.focus(focus.value,false)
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
  if(isWhale(id))state.whale=id
  if(!actions.value.some(([clip])=>clip===action.value))action.value='Idle'
}
function step(delta){
  const index=people.findIndex(chosen)
  const p=people[(index+delta+people.length)%people.length]
  choose(pickId(p))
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
function frame(mode){
  focus.value=mode
  studio?.focus(mode,motion.enabled.value)
}
function reset(){
  activeView.value=''
  frame('full')
  studio?.reset()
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
            <button v-if="!current.guest" @click="save('outfits')"><Shirt/>当前角色 3 套服装 <small>ZIP</small></button>
            <button @click="save('all')"><Archive/>三男三女共 6 人 <small>ZIP</small></button>
            <button @click="save('wardrobes')"><Archive/>六人全套 18 款 <small>ZIP</small></button>
            <button @click="save('whales')"><Archive/>小蓝鲸三形态 9 款 <small>ZIP</small></button>
            <button @click="save('collection')"><Archive/>全角色 {{count}} 款 <small>ZIP</small></button>
          </div>
        </div>
        <button class="studio-close" aria-label="关闭选角" @click="$emit('close')"><X/></button>
      </div>
      <div class="studio-layout">
        <section class="studio-roster" aria-label="可用角色">
          <div class="studio-grid">
            <button v-for="p in people" :key="p.id" :aria-pressed="chosen(p)" :disabled="!!exporting"
              :class="{'studio-guest':p.guest}" :aria-label="'选择'+p.name" @click="choose(pickId(p))">
              <img :src="portrait(pickId(p))" alt="" draggable="false"/>
              <span>{{p.name}}</span>
              <i v-if="chosen(p)"><Check/></i>
            </button>
          </div>
        </section>
        <section class="studio-scene" aria-label="3D 角色预览">
          <div class="studio-grid-lines"></div>
          <div ref="preview" class="studio-preview" title="拖动旋转，滚轮或双指缩放，双击恢复取景" :aria-busy="busy"></div>
          <div class="studio-pending" v-if="busy||error" role="status">
            <img :src="portrait(state.active)" alt=""/>{{error||'正在加载角色…'}}
            <button v-if="error" @click="select"><RefreshCw/>重试</button>
          </div>
          <button aria-label="上一个角色" class="studio-prev" @click="step(-1)"><ChevronLeft/></button>
          <button aria-label="下一个角色" class="studio-next" @click="step(1)"><ChevronRight/></button>
          <div class="studio-rotate">
            <span><Rotate3D/>拖动旋转 · 滚轮缩放</span>
            <div class="studio-framing">
              <button :aria-pressed="focus==='full'" @click="frame('full')"><Fullscreen/>全身</button>
              <button :aria-pressed="focus==='face'" @click="frame('face')"><ScanFace/>近看</button>
              <button :aria-pressed="focus==='cloth'" @click="frame('cloth')"><Shirt/>衣纹</button>
            </div>
            <div class="studio-angles">
              <button v-for="[name,angle] in views" :key="name" class="studio-view" :aria-label="'查看'+name"
                :aria-pressed="activeView===name" @click="face(name,angle)">{{name}}</button>
            </div>
            <button class="studio-reset" aria-label="角色复位" title="角色复位" @click="reset"><RotateCcw/></button>
          </div>
        </section>
        <section class="studio-choices">
          <div class="studio-id" aria-live="polite">
            <div><h3>{{current.name}}</h3><span>{{current.group}}</span></div>
            <p v-if="current.gender">{{current.gender}}<b></b>{{current.height}} cm<b></b>{{current.hair}}</p>
            <p v-else-if="current.guest">字务观<b></b>号放翁<b></b>越州山阴人</p>
            <p v-else>{{current.form}}<b></b>{{current.hair}}<b></b>鲸鱼帽</p>
          </div>
          <div v-if="current.form" class="studio-style studio-forms">
            <h4><UsersRound/>形态</h4>
            <div>
              <button v-for="p in whales" :key="p.id" :aria-pressed="p.id===state.active"
                :disabled="!!exporting" @click="choose(p.id)">{{p.form}}</button>
            </div>
          </div>
          <section v-if="current.guest" class="studio-poet">
            <h4><BookOpen/>《冬夜读书示子聿》</h4>
            <p>纸上得来终觉浅，<br>绝知此事要躬行。</p>
            <small>竹笠 · 交领长衫 · 持书漫游</small>
          </section>
          <div v-else class="studio-style">
            <h4><Shirt/>服装</h4>
            <div class="studio-clothes">
              <button v-for="(name,id) in suit" :key="id" :aria-pressed="look.outfit===id" :disabled="!!exporting"
                @click="look.outfit=id">
                <img :src="garment(id)" draggable="false" alt=""/>{{name}}
              </button>
            </div>
          </div>
          <div v-if="!current.guest" class="studio-style">
            <h4><Glasses/>配饰</h4>
            <div :class="{'studio-accessories':current.gender}">
              <button v-for="(name,id) in accessories" :key="id" :aria-pressed="look.accessory===id" :disabled="!!exporting"
                @click="look.accessory=id">
                <component :is="accessoryIcons[id]"/>{{name}}
              </button>
            </div>
          </div>
          <div class="studio-style">
            <h4><UserRound/>动作预览</h4>
            <div class="studio-acts" :class="{'is-guest':current.guest}">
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
