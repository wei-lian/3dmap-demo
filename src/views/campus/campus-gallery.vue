<script setup>
import { ref, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ArrowUpRight, Box, Landmark, Map, MapPin, Maximize, Minimize, LayoutGrid, Cuboid } from 'lucide-vue-next'
import campuses from './campuses.json'
import CampusStage from './gallery/campus-stage.vue'
import { selectedLook,personFor } from './people/roster.js'
import { portrait } from './people/sources.js'
import './maps.scss'

const route=useRoute()
const full=ref(false), warning=ref('')
const tiles=ref(false),active=ref(0)
const CharacterStudio=defineAsyncComponent(()=>import('./people/character-studio.vue'))
const choosing=ref(false),look=ref(selectedLook())
function useCharacter(value){look.value=value;choosing.value=false}
const covers=import.meta.glob('./assets/postcards/*.webp',{eager:true,import:'default'})
const cards=Object.entries(campuses).map(([key,{name,area,reference}])=>({
  key,name,area,reference,cover:covers['./assets/postcards/'+key+'.webp']
}))

// 同步 Esc 退出全屏的状态，不要求浏览器提供全屏权限。
function sync(){full.value=Boolean(document.fullscreenElement)}
async function toggle(){
  try{
    if(full.value)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{warning.value='本浏览器未开启全屏'}
}
onMounted(()=>{sync();document.addEventListener('fullscreenchange',sync)})
onBeforeUnmount(()=>document.removeEventListener('fullscreenchange',sync))
</script>
<template>
  <main class="atlas campus-gallery" :class="{'with-stage':!tiles}">
    <header>
      <div class="map-brand"><Landmark :size="28"/><strong>绍兴大学</strong></div>
      <nav>
        <router-link :to="{name:'shaoxing',query:{year:route.query.year}}"><MapPin :size="17"/>绍兴三维地图</router-link>
        <router-link :to="{name:'campus',query:{year:route.query.year}}"><Box :size="17"/>3D 智慧园区</router-link>
        <router-link :to="{name:'guide',query:{year:route.query.year}}"><Map :size="17"/>2.5D 导览</router-link>
      </nav>
      <div class="map-exit">
        <router-link aria-label="返回驾驶舱" :to="{name:'overview',query:{year:route.query.year}}"><ArrowLeft :size="17"/><span>返回驾驶舱</span></router-link>
        <button v-if="!warning" aria-label="切换全屏" title="切换全屏" @click="toggle"><Minimize v-if="full"/><Maximize v-else/></button>
        <small v-else role="status">{{warning}}</small>
      </div>
    </header>
    <div class="gallery-heading">
      <div class="view-style" aria-label="校区展示方式">
        <button :aria-pressed="!tiles" aria-label="立体选择" title="立体选择" @click="tiles=false"><Cuboid/>立体</button>
        <button :aria-pressed="tiles" aria-label="平铺总览" title="平铺总览" @click="tiles=true"><LayoutGrid/>平铺</button>
      </div>
      <h1 id="campus-gallery-title">选择校区</h1>
      <button class="choose-actor" aria-label="选择漫游角色" aria-haspopup="dialog" @click="choosing=true">
        <img :src="portrait(look.id)" alt=""/><span>角色<b> · {{personFor(look.id).name}}</b></span>
      </button>
    </div>
    <CharacterStudio v-if="choosing" @close="choosing=false" @apply="useCharacter"/>
    <CampusStage v-if="!tiles" :cards="cards" :active="active" :paused="choosing" @choose="active=$event"/>
    <section v-else class="campus-index" aria-labelledby="campus-gallery-title">
      <div class="campus-intro">
        <div>
          <p>选择校区进入 3D 地图，切换第一人称漫游。</p>
        </div>
      </div>
      <div class="campus-grid">
        <router-link v-for="card in cards" :key="card.key" class="campus-card" active-class="campus-route" exact-active-class="campus-route"
          :to="{name:'campus',query:{year:route.query.year,campus:card.key}}" :aria-label="'进入'+card.name+'校区'">
          <img :src="card.cover" :alt="card.name+'校区三维场景'" width="1000" height="600" draggable="false"/>
          <div class="campus-caption">
            <div><h2>{{card.name}}校区</h2><span><MapPin :size="15"/>{{card.area}}</span></div>
            <i><ArrowUpRight :size="22"/></i>
          </div>
          <small>{{card.reference}}</small>
        </router-link>
      </div>
    </section>
  </main>
</template>
<style lang="scss">
.atlas.campus-gallery{
  background:radial-gradient(ellipse at 85% 0%,#113d5f85,transparent 49%),linear-gradient(150deg,#081d37 0%,#051628 63%,#071b30 100%);
  display:flex;flex-direction:column;overflow:auto;
  header{flex:none;background:#07162bbf}
  &.with-stage{background:radial-gradient(ellipse 57% 68% at 50% 30%,#093660,#061c36 69%,#04152a 100%);overflow-x:hidden}
  &.with-stage .campus-stage{min-height:565px}
  .gallery-heading{position:relative;z-index:2;flex:none;display:grid;align-items:center;grid-template-columns:1fr auto 1fr;
    width:100%;padding:clamp(15px,3vh,36px) 4% clamp(8px,1.5vh,22px)}
  .gallery-heading h1{
    line-height:1.2;font-size:clamp(25px,3.35vh,36px);font-weight:500;letter-spacing:.2em;text-indent:.2em;
    display:flex;align-items:center;gap:22px;
    &::before,&::after{content:'';height:1px;width:clamp(35px,6vw,95px);background:linear-gradient(to right,transparent,#74e5ff)}
    &::after{transform:scaleX(-1)}
  }
  .view-style{justify-self:start;display:flex;padding:4px;border-radius:10px;background:#24436157;border:1px solid #3161828c}
  .choose-actor{justify-self:end;height:42px;border-radius:24px;padding:3px 15px 3px 3px;
    background:#0e3254;border:1px solid #66ccf97a;gap:10px;color:#d9eeff}
  .choose-actor img{height:100%;aspect-ratio:1;border-radius:50%;object-fit:cover}
  .choose-actor b{font-weight:500;color:#92e9ff}
  .view-style button{
    padding:7px 12px;font-size:14px;border-radius:7px;color:#adcae3;
    &[aria-pressed=true]{color:#b8f6ff;box-shadow:0 0 0 1px #4acdfb66;background:#14629482}
  }
  &.with-stage .gallery-heading{margin-bottom:-6px}
  @media(max-height:720px) and (min-width:660px){&.with-stage .campus-stage{min-height:408px}.gallery-heading{padding-block:10px}}
  @media(max-width:760px){
    .gallery-heading h1{font-size:20px;gap:9px}
    .gallery-heading h1::before,.gallery-heading h1::after{width:15px}
    .view-style button{padding:6px;font-size:12px;gap:3px}
    .view-style button svg{width:15px;height:15px}
  }
  @media(max-width:540px){
    .choose-actor{height:37px;padding-right:10px;gap:5px;font-size:12px}
    .choose-actor b{display:none}
    .view-style button{font-size:0;gap:0;padding:7px 8px}
    .view-style button svg{width:17px;height:17px}
    .gallery-heading{padding:16px 4% 10px}
    .gallery-heading h1{font-size:18px}
    &.with-stage .campus-stage{min-height:506px}
  }
  .campus-index{flex:1;display:flex;flex-direction:column;justify-content:center;position:relative;margin:auto;
    width:min(90%,1550px);padding:clamp(22px,4vh,64px) 0 clamp(35px,6vh,84px)}
  .campus-intro{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:clamp(18px,3.4vh,42px)}
  .campus-intro h1{font-size:clamp(30px,2.7vw,44px);letter-spacing:.07em;font-weight:600;line-height:1.3}
  .campus-intro p{margin-top:10px;color:#aec5dc;font-size:clamp(14px,1.1vw,17px)}
  .campus-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(16px,1.55vw,28px)}
  .campus-card{
    display:block;position:relative;overflow:hidden;isolation:isolate;text-align:left;
    height:clamp(214px,min(34.8vh,19vw),338px);border-radius:18px;color:#fff;background:#123659;
    transition:box-shadow .25s,transform .25s;box-shadow:0 12px 32px #0002;
    >img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;transition:transform .5s;z-index:-2}
    &::before,&::after{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none}
    &::before{background:linear-gradient(0deg,#001026f7 0%,#01152c9c 22%,transparent 62%)}
    &::after{border:1px solid #a6d8ff3d}
    small{position:absolute;top:16px;left:17px;font-size:12px;letter-spacing:.05em;border-radius:6px;
      padding:5px 9px;background:#00142799;backdrop-filter:blur(10px);color:white}
    .campus-caption{position:absolute;bottom:0;left:0;right:0;padding:clamp(17px,1.68vw,28px);display:flex;align-items:center;justify-content:space-between;gap:6px}
    h2{font-size:clamp(22px,1.85vw,32px);font-weight:600;letter-spacing:.06em}
    span{display:flex;align-items:center;gap:5px;margin-top:8px;font-size:clamp(12px,.98vw,15px);color:#d2e4f4}
    span svg{flex:none;color:#89dafa}
    i{display:grid;place-items:center;width:42px;aspect-ratio:1;flex:none;border-radius:50%;background:#c9eeff18;
      border:1px solid #d6e7ff54;color:white;transition:background .2s}
    &:is(:hover,:focus-visible){
      color:white;box-shadow:0 0 0 2px #74e4ff,0 11px 34px #00172972;transform:translateY(-3px);
      img{transform:scale(1.055)} i{background:#147acf;border-color:transparent}
    }
  }
  @media(max-width:1020px){
    .campus-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    .campus-card{height:clamp(188px,25.5vw,258px)}
    .map-brand strong{display:block;font-size:20px}
  }
  @media(max-width:760px){
    header{position:sticky;top:0;background:var(--top)}
    .map-brand svg{display:block;width:23px}
    .map-brand strong{display:none}
    .campus-card{border-radius:14px}
    .campus-index{width:92%;padding-top:24px}
    .campus-intro h1{font-size:26px}
    .campus-intro p{font-size:13px;margin-top:6px}
    .campus-caption i{width:34px}
  }
  @media(max-width:620px){
    .campus-grid{grid-template-columns:1fr;gap:15px}
    .campus-card{height:clamp(196px,54vw,296px)}
    .campus-card small{left:15px;top:14px;font-size:11px}
  }
  @media(prefers-reduced-motion:reduce){
    .campus-card,.campus-card img,.campus-card i{transition:none}
    .campus-card:is(:hover,:focus-visible){transform:none;img{transform:none}}
  }
}
</style>
