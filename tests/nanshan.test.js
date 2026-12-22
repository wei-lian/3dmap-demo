import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Ray, Vector3 } from 'three'
import { getCampus, campusNames } from '../src/views/campus/campus-data.js'
import { plan, project, locate } from '../src/views/campus/paths.js'
import { guideDistrict } from '../src/views/campus/guide-district.js'
import { anchor, viewpoints } from '../src/views/campus/nanshan/views.js'
import { footprint, point, offset, unit } from '../src/views/campus/nanshan/buildings.js'
import { numberedBlocks, searchNanshan } from '../src/views/campus/nanshan/directory.js'
import { callouts, siteAnchor, roofNumbers, scaleBar } from '../src/views/campus/nanshan/paper-labels.js'
import { sitePicker, roofLabels } from '../src/views/campus/nanshan/picking.js'
import { inkBuilding, postcard } from '../src/views/campus/nanshan/paper-architecture.js'
import { trails, garden, trailSurface } from '../src/views/campus/nanshan/garden.js'
import { neighborhood, streetWidth } from '../src/views/campus/nanshan/neighborhood.js'
import { drawNeighborhood } from '../src/views/campus/nanshan/paper-neighborhood.js'
import { streetside, townPlan } from '../src/views/campus/district-layout.js'
import { spatialIndex } from '../src/views/campus/spatial.js'

const c=getCampus('nanshan')
const guide=guideDistrict(c)
const index=spatialIndex(guide)
const search=q=>searchNanshan([...guide.sites,...index.facilities],q).map(p=>p.id)

function contains(poly,[x,y]){
  let inside=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [u,v]=poly[i],[a,b]=poly[j]
    if((b>y)!==(v>y)&&x<(a-u)*(y-v)/(b-v)+u)inside=!inside
  }
  return inside
}

function distance([x,y],[[a,b],[u,v]]) {
  const dx=u-a,dy=v-b
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
  return Math.hypot(x-a-t*dx,y-b-t*dy)
}

function separation([a,b],[u,v]) {
  const side=([x,y],[r,s],[t,l])=>(r-x)*(l-y)-(s-y)*(t-x)
  if(side(a,b,u)*side(a,b,v)<0&&side(u,v,a)*side(u,v,b)<0)return 0
  return Math.min(distance(a,[u,v]),distance(b,[u,v]),distance(u,[a,b]),distance(v,[a,b]))
}

test('南山楼号连续，服务点落在相应楼栋，教学楼与公寓不会因数字相同而混淆',()=>{
  const blocks=numberedBlocks(c)
  for (const [housing,count] of [[true,19],[false,16]]){
    const rows=blocks.filter(b=>b.housing===housing)
    assert.deepEqual(rows.map(b=>b.number).sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i+1))
    for(const block of rows){
      assert.equal(block.main.id,block.id)
      assert.deepEqual(search(block.number+(housing?'幢':'号楼')),[block.id])
      assert.deepEqual(search(block.number+(housing?'幢宿舍':'号教学楼')),[block.id])
    }
  }
  assert.deepEqual(search('图书馆'),['library'])
  assert.deepEqual(search('13幢'),['apt13'])
  assert.deepEqual(search('６b'),['lab'])
  assert.deepEqual(search('南山餐厅'),['food'])
  assert.deepEqual(search('校车站'),['nanshan:shuttle'])
  assert.equal(search('宿舍').length,19)
  assert.equal(index.getObjectInfo('nanshan:parcel').site.id,'apt12')
  assert.equal(index.getObjectInfo('nanshan:shop').site.id,'apt7')
  for(const row of index.facilities)assert.ok(guide.tours[row.profile.tour].stops.includes(row.site.id))
})

test('南山校界、路宽、建筑、湖岸与山径的空间关系',()=>{
  assert.equal(c.streets.length,c.roadInfo.length)
  const wet=p=>c.water.some(poly=>contains(poly,p))
  for(const block of c.wings.filter(v=>!v.base)){
    const loop=footprint(block)
    for(const [j,v] of loop.entries()){
      assert.ok(contains(c.boundary,v)&&!wet(v),block.id+' 边界或水域')
      const wall=[v,loop[(j+1)%loop.length]]
      c.streets.forEach((road,i)=>{
        assert.ok(!contains(loop,road[0]) && separation(wall,road)>c.roadInfo[i].width/2,
          block.id+' 道路侵入 '+c.edges[i].join('—'))
      })
    }
  }
  assert.equal(c.bridges.length,7)
  assert.ok(trails.flat().every(p=>contains(c.boundary,p)&&!wet(p)))
  assert.ok(garden.trees.every(p=>!wet(point(...p))))
  const surfaces=trailSurface(()=>1.43)
  assert.equal(surfaces.length,trails.length)
  for(const [i,rows] of surfaces.entries())for(const [j,[left,mid,right]] of rows.entries()){
    assert.ok(Math.abs(Math.hypot(left[0]-right[0],left[2]-right[2])-2.58*unit)<1e-5)
    assert.deepEqual([mid[0],mid[2]],trails[i][j])
  }
})

