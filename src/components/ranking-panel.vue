<script setup>
import { computed, inject } from 'vue'
import ScreenPanel from './screen-panel.vue'
import LoopViewport from './loop-viewport.vue'
import { useCount } from '../composables/use-motion'
defineProps({ rows: Array })
defineEmits(['more'])
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
</script>

<template>
  <ScreenPanel title="重点学生发展指标" class="ranking-panel"><template #actions><button class="more-button" @click="$emit('more')">综合评价专题 →</button></template><div class="ranking-grid ranking-grid--head"><span>排名</span><span>专业</span><span>在校生人数</span><span>平均绩点</span><span>竞赛获奖率</span><span>毕业去向落实率</span><span>较去年</span></div><LoopViewport label="重点学生发展指标，悬停或聚焦暂停滚动"><div v-for="(row, index) in rows" :key="row.name" class="ranking-grid"><span class="rank-number">{{ index + 1 }}</span><span>{{ row.name }}</span><span>{{ Math.round(row.value * progress) }}</span><span>{{ (row.gpa * progress).toFixed(2) }}</span><span>{{ (row.awardRate * progress).toFixed(1) }}%</span><span class="ranking-grid__progress"><i class="table-progress"><i :style="{ width: `${row.employment * progress}%` }"></i></i>{{ (row.employment * progress).toFixed(1) }}%</span><span class="positive">▲ +{{ row.change }}%</span></div></LoopViewport></ScreenPanel>
</template>
