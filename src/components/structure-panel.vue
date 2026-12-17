<script setup>
import { computed, inject } from 'vue'
import { UserRound } from 'lucide-vue-next'
import ScreenPanel from './screen-panel.vue'
import ChartView from './chart-view.vue'
import { ringOption } from '../lib/chart-options'
import { useCount } from '../composables/use-motion'
const props = defineProps({ data: Object })
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
const groups = computed(() => [{ title: '年级分布', rows: props.data.grades, option: ringOption(props.data.grades) }, { title: '专业分布', rows: props.data.majors, option: ringOption(props.data.majors) }])
</script>

<template>
  <ScreenPanel title="学生结构" class="structure-panel"><div class="structure-panel__groups"><div v-for="group in groups" :key="group.title" class="structure-group"><h3>{{ group.title }}</h3><div class="structure-group__content"><div class="structure-group__ring"><ChartView :option="group.option" :label="group.title"/><div class="ring-center"><b>{{ Math.round(data.total * progress).toLocaleString() }}</b><small>总人数</small></div></div><ul class="chart-legend"><li v-for="(row, index) in group.rows" :key="row.name"><i :class="`color-${index}`"></i><span :title="row.name">{{ row.name }}</span><b>{{ (row.value / data.total * 100).toFixed(1) }}<small>%</small></b></li></ul></div></div></div><div class="gender"><h3>男女比例</h3><div class="gender__figures"><span><UserRound :size="31"/><span>男生<b>47.8<small>%</small></b></span></span><span><UserRound :size="31"/><span>女生<b>52.2<small>%</small></b></span></span></div><div class="gender__bar"><span :style="{ width: `${47.8 * progress}%` }"></span><i :style="{ width: `${52.2 * progress}%` }"></i></div></div></ScreenPanel>
</template>
