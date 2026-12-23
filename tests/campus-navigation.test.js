import test from 'node:test'
import assert from 'node:assert/strict'
import { campusNames, getCampus } from '../src/views/campus/campus-data.js'
import { project } from '../src/views/campus/paths.js'
import { searchNanshan } from '../src/views/campus/nanshan/directory.js'
import { arrangeStreets, paperStreets } from '../src/views/campus/navigation/labels.js'
import {
  bearing, headingName, paperDirections, streetIndex, matchStreets, segmentCourse, nearStreet
} from '../src/views/campus/navigation/streets.js'
import { slotDistance } from '../src/views/campus/gallery/deck.js'
import { stopsFor } from '../src/views/campus/roam/places.js'

const campus=getCampus('nanshan'),roads=streetIndex(campus)
const byType=type=>roads.filter(r=>r.type===type).map(r=>r.title)
const labels=frame=>frame.labels.map(l=>l.title)

test('街道来自校区路段，规划街名显式标注，其他校区不复用南山地名',()=>{
  assert.deepEqual(byType('campus'),['寅初路','元培南路','景岳路'])
  assert.deepEqual(byType('city'),['城南大道','常禧路','南山路','文渊路'])
  assert.deepEqual(byType('planned'),['规划坡塘路','规划镜湖路'])
  const inside=roads.flatMap(r=>r.segments.filter(s=>s.index!==-1))
  assert.deepEqual(inside.map(s=>s.index).sort((a,b)=>a-b),campus.streets.map((_,i)=>i))
  for(const {index,a,b,width} of inside){
    assert.deepEqual([a,b],campus.streets[index])
    assert.equal(width,campus.roadInfo[index].width)
  }
  for(const key of Object.keys(campusNames)){
    if(key!=='nanshan')assert.deepEqual(streetIndex(getCampus(key)),[])
  }
  assert.deepEqual(matchStreets(roads,'文湖路').map(r=>r.title),['文渊路'])
  assert.equal(searchNanshan(campus.sites,'文湖路入口')[0].id,'northGate')
  assert.equal(matchStreets(roads,' 规划镜湖 ')[0].name,'镜湖路')
  assert.deepEqual(matchStreets(roads,'不存在的街道'),[])
  assert.equal(nearStreet(roads,...campus.nodes.lake).name,'元培南路')
})

test('平面坐标计算八个方位，手绘图的东南西北各按斜投影换算',()=>{
  const axes=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]]
  const names=['北','东北','东','东南','南','西南','西','西北']
  for(const [i,pair] of axes.entries()){
    assert.equal(bearing(...pair),45*i)
    assert.equal(headingName(45*i-360),names[i])
    assert.equal(headingName(45*i+360),names[i])
  }
  const o=project(0,0)
  for(let i=0;i<4;i++){
    const p=project(...axes[2*i])
    assert.equal(paperDirections[i],bearing(p.x-o.x,p.z-o.z))
  }
  assert.ok(Math.abs(paperDirections[0]-23)<.05)
  assert.deepEqual(segmentCourse(campus,0),{type:'校内主路',axis:'西 ↔ 东'})
  assert.equal(segmentCourse(campus,21).axis,'北 ↔ 南')
  assert.equal(segmentCourse(campus,54).type,'导览名称')
})

test('跨越视口的长路可见，已选道路高亮，隐藏相应图层后不残留线段',()=>{
  const road={name:'测试路',title:'测试路',type:'city',segments:[
    {a:[-1200,300],b:[1300,300]},{a:[300,100],b:[300,700]}
  ]}
  const fit=opt=>arrangeStreets([road],a=>a,{w:820,h:560},[],'测试路',opt)
  const open=fit({})
  assert.equal(open.labels.length,1)
  assert.equal(open.labels[0].selected,true)
  assert.equal(open.segments.length,2)
  assert.deepEqual(fit({district:false}),{labels:[],segments:[]})
})

test('纸图与快速到达总图均显示校内主路和周边街道，路名避让编号',()=>{
  const view={x:206,y:-66,scale:1.15,w:1500,h:980}
  const paper=paperStreets(roads,view,[],'城南大道')
  const screen=([x,z])=>[11+x*.312,31+z*.312]
  const areas=stopsFor(campus).map(([, ,pt])=>{
    const [x,z]=screen(pt)
    return {x,z,rx:8,rz:8}
  })
  const overview=arrangeStreets(roads,screen,{w:364,h:318},areas,'',{overview:true,local:false})
  for(const frame of [paper,overview]){
    const names=labels(frame)
    assert.equal(names.length,new Set(names).size)
    for(const n of [...byType('campus'),...byType('city'),...byType('planned')])assert.ok(names.includes(n),n)
  }
  for(const item of overview.labels)for(const p of areas){
    assert.ok(Math.abs(p.x-item.x)>p.rx||Math.abs(p.z-item.y)>p.rz)
  }
})

test('窄屏楼名挤占校门时为短路提供可追溯的引线',()=>{
  const at=[278,196],short={type:'city',name:'文渊路',title:'文渊路',segments:[{a:at,b:[282,193]}]}
  const pins=[[194,167],[250,167],[332,188],[278,208],[318,248]]
    .map(([x,z])=>({x,z,rx:24,rz:12}))
  const {labels:[label]}=arrangeStreets([short],a=>a,{w:390,h:786},pins)
  assert.ok(label)
  assert.ok(Math.abs(label.x-label.dx-at[0])<5)
  assert.ok(Math.abs(label.y-label.dy-at[1])<5)
})

test('六校区沙盘在首尾循环时可见的左右相邻项保持连续',()=>{
  for(let i=0;i<6;i++){
    assert.equal(slotDistance(i,i,6),0)
    assert.equal(slotDistance((i+1)%6,i,6),1)
    assert.equal(slotDistance((i+5)%6,i,6),-1)
  }
  assert.equal(slotDistance(0,5.5,6),.5)
  assert.equal(slotDistance(5,-.5,6),-.5)
})
