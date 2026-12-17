<script setup>
import { computed, ref } from 'vue'
import MetricCards from '../components/metric-cards.vue'
import ScreenPanel from '../components/screen-panel.vue'
import ChartView from '../components/chart-view.vue'
import ProgressList from '../components/progress-list.vue'
import QueryTable from '../components/query-table.vue'
import { radarOption } from '../lib/chart-options'
import { compareOption } from '../lib/topic-chart-options'
const props = defineProps({ data: Object })
defineEmits(['detail'])
const tab = ref('活动参与')
const radar = computed(() => radarOption())
const comparison = computed(() => compareOption(props.data.gradeParticipation, { unit: '%', max: 100 }))
const dimensionRows = computed(() => props.data.dimensions.map(row => ({ ...row, unit: '分', note: `综合评价权重 ${row.weight}%` })))
const majorTable = computed(() => props.data.majors.map(row => ({ id: row.name, cells: [row.name, row.score.toFixed(1), row.gpa.toFixed(2), row.learning.toFixed(1), row.practice.toFixed(1), `${row.employment}%`] })))
</script>

<template>
  <div class="screen-page topic-page evaluation-page">
    <MetricCards :metrics="data.metrics"/>
    <div class="topic-row topic-row--primary">
      <ScreenPanel title="学生发展能力画像" class="topic-span-3"><div class="topic-chart-stack"><ChartView :option="radar" label="学生综合能力对比雷达"/><div class="radar-legend"><span><i></i>学院平均</span><span><i></i>优秀学生</span></div></div></ScreenPanel>
      <ScreenPanel title="综合评价维度" class="topic-span-4"><template #actions><span class="panel-unit">满分100 · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="dimensionRows" percent label="综合评价维度"/></div><div class="dimension-formula">综合指数 = Σ（维度得分 × 权重）<b>{{ data.score }}<small>分</small></b></div></ScreenPanel>
      <ScreenPanel title="各年级活动参与率" class="topic-span-4"><template #actions><span class="panel-unit">参与学生 / 年级学生</span></template><ChartView :option="comparison" label="年级活动参与率对比"/></ScreenPanel>
    </div>
    <div class="topic-row topic-row--secondary">
      <ScreenPanel title="学生成长与专业评价" class="topic-span-7"><template #actions><div class="segment"><button v-for="name in ['活动参与', '专业评价']" :key="name" :class="{ 'is-active': tab === name }" @click="tab = name">{{ name }}</button></div></template><QueryTable v-if="tab === '活动参与'" :columns="['活动名称', '活动类型', '活动时间', '参与人数', '活动状态']" :rows="data.activityRows" :filters="['校园活动', '科研活动', '竞赛活动']" search-label="搜索活动名称或类型" :page-size="4"/><QueryTable v-else :columns="['专业名称', '综合得分', '平均绩点', '学习参与', '实践创新', '去向落实率']" :rows="majorTable" search-label="搜索专业名称" :page-size="4"/></ScreenPanel>
      <ScreenPanel title="专业发展综合排名" class="topic-span-4"><template #actions><span class="panel-unit">分 · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="data.majorProgress" percent label="专业发展综合排名"/></div><p class="topic-panel-note">专业得分为示例评价结果，权重口径以后续实际数据为准。</p></ScreenPanel>
    </div>
  </div>
</template>
