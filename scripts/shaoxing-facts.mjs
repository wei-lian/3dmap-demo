// 生成讲解音频时与前端共用同一个数据口径和分句键。使用 UTF-8，不依赖系统代码页。
import { readFileSync } from 'node:fs'
import { briefingNodes, districtFact, metricFact } from '../src/services/shaoxing-tour.js'

const city=JSON.parse(readFileSync(new URL('../public/shaoxing/tour/city.json',import.meta.url),'utf8'))
const script=JSON.parse(readFileSync(new URL('../public/shaoxing/tour/script.json',import.meta.url),'utf8'))
const replies=city.metrics.map(m=>metricFact(city,m))
for(const topic of city.themes)for(const area of city.districts){
  const fact=districtFact(city,topic,area)
  if(fact?.clip)replies.push(fact)
}
for (const n of briefingNodes(city,script))
  replies.push({clip:n.id+'-0',answer:n.narration[0].text,limit:n.duration})
const buffer=Buffer.from(JSON.stringify(replies.map(({clip,answer,limit})=>({clip,answer,limit}))))
process.stdout.write(buffer.toString('base64'))
