<script setup>
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
const props = defineProps({ resetKey: { type: [String, Number], default: '' }, speed: { type: Number, default: 16 }, label: { type: String, default: '展示信息，悬停或聚焦暂停滚动' } })
const motion = inject('motion')
const replay = inject('replay')
const viewport = ref(), original = ref(), offset = ref(0), overflowing = ref(false), hovered = ref(false), focused = ref(false)
const running = computed(() => motion.active.value && overflowing.value && !hovered.value && !focused.value)
let frame = 0, observer, last = 0, height = 0

// 按原始内容高度取模，确保末条接首条时位置连续。
function tick(now) {
  if (last) offset.value = (offset.value + Math.min(now - last, 50) * props.speed / 1000) % height
  last = now
  frame = requestAnimationFrame(tick)
}
function sync() {
  cancelAnimationFrame(frame); last = 0
  if (running.value) frame = requestAnimationFrame(tick)
}
function measure() {
  height = original.value?.offsetHeight || 0
  overflowing.value = height > (viewport.value?.clientHeight || 0) + 1
  offset.value = overflowing.value ? offset.value % height : 0
}
watch(running, sync)
watch([() => props.resetKey, replay], async () => { offset.value = 0; if (viewport.value) viewport.value.scrollTop = 0; await nextTick(); measure() })
watch(motion.enabled, () => { if (viewport.value) viewport.value.scrollTop = 0 })
onMounted(() => { observer = new ResizeObserver(measure); observer.observe(viewport.value); observer.observe(original.value); measure(); sync() })
onBeforeUnmount(() => { cancelAnimationFrame(frame); observer?.disconnect() })
</script>

<template>
  <div ref="viewport" class="loop-viewport" :class="{ 'loop-viewport--manual': !motion.enabled.value }" :aria-label="label" tabindex="0" @mouseenter="hovered = true" @mouseleave="hovered = false" @focusin="focused = true" @focusout="focused = $event.currentTarget.contains($event.relatedTarget)">
    <div class="loop-viewport__track" :style="{ transform: `translateY(-${motion.enabled.value ? offset : 0}px)` }">
      <div ref="original" class="loop-viewport__original"><slot :duplicate="false" /></div>
      <div v-if="overflowing && motion.enabled.value" aria-hidden="true" class="loop-viewport__copy" @mousedown.prevent><slot :duplicate="true" /></div>
    </div>
  </div>
</template>
