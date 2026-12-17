import { createDashboard, majorNames } from './dashboard.js'
const courseNames = ['高等数学', '概率论与数理统计', '统计学原理', 'Python数据分析', '回归分析', '多元统计分析', '统计计算', '数据可视化']
const projectNames = ['城市公共服务数据分析', '校园出行行为统计研究', '金融风险预测模型', '区域经济指标分析', '数字消费行为调查', '教育资源配置研究', '环境监测数据建模', '健康统计方法研究']

// 所有新增专题为稳定示例，聚合数值由同口径的记录计算。
export function createTopic(name, year = 2026) {
  const base = createDashboard(year), years = base.trend.years, factor = base.total / 2486
  const common = { source: 'mock', year, base }
  if (name === 'academic') {
    const courses = courseNames.map((course, i) => ({ id: `course-${i}`, name: course, major: majorNames[i % 4], semester: i < 4 ? '第一学期' : '第二学期', average: [86.2, 83.8, 87.4, 89.1, 84.6, 85.9, 86.8, 90.2][i], pass: [94.8, 92.3, 96.1, 97.5, 93.7, 95.2, 95.8, 98.1][i], students: Math.round([336, 298, 312, 264, 286, 242, 228, 216][i] * factor) }))
    return { ...common, metrics: [metric('gpa', '平均绩点', 3.52, '', 'graduation', 2, '1.4'), metric('pass', '课程通过率', 90.2, '%', 'graduate', 1, '1.9'), metric('courses', '课程分析样本', courses.length, '门', 'briefcase', 0, '14.3'), metric('coverage', '在校学生', base.total, '人', 'users', 0, '3.2')], courses, gradeGpa: base.grades.map((row, i) => ({ name: row.name, value: [3.38, 3.51, 3.62, 3.57][i] })), scoreBands: [{ name: '优秀 ≥90', value: 24.6 }, { name: '良好 80–89', value: 43.8 }, { name: '中等 70–79', value: 21.8 }, { name: '及格 60–69', value: 7.4 }, { name: '待提升 <60', value: 2.4 }], courseProgress: courses.map(row => ({ name: row.name, value: row.pass, unit: '%', note: `${row.students}人修读 · 均分 ${row.average}` })) }
  }
  if (name === 'research') {
    const projects = projectNames.map((project, i) => ({ id: `project-${i}`, name: project, category: ['国家级', '省级', '校级'][i % 3], major: majorNames[i % 4], status: ['进行中', '已结题', '进行中', '已结题', '进行中', '已结题', '进行中', '进行中'][i], progress: [78, 100, 65, 100, 82, 100, 46, 58][i], members: [6, 5, 4, 6, 5, 4, 6, 5][i] }))
    return { ...common, metrics: base.research.slice(0, 4).map((row, i) => metric(`research-${i}`, row.name, row.value, row.unit, ['graduation', 'briefcase', 'trophy', 'graduate'][i], 0, ['8.5', '11.8', '12.4', '6.3'][i])), projects, years, output: [62, 79, 96, 114, base.research[0].value], awards: [96, 118, 143, 166, base.metrics[3].value], projectTypes: base.projects.map(row => ({ name: row.name.replace('大学生创新训练项目', '创新项目').replace('大学生科研项目', '科研项目'), value: row.value })), competitionRows: base.competitions.map(row => ({ ...row, note: '按赛事类别汇总 · 本学年' })), projectProgress: projects.map(row => ({ name: row.name, value: row.progress, unit: '%', note: `${row.category} · ${row.members}人团队 · ${row.status}` })) }
  }
  if (name === 'career') {
    const graduates = base.grades[3].value, implemented = Math.round( graduates * base.metrics[4].value / 100)
    const regions = [{ name: '浙江省内', value: 58.4 }, { name: '上海', value: 15.6 }, { name: '江苏', value: 9.8 }, { name: '广东', value: 7.2 }, { name: '其他地区', value: 9 }]
    const jobs = ['数据分析师', '统计调查与研究', '金融风控分析', '算法与模型研发', '商业分析', '教育教学', '公共管理', '数据工程']
    const opportunities = jobs.map((job, i) => ({ id: `job-${i}`, cells: [job, ['数据服务', '科研咨询', '金融科技', '互联网'][i % 4], ['杭州', '绍兴', '上海', '宁波'][i % 4], ['本科及以上', '硕士及以上'][i % 2], ['在招', '持续招聘'][i % 2]], category: ['数据服务', '科研咨询', '金融科技', '互联网'][i % 4] }))
    return { ...common, metrics: [metric('implemented', '毕业去向落实率', base.metrics[4].value, '%', 'briefcase', 1, '1.2'), metric('graduates', '毕业年级学生', graduates, '人', 'users', 0, '2.5'), metric('settled', '已落实去向', implemented, '人', 'graduation', 0, '3.8'), metric('unsettled', '待落实去向', graduates - implemented, '人', 'graduate', 0, '0.0')], years, rates: [88.2, 90.1, 91.8, 93.4, base.metrics[4].value], regions, majorRates: base.majors.map(row => ({ name: row.name, value: row.employment, unit: '%', note: '已落实毕业去向比例' })), opportunities }
  }
  if (name === 'evaluation') {
    const dimensions = [{ name: '学业发展', value: 91.8, weight: 35 }, { name: '实践创新', value: 89.6, weight: 25 }, { name: '学习参与', value: 94.2, weight: 20 }, { name: '综合素养', value: 93.6, weight: 20 }]
    const score = Math.round(dimensions.reduce((sum, row) => sum + row.value * row.weight / 100, 0) * 10) / 10
    const majors = base.majors.map((row, i) => ({ ...row, score: [94.8, 93.2, 91.5, 90.1][i], learning: [96.1, 94.3, 92.5, 91.2][i], practice: [93.8, 92.6, 90.8, 89.4][i] }))
    return { ...common, metrics: [metric('score', '综合发展指数', score, '分', 'trophy', 1, '1.6'), metric('active', '学习活跃指数', base.activeIndex, '分', 'graduation', 1, '1.8'), metric('majors', '参评专业', majors.length, '个', 'briefcase', 0, '0.0'), metric('covered', '评价覆盖学生', base.total, '人', 'users', 0, '3.2')], dimensions, score, majors, majorProgress: majors.map(row => ({ name: row.name, value: row.score, unit: '分', note: `学业 ${row.gpa.toFixed(2)} GPA · 实践 ${row.practice}分` })), gradeParticipation: base.grades.map((row, i) => ({ name: row.name, value: [92.4, 95.6, 97.2, 89.8][i] })), activityRows: base.activities.map(row => ({ ...row, category: row.type, cells: [row.name, row.type, `${year}.${row.date}`, `${row.participants}人`, row.status] })) }
  }
  throw new Error('未支持的专题')
}

// 指标卡统一格式，精度与单位由业务模型显式指定。
function metric(id, label, value, unit, icon, precision, change) { return { id, label, value, unit, icon, precision, change } }
