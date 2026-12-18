<script setup>
import { ArrowLeft, LocateFixed, X } from 'lucide-vue-next'
import { ref, watch } from 'vue'
const panel = ref()
const props = defineProps({ title: String, category: String, backLabel: String, locate: Boolean })
defineEmits(['back','close','locate'])
watch(() => props.title, () => panel.value?.scrollTo(0, 0), {flush:'post'})
</script>

<template>
  <aside ref="panel" class="glass spatial-panel" :aria-label="title + '详情'" @click.stop>
    <div class="sheet-heading">
      <div class="row">
        <button v-if="backLabel" class="return" @click="$emit('back')"><ArrowLeft/>{{ backLabel }}</button>
        <span v-else class="eyebrow">{{ category }}</span>
        <div class="sheet-controls">
          <button v-if="locate" title="重新定位" aria-label="重新定位" @click="$emit('locate')"><LocateFixed/></button>
          <button aria-label="关闭详情" title="关闭详情" @click="$emit('close')"><X/></button>
        </div>
      </div>
      <h2>{{ title }}</h2>
    </div>
    <div class="sheet-body"><slot/></div>
  </aside>
</template>

<style lang="scss">
.atlas .spatial-panel {
  position:absolute;top:20px;right:20px;z-index:3;width:var(--sheet);
  max-height:calc(100% - 40px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--rim) transparent;
  box-shadow:0 12px 48px #00132240;animation:sheet-in .24s ease-out;
  .sheet-heading {position:sticky;top:0;z-index:1;padding:13px 18px 15px;background:linear-gradient(110deg,var(--wash),transparent),var(--top);border-bottom:1px solid var(--rim)}
  h2 {font-size:21px;line-height:1.3;margin:6px 0 0;letter-spacing:.3px}
  .eyebrow,.return {color:var(--tint);font-size:12px;font-weight:600;letter-spacing:1px}
  .eyebrow {display:flex;align-items:center;gap:7px}
  .eyebrow::before {content:'';height:7px;width:7px;border-radius:50%;background:currentColor;box-shadow:0 0 9px currentColor}
  .sheet-controls {display:flex;gap:5px}
  .sheet-controls button {width:29px;height:29px;background:var(--wash);border-radius:8px}
  .sheet-body {padding:16px 18px 18px}
  .sheet-heading svg {width:16px;height:16px}
  @media(min-width:1400px){
    .sheet-heading {padding:15px 22px 16px}
    .sheet-body {padding:18px 22px 22px}
    .eyebrow,.return {font-size:15px}
    h2 {font-size:25px}
    .sheet-heading svg {width:19px;height:19px}
    .sheet-controls button {width:35px;height:35px}
  }
  @media(max-width:760px){
    top:auto;bottom:9px;right:9px;width:calc(100% - 18px);max-height:42%;
    .sheet-heading {padding:7px 14px 9px}
    .sheet-heading .row {justify-content:flex-end}
    .sheet-heading .return {margin-right:auto}
    .sheet-heading:not(:has(.return)) h2 {margin:-26px 74px 0 0;padding-bottom:4px}
    .eyebrow {display:none}
    h2 {font-size:16px;margin:0}
    .sheet-body {padding:12px 14px}
  }
}
.atlas:not(.paper) .spatial-panel {
  background:linear-gradient(160deg,#0b2743f7,#061529f7 62%);border-color:#6bcff553;
  .sheet-heading {background:radial-gradient(ellipse at 80% -30%,#165c7b99,transparent 70%),linear-gradient(105deg,#0b233d,#0b1b31)}
  .sheet-heading::after {content:'';position:absolute;bottom:0;left:18px;width:54px;height:2px;background:var(--tint);box-shadow:0 0 10px #41dbff}
}
@keyframes sheet-in {from{opacity:.36;translate:12px 0}}
@media(prefers-reduced-motion:reduce){.atlas .spatial-panel {animation:none}}
</style>
