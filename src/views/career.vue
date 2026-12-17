<script setup>
import { computed } from 'vue'
import MetricCards from '../components/metric-cards.vue'
import ScreenPanel from '../components/screen-panel.vue'
import ChartView from '../components/chart-view.vue'
import RingBreakdown from '../components/ring-breakdown.vue'
import ProgressList from '../components/progress-list.vue'
import QueryTable from '../components/query-table.vue'
import { historyOption, compareOption } from '../lib/topic-chart-options'
const props = defineProps({ data: Object })
const trend = computed(() => historyOption(props.data.years, [{ name: '毕业去向落实率', values: props.data.rates }], { min: 80, max: 100, unit: '%', precision: 1 }))
const region = computed(() => compareOption(props.data.regions, { horizontal: true, unit: '%', max: 70 }))
const maxMajor = computed(() => props.data.base.majors.reduce((best, row) => row.employment > best.employment ? row : best))
</script>

<template>
  <div class="screen-page topic-page career-page">
    <MetricCards :metrics="data.metrics"/>
    <div class="topic-row topic-row--primary">
      <ScreenPanel title="毕业去向落实趋势" class="topic-span-5"><template #actions><span class="panel-unit">近5学年 · %</span></template><ChartView :option="trend" label="毕业去向落实率趋势"/></ScreenPanel>
      <ScreenPanel title="毕业去向结构" class="topic-span-3"><RingBreakdown :rows="data.base.employment" label="已落实去向学生毕业去向结构" :center="data.base.metrics[4].value" unit="%" caption="去向落实率"/><div class="topic-insight"><i></i><p>升学与数据分析是主要方向<small>构成比例以已落实去向学生为分母</small></p></div></ScreenPanel>
      <ScreenPanel title="就业地域分布" class="topic-span-3"><template #actions><span class="panel-unit">就业学生占比</span></template><ChartView :option="region" label="毕业生就业地域分布"/></ScreenPanel>
    </div>
    <div class="topic-row topic-row--secondary">
      <ScreenPanel title="就业服务岗位信息" class="topic-span-6"><template #actions><span class="sample-note">岗位类型示例</span></template><QueryTable :columns="['岗位方向', '所属行业', '工作城市', '学历要求', '招聘状态']" :rows="data.opportunities" :filters="['数据服务', '科研咨询', '金融科技', '互联网']" search-label="搜索岗位、城市或行业" :page-size="4"/></ScreenPanel>
      <ScreenPanel title="各专业去向落实率" class="topic-span-3"><template #actions><span class="panel-unit">% · 自动循环</span></template><div class="topic-progress-wrap"><ProgressList :rows="data.majorRates" percent label="专业毕业去向落实率"/></div></ScreenPanel>
      <ScreenPanel title="就业质量观察" class="topic-span-3"><div class="career-observation"><span class="observation-kicker">PROFESSIONAL DEVELOPMENT</span><h3>专业能力衔接<br/><em>多元职业发展</em></h3><div><b>{{ maxMajor.employment }}<small>%</small></b><p>{{ maxMajor.name }}<span>当前示例中去向落实率最高</span></p></div><ul><li><i></i>就业地域以浙江省内为主，占比58.4%。</li><li><i></i>岗位信息可按城市、行业与方向检索。</li><li><i></i>通过课程实践与科研训练积累专业能力。</li></ul><small>本屏为示例统计与岗位类型展示，不代表实际招聘信息。</small></div></ScreenPanel>
    </div>
  </div>
</template>
