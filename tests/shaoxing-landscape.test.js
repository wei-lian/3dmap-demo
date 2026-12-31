import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { coverSampler } from '../src/views/shaoxing/landscape.js'
import { reserved } from '../src/views/shaoxing/local-sites.js'
import { woodland } from '../src/views/shaoxing/woodland.js'
import { campusBuildings } from '../src/views/shaoxing/district-buildings.js'
import { parseCampusCityKit, campusCityKitUrl } from '../src/views/city-life/campus-kit.js'

const asset=name=>readFileSync(new URL('../public/shaoxing/'+name,import.meta.url))
const arrayBuffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)

test('绍兴林冠位于实际林地并避开景区模型',()=>{
  const cover=coverSampler(arrayBuffer(asset('cover.bin'))),data=asset('woodland.bin')
  assert.ok(data.length>120000 && data.length%12===0)
  for(let i=0;i<data.length;i+=12*173){
    const x=data.readInt32LE(i),z=data.readInt32LE(i+4)
    assert.equal(cover(x,z),1)
    assert.equal(reserved(x/1000,z/1000,.036),false)
    assert.ok(data[i+8]>=9 && data[i+8]<=14)
  }
})

test('林冠按地块实例化并跟随地形，释放后移除实例',()=>{
  const data=new ArrayBuffer(24),v=new DataView(data)
  for(let i=0;i<2;i++){
    v.setInt32(i*12,i*5000,true);v.setInt32(i*12+4,0,true)
    v.setUint8(i*12+8,10);v.setUint8(i*12+9,170)
  }
  const forest=woodland(data,()=>.12)
  for(let i=0;i<10&&forest.update(0,0,20);i++);
  assert.equal(forest.root.children.length,2)
  assert.ok(forest.root.children.every(m=>m.isInstancedMesh&&m.count===1))
  forest.dispose()
  assert.equal(forest.root.children.length,0)
})

test('园区建筑只替换适配补景地块，保留方向、高度和占地',async()=>{
  const bytes=readFileSync(campusCityKitUrl)
  const kit=await parseCampusCityKit(arrayBuffer(bytes))
  try{
    const houses=Array.from({length:100},(_,i)=>[i%10*25-120,Math.floor(i/10)*25-120,12,9,8+i%5*3,.2,0])
    houses.push([0,0,20,12,8,0,2],[400,0,12,9,8,0,0])
    const {placements,remaining}=campusBuildings(houses,kit,[1000,2000],()=>3)
    assert.ok(placements.length>0 && placements.length<houses.length)
    assert.equal(placements.length+remaining.length,houses.length)
    assert.ok(remaining.includes(houses.at(-1))&&remaining.includes(houses.at(-2)))
    for(const p of placements){
      const row=houses.find(([x,z])=>x===p.x&&z===p.z),size=kit.get(p.name).bounds.getSize(new Vector3())
      assert.equal(p.angle,row[5]);assert.equal(p.y,3)
      assert.ok(size.x*p.sx<=row[2] && size.z*p.sz<=row[3])
      assert.ok(Math.abs(size.y*p.sy-row[4])<.0001)
    }
    assert.deepEqual(campusBuildings(houses,{get:()=>null},[1000,2000],()=>0).remaining,houses)
  }finally{kit.dispose()}
})
