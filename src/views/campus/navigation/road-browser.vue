<script setup>
import { computed, ref, nextTick } from 'vue'
import { Search, Signpost, X, LocateFixed, Download } from 'lucide-vue-next'
import { roadTypes, matchStreets } from './streets.js'

const props=defineProps({roads:Array,active:String,enabled:Boolean})
const emit=defineEmits(['locate','toggle'])
const query=ref(''), pop=ref(), field=ref(), trigger=ref()
const saving=ref(false),failed=ref(false)
const matches=computed(()=>matchStreets(props.roads,query.value))

// 使用原生对话框圈定键盘焦点，Esc 只关闭路名查找，保留地图视角。
function open(){
  query.value=''
  pop.value.showModal()
  if(innerWidth>760)nextTick(()=>field.value.focus())
}
async function save(){
  saving.value=true
  failed.value=false
  try{
    const {saveRoadSheet}=await import('./road-sheet.js')
    await saveRoadSheet()
  }catch{failed.value=true}
  finally{saving.value=false}
}
function locate(road){
  if(!road)return
  pop.value.close()
  emit('locate',road)
}
</script>
<template>
  <div class="road-browser">
    <button class="road-toggle glass" title="查找校内外道路" aria-label="查找校内外道路" ref="trigger" @click="open">
      <Signpost/>{{roads.find(r=>r.name===active)?.title||'路名'}}
    </button>
    <button v-if="active" class="road-clear glass" title="取消道路高亮" aria-label="取消道路高亮" @click="emit('locate',null)"><X/></button>
    <dialog ref="pop" class="road-dialog" aria-label="南山道路索引" @click.self="pop.close()" @close="trigger.focus()">
      <div class="road-content">
        <div class="row">
          <h2>南山道路索引</h2>
          <button aria-label="关闭道路索引" class="close" autofocus @click="pop.close()"><X/></button>
        </div>
        <form @submit.prevent="locate(matches[0])">
          <Search :size="17"/>
          <input ref="field" v-model="query" placeholder="查找路名，如寅初路、城南大道" aria-label="查找路名"/>
        </form>
        <div class="row road-options">
          <label>地图显示路名<input type="checkbox" :checked="enabled" @change="emit('toggle',$event.target.checked)"/></label>
          <button class="save-map" :disabled="saving" @click="save"><Download/>{{saving?'生成中…':'保存北向图'}}</button>
        </div>
        <p role="alert" v-if="failed">图片生成失败，请重试。</p>
        <div class="road-scroll">
          <template v-for="(label,key) in roadTypes" :key="key">
            <section v-if="matches.some(r=>r.type===key)">
              <h3>{{label}}</h3>
              <button v-for="road in matches.filter(r=>r.type===key)" :key="road.name" :aria-pressed="active===road.name" @click="locate(road)">
                <span><b>{{road.title}}</b><small v-if="key!=='path'">{{road.tip}}</small></span>
                <LocateFixed/>
              </button>
            </section>
          </template>
          <p v-if="!matches.length">没有找到这条路，试试街道名称的一部分。</p>
        </div>
        <small>主路和街名参考迎新图，规划道路据 2023 年公示。导览名称用于辨认小路，请以现场路牌为准。</small>
      </div>
    </dialog>
  </div>
</template>
<style lang="scss">
.atlas .road-browser {
  display:flex;gap:4px;pointer-events:auto;align-items:center;
  button.road-toggle,button.road-clear {
    min-height:35px;border-radius:11px;font-size:13px;padding:6px 11px;white-space:nowrap;
    svg{width:16px;height:16px;color:var(--tint)}
  }
  button.road-clear{padding:7px}
  .road-dialog{
    position:fixed;inset:0;margin:auto;padding:0;width:min(390px,92vw);max-height:92dvh;
    background:var(--top);color:var(--ink);border:1px solid var(--rim);border-radius:20px;
    box-shadow:0 20px 80px #0003;overflow:auto;
    &::backdrop{background:#05192a70;backdrop-filter:blur(3px)}
  }
  .road-content{
    display:flex;flex-direction:column;gap:12px;padding:17px 21px 18px;max-height:min(720px,90dvh);
    >small{font-size:12px;line-height:1.65}
    .close{width:32px;height:32px;border-radius:100%;background:var(--wash)}
    label{display:flex;align-items:center;gap:7px;cursor:pointer;padding:2px 0;font-size:14px}
    .save-map{color:var(--tint);background:var(--wash);border-radius:8px;font-size:13px;padding:7px 9px;white-space:nowrap}
    .save-map svg{width:15px;height:15px}
    @media(max-width:355px){
      label,.save-map{font-size:12px;gap:4px}
      .save-map{padding:6px}
    }
    label input{width:17px;height:17px;accent-color:var(--accent)}
    form{display:flex;gap:5px;align-items:center;padding:0 12px;color:var(--quiet);border:1px solid var(--rim);border-radius:10px;background:var(--wash)}
    form:focus-within{border-color:var(--tint)}
    form input{background:none;flex:1;outline:none;border:none;padding:11px 4px}
    .road-scroll{overflow:auto;overscroll-behavior:contain;padding-right:6px;scrollbar-width:thin;min-height:90px}
    h3{display:block;background:var(--wash);color:var(--tint);padding:7px 11px;border-radius:7px;font-size:13px}
    section+section{margin-top:14px}
    section button{width:100%;padding:11px;justify-content:space-between;text-align:left;border-bottom:1px solid var(--rim)}
    section button[aria-pressed=true]{color:var(--tint)}
    section small{display:block;font-size:12px;margin-top:3px}
    section svg{color:var(--tint);width:16px}
    @media(max-height:470px){max-height:none;gap:7px;>small{display:none}.road-scroll{max-height:44vh}}
  }
}
</style>
