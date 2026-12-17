<script setup>
import { computed, inject } from 'vue'
import LoopViewport from './loop-viewport.vue'
import { useCount } from '../composables/use-motion'
const props = defineProps({ rows: Array, percent: Boolean, label: { type: String, default: '进度信息' }, resetKey: { type: String, default: '' } })
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
const maximum = computed(() => props.percent ? 100 : Math.max(1, ...props.rows.map(row => row.value)) * 1.08)
</script>

<template>
  <LoopViewport :reset-key="`${resetKey}-${rows.map(row => row.name).join(',')}`" :label="`${label}，悬停或聚焦暂停滚动`">
    <div v-for="(row, index) in rows" :key="row.name" class="progress-list__row"><div class="progress-list__label"><span><i>{{ index + 1 }}</i>{{ row.name }}</span><b>{{ (row.value * progress).toFixed(row.precision || (percent ? 1 : 0)) }}<small>{{ row.unit || (percent ? '%' : '项') }}</small></b></div><div class="progress-list__track"><span :class="`fill-${row.color || (index % 2 ? 'purple' : 'blue')}`" :style="{ width: `${Math.min(row.value / maximum, 1) * 100 * progress}%` }"></span></div><p v-if="row.note">{{ row.note }}</p></div>
  </LoopViewport>
</template>
