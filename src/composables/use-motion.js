import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

// 统一管理系统偏好、页面可见性和业务弹窗带来的动画暂停。
export function useMotion(dialogOpen) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const enabled = ref(!preference.matches)
  const hidden = ref(document.hidden)
  const active = computed(() => enabled.value && !hidden.value && !dialogOpen.value)
  const visibility = () => { hidden.value = document.hidden }
  const reduced = event => { enabled.value = !event.matches }
  onMounted(() => { document.addEventListener('visibilitychange', visibility); preference.addEventListener('change', reduced) })
  onBeforeUnmount(() => { document.removeEventListener('visibilitychange', visibility); preference.removeEventListener('change', reduced) })
  return { enabled, active }
}

// 从零增长的真实数值，暂停后接续；关闭动效时立即展示最终值。
export function useCount(value, enabled, active, replay) {
  const progress = ref(enabled.value ? 0 : 1)
  let frame = 0
  let elapsed = 0
  let last = 0
  const tick = now => {
    if (!enabled.value) { progress.value = 1; return }
    if (active.value) {
      elapsed += last ? now - last : 0
      progress.value = 1 - (1 - Math.min(elapsed / 2100, 1)) ** 3
    }
    last = now
    if (progress.value < 1) frame = requestAnimationFrame(tick)
  }
  const start = () => { cancelAnimationFrame(frame); elapsed = 0; last = 0; progress.value = enabled.value ? 0 : 1; if (enabled.value) frame = requestAnimationFrame(tick) }
  watch(replay, start)
  watch(enabled, state => { if (!state) { cancelAnimationFrame(frame); progress.value = 1 } })
  onMounted(start)
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return { progress, number: computed(() => value.value * progress.value) }
}
