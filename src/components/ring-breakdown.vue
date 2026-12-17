<script setup>
import { computed, inject } from 'vue'
import ChartView from './chart-view.vue'
import { ringOption } from '../lib/chart-options'
import { useCount } from '../composables/use-motion'
const props = defineProps({ rows: Array, label: String, center: [String, Number], unit: String, caption: String })
const option = computed(() => ringOption(props.rows))
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
const centerValue = computed(() => typeof props.center === 'number' ? (props.center * progress.value).toFixed(props.unit === '%' || !Number.isInteger(props.center) ? 1 : 0) : props.center)
const sum = computed(() => props.rows.reduce((a, row) => a + row.value, 0))
</script>

<template><div class="ring-breakdown"><div class="ring-breakdown__chart"><ChartView :option="option" :label="label"/><div class="ring-center"><b>{{ centerValue }}<small>{{ unit }}</small></b><small>{{ caption }}</small></div></div><ul class="chart-legend"><li v-for="(row, index) in rows" :key="row.name"><i :class="`color-${index % 5}`"></i><span>{{ row.name }}</span><b>{{ (sum ? row.value / sum * 100 : 0).toFixed(1) }}<small>%</small></b></li></ul></div></template>
