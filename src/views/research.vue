<script setup>
import { computed, ref } from 'vue'
import MetricCards from '../components/metric-cards.vue'
import ScreenPanel from '../components/screen-panel.vue'
import ChartView from '../components/chart-view.vue'
import RingBreakdown from '../components/ring-breakdown.vue'
import ProgressList from '../components/progress-list.vue'
import QueryTable from '../components/query-table.vue'
import { historyOption } from '../lib/topic-chart-options'
const props = defineProps({ data: Object })
const category = ref('全部项目')
const trend = computed(() => historyOption(props.data.years, [{ name: '论文发表', values: props.data.output }, { name: '竞赛获奖', values: props.data.awards }]))
const projects = computed(() => props.data.projects.filter(row => category.value === '全部项目' || row.status === category.value))
const table = computed(() => projects.value.map(row => ({ id: row.id, category: row.category, cells: [row.name, row.category, row.major, `${row.members}人`, `${row.progress}%`, row.status] })))
const progress = computed(() => projects.value.map(row => ({ name: row.name, value: row.progress, unit: '%', note: `${row.category} · ${row.members}人团队 · ${row.status}` })))
</script>

<template>
  <div class="screen-page topic-page research-page">
    <MetricCards :metrics="data.metrics"/>
    <div class="topic-row topic-row--primary">
      <ScreenPanel title="科研与竞赛产出趋势" class="topic-span-5"><template #actions><span class="panel-unit">近5学年 · 篇 / 项</span></template><ChartView :option="trend" label="论文发表与竞赛获奖历史趋势"/></ScreenPanel>
      <ScreenPanel title="科研立项层级" class="topic-span-3"><RingBreakdown :rows="data.projectTypes" label="科研项目层级分布" :center="data.base.research[1].value" unit="项" caption="本学年立项"/><div class="topic-insight"><i></i><p>科研训练贯通本科与研究生<small>按国家级、省级、校级立项汇总</small></p></div></ScreenPanel>
      <ScreenPanel title="学科竞赛成果排行" class="topic-span-3"><template #actions><span class="panel-unit">项 · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="data.competitionRows" label="学科竞赛成果排行"/></div></ScreenPanel>
    </div>
    <div class="topic-row topic-row--secondary">
      <ScreenPanel title="学生科研项目库" class="topic-span-7"><template #actions><select v-model="category" class="panel-select" aria-label="项目状态"><option>全部项目</option><option>进行中</option><option>已结题</option></select></template><QueryTable :columns="['项目名称', '项目级别', '所属专业', '团队规模', '完成进度', '当前状态']" :rows="table" :filters="['国家级', '省级', '校级']" search-label="搜索项目或专业" :page-size="4"/></ScreenPanel>
      <ScreenPanel title="项目研究进展" class="topic-span-4"><template #actions><span class="panel-unit">完成度 · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="progress" percent :reset-key="category" label="科研项目进度"/></div></ScreenPanel>
    </div>
  </div>
</template>
