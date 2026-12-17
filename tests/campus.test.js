import test from 'node:test'
import assert from 'node:assert/strict'
import {sites,buildings,streets,validateCampus,tour} from '../src/views/campus/campus-data.js'
import {locate,plan} from '../src/views/campus/paths.js'

test('数据校验阻止重复地点、越界楼层和设备位置',()=>{
  assert.throws(()=>validateCampus([...sites,sites[0]]),/地点/)
  for(const record of [{x:999},{floor:0},{floor:NaN},{state:'未知'}]){
    const blocks=structuredClone(buildings)
    Object.assign(blocks[0].devices[0],record)
    assert.throws(()=>validateCampus(sites,blocks),/设备/)
  }
})

test('三种路线的所有起终点组合均沿路行走，到达终点即结束',()=>{
  for(const kind of ['normal','visit','scenic']) for(const a of sites) for(const b of sites){
    if(a===b){
      assert.throws(()=>plan(a.id,b.id,kind),/不同/)
      continue
    }
    const route=plan(a.id,b.id,kind)
    assert.equal(route.visits[0].site,a.id)
    assert.equal(route.visits.at(-1).site,b.id)
    assert.equal(route.visits.filter(p=>p.site===b.id).length,1)
    route.points.slice(1).forEach((p,i)=>{
      const q=route.points[i]
      const walker=locate(route,(q.distance+p.distance)/2)
      assert.equal(walker.dx,Math.sign(p.x-q.x))
      assert.equal(walker.dz,Math.sign(p.z-q.z))
      assert.ok(p.distance>q.distance)
      assert.ok(streets.some(([[x,z],[u,v]])=>[p,q,walker].every(n=>n.x>=x&&n.x<=u&&n.z>=z&&n.z<=v)))
    })
    const atEnd=locate(route,route.distance)
    assert.equal(atEnd.x,b.x);assert.equal(atEnd.z,b.z)
    assert.ok(plan(a.id,b.id,'normal').distance<=route.distance)
  }
})

test('预设线路有独立的经停点，全程导览闭环回到南门',()=>{
  const order=k=>plan('gate','library',k).visits.map(p=>p.site)
  assert.deepEqual(order('normal'),['gate','library'])
  assert.ok(order('scenic').includes('lake'))
  assert.ok(order('visit').includes('history'))
  assert.deepEqual(order('tour'),tour)
  assert.equal(tour.at(-1),'gate')
})
