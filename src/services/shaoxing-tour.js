// 展示页只从这一层读业务数据。设置接口后，失败时保留错误状态，禁止混入演示值。
const base = '/shaoxing/tour/'
const api = import.meta.env?.VITE_SHAOXING_CITY_API

async function get(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('无法读取 ' + url + '（' + response.status + '）')
  return response.json()
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}
const validId = value => typeof value === 'string' && /^[\w-]+$/.test(value)
const xyz = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
const unique = rows => Array.isArray(rows) && rows.every(row => validId(row?.id)) && new Set(rows.map(row => row.id)).size === rows.length

// 专题文案只存指标引用。解说词与字幕、卡片、离线录音共用本次读取的指标。
export function briefingNodes(city, script) {
  const sequence=script.briefing??[]
  check(Array.isArray(sequence), '专题顺序有误')
  if (!sequence.length) return []
  const start=script.playlist.find(n=>n.id==='sky')
  check(start?.frame==='city', '专题需要市域航拍镜头')
  const used=new Set(script.playlist.map(n=>n.id))
  let position=start.position
  return sequence.map((row,i)=>{
    const theme=city.themes.find(t=>t.id===row?.theme)
    const id='report-'+row?.theme
    check(theme&&!used.has(id)&&xyz(row.endPosition)&&row.endPosition[1]>0&&
      Number.isFinite(row.duration)&&row.duration>0&&typeof row.text==='string', '专题配置有误 · '+id)
    used.add(id)
    const facts=[]
    const sentence=row.text.replace(/\{([\w-]+)\}/g,(_,key)=>{
      const metric=city.metrics.find(m=>m.id===key)
      check(metric&&theme.metrics.includes(key),'专题指标引用有误 · '+key)
      facts.push(metric)
      const unit=({km:'公里','km²':'平方公里'})[metric.unit]??metric.unit
      return metric.value+unit
    })
    check(facts.length&&!/[{}]/.test(sentence),'专题文案有误 · '+id)
    const available=facts.filter(m=>m.value!=null)
    const prefix=i===0?'以下为'+city.meta.year+'年'+(city.meta.demo?'演示数据。':'数据。'):''
    const subtitle=available.length===facts.length?sentence:
      available.length?available.map(m=>m.title+'为'+m.value+m.unit).join('，')+'。':theme.title+'暂无统计数据。'
    const node={
      id,name:theme.title,cameraType:'data',frame:'city',position,endPosition:row.endPosition,
      target:start.target,endTarget:start.target,fov:start.fov,duration:row.duration,hold:0,speed:0,
      transition:'match',music:start.music,highlight:[],layers:[theme.layer],dataPanel:theme.id,
      spotlight:available.map(m=>m.id),narration:[{at:0,text:prefix+subtitle,subtitle:prefix+subtitle}]
    }
    position=row.endPosition
    return node
  })
}

export function validateTour(city, script) {
  const { meta, metrics, themes, districts, layers, stops, points, guide } = city
  check(meta?.year && typeof meta.demo === 'boolean' && meta.source && meta.notice, '缺少统计年份、数据状态或来源')
  check(unique(metrics) && metrics.every(m => m.title && typeof m.unit === 'string' && m.source &&
    (m.keywords == null || Array.isArray(m.keywords) && m.keywords.every(k=>typeof k==='string' && k.trim())) &&
    (m.value == null || Number.isFinite(m.value)) && (m.trend == null || Number.isFinite(m.trend))), '指标格式不正确')
  check(unique(themes) && themes.length && unique(layers) && Array.isArray(districts) && districts.length &&
    districts.every(name=>typeof name==='string'&&name.length>=2) && new Set(districts).size===districts.length, '缺少主题、行政区域或图层')
  check(Array.isArray(points) && Array.isArray(guide) && unique(stops) && stops.length, '缺少地点或讲解资料')
  check(points.every(p=>p?.name&&layers.some(l=>l.id===p.layer)&&Number.isFinite(p.lon)&&Number.isFinite(p.lat)&&
    Math.abs(p.lon)<=180&&Math.abs(p.lat)<=90),'专题点位坐标或图层有误')
  for (const theme of themes) {
    const { metrics: ids, chart, counts } = theme
    check(Array.isArray(ids) && ids.every(id => metrics.some(m => m.id === id)) && metrics.some(m => m.id === theme.rank), '指标引用有误 · ' + theme.title)
    check(['line', 'bar', 'donut'].includes(chart?.type) && chart.values?.every(Number.isFinite) &&
      chart.values.length === chart.labels?.length && counts?.every(n=>Number.isFinite(n)&&n>=0) && (!counts.length || counts.length === districts.length), '图表数据有误 · ' + theme.title)
    check(layers.some(l => l.id === theme.layer), '主题图层不存在 · ' + theme.title)
  }
  check(unique(script.playlist) && script.playlist.length && script.frames?.street?.links?.length, '缺少巡游路线或街道坐标')
  for (const node of script.playlist) {
    const { id, duration, hold, speed, fov, narration, cameraType } = node
    check(['city','street','luxun','bazi'].includes(node.frame) &&
      ['aerial','drive','walk','detail','data'].includes(cameraType) &&
      ['crossfade','zoom','dive','match'].includes(node.transition) &&
      [node.position, node.target, node.endPosition, node.endTarget].every(xyz), '镜头参数有误 · ' + id)
    check([duration, hold, speed, fov].every(Number.isFinite) && duration > 0 && hold >= 0 && speed >= 0 && fov > 8 && fov < 130, '时间或视角有误 · ' + id)
    check(Array.isArray(node.highlight) && themes.some(t => t.id === node.dataPanel), '高亮或面板有误 · ' + id)
    if ('interior' in node) check(typeof node.interior === 'boolean' &&
      (!node.interior || (node.frame === 'luxun' && cameraType === 'detail')), '室内镜头配置有误 · ' + id)
    if (node.layers) check(node.layers.every(id=>layers.some(l=>l.id===id)), '镜头图层不存在 · ' + id)
    check(Array.isArray(narration) && narration.every((cue, i) => Number.isFinite(cue.at) && cue.at >= 0 &&
      cue.at < duration + hold && (!i || cue.at > narration[i-1].at) && cue.text && cue.subtitle), '旁白时间有误 · ' + id)
    if (cameraType === 'drive') check(node.corner?.length === 2 && node.corner.every(Number.isFinite) && speed > 0 &&
      [node.position,node.endPosition].every(p=>Math.hypot(node.corner[0]-p[0],node.corner[1]-p[2])>.1) &&
      [node.turnSpeed,node.turnRadius,node.braking].every(v=>Number.isFinite(v)&&v>0), '行车参数有误 · ' + id)
  }
  check(guide.every(g=>g?.question && g.answer && Array.isArray(g.keywords)&&g.keywords.every(k=>typeof k==='string'&&k.trim()) &&
    (!g.theme||themes.some(t=>t.id===g.theme))&&(!g.scene||script.playlist.some(n=>n.id===g.scene))),'讲解问题、主题或镜头有误')
  check(stops.every(s => script.playlist.some(p => p.id === s.scene) && unique(s.features) &&
    s.features.every(f => xyz(f.target) && xyz(f.position) && (!('marker' in f) || xyz(f.marker)) && f.mesh)), '景区与镜头配置不一致')
  const briefing=briefingNodes(city,script)
  return { city, script, briefing }
}

