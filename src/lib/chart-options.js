export const colors = ['#008aff', '#26c8ef', '#5389fa', '#8870f5', '#b68dfa']
const gradient = (top, bottom) => ({ type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: top }, { offset: 1, color: bottom }] })
const text = { color: '#bcd5f6', fontFamily: 'Microsoft YaHei, sans-serif', fontSize: 13 }
const tooltip = { trigger: 'item', backgroundColor: 'rgba(4,22,50,.96)', borderColor: '#167ab3', textStyle: { color: '#e8f7ff', fontSize: 14 }, confine: true }
const axis = { axisLine: { lineStyle: { color: '#315273' } }, axisTick: { show: false }, axisLabel: { ...text, margin: 13 } }

// 环图标签放在独立图例，避免轮流高亮时遮住中心读数。
export function ringOption(rows, palette = colors) {
  return { color: palette, tooltip: { ...tooltip, formatter: '{b}：{c}（{d}%）' }, series: [{ type: 'pie', radius: ['64%', '83%'], center: ['50%', '50%'], avoidLabelOverlap: true, minAngle: 3, padAngle: 1, label: { show: false }, labelLine: { show: false }, emphasis: { scaleSize: 5, label: { show: false }, itemStyle: { shadowBlur: 14, shadowColor: '#219cff88' } }, data: rows }] }
}

export function trendOption(data, range = 5) {
  const years = data.years.slice(-range), gpa = data.gpa.slice(-range), pass = data.pass.slice(-range)
  return { textStyle: text, tooltip: { ...tooltip, trigger: 'axis' }, grid: { left: 48, right: 53, top: 35, bottom: 34 }, xAxis: { ...axis, type: 'category', boundaryGap: true, data: years }, yAxis: [
    { ...axis, type: 'value', min: 2.5, max: 4, interval: 0.5, axisLine: { show: false }, axisLabel: { ...text, formatter: value => value.toFixed(1) }, splitLine: { lineStyle: { color: '#14304d', type: 'dashed' } } },
    { ...axis, type: 'value', min: 70, max: 100, interval: 10, axisLine: { show: false }, axisLabel: { ...text, formatter: '{value}%' }, splitLine: { show: false } }
  ], series: [
    { name: '平均绩点（GPA）', type: 'line', smooth: 0.25, symbol: 'circle', symbolSize: 9, itemStyle: { color: '#11bfff', borderColor: '#006bff', borderWidth: 2 }, lineStyle: { width: 3, color: '#049bff', shadowBlur: 9, shadowColor: '#048aff' }, areaStyle: { color: gradient('#006eff38', '#006eff02') }, label: { show: true, position: 'top', color: '#51dcff', fontSize: 17, fontWeight: 'bold', formatter: p => Number(p.value).toFixed(2) }, emphasis: { scale: 1.7 }, data: gpa },
    { name: '课程通过率', type: 'line', yAxisIndex: 1, smooth: 0.25, symbol: 'circle', symbolSize: 9, itemStyle: { color: '#b180ff', borderColor: '#8253ee', borderWidth: 2 }, lineStyle: { width: 3, color: '#9266f7', shadowBlur: 8, shadowColor: '#6542bf' }, areaStyle: { color: gradient('#6e36ef25', '#6e36ef02') }, label: { show: true, position: 'bottom', distance: 8, color: '#ede5ff', fontSize: 16, fontWeight: 'bold', formatter: '{c}%' }, data: pass }
  ] }
}

export function gradeOption(rows) {
  return { tooltip: { ...tooltip, trigger: 'axis' }, grid: { left: 20, right: 15, top: 25, bottom: 30 }, xAxis: { ...axis, type: 'category', data: rows.map(row => row.name) }, yAxis: { type: 'value', show: false, max: 900, splitLine: { show: true, lineStyle: { color: '#12304d', type: 'dashed' } } }, series: [{ type: 'bar', barMaxWidth: 44, label: { show: true, position: 'top', color: '#5be0ff', fontSize: 16, fontWeight: 600, valueAnimation: true }, itemStyle: { borderRadius: [2, 2, 0, 0], color: p => gradient(p.dataIndex === 2 ? '#8cb9ff' : '#09ccff', '#0062e6') }, emphasis: { itemStyle: { shadowColor: '#16c8ff', shadowBlur: 15 } }, data: rows.map(row => row.value) }] }
}

