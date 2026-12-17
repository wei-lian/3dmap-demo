<script setup>
import { computed, inject, ref } from 'vue'
import ScreenPanel from './screen-panel.vue'
import LoopViewport from './loop-viewport.vue'
import { useCount } from '../composables/use-motion'
const props = defineProps({ data: Object })
const tab = ref('research')
const rows = computed(() => props.data[tab.value === 'research' ? 'research' : tab.value === 'competitions' ? 'competitions' : 'projects'])
const max = computed(() => Math.max(...rows.value.map(row => row.value)) * 1.08)
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
</script>

<template>
  <ScreenPanel title="科研与竞赛成果" class="research-panel"><template #actions><div class="segment"><button v-for="item in [{ id: 'research', name: '科研成果' }, { id: 'competitions', name: '竞赛获奖' }, { id: 'projects', name: '项目立项' }]" :key="item.id" :class="{ 'is-active': tab === item.id }" @click="tab = item.id">{{ item.name }}</button></div></template><div class="research-bars"><LoopViewport :reset-key="tab" label="科研成果与竞赛进度，悬停或聚焦暂停滚动"><div v-for="(row, index) in rows" :key="row.name" class="research-row"><span class="research-row__rank">{{ index + 1 }}</span><span class="research-row__name" :title="row.name">{{ row.name }}</span><div class="research-row__track"><span :class="`fill-${row.color || (index % 2 ? 'cyan' : 'blue')}`" :style="{ width: `${row.value / max * 100 * progress}%` }"></span></div><b>{{ Math.round(row.value * progress) }}<small>{{ row.unit }}</small></b></div></LoopViewport></div></ScreenPanel>
</template>