test('真实建筑分区、正门七跨、屋顶球场与入口保持对应',()=>{
  const wings=(id,kind)=>c.wings.filter(b=>b.id===id && b.kind===kind)
  assert.equal(wings('hall','arc').length,20)
  assert.equal(wings('hall','portal').length,7)
  assert.ok(wings('hall','portal').every(v=>v.base>10))
  assert.equal(wings('hall','stair').length,2)
  assert.equal(wings('lab','tower')[0].floors,12)
  assert.equal(wings('east','fins').length,2)
  assert.equal(wings('apt14','highrise').length,2)
  assert.ok(wings('food','dining').length>=3)
  for(const [sport,n] of [['basketball',4],['football',2],['tennis',2]]){
    assert.equal(c.pitches.filter(v=>v.game===sport).length,n)
  }
  assert.ok(c.pitches.every(p=>(p.w>p.d)===(p.game==='basketball')))
  assert.equal(new Set(c.pitches.map(p=>p.level)).size,3)
  const [x,z,w,d]=c.courts
  assert.ok(c.pitches.every(p=>Math.abs(p.x-x)+p.w/2<=w/2&&Math.abs(p.z-z)+p.d/2<=d/2))
  assert.ok(c.track[0]<x && z<c.mainWings.dorm.z)
  assert.ok(c.places.gate.x>c.places.hall.x && c.places.gate.z<c.places.hall.z)
  assert.deepEqual(plan(c,['gate','west']).visits.slice(0,2).map(p=>p.id),['gate','hall'])
  for(const p of c.sites.filter(p=>p.id!=='gate')){
    const route=plan(c,['gate',p.id])
    assert.equal(locate(route,route.distance).site,p.id)
    assert.equal(route.meters,Math.round(route.distance/unit))
  }
})

test('放大后的手绘楼号与三维射线均落在本楼，不会透过前方建筑选中后楼',()=>{
  const pick=sitePicker(c)
  const roofs=roofNumbers(c)
  for(const site of c.sites.filter(p=>p.wing)){
    const v=site.wing
    const expected=project(v.x,v.z,v.h+.8)
    assert.deepEqual(roofs.find(p=>p.id===site.id).anchor,expected)
    assert.deepEqual(anchor(c,site.id),[v.x,v.h+1,v.z])
    for(const wing of c.wings.filter(w=>w.id===site.id)){
      const [x,z]=offset(wing.x,wing.z,wing.angle,0,wing.d*.14)
      const ray=new Ray(new Vector3(x,165,z),new Vector3(0,-1,0))
      assert.equal(pick(ray)?.id,site.id)
      assert.equal(pick(ray,1),undefined)
      assert.ok(inkBuilding(wing).paths.length>2)
    }
  }
  for(const [name,p] of [['field',c.track],['sports',c.courts]]){
    assert.equal(pick(new Ray(new Vector3(p[0],100,p[1]),new Vector3(0,-1,0))).id,name)
  }
  for(const b of c.buildings){
    const card=postcard(b)
    assert.ok(card.parts.length===b.wings.length && !card.viewBox.includes('NaN'))
  }
})

test('南山三维近景楼号绑定正确屋面，给监测标签让位并在远景或仰视时隐去',()=>{
  const labels=roofLabels(c)
  const bounds={width:1360,height:752,left:332,right:0,compact:false}
  const camera=new PerspectiveCamera(39,bounds.width/bounds.height,.5,10100)
  for(const [name,id] of [['western','teaching12'],['dormitories','apt13'],['wenlan','apt19']]){
    const {at:[u,h,v],direction,width}=viewpoints[name]
    const [x,z]=point(u,v)
    const target=new Vector3(x,h*unit,z)
    const r=camera.projectionMatrix.elements[5]*width*unit*bounds.height/(2*(bounds.width-bounds.left))
    camera.setViewOffset(bounds.width,bounds.height,-bounds.left/2,0,bounds.width,bounds.height)
    function look(from){
      camera.position.copy(target).add(from)
      camera.lookAt(target)
      camera.updateMatrixWorld()
    }
    look(new Vector3(...direction).setLength(r))
    const visible=labels(camera,bounds,[])
    const pin=visible.get(id)
    assert.ok(pin,id)
    assert.ok([...visible.keys()].every(key=>!c.mainWings[key]))
    const floor=c.places[id].wing
    const projected=new Vector3(floor.x,1.43+floor.h+.45,floor.z).project(camera)
    assert.equal(pin.x,Math.round(bounds.width*(1+projected.x)/2))
    assert.ok(!labels(camera,bounds,[{...pin,half:60}]).has(id))
    look(new Vector3(...direction).setLength(2300))
    assert.equal(labels(camera,bounds,[]).size,0)
    look(new Vector3(40,-h*unit,180))
    assert.equal(labels(camera,bounds,[]).size,0)
  }
})

