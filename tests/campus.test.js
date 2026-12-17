import test from 'node:test'
import assert from 'node:assert/strict'
import {getCampus,campusNames,itineraries,summarize,validateCampus,reading} from '../src/views/campus/campus-data.js'
import {plan,locate,project} from '../src/views/campus/paths.js'

test('错误设备位置、重复 ID 和断开道路在建模前拒绝',()=>{
  for(const delta of [{x:300},{floor:-1},{state:'无效'},{building:'unknown'}]){
    const data=getCampus('nanshan')
    Object.assign(data.buildings[0].levels[0].devices[0],delta)
    assert.throws(()=>validateCampus(data),/设备/)
  }
  const data=getCampus('hexi')
  data.edges=data.edges.filter(pair=>!pair.includes('gate'))
  assert.throws(()=>validateCampus(data),/到达/)
  const other=getCampus('shangyu')
  other.sites.push(other.sites[0])
  assert.throws(()=>validateCampus(other),/地点/)
})
for(const key of Object.keys(campusNames)){
  const c=getCampus(key)
  test(c.name+' · 楼层、楼宇与园区的统计一致',()=>{
    const total=summarize(c.buildings.flatMap(b=>b.levels))
    assert.equal(total.devices.length,72)
    assert.equal(total.online+total.offline+total.alerts,total.devices.length)
    assert.equal(total.alerts,2)
    assert.equal(total.offline,1)
    for(const field of ['people','kwh','online','alerts','offline']){
      const values=c.buildings.map(b=>summarize(b.levels)[field])
      assert.equal(total[field],values.reduce((sum,n)=>sum+n,0))
    }
    for(const b of c.buildings){
      assert.ok(b.type&&b.floors>=3&&b.floors<=6)
      for(const device of b.devices){
        const text=reading(device,7)
        if(device.state==='离线')assert.equal(text,'暂无读数')
        else assert.equal(parseFloat(text)>device.limit,device.state==='预警')
      }
    }
  })
  test(c.name+' · 全路网避开重点建筑，所有起终点可达',()=>{
    for(const [[x,z],[u,v]] of c.streets){
      const n=Math.ceil(Math.hypot(u-x,v-z))
      for(let i=0;i<=n;i++){
        const a=x+(u-x)*i/n,b=z+(v-z)*i/n
        for(const block of c.buildings){
          assert.ok(Math.abs(a-block.x)>=block.w/2+10||Math.abs(b-block.center)>=block.d/2+10,block.name)
        }
      }
    }
    for(const start of c.sites)for(const end of c.sites){
      if(start===end)continue
      const route=plan(c,[start.id,end.id])
      assert.equal(route.visits[0].site,start.id)
      assert.equal(route.visits.at(-1).site,end.id)
      const arrived=locate(route,route.distance)
      assert.equal(arrived.site,end.id)
      assert.deepEqual(project(arrived.x,arrived.z),project(end.x,end.z))
      for(const [i,p] of route.points.slice(1).entries()){
        const q=route.points[i],mid=locate(route,(p.distance+q.distance)/2)
        assert.ok(c.edges.some(edge=>edge.includes(p.id)&&edge.includes(q.id)))
        assert.equal(mid.dx,p.x-q.x)
        assert.equal(mid.dz,p.z-q.z)
      }
    }
  })
  test(c.name+' · 多站导览、行进中连续改道和到站续走',()=>{
    for(const {stops} of Object.values(itineraries)){
      const route=plan(c,stops)
      const passed=route.visits.map(p=>p.site)
      for(const id of stops){
        const i=passed.indexOf(id)
        assert.ok(i>=0)
        passed.splice(0,i+1)
      }
      const pos=locate(route,route.distance*.23)
      const detour=plan(c,['food'],pos)
      const next=locate(detour,0)
      assert.deepEqual([next.x,next.z],[pos.x,pos.z])
      const again=plan(c,['lab'],locate(detour,2))
      assert.equal(locate(again,again.distance).site,'lab')
      const continued=plan(c,['lab','library'])
      assert.equal(locate(continued,0).site,'lab')
      assert.equal(locate(continued,continued.distance).site,'library')
    }
  })
}
