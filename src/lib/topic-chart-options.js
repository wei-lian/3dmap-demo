const text = { color: '#a7c9e9', fontSize: 13, fontFamily: 'Microsoft YaHei' }
const tooltip = { backgroundColor: '#061c35f5', borderColor: '#1b749e', textStyle: { color: '#dfedff' }, confine: true }
const gradient = (top, bottom) => ({ type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: top }, { offset: 1, color: bottom }] })

// 通用比较图仅负责图形，业务名称、单位与数据由对应专题提供。
export function compareOption(rows, { unit = '', max, min = 0, horizontal = false, precision = 1 } = {}) {
  const category = { type: 'category', data: rows.map(row => row.name), axisLine: { lineStyle: { color: '#265375' } }, axisTick: { show: false }, axisLabel: { ...text, interval: 0, margin: 13 }, inverse: horizontal }
  const value = { type: 'value', min, max, axisLabel: { ...text, formatter: `{value}${unit}` }, splitLine: { lineStyle: { color: '#133451', type: 'dashed' } } }
  return { tooltip: { ...tooltip, trigger: 'axis' }, grid: { left: horizontal ? 110 : 52, right: horizontal ? 70 : 25, top: 30, bottom: 38 }, xAxis: horizontal ? value : category, yAxis: horizontal ? category : value, series: [{ type: 'bar', barMaxWidth: horizontal ? 15 : 43, data: rows.map(row => row.value), label: { show: true, position: horizontal ? 'right' : 'top', color: '#73dbff', fontSize: 15, fontWeight: 600, valueAnimation: true, formatter: p => `${Number(p.value).toFixed(precision)}${unit}` }, itemStyle: { borderRadius: horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0], color: p => gradient(p.dataIndex % 2 ? '#8b8afa' : '#0dc9fc', '#0a67df') }, emphasis: { itemStyle: { shadowColor: '#00afff', shadowBlur: 14 } } }] }
}

export function historyOption(years, lines, { min = 0, max, unit = '', precision = 0 } = {}) {
  return { color: ['#13bdff', '#a079ff'], tooltip: { ...tooltip, trigger: 'axis' }, legend: { top: 4, right: 24, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: text }, grid: { left: 55, right: 40, top: 55, bottom: 40 }, xAxis: { type: 'category', data: years, boundaryGap: true, axisTick: { show: false }, axisLine: { lineStyle: { color: '#265375' } }, axisLabel: text }, yAxis: { type: 'value', min, max, axisLabel: { ...text, formatter: `{value}${unit}` }, splitLine: { lineStyle: { color: '#133451', type: 'dashed' } } }, series: lines.map((line, i) => ({ name: line.name, type: 'line', smooth: .22, symbol: 'circle', symbolSize: 8, data: line.values, lineStyle: { width: 3 }, areaStyle: { color: gradient(i ? '#7a50e91a' : '#008dff30', '#00235600') }, label: { show: true, position: i ? 'bottom' : 'top', distance: 10, color: i ? '#c0a3ff' : '#5ad5ff', fontSize: 15, formatter: p => `${Number(p.value).toFixed(precision)}${unit}` }, emphasis: { scale: 1.7 } })) }
}
