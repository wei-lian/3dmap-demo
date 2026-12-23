import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { landscape } from '../src/views/campus/models.js'
import { getCampus } from '../src/views/campus/campus-data.js'
import { signPlan,doorSignPlan } from '../src/views/campus/roam/signs.js'
import { createGround,gatePoint } from '../src/views/campus/roam/ground.js'
import { facing } from '../src/views/campus/roam/places.js'
import { contains } from '../src/views/campus/district-layout.js'
import { walkNetwork,walkRoute,followRoute,arrivalHeading,routeOrigin } from '../src/views/campus/roam/walk-route.js'

const c=getCampus('nanshan')
const ground=createGround(c,{...landscape(new Group(),c),signs:signPlan(c)})
const start=ground.stand(...gatePoint(-20,6.6))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const dist2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const stop=id=>c.entries[id]?.line.at(-1)??c.nodes[id]
const pos=id=>ground.stand(...stop(id))
test('南山全部校内路段可通过，正门可沿路步行到所有目的地，低帧率不穿墙',()=>{
  const net=walkNetwork(c,ground)
  assert.deepEqual(net.omitted,[])
  assert.equal(c.sites.length,45)
  for(const {id} of c.sites){
    const route=walkRoute(c,ground,start,id)
    const trip=followRoute(route,ground)
    let p=start,step=0
    while(trip.status==='walking'&&step++<12000){
      const budget=(step%4===0?.245:.113)*ground.scale
      const q=trip.advance(p,budget)
      assert.ok(dist(p,q)<=budget+1e-6,id)
      p=q
    }
    assert.equal(trip.status,'arrived',id)
    assert.ok(dist(p,pos(id))<1e-6,id)
    assert.equal(trip.info().remain,0)
    assert.equal(trip.advance(p,1),p)
  }
})
test('按手绘地图的经停顺序前进，暂停时脚下位置不变，中途改目的地不瞬移',()=>{
  const via=['hall','class','library']
  const route=walkRoute(c,ground,pos('gate'),via)
  const indexes=via.map((k,i)=>route.points.findIndex(p=>dist2(p,i===via.length-1?stop(k):c.nodes[k])<1e-6))
  assert.ok(indexes.every((v,i)=>v>0&&(!i||v>indexes[i-1])))
  const run=followRoute(route,ground)
  const here=run.advance(pos('gate'),13.42)
  const before=run.info()
  run.toggle()
  assert.equal(run.advance(here,2.1),here)
  assert.equal(run.info().progress,before.progress)
  run.toggle()
  assert.ok(dist(here,run.advance(here,1))>.95)
  const next=walkRoute(c,ground,here,'food')
  assert.deepEqual(next.points[0],[here.x,here.z])
  assert.equal(followRoute(walkRoute(c,ground,pos('food'),'food'),ground).status,'arrived')
  for(const bad of ['invalid','toString','__proto__',[],['hall','x']])assert.equal(walkRoute(c,ground,start,bad),null)
  const blocked=followRoute(next,{advance:p=>p})
  assert.equal(blocked.advance(here,1),here)
  assert.equal(blocked.status,'blocked')
})
test('所有地点之间都能重新规划，同一起终点不重复绕行',()=>{
  for(const a of c.sites)for(const b of c.sites){
    const r=walkRoute(c,ground,pos(a.id),b.id)
    assert.ok(r,a.id+' -> '+b.id)
    assert.deepEqual(r.points.at(-1),stop(b.id))
    assert.equal(r.length===0,a.id===b.id)
  }
})

test('门前步道连续，终点避开台阶、楼体和溪水，到达时面向门口',()=>{
  assert.equal(Object.keys(c.entries).length,35)
  const {clear}=walkNetwork(c,ground)
  for(const [id,{line,door}] of Object.entries(c.entries)){
    assert.deepEqual(line[0],c.nodes[id])
    assert.ok(dist2(line.at(-1),door)>4*ground.scale,id)
    assert.equal(arrivalHeading(c,id),facing(line.at(-1),door))
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i]
      assert.ok(clear(a,b),id)
      for(let j=0;j<=40;j++){
        const p=a.map((v,k)=>v+(b[k]-v)*j/40)
        assert.ok(!c.water.some(poly=>contains(poly,p)),id)
      }
    }
    const from=ground.stand(...line[0])
    const route=walkRoute(c,ground,from,id)
    assert.deepEqual(route.points.at(-1),stop(id))
    assert.ok(route.length>0,id)
  }
  for(const [a,b] of [['teaching3','class'],['apt15','apt16'],['apt18','apt17']]){
    assert.ok(walkRoute(c,ground,pos(a),b).length<16*ground.scale)
  }
})

test('手绘在途坐标可续走，保留合法位置，拒绝任意无效起点和建筑内部',()=>{
  let near=0
  for(const [a,b] of c.edges){
    const u=c.nodes[a],v=c.nodes[b]
    for(let k=0;k<=100;k++){
      const pt=u.map((x,i)=>x+(v[i]-x)*k/100)
      const p=routeOrigin(c,ground,pt)
      assert.ok(p,a+' → '+b)
      const actual=ground.stand(...pt)
      if(actual)assert.deepEqual(p,actual)
      else{
        near++
        assert.ok(dist2(pt,[p.x,p.z])<9*ground.scale)
        assert.ok(walkRoute(c,ground,p,'library'))
      }
    }
  }
  assert.ok(near>0)
  const hall=c.mainWings.library
  for(const bad of [false,[],[0],[1,2,3],['1','2'],[-10,-10],[Infinity,8],[NaN,3],[hall.x,hall.z]]){
    assert.equal(routeOrigin(c,ground,bad),null)
  }
})

test('漫游门牌朝向落点，图集容得下全部双面路牌和门牌',()=>{
  const plates=doorSignPlan(c)
  assert.equal(plates.length,Object.keys(c.entries).length)
  assert.ok(signPlan(c).length*2+Math.ceil(plates.length/8)<=32)
  for(const [i,{door,line}] of Object.values(c.entries).entries()){
    const {name,nx,nz,x,y,z}=plates[i]
    const [a,b]=line.at(-1)
    assert.ok(name.length&&name.length<=10)
    assert.ok(y>c.turf+2*ground.scale)
    assert.ok(Math.abs((a-x)*nz-(b-z)*nx)<1e-6)
    assert.ok((a-x)*nx+(b-z)*nz>0)
    assert.ok(dist2(door,[x,z])<ground.scale)
  }
})