test('总览的主要标签避开工具栏且互不遮挡，比例尺按轴测方向计算',()=>{
  const labels=c.sites.map(p=>({...p,anchor:siteAnchor(c,p)}))
  const facilities=index.facilities.map(f=>({...f,anchor:siteAnchor(c,f.site)}))
  for(const [w,h,left] of [[1360,752,332],[1920,1012,440],[1024,700,332],[390,786,0]]){
    const scale=Math.min((w-left)/1160,h/834)*(w<760?1.23:1.16)
    const view={w,h,left,x:(w+left)/2-(w<760?588:620)*scale,y:h/2-430*scale,scale}
    const pins=callouts(labels,facilities,roofNumbers(c),view,null)
    const occupied=[]
    assert.ok(pins.spots.some(p=>p.id==='gate'))
    for(const p of [...pins.spots,...pins.services]){
      const size=p.scale*scale
      const x=view.x+p.anchor.x*scale+(p.dx??0)*size,z=view.y+p.anchor.z*scale+(p.dz??0)*size
      const rx=(p.key?54:10+p.title.length*8)*size,rz=(p.key?15:14)*size
      assert.ok(x-rx>=left&&x+rx<=w&&z-rz>=0&&z+rz<=h,p.name)
      assert.ok(occupied.every(other=>Math.abs(x-other.x)>other.rx+rx||Math.abs(z-other.z)>other.rz+rz),p.name)
      occupied.push({x,z,rx,rz})
    }
    const bar=scaleBar(scale)
    const m=bar.width/scale/unit
    assert.ok(Math.abs(Math.hypot(m*.73,m*.198)/(.97*.73+.31*.198)-bar.metres)<1e-5)
  }
})

test('南山外圈的房屋与停车范围位于校外，手绘与三维使用相同街坊',()=>{
  const front=neighborhood()
  const paper=drawNeighborhood()
  assert.deepEqual(front,neighborhood())
  assert.equal(front.rows.length,paper.rows.length)
  assert.equal(front.cars.length,paper.cars.length)
  assert.equal(front.lots.length,5)
  assert.ok(front.cars.length>0)
  assert.ok(front.trees.every(([x,z])=>!contains(c.boundary,[x,z])))
  const roads=streetside.flatMap(line=>line.slice(1).map((b,i)=>[[line[i],b],streetWidth(line,i+1)]))
  for(const {a,b,main} of townPlan(c).roads){
    if(Math.min(...[a,b].map(([x,z])=>Math.hypot(x-570,z-420)))<1100)roads.push([[a,b],main?31:18])
  }
  const plots=[...front.rows,...front.surfaces.filter(s=>s.kind==='pavement')]
  for(const [i,{site}] of plots.entries()){
    for(const [j,p] of site.entries()){
      assert.ok(!contains(c.boundary,p))
      const wall=[p,site[(j+1)%site.length]]
      assert.ok(roads.every(([segment,w])=>separation(wall,segment)>w/2),'外圈道路侵入地块 '+i)
      for(const other of plots.slice(0,i)){
        assert.ok(!contains(other.site,p))
        assert.ok(other.site.every((q,k)=>separation(wall,[q,other.site[(k+1)%4]])>0))
      }
    }
  }
  for(const car of front.cars){
    assert.ok(plots.some(s=>s.kind==='pavement'&&car.site.every(p=>contains(s.site,p))))
  }
})

test('南山只保留八个模拟监测对象，其他校区未引入南山站点或楼体',()=>{
  assert.equal(c.buildings.length,8)
  assert.equal(c.buildings.flatMap(b=>b.levels).length,36)
  assert.equal(c.buildings.flatMap(b=>b.devices).length,72)
  assert.ok(c.buildings.every(b=>b.section&&b.wings.length))
  for(const key of Object.keys(campusNames).filter(k=>k!=='nanshan')){
    const campus=getCampus(key)
    assert.equal(campus.wings,undefined)
    assert.equal(campus.sites.length,12)
    assert.equal(campus.places.apt13,undefined)
    assert.equal(spatialIndex(campus).getObjectInfo(key+':parcel').site.id,'dorm')
  }
})
