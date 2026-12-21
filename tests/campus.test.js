import test from 'node:test'
import assert from 'node:assert/strict'
import {getCampus,campusNames,itineraries,summarize,validateCampus,reading,roadWidth} from '../src/views/campus/campus-data.js'
import {plan,locate,project,continueRoute,nextDestination} from '../src/views/campus/paths.js'
import {planTraffic,walkOnSidewalk} from '../src/views/campus/scene.js'
import {streetscape} from '../src/views/campus/site-plan.js'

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
test('六校区行人沿实际铺装转身，避开家具和机动车道',()=>{
  for(const key of Object.keys(campusNames)){
    const campus=getCampus(key), {props,strips,walkways}=streetscape(campus)
    const paths=planTraffic(campus.streets,{walkways})
    assert.equal(paths.filter(p=>p.pedestrian).length,3,key)
    for(const {index,walkway:way} of paths){
      const paving=strips.filter(s=>s.h===.96&&Math.abs(s.y+s.h/2-way.y)<1e-6)
      const cycle=2*(way.end-way.start-1.6)+2*Math.PI*.8
      let previous=walkOnSidewalk(way,0)
      for(let distance=.1;distance<=cycle+1;distance+=.1){
        const p=walkOnSidewalk(way,distance)
        const dx=p.x-previous.x,dz=p.z-previous.z
        assert.ok(Math.hypot(dx,dz)>.0998,key)
        assert.ok(dx*Math.cos(p.heading)-dz*Math.sin(p.heading)>.099,key)
        assert.ok(Math.abs(p.heading-previous.heading)<.126,key)
        if(Math.round(distance*10)%10===0){
          assert.ok(paving.some(s=>{
            const x=p.x-s.x,z=p.z-s.z,c=Math.cos(s.angle),t=Math.sin(s.angle)
            return Math.abs(x*c-z*t)<=s.w/2+.086&&Math.abs(x*t+z*c)<=s.d/2
          }),key+' 缺少铺装')
          for(const prop of props)assert.ok(Math.hypot(p.x-prop.x,p.z-prop.z)>prop.radius+.5,key+' 家具碰撞')
          for(const [other,[[x,z],[u,v]]] of campus.streets.entries()){
            if(other===index)continue
            const a=u-x,b=v-z,t=Math.max(0,Math.min(1,((p.x-x)*a+(p.z-z)*b)/(a*a+b*b)))
            assert.ok(Math.hypot(p.x-x-t*a,p.z-z-t*b)>roadWidth/2+1.5,key+' 进入车道')
          }
        }
        previous=p
      }
    }
  }
})
test('所有候选人行道都与斜交道路保持安全距离',()=>{
  for(const key of Object.keys(campusNames)){
    const campus=getCampus(key), {walkways}=streetscape(campus)
    for(const way of walkways)for(let s=way.start;s<=way.end;s+=1)for(const lane of [-.8,.8]){
      const [px,pz]=way.point(s,way.offset+lane)
      for(const [index,[[x,z],[u,v]]] of campus.streets.entries()){
        if(index===way.index)continue
        const dx=u-x,dz=v-z,t=Math.max(0,Math.min(1,((px-x)*dx+(pz-z)*dz)/(dx*dx+dz*dz)))
        assert.ok(Math.hypot(px-x-t*dx,pz-z-t*dz)>roadWidth/2+1.45,key+' 斜交道路')
      }
    }
  }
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
