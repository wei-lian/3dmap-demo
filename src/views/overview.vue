<script setup>
import { computed, inject, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ChevronRight, Quote, Landmark } from 'lucide-vue-next'
import MetricCards from '../components/metric-cards.vue'
import ScreenPanel from '../components/screen-panel.vue'
import StructurePanel from '../components/structure-panel.vue'
import ResearchPanel from '../components/research-panel.vue'
import RankingPanel from '../components/ranking-panel.vue'
import ChartView from '../components/chart-view.vue'
import SeamlessList from '../components/seamless-list.vue'
import { trendOption, gradeOption, heatOption, radarOption, ringOption, gaugeOption, sparkOption } from '../lib/chart-options'
import { useCount } from '../composables/use-motion'
const props = defineProps({ data: Object })
const emit = defineEmits(['detail'])
const router = useRouter(), route = useRoute(), range = ref(5)
const motion = inject('motion'), replay = inject('replay')
const { progress } = useCount(computed(() => 1), motion.enabled, motion.active, replay)
const chartOptions = computed(() => ({ grade: gradeOption(props.data.grades), heat: heatOption(props.data.heat), radar: radarOption(), employment: ringOption(props.data.employment), gauge: gaugeOption(props.data.activeIndex), spark: sparkOption() }))
const trendChart = computed(() => trendOption(props.data.trend, range.value))
// 更多入口保留当前学年，进入对应业务模块。
function navigate(name) { router.push({ name, query: { year: route.query.year || 2026 } }) }
function openDetail(target, item = null) { emit('detail', target, item) }
</script>

<template>
  <div class="overview-page screen-page">
      <MetricCards :metrics="data.metrics"/>
      <div class="dashboard__main">
        <div class="dashboard__left">
          <StructurePanel :data="data"/>
          <ScreenPanel title="学生画像" class="profile-panel"><h3 class="panel-subtitle">各年级人数趋势<span>单位：人</span></h3><ChartView :option="chartOptions.grade" :label="`各年级人数：${data.grades.map(row => `${row.name}${row.value}人`).join('，')}`"/></ScreenPanel>
        </div>
        <div class="dashboard__center">
          <ScreenPanel title="学业表现趋势" class="trend-panel"><template #actions><div class="segment"><button v-for="item in [1, 3, 5]" :key="item" :class="{ 'is-active': range === item }" @click="range = item">近{{ item }}年</button></div></template><div class="trend-legend"><span><i></i>平均绩点（GPA）</span><span><i></i>课程通过率</span></div><ChartView :option="trendChart" label="平均绩点与课程通过率趋势"/></ScreenPanel>
          <div class="dashboard__center-bottom"><ScreenPanel title="课程学习活跃度" class="heat-panel"><ChartView :option="chartOptions.heat" label="每周学习时段热力图"/></ScreenPanel><ScreenPanel title="学科能力雷达" class="radar-panel"><ChartView :option="chartOptions.radar" label="数据分析、科研创新、编程能力、统计理论、数学建模能力"/><div class="radar-legend"><span><i></i>学院平均</span><span><i></i>优秀学生</span></div></ScreenPanel></div>
        </div>
        <div class="dashboard__right">
          <ResearchPanel :data="data"/>
          <div class="dashboard__right-bottom"><ScreenPanel title="学生成长动态" class="activities-panel"><template #actions><button class="more-button" @click="openDetail('activities')">更多<ChevronRight :size="13"/></button></template><SeamlessList :items="data.activities" @select="item => openDetail('activities', item)"/></ScreenPanel><ScreenPanel title="就业质量分析" class="career-panel"><template #actions><button class="more-button" aria-label="更多就业质量分析" @click="navigate('career')"><ChevronRight :size="15"/></button></template><div class="career-panel__body"><div class="career-ring"><ChartView :option="chartOptions.employment" label="毕业去向分布"/><div class="ring-center"><b>{{ (data.metrics[4].value * progress).toFixed(1) }}<small>%</small></b><small>落实率</small></div></div><ul class="chart-legend"><li v-for="(row, index) in data.employment" :key="row.name"><i :class="`color-${index}`"></i><span>{{ row.name }}</span><b>{{ row.value }}<small>%</small></b></li></ul></div></ScreenPanel></div>
        </div>
      </div>
      <div class="dashboard__bottom">
        <RankingPanel :rows="data.majors" @more="navigate('evaluation')"/>
        <ScreenPanel title="本周校园学习活跃指数" class="index-panel"><div class="index-panel__body"><div class="index-gauge"><ChartView :option="chartOptions.gauge" label="校园学习活跃指数92.3分"/><div class="index-gauge__value"><b>{{ (data.activeIndex * progress).toFixed(1) }}</b><small>/100</small></div><i class="index-gauge__scan"></i></div><div class="index-spark"><ChartView :option="chartOptions.spark" label="本周学习活跃指数走势"/><div>较上周<span class="positive">▲ +1.8%</span></div></div></div></ScreenPanel>
        <ScreenPanel title="学院寄语" class="quote-panel"><div class="quote-panel__building"><Landmark :size="133" :stroke-width="0.7"/></div><Quote :size="31" class="quote-panel__mark"/><blockquote>以数据洞察世界，<br/>用统计连接未来。</blockquote><p>—— 绍兴大学统计学院</p><small>博学 · 求是 · 创新 · 笃行</small></ScreenPanel>
      </div>
  </div>
</template>
