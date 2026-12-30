import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'

export function useStatistics() {
  const t=inject('cityTour')
  const progress=ref(1),emphasis=ref(0),hovered=ref(false),focused=ref(false)
  let frame=0,last=0,time=0
  const metric=id=>t.city.metrics.find(m=>m.id===id)
  const metrics=computed(()=>t.panel.metrics.map(metric))
  const ranking=computed(()=>rankDistricts(t.city.districts,t.panel.counts))
  const rankLabel=computed(()=>metric(t.panel.rank))
  const chart=computed(()=>t.panel.chart)
  const active=computed(()=>t.animated&&!hovered.value&&!focused.value)
  function tick(now){
    time+=last?now-last:0
    last=now
    progress.value=1-(1-Math.min(1,time/1550))**3
    emphasis.value=Math.floor(Math.max(0,time-1550)/2350)
    if(active.value)frame=requestAnimationFrame(tick)
  }
  function start(replay=false) {
    cancelAnimationFrame(frame);last=0
    if(replay){time=active.value?0:1550;progress.value=active.value?0:1;emphasis.value=0}
    // 从地图入口进入时指针可能正落在指标区。暂停强调前先交付最终值，
    // 避免长时间把增长过程中的 0 或中间值误读为统计结果。
    if(!active.value&&progress.value<1){progress.value=1;time=1550}
    if(!t.motion){progress.value=1;time=1550;emphasis.value=0}
    if(active.value)frame=requestAnimationFrame(tick)
  }
  watch(()=>t.themeId,()=>start(true),{immediate:true})
  watch([active,()=>t.motion],()=>start())
  onBeforeUnmount(()=>cancelAnimationFrame(frame))
  return {progress,emphasis,hovered,focused,metrics,chart,rankLabel,ranking}
}

export function rankDistricts(names,counts) {
  const rows=counts.map((value,i)=>({name:names[i],value})).sort((a,b)=>b.value-a.value)
  rows.forEach((row,i)=>{row.rank=i&&row.value===rows[i-1].value?rows[i-1].rank:i+1})
  return rows
}

export function amount(value,progress=1) {
  if(value==null)return '—'
  const digits=String(value).split('.')[1]?.length||0
  return (value*progress).toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits})
}

export function chartPoints(chart) {
  const max=Math.max(0,...chart.values),min=chart.type==='line'?Math.min(...chart.values):0
  const span=Math.max(1,max-min)
  const low=chart.type==='line'?Math.max(0,min-span*.16):0
  const high=max+span*.1
  const step=260/(chart.values.length-1||1)
  return {high,low,points:chart.values.map((value,i)=>({
    x:chart.type==='bar'?24+(i+.5)*274/chart.values.length:30+i*step,
    y:122-92*(value-low)/(high-low),value,label:chart.labels[i]
  }))}
}
