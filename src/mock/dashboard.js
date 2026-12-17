export const majorNames = ['应用统计学', '数据科学与大数据技术', '数学与应用数学', '统计学']

// 稳定示例数据，所有结构人数均与在校学生总数一致。
export function createDashboard(year = 2026) {
  const factor = year === 2026 ? 1 : year === 2025 ? 0.969 : 0.941
  const grades = [598, 678, 710, 500].map((value, i) => ({ name: ['大一', '大二', '大三', '大四'][i], value: Math.round(value * factor) }))
  const total = grades.reduce((sum, row) => sum + row.value, 0)
  const majorValues = [682, 598, 602].map(value => Math.round(value * factor))
  majorValues.push(total - majorValues.reduce((sum, value) => sum + value, 0))
  const graduate = Math.round(354 * factor)
  // 分类数量按同一学年缩放，最后一项吸收舍入差，保持与总指标一致。
  const competitionCounts = [68, 52, 41].map(value => Math.round(value * factor))
  competitionCounts.push(Math.round(186 * factor) - competitionCounts.reduce((sum, value) => sum + value, 0))
  const projectCounts = [12, 28].map(value => Math.round(value * factor))
  projectCounts.push(Math.round(76 * factor) - projectCounts.reduce((sum, value) => sum + value, 0))
  return {
    source: 'mock', year, updatedAt: `${year}-12-04 15:30`, total,
    metrics: [
      { id: 'students', label: '在校学生', value: total, unit: '人', change: '3.2', icon: 'users' },
      { id: 'undergraduate', label: '本科生', value: total - graduate, unit: '人', change: '2.8', icon: 'graduation' },
      { id: 'graduate', label: '研究生', value: graduate, unit: '人', change: '5.1', icon: 'graduate' },
      { id: 'awards', label: '本学年竞赛获奖', value: Math.round(186 * factor), unit: '项', change: '12.4', icon: 'trophy' },
      { id: 'employment', label: '毕业去向落实率', value: year === 2026 ? 94.6 : year === 2025 ? 93.4 : 92.2, precision: 1, unit: '%', change: '1.2', icon: 'briefcase' }
    ],
    grades,
    majors: majorNames.map((name, i) => ({ name, value: majorValues[i], gpa: [3.67, 3.59, 3.52, 3.48][i], awardRate: [18.7, 17.9, 15.6, 14.9][i], employment: [96.5, 95.1, 93.8, 92.7][i], change: [1.2, 0.8, 0.5, 0.3][i] })),
    trend: { years: [year - 4, year - 3, year - 2, year - 1, year], gpa: [3.21, 3.35, 3.42, 3.47, 3.52], pass: [82.5, 85.7, 87.1, 88.3, 90.2] },
    research: [
      { name: '学术论文发表', value: Math.round(128 * factor), unit: '篇', color: 'blue' },
      { name: '科研项目立项', value: Math.round(76 * factor), unit: '项', color: 'cyan' },
      { name: '学科竞赛获奖', value: Math.round(186 * factor), unit: '项', color: 'purple' },
      { name: '专利申请', value: Math.round(34 * factor), unit: '项', color: 'violet' },
      { name: '软件著作权', value: Math.round(21 * factor), unit: '项', color: 'violet' }
    ],
    competitions: ['全国大学生数学建模竞赛', '全国大学生统计建模大赛', '大学生市场调查与分析大赛', '其他学科竞赛'].map((name, i) => ({ name, value: competitionCounts[i], unit: '项' })),
    projects: ['国家级大学生创新训练项目', '省级大学生创新训练项目', '校级大学生科研项目'].map((name, i) => ({ name, value: projectCounts[i], unit: '项' })),
    employment: [ { name: '升学深造', value: 38.7 }, { name: '数据分析', value: 28.1 }, { name: '金融科技', value: 18.5 }, { name: '政教事业单位', value: 8.9 }, { name: '互联网企业', value: 5.8 } ],
    activities: [
      { id: 1, date: '12.01', name: '院级统计建模大赛', type: '竞赛活动', status: '获奖公示', detail: '围绕真实统计问题开展建模实践，完成选题、数据整理、模型分析与成果展示。', place: '统计学院报告厅', participants: 128 },
      { id: 2, date: '11.18', name: '研究生学术论坛', type: '科研活动', status: '圆满举行', detail: '研究生分享统计推断、机器学习与交叉学科研究成果，开展学术交流。', place: '学术交流中心', participants: 86 },
      { id: 3, date: '10.25', name: '学生创新项目结题', type: '科研活动', status: '通过验收', detail: '学生创新项目进行阶段总结，展示研究方法、实践过程与结题成果。', place: '统计学院研讨室', participants: 64 },
      { id: 4, date: '09.12', name: '新生入学教育', type: '校园活动', status: '已完成', detail: '开展学业规划、专业认知、校园适应与学术规范教育。', place: '大学生活动中心', participants: grades[0].value },
      { id: 5, date: '08.26', name: '暑期社会实践分享', type: '校园活动', status: '成果交流', detail: '分享社会调查与数据采集实践成果，交流调研方法与社会服务经验。', place: '统计学院报告厅', participants: 96 },
      { id: 6, date: '07.08', name: '数据科学创新训练营', type: '竞赛活动', status: '顺利结营', detail: '通过数据清洗、可视化和预测分析项目，提升学生综合实践能力。', place: '数据科学实验室', participants: 72 }
    ],
    activeIndex: 92.3,
    heat: Array.from({ length: 35 }, (_, i) => [i % 7, Math.floor(i / 7), [24, 35, 59, 32, 42, 68, 25, 41, 48, 86, 39, 67, 85, 32, 77, 93, 88, 64, 85, 96, 41, 39, 48, 64, 77, 73, 58, 71, 26, 30, 57, 48, 56, 42, 75][i]])
  }
}