export function heatOption(rows) {
  return { textStyle: text, tooltip: { ...tooltip, formatter: p => `${['周一', '周二', '周三', '周四', '周五', '周六', '周日'][p.value[0]]} ${['8–10点', '10–12点', '14–16点', '16–18点', '19–21点'][p.value[1]]}<br/>学习活跃度：${p.value[2]}` }, grid: { top: 32, left: 65, right: 43, bottom: 14 }, xAxis: { type: 'category', position: 'top', data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'], axisLine: { show: false }, axisTick: { show: false }, axisLabel: { ...text, fontSize: 12, interval: 0 } }, yAxis: { type: 'category', inverse: true, data: ['8-10点', '10-12点', '14-16点', '16-18点', '19-21点'], axisLine: { show: false }, axisTick: { show: false }, axisLabel: { ...text, fontSize: 12 } }, visualMap: { show: true, min: 0, max: 100, orient: 'vertical', right: 0, top: '26%', itemWidth: 8, itemHeight: 104, text: ['高', '低'], textGap: 5, textStyle: { ...text, fontSize: 10 }, inRange: { color: ['#09264a', '#064e99', '#007bf0', '#00d9ff'] }, calculable: false }, series: [{ type: 'heatmap', data: rows, label: { show: false }, itemStyle: { borderWidth: 4, borderColor: '#04152f', borderRadius: 4 }, emphasis: { itemStyle: { borderColor: '#69e6ff', shadowBlur: 10, shadowColor: '#0088ff' } } }] }
}

export function radarOption() {
  return { color: ['#008bff', '#935eff'], textStyle: text, tooltip, radar: { center: ['50%', '48%'], radius: '66%', splitNumber: 4, axisName: { color: '#d1e5ff', fontSize: 12 }, axisNameGap: 8, indicator: [{ name: '数据分析', max: 100 }, { name: '科研创新', max: 100 }, { name: '编程能力', max: 100 }, { name: '统计理论', max: 100 }, { name: '数学建模', max: 100 }], splitArea: { areaStyle: { color: ['#071e3b', '#062747'] } }, splitLine: { lineStyle: { color: '#156197' } }, axisLine: { lineStyle: { color: '#1b5177' } } }, series: [{ type: 'radar', symbol: 'circle', symbolSize: 3, lineStyle: { width: 2 }, data: [{ name: '学院平均', value: [84, 68, 76, 80, 78], areaStyle: { color: '#0084ff66' } }, { name: '优秀学生', value: [95, 88, 91, 92, 94], areaStyle: { color: '#8154ef33' } }] }] }
}

export function gaugeOption(value) {
  return { series: [{ type: 'gauge', center: ['50%', '55%'], radius: '87%', startAngle: 225, endAngle: -45, min: 0, max: 100, splitNumber: 5, progress: { show: true, width: 13, roundCap: false, itemStyle: { color: gradient('#00e1ff', '#0966ff'), shadowColor: '#0078ff', shadowBlur: 14 } }, pointer: { show: false }, axisLine: { lineStyle: { width: 13, color: [[1, '#0b3155']] } }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, detail: { show: false }, title: { show: false }, data: [{ value }] }] }
}

export function sparkOption() {
  return { grid: { top: 14, bottom: 8, left: 4, right: 4 }, xAxis: { show: false, type: 'category', boundaryGap: false, data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] }, yAxis: { show: false, min: 82, max: 100 }, tooltip: { ...tooltip, trigger: 'axis' }, series: [{ type: 'line', smooth: true, symbol: 'circle', symbolSize: 4, data: [88, 85, 87, 94, 91, 96, 92.3], itemStyle: { color: '#14caff' }, lineStyle: { width: 1.5, shadowBlur: 9, shadowColor: '#008cff' }, areaStyle: { color: gradient('#006eff44', '#006eff00') } }] }
}
