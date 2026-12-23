import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { adults, people, outfitsFor, normalizeLook, wardrobe, exportChoices } from '../src/views/campus/people/roster.js'
import { dressKit, unpack, wears } from '../src/views/campus/people/costume.js'

const file=name=>new URL('../src/views/campus/assets/'+name,import.meta.url)
function source(person){
  const bytes=readFileSync(file(person.gender?'students/'+person.id+'.glb':'whale-kit.glb'))
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
}
function checkAnimation(doc){
  assert.deepEqual(doc.animations.map(a=>a.name),['Idle','Walk','Wave'])
  for(const animation of doc.animations){
    for(const channel of animation.channels){
      assert.ok(doc.nodes[channel.target.node])
      const sampler=animation.samplers[channel.sampler]
      const frames=doc.accessors[sampler.input]
      assert.ok(frames.count>1)
      assert.equal(doc.accessors[sampler.output].count,frames.count)
      assert.ok(frames.max[0]>0)
      if(animation.name==='Walk')assert.equal(frames.max[0],1)
    }
  }
}

test('三男三女身高与眼高匹配，保留双手十指和脚部关节',()=>{
  assert.equal(adults.filter(p=>p.gender==='男').length,3)
  assert.equal(adults.filter(p=>p.gender==='女').length,3)
  assert.equal(new Set(adults.map(p=>p.hair)).size,6)
  assert.equal(people.length,7)
  for(const student of adults){
    const {doc}=unpack(source(student))
    const hip=doc.nodes.find(n=>n.name==='Hips')
    assert.ok(hip.extras.stride>1.05&&hip.extras.stride<1.6)
    assert.ok(Math.abs(hip.extras.eye-student.height/100)<.15)
    const bones=doc.skins[0].joints.map(i=>doc.nodes[i].name)
    assert.equal(bones.length,49)
    for(const side of ['L','R']){
      for(let finger=1;finger<=5;finger++){
        for(let segment=1;segment<=3;segment++)assert.ok(bones.includes('finger'+finger+'-'+segment+'_'+side))
      }
      assert.ok(bones.includes('foot_'+side))
    }
    for(const name of ['Hair','Trainers','Iris','Brows'])assert.ok(doc.nodes.some(n=>n.name===name))
    assert.ok(existsSync(file('portraits/'+student.id+'.webp')))
  }
})

test('六人和小蓝鲸共 21 套独立服装只保留所选部件，骨骼、纹理和三段动作均可解析',()=>{
  for(const person of people){
    const original=source(person)
    const options=Object.keys(outfitsFor(person.id))
    assert.equal(options.length,3)
    for(const [i,outfit] of options.entries()){
      const look=normalizeLook({id:person.id,outfit,accessory:['glasses','audio','none'][i]})
      const bytes=dressKit(original,look)
      assert.ok(bytes.length<original.byteLength)
      const {doc,bin}=unpack(bytes.buffer)
      assert.deepEqual(doc.scenes[doc.scene].extras,look)
      assert.ok(doc.nodes.every(n=>wears(n.extras,look)))
      assert.ok(doc.nodes.some(n=>n.extras?.uniform?.split(' ').includes(outfit)))
      assert.equal(doc.nodes.some(n=>n.extras?.accessory),look.accessory!=='none')
      assert.ok(doc.nodes.every(n=>n.mesh==null||doc.meshes[n.mesh]))
      assert.ok(doc.bufferViews.every(v=>v.byteOffset%4===0&&v.byteOffset+v.byteLength<=bin.length))
      assert.ok((doc.images||[]).every(image=>!image.uri&&doc.bufferViews[image.bufferView]))
      assert.ok(existsSync(file('outfits/'+person.id+'-'+outfit+'.webp')))
      if(person.gender){
        assert.equal(doc.skins[0].joints.length,49)
        const coats=doc.nodes.filter(n=>n.name.startsWith('Clothing_'))
        assert.deepEqual(coats.map(n=>n.name),['Clothing_'+outfit])
      }
      checkAnimation(doc)
    }
  }
})

test('批量生成按角色分组，保留各自配饰，吉祥物不混入大学生包',()=>{
  const state=wardrobe()
  state.looks.yue.accessory='glasses'
  const all=exportChoices('all',state)
  assert.deepEqual(all.map(x=>x.id),adults.map(p=>p.id))
  const clothes=exportChoices('wardrobes',state)
  assert.equal(clothes.length,18)
  assert.equal(new Set(clothes.map(p=>p.id+'-'+p.outfit)).size,18)
  for(const p of adults){
    const variants=clothes.filter(x=>x.id===p.id)
    assert.equal(variants.length,3)
    assert.ok(variants.every(x=>x.accessory===state.looks[p.id].accessory))
  }
  state.active='whale'
  assert.deepEqual(exportChoices('outfits',state).map(x=>x.outfit),['ribbon','sailor','sport'])
  assert.deepEqual(exportChoices('single',state),[state.looks.whale])
  assert.equal(normalizeLook({id:'deleted',outfit:'missing'}).id,adults[0].id)
  assert.equal(normalizeLook({id:'whale',accessory:'glasses'}).accessory,'none')
  const broken=source(adults[0]).slice(0,80)
  assert.throws(()=>dressKit(broken,adults[0]))
})
