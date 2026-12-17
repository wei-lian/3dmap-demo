<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Search, X, ArrowLeft, CalendarDays, MapPin, UsersRound } from 'lucide-vue-next'
import ElEmpty from 'element-plus/es/components/empty/index'
import 'element-plus/es/components/empty/style/css'
import ChartView from './chart-view.vue'
import { trendOption, ringOption, gradeOption, radarOption } from '../lib/chart-options'
const props = defineProps({ kind: String, data: Object, selected: Object })
const emit = defineEmits(['close'])
const dialog = ref(), search = ref(''), category = ref('全部类型'), event = ref(null)
const titles = { academic: '学业表现分析', research: '科研竞赛成果', career: '毕业去向与就业质量', evaluation: '学生发展综合评价', activities: '学生成长动态' }
const table = computed(() => {
  if (props.kind === 'research') return { heads: ['成果类别', '成果数量', '统计单位'], rows: props.data.research.map(row => [row.name, row.value, row.unit]) }
  if (props.kind === 'career') return { heads: ['毕业去向', '占已落实去向比例', '统计范围'], rows: props.data.employment.map(row => [row.name, `${row.value}%`, '统计学院毕业生']) }
  if (props.kind === 'activities') return { heads: ['活动名称', '活动时间', '活动类型', '活动状态'], rows: props.data.activities.filter(row => category.value === '全部类型' || row.type === category.value).map(row => [row.name, `${props.data.year}.${row.date}`, row.type, row.status]) }
  return { heads: ['专业名称', '在校生人数', '平均绩点', '竞赛获奖率', '毕业去向落实率'], rows: props.data.majors.map(row => [row.name, row.value, row.gpa.toFixed(2), `${row.awardRate}%`, `${row.employment}%`]) }
})
const rows = computed(() => table.value.rows.filter(row => row[0].includes(search.value.trim())))
const chart = computed(() => props.kind === 'academic' ? trendOption(props.data.trend, 5) : props.kind === 'career' ? ringOption(props.data.employment) : props.kind === 'evaluation' ? radarOption() : gradeOption(props.data.research.map(row => ({ name: row.name, value: row.value }))))

// 原生对话框提供焦点约束、Escape关闭及关闭后的焦点归还。
watch(() => props.kind, async kind => {
  search.value = ''; category.value = '全部类型'; event.value = props.selected
  await nextTick()
  if (kind && !dialog.value.open) dialog.value.showModal()
  if (!kind && dialog.value.open) dialog.value.close()
})
function close() { dialog.value.close(); emit('close') }
function selectRow(row) { if (props.kind === 'activities') event.value = props.data.activities.find(item => item.name === row[0]) }
</script>

<template>
  <Teleport to="body"><dialog ref="dialog" class="detail-dialog" aria-labelledby="detail-title" @cancel.prevent="close" @click="($event.target === dialog) && close()"><div v-if="kind" class="detail-dialog__inner"><header><div><small>STUDENT DEVELOPMENT · {{ data.year }} 学年</small><h2 id="detail-title">{{ event ? event.name : titles[kind] }}</h2></div><button class="icon-button" aria-label="关闭详情" @click="close"><X :size="22"/></button></header><p class="detail-dialog__scope"><i></i>统计学院 · {{ data.year }}–{{ data.year + 1 }}学年 · 示例数据</p><template v-if="event"><button class="back-button" @click="event = null"><ArrowLeft :size="16"/>返回全部动态</button><div class="event-detail"><span class="status-pill">{{ event.status }}</span><h3>{{ event.name }}</h3><div class="event-detail__meta"><span><CalendarDays :size="17"/>{{ data.year }}.{{ event.date }}</span><span><MapPin :size="17"/>{{ event.place }}</span><span><UsersRound :size="17"/>{{ event.participants }} 人参与</span></div><p>{{ event.detail }}</p><div class="event-detail__milestones"><span>活动筹备</span><i></i><span>组织实施</span><i></i><span>成果归档</span></div><small>以上为界面演示内容，实际活动信息以后续接入的数据为准。</small></div></template><template v-else><div v-if="kind !== 'activities'" class="detail-dialog__summary"><div><small>{{ kind === 'academic' ? '本学年平均绩点' : kind === 'career' ? '毕业去向落实率' : kind === 'evaluation' ? '校园学习活跃指数' : '本学年成果总数' }}</small><strong>{{ kind === 'academic' ? '3.52' : kind === 'career' ? `${data.metrics[4].value}%` : kind === 'evaluation' ? '92.3' : data.research.reduce((sum, row) => sum + row.value, 0) }}<em>{{ kind === 'research' ? '项 / 篇' : kind === 'evaluation' ? '/100' : '' }}</em></strong><p>{{ kind === 'career' ? '去向占比以已落实去向学生为统计范围。' : kind === 'evaluation' ? '综合学业表现、学习参与及实践能力展示。' : kind === 'research' ? '论文、项目、竞赛、专利及软件著作权汇总。' : '趋势展示近五学年平均绩点与课程通过率。' }}</p></div><ChartView :option="chart" :label="titles[kind]"/></div><div class="detail-dialog__filters"><label><Search :size="17"/><input v-model="search" :placeholder="kind === 'activities' ? '搜索活动名称' : kind === 'research' ? '搜索成果类别' : kind === 'career' ? '搜索毕业去向' : '搜索专业名称'" aria-label="搜索详情"/></label><select v-if="kind === 'activities'" v-model="category" aria-label="活动类型"><option>全部类型</option><option>校园活动</option><option>科研活动</option><option>竞赛活动</option></select><span>共 {{ rows.length }} 条记录</span></div><div class="detail-dialog__table"><table><thead><tr><th v-for="head in table.heads" :key="head">{{ head }}</th><th v-if="kind === 'activities'">操作</th></tr></thead><tbody><tr v-for="row in rows" :key="row[0]"><td v-for="(cell, index) in row" :key="index">{{ cell }}</td><td v-if="kind === 'activities'"><button class="text-button" @click="selectRow(row)">查看详情 →</button></td></tr></tbody></table><el-empty v-if="rows.length === 0" :image-size="60" description="当前条件下暂无数据"><button class="text-button" @click="search = ''; category = '全部类型'">清空筛选</button></el-empty></div><footer>数据口径：{{ data.year }}学年统计学院学生发展示例数据 · 可通过独立数据服务替换为实际接口</footer></template></div></dialog></Teleport>
</template>
