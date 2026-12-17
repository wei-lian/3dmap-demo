import { reading } from './campus-data.js'

// 每个 tick 代表 5 秒。历史窗口只改变抽样间隔，保证交叠的时间点读数一致。
export const windows = [
  { label: '1 分钟', count: 13, step: 1 },
  { label: '1 小时', count: 13, step: 60 },
  { label: '24 小时', count: 25, step: 720 },
]
export const sampleInterval = 5000

const stamp = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

// 离线设备仅展示断联之前的存档。演示开始前 5 分钟为最后一次正常采样。
export function samples(device, tick, epoch, window = windows[0]) {
  const archived = device.state === '离线'
  const sensor = archived ? { ...device, state: '在线' } : device
  return Array.from({ length: window.count }, (_, i) => {
    const time = (archived ? -60 : tick) - (window.count - 1 - i) * window.step
    const value = Number.parseFloat(reading(sensor, time))
    return { time: stamp.format(epoch + time * sampleInterval), value }
  })
}

// 面板和历史窗口复用刻度与单位，浮层限制在图内，避免右侧面板遮挡读数。
export function trendOption(device, rows, color, expanded = false) {
  const clock = time => time.slice(-8)
  const label = { color: '#98b8d1', fontSize: expanded ? 12 : 10 }
  const values = rows.map(row => row.value)
  const low = Math.floor(Math.min(...values)), high = Math.ceil(Math.max(...values))
  return {
    grid: { left: 31, right: 28, top: 12, bottom: 22 },
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'richText', padding: 8,
      backgroundColor: '#07192fed', borderColor: '#4688a6', textStyle: { color: '#edfcff', fontSize: 12 },
      axisPointer: { lineStyle: { color: '#80b5c9' } },
      formatter: ([p]) => rows[p.dataIndex].time + '\n' + device.metric + '  ' + p.value.toFixed(1) + ' ' + device.unit,
    },
    xAxis: {
      type: 'category', boundaryGap: false, data: rows.map(row => clock(row.time)),
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { ...label, interval: (rows.length - 1) / (expanded ? 4 : 2) - 1, hideOverlap: true },
    },
    yAxis: {
      type: 'value', min: low, max: high, interval: (high - low) / 2 || 1,
      axisLabel: label, splitLine: { lineStyle: { color: '#80b7df33', type: 'dashed' } },
    },
    series: [{
      type: 'line', data: values, smooth: .22, animation: false,
      symbol: 'circle', symbolSize: expanded ? 5 : 4, showAllSymbol: true,
      itemStyle: { color }, lineStyle: { color, width: 2, shadowBlur: 8, shadowColor: color + '60' },
      areaStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: color + '66' }, { offset: 1, color: color + '04' }] },
      },
    }],
  }
}
