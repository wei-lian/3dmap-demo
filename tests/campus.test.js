import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import {getCampus,campusNames,itineraries,summarize,validateCampus,reading,roadWidth} from '../src/views/campus/campus-data.js'
import {plan,locate,project,continueRoute,nextDestination} from '../src/views/campus/paths.js'
import {planTraffic,traffic} from '../src/views/campus/scene.js'

test('园区场景没有汽车，只在分散的主路安排少量人物与管线状态点',()=>{
  for(const key of Object.keys(campusNames)){
    const streets=getCampus(key).streets
    const activity=planTraffic(streets)
    assert.ok(activity.length<=3)
    assert.equal(activity.filter(p=>p.pedestrian).length,activity.length)
    assert.equal(activity.filter(p=>p.pulse).length,activity.length)
    for(let i=0;i<activity.length;i++)for(let j=0;j<i;j++){
      const [a,b]=activity[i].edge,[c,d]=activity[j].edge
      assert.ok(Math.hypot((a[0]+b[0]-c[0]-d[0])/2,(a[1]+b[1]-c[1]-d[1])/2)>225)
    }
  }
})
test('三名行人以不同步速沿路行走，双向转弯连续且始终在路面内',()=>{
  const roads=new Group(),pipes=new Group()
  const streets=[0,300,600].map(z=>[[0,z],[120,z+90]])
  const move=traffic(roads,pipes,streets)
  const people=roads.children.filter(root=>root.name==='校园行人')
  assert.equal(people.length,3)
  move(0)
  const previous=people.map(root=>({point:root.position.clone(),heading:root.rotation.y}))
  const speeds=new Set()
  for(let step=1;step<=600;step++){
    move(step*.1)
    people.forEach(({position,rotation},i)=>{
      const {point,heading}=previous[i]
      const dz=position.z-streets[i][0][1]
      const along=position.x*.8+dz*.6,lane=dz*.8-position.x*.6
      assert.ok(along>0&&along<150&&Math.abs(lane)<roadWidth/2)
      assert.ok(Math.abs(rotation.y-heading)<.16)
      const speed=position.distanceTo(point)*10
      assert.ok(speed>6&&speed<7.5)
      if(step===1)speeds.add(speed.toFixed(1))
      // 实际位移和人物前向一致，避免返程出现倒走。
      const forward=(position.x-point.x)*Math.cos(rotation.y)-(position.z-point.z)*Math.sin(rotation.y)
      assert.ok(forward>speed*.099)
      point.copy(position)
      previous[i].heading=rotation.y
    })
  }
  assert.equal(speeds.size,3)
})
test('异常由固定设备配置产生，并按范围显示预警与离线数量',()=>{
  for(const key of Object.keys(campusNames)){
    const total=summarize(getCampus(key).buildings.flatMap(b=>b.levels))
    assert.equal(total.alerts,2)
    assert.equal(total.offline,1)
    assert.equal(total.online,69)
    assert.deepEqual(total.devices.filter(d=>d.state==='预警').map(d=>d.name),['新风机组','新风机组'])
    assert.equal(total.devices.find(d=>d.state==='离线').name,'环境监测仪')
  }
})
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
  test(c.name+' · 途经点编辑保留当前位置并按顺序经过',()=>{
    const route=plan(c,['gate','hall','class','library'])
    const added=plan(c,['gate','hall','lake','class','library'])
    const visits=added.visits.map(p=>p.site)
    assert.ok(visits.indexOf('hall')<visits.indexOf('lake'))
    assert.ok(visits.indexOf('lake')<visits.indexOf('class'))
    assert.ok(visits.indexOf('class')<visits.indexOf('library'))

    const halfway=locate(route,route.distance*.58)
    const continued=continueRoute(['gate','hall','class','library'],halfway,route.visits.filter(p=>p.distance<=route.distance*.58).map(p=>p.site))
    const detour=plan(c,[...continued.stops.slice(0,-1),'food',continued.stops.at(-1)],continued.origin)
    assert.deepEqual([locate(detour,0).x,locate(detour,0).z],[halfway.x,halfway.z])
    const detourVisits=detour.visits.map(p=>p.site)
    assert.ok(detourVisits.indexOf('food')<detourVisits.indexOf('library'))
    assert.equal(locate(detour,detour.distance).site,'library')
  })
  test(c.name+' · 到达终点切换路线从当前位置出发且不回到旧起点',()=>{
    const old=plan(c,['gate','hall','class','library'])
    const arrived=locate(old,old.distance)
    const destination=nextDestination(c.sites,itineraries.scenic.stops,arrived.site,'gate')
    assert.equal(arrived.site,'library')
    assert.notEqual(destination,'gate')
    const next=plan(c,[arrived.site,destination])
    assert.equal(locate(next,0).site,'library')
    assert.equal(locate(next,next.distance).site,destination)
  })
}
