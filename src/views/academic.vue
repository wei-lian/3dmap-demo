<script setup>
import { computed, ref } from 'vue'
import MetricCards from '../components/metric-cards.vue'
import ScreenPanel from '../components/screen-panel.vue'
import ChartView from '../components/chart-view.vue'
import RingBreakdown from '../components/ring-breakdown.vue'
import ProgressList from '../components/progress-list.vue'
import QueryTable from '../components/query-table.vue'
import { trendOption, heatOption } from '../lib/chart-options'
import { compareOption } from '../lib/topic-chart-options'
const props = defineProps({ data: Object })
const range = ref(5), term = ref('全部学期')
const trend = computed(() => trendOption(props.data.base.trend, range.value))
const grade = computed(() => compareOption(props.data.gradeGpa, { min: 2.5, max: 4, precision: 2 }))
const heat = computed(() => heatOption(props.data.base.heat))
const courses = computed(() => props.data.courses.filter(row => term.value === '全部学期' || row.semester === term.value))
const courseRows = computed(() => courses.value.map(row => ({ id: row.id, category: row.major, cells: [row.name, row.major, row.semester, row.students, row.average.toFixed(1), `${row.pass.toFixed(1)}%`] })))
const progressRows = computed(() => courses.value.map(row => ({ name: row.name, value: row.pass, unit: '%', note: `${row.students}人修读 · 课程均分 ${row.average}` })).sort((a, b) => b.value - a.value))
</script>

<template>
  <div class="screen-page topic-page academic-page">
    <MetricCards :metrics="data.metrics"/>
    <div class="topic-row topic-row--primary">
      <ScreenPanel title="学业成长趋势" class="topic-span-5"><template #actions><div class="segment"><button v-for="n in [1, 3, 5]" :key="n" :class="{ 'is-active': range === n }" @click="range = n">近{{ n }}年</button></div></template><div class="topic-chart-stack"><div class="trend-legend"><span><i></i>平均绩点（GPA）</span><span><i></i>课程通过率</span></div><ChartView :option="trend" label="学业成长趋势"/></div></ScreenPanel>
      <ScreenPanel title="各年级绩点对比" class="topic-span-3"><template #actions><span class="panel-unit">GPA / 4.0</span></template><ChartView :option="grade" label="各年级平均绩点"/></ScreenPanel>
      <ScreenPanel title="课程成绩结构" class="topic-span-3"><RingBreakdown :rows="data.scoreBands" label="课程成绩等级分布" :center="86.8" caption="课程均分示例" unit="分"/><div class="topic-insight"><i></i><p>优秀与良好合计 <b>68.4%</b><small>按课程成绩分析样本统计</small></p></div></ScreenPanel>
    </div>
    <div class="topic-row topic-row--secondary">
      <ScreenPanel title="课程学习明细" class="topic-span-6"><template #actions><select v-model="term" class="panel-select" aria-label="课程学期"><option>全部学期</option><option>第一学期</option><option>第二学期</option></select></template><QueryTable :columns="['课程名称', '所属专业', '学期', '修读人数', '平均成绩', '通过率']" :rows="courseRows" :filters="data.base.majors.map(row => row.name)" search-label="搜索课程或专业" :page-size="4"/></ScreenPanel>
      <ScreenPanel title="课程通过率排行" class="topic-span-3"><template #actions><span class="panel-unit">% · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="progressRows" percent :reset-key="term" label="课程通过率排行"/></div></ScreenPanel>
      <ScreenPanel title="每周学习时段" class="topic-span-3"><ChartView :option="heat" label="每周学习活跃度热力图"/></ScreenPanel>
    </div>
  </div>
</template>