export async function loadTour(signal) {
  const [city, script, clips] = await Promise.all([
    get(api || base + 'city.json', signal), get(base + 'script.json', signal),
    get(base + 'voice/index.json', signal).catch(() => ({}))
  ])
  signal.throwIfAborted()
  return { ...validateTour(city, script), clips }
}

// 指标卡展示全市数值。区县仅使用已配置的同口径分项，按比它大的条目数计算并列名次。
export function districtFact(city,theme,area) {
  const index=city.districts.indexOf(area)
  const metric=city.metrics.find(m=>m.id===theme?.rank)
  if(index<0 || !metric)return
  const value=theme.counts[index]
  const name=metric.title,unit=metric.unit
  if(!Number.isFinite(value))return {area,name,theme:theme.id,answer:area+name+'暂无分区数据。'}
  const rank=1+theme.counts.filter(n=>n>value).length
  const total=theme.counts.reduce((a,b)=>a+b,0)
  const share=metric.value>0 && Math.abs(total-metric.value)<.0001 ? (100*value/metric.value).toFixed(1)+'%' : ''
  const source=city.meta.demo?'演示数据':'数据'
  const answer=city.meta.year+'年'+source+'显示，'+area+name+'为'+value+unit+'，位列全市第'+rank+'。'
  return {area,name,value,unit,rank,share,answer,theme:theme.id,clip:'district-'+theme.id+'-'+index}
}

export function metricFact(city,metric) {
  const value=metric.value == null ? '暂无数据' : '为'+metric.value+metric.unit
  return {
    answer:city.meta.year+'年全市'+metric.title+value+'。'+metric.source+'。',
    theme:city.themes.find(t=>t.metrics.includes(metric.id))?.id,
    clip:'metric-'+metric.id
  }
}

// 问答服务边界。返回受配置约束的镜头 ID，回答只以纯文本显示。
export function answerQuestion(question, city, context, focused='') {
  const input = question.trim().replace(/\s/g, '')
  const area=city.districts.find(d=>input.includes(d)||input.includes(d.slice(0,-1)))||
    (/(这里|本地|本区|这个区|该区|当地)/.test(input)?focused:'')
  const fullCity=/全市|绍兴市|全绍兴/.test(input)
  if (/(开放|几点|开门|接待|客流|游客量|多少人次)/.test(input)) {
    const spot = city.stops.find(s => input.includes(s.title) || input.includes(s.title.slice(0, 2))) || (!area&&!fullCity&&context)
    if (spot) return {
      answer: (city.meta.demo ? '演示值，不能作为出行依据。' : '') + spot.title + '开放时间为' + spot.hours +
        '，' + city.meta.year + '年接待量为' + spot.visitors + '万人次。', scene: spot.scene
    }
  }
  const metric = city.metrics.find(m=>input.includes(m.title))||
    city.metrics.find(m=>m.keywords?.some(k=>input.toLowerCase().includes(k.toLowerCase())))||
    city.metrics.find(m=>m.id==='population'&&/人口/.test(input))
  if(metric && area) {
    const topic=city.themes.find(t=>t.rank===metric.id)
    return topic?districtFact(city,topic,area):{answer:area+metric.title+'暂无分区数据。目前只展示全市口径。'}
  }
  if(metric)return metricFact(city,metric)
  const specific = city.stops.flatMap(s => s.features.map(f => ({ ...f, site: s.id })))
    .find(f => input.includes(f.title) && f.title !== '三味书屋')
  if (specific) return { answer: specific.description, feature: specific, clip: specific.site + '-' + specific.id }
  const index = city.guide.findIndex(g => g.keywords.some(k => input.includes(k)))
  if (index >= 0) return { ...city.guide[index], clip: 'guide-' + index }
  return { answer: '我可以介绍鲁迅故里、三味书屋和八字桥，也可以查询常住人口、GDP 等展示指标。请试试下方的问题。' }
}
