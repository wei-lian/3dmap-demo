import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { adults, people, characters, whales, scholar, scholarClips, outfitsFor, accessoriesFor, normalizeLook, wardrobe, exportChoices } from '../src/views/campus/people/roster.js'
import { dressKit, unpack, wears } from '../src/views/campus/people/costume.js'
import { bindPreviewInput,cropView } from '../src/views/campus/people/preview-input.js'
import { modelCache } from '../src/views/campus/people/model-cache.js'

const file=name=>new URL('../src/views/campus/assets/'+name,import.meta.url)
function source(person){
  const bytes=readFileSync(file(person.gender?'students/'+person.id+'.glb':person.id+'-kit.glb'))
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
}
function checkAnimation(doc){
  assert.deepEqual(doc.animations.map(a=>a.name),['Idle','Walk','Wave','Run','Bow'])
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
  assert.equal(people.length,8)
  assert.equal(characters.length,10)
  for(const student of adults){
    const {doc}=unpack(source(student))
    const hip=doc.nodes.find(n=>n.name==='Hips')
    assert.ok(hip.extras.stride>1.05&&hip.extras.stride<1.6)
    assert.ok(hip.extras.runStride>hip.extras.stride*1.35)
    assert.ok(doc.meshes.some(m=>m.extras?.targetNames?.includes('Blink')))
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

test('六人和小蓝鲸三形态共 27 套服装只保留所选部件，骨骼、纹理、表情和五段动作均可解析',()=>{
  for(const person of [...adults,...whales]){
    const original=source(person)
    const options=Object.keys(outfitsFor(person.id))
    assert.equal(options.length,3)
    for(const [i,outfit] of options.entries()){
      const look=normalizeLook({id:person.id,outfit,accessory:Object.keys(accessoriesFor(person.id))[(i+1)%Object.keys(accessoriesFor(person.id)).length]})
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
      const maps=doc.images.map(image=>image.name)
      if(person.gender){
        assert.equal(doc.skins[0].joints.length,49)
        const coats=doc.nodes.filter(n=>n.name.startsWith('Clothing_'))
        assert.deepEqual(coats.map(n=>n.name),['Clothing_'+outfit])
        const surface=doc.meshes[coats[0].mesh].primitives[0]
        assert.equal(doc.materials[surface.material].normalTexture.texCoord,1)
        assert.deepEqual(maps.filter(n=>n.startsWith('Weave_')),['Weave_'+outfit])
        assert.deepEqual(maps.filter(n=>n.startsWith('Fabric_')),['Fabric_'+outfit])
      }else{
        const bottoms=doc.nodes.findIndex(n=>n.extras?.wardrobeRoot)
        assert.equal(bottoms!==-1,outfit==='sport')
        if(bottoms!==-1){
          assert.ok(doc.scenes[0].nodes.includes(bottoms))
          assert.equal(doc.nodes[bottoms].skin,0)
          assert.equal(doc.nodes[bottoms].scale,undefined)
        }
        assert.equal(maps.includes('twill | thread'),outfit==='sport')
        assert.ok(maps.some(n=>n.endsWith(' | thread')||n==='Woven surface'))
      }
      for(const m of doc.meshes)for(const p of m.primitives){
        const map=doc.materials[p.material].normalTexture
        if(map){
          const {attributes}=p
          const count=doc.accessors[attributes.POSITION].count
          assert.ok(doc.images[doc.textures[map.index].source])
          assert.equal(doc.accessors[attributes['TEXCOORD_'+(map.texCoord??0)]].count,count)
          assert.equal(doc.accessors[attributes.TANGENT].count,count)
          assert.equal(doc.accessors[attributes.TANGENT].type,'VEC4')
        }
        for(const t of p.targets||[])for(const idx of Object.values(t)){
          const accessor=doc.accessors[idx]
          assert.equal(accessor.count,doc.accessors[p.attributes.POSITION].count)
          if(accessor.sparse){
            const {indices,values,count}=accessor.sparse
            const size={5121:1,5123:2,5125:4}[indices.componentType]
            assert.equal(doc.bufferViews[indices.bufferView].byteLength,count*size)
            assert.equal(doc.bufferViews[values.bufferView].byteLength,count*12)
          }
        }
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
  assert.equal(exportChoices('whales',state).length,9)
  assert.equal(exportChoices('collection',state).length,28)
  assert.equal(exportChoices('collection',state).filter(x=>x.id===scholar.id).length,1)
  const broken=source(adults[0]).slice(0,80)
  assert.throws(()=>dressKit(broken,adults[0]))
})

test('陆游沿用持书版的骨架、表情、四段动作和全部布料贴图',()=>{
  const raw=source(scholar)
  const {doc:original}=unpack(raw)
  const look=normalizeLook({id:'luyou',outfit:'ribbon',accessory:'badge'})
  assert.deepEqual(look,{id:'luyou',outfit:'robe',accessory:'book'})
  assert.ok(existsSync(file('portraits/luyou.webp')))
  assert.equal(original.asset.extras.sourceSHA256,'f5c477476b9005271e41e2f636f9a162e85c10d724e8c8f528468aef10ca18e1')
  for(const {doc,bin} of [unpack(raw),unpack(dressKit(raw,look).buffer)]){
    assert.equal(doc.skins[0].joints.length,20)
    assert.deepEqual(doc.animations.map(a=>a.name),scholarClips)
    const root=doc.nodes.find(n=>n.name==='Root').extras
    assert.ok(Math.abs(root.height*root.campusScale-scholar.height/100)<.01)
    assert.equal(root.stride,.36)
    assert.equal(doc.images.length,5)
    assert.ok(doc.nodes.some(n=>n.name==='FacialHair'))
    assert.equal(doc.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+doc.accessors[p.indices].count/3,0),176358)
    assert.deepEqual(new Set(doc.meshes.flatMap(m=>m.extras?.targetNames||[])),
      new Set(['jawOpen','mouthFunnel','mouthSmile','browInnerUp','eyeBlinkLeft','eyeBlinkRight']))
    const cloth=doc.materials.find(m=>m.normalTexture)
    for(const [link,name] of [[cloth.normalTexture,'Lu You | normal'],[cloth.pbrMetallicRoughness.baseColorTexture,'Lu You | silk, straw and hair'],
      [cloth.pbrMetallicRoughness.metallicRoughnessTexture,'Lu You | rough']]){
      assert.equal(doc.images[doc.textures[link.index].source].name,name)
    }
    for(const a of doc.animations){
      const travel=a.channels.find(c=>doc.nodes[c.target.node].name==='Root'&&c.target.path==='translation')
      if(a.name!=='WalkForward'){assert.ok(!travel);continue}
      const input=doc.accessors[a.samplers[travel.sampler].input]
      const output=doc.accessors[a.samplers[travel.sampler].output]
      const offset=bin.byteOffset+doc.bufferViews[output.bufferView].byteOffset+(output.byteOffset||0)
      const track=new Float32Array(bin.buffer,offset,output.count*3)
      assert.ok(Math.abs(track.at(-1)-track[2]-root.stride)<1e-6)
      assert.ok(Math.abs(input.max[0]-1.2)<1e-6)
    }
  }
})

test('小蓝鲸三种形态独立体型和步幅，徽章与蝴蝶结可独立拆装',()=>{
  const heights=[],strides=[]
  for(const p of whales){
    const raw=source(p)
    const {doc}=unpack(raw)
    const {eye,stride,runStride}=doc.nodes.find(n=>n.name==='Hips').extras
    assert.ok(runStride>stride)
    heights.push(eye)
    strides.push(stride)
    for(const name of ['Whale','Tail','Hair','Glasses','HandL','HandR','Blink']){
      assert.ok(doc.nodes.some(n=>n.name===name))
    }
    for(const accessory of ['none','star','bow']){
      const {doc:skin}=unpack(dressKit(raw,{id:p.id,accessory}).buffer)
      const items=skin.nodes.filter(n=>n.extras?.accessory)
      assert.equal(items.length,accessory==='none'?0:1)
      assert.ok(items.every(n=>n.extras.accessory===accessory&&!n.scale))
    }
  }
  assert.equal(heights.length,3)
  assert.ok(heights[0]<1&&heights[1]>1.25&&heights[2]>1.50)
  assert.ok(strides[0]<strides[1]&&strides[1]<strides[2])
})

test('同一角色共用一次加载，单独取消不打断其他读者，全取消后可重试',async()=>{
  const jobs=[]
  const fetch=modelCache((url,signal)=>new Promise(resolve=>jobs.push({url,signal,resolve})))
  const a=new AbortController(),b=new AbortController(),c=new AbortController()
  const first=fetch('lu',a.signal),second=fetch('lu',b.signal)
  a.abort()
  await assert.rejects(first,{name:'AbortError'})
  assert.equal(jobs.length,1)
  assert.equal(jobs[0].signal.aborted,false)
  const data=new ArrayBuffer(16)
  jobs[0].resolve(data)
  assert.equal(await second,data)
  assert.equal(await fetch('lu',b.signal),data)
  await assert.rejects(fetch('lu',a.signal),{name:'AbortError'})
  const third=fetch('whale',c.signal)
  c.abort()
  await assert.rejects(third,{name:'AbortError'})
  assert.ok(jobs[1].signal.aborted)
  const retry=fetch('whale',b.signal)
  await Promise.resolve()
  jobs[1].resolve(new ArrayBuffer(0))
  jobs[2].resolve(data)
  assert.equal(await retry,data)
  assert.equal(await fetch('whale',b.signal),data)
  assert.equal(jobs.length,3)
})

test('模型缓存按字节淘汰最近最少使用项，过大的文件与加载失败不占缓存',async()=>{
  const calls=[],signal=new AbortController().signal
  const get=modelCache(async id=>{
    calls.push(id)
    if(id==='bad')throw new Error('bad')
    return new ArrayBuffer(id==='big'?10:4)
  },8)
  for(const id of ['a','b','a','c','big','big','a','b'])await get(id,signal)
  for(let i=0;i<2;i++)await assert.rejects(get('bad',signal),/bad/)
  assert.deepEqual(calls,['a','b','c','big','big','b','bad','bad'])
})

test('衣纹缩放保持鼠标下的图案位置，双指可以平移且不会越过原取景框',()=>{
  const base={scale:1,x:0,y:0}
  const cursor={x:.8,y:.7}
  const crop=cropView(base,2,cursor)
  assert.equal(crop.x+cursor.x/crop.scale,.8)
  assert.equal(crop.y+cursor.y/crop.scale,.7)
  const pan=cropView(crop,1,cursor,{x:.85,y:.6})
  assert.ok(Math.abs(pan.x+.85/pan.scale-.8)<1e-6)
  assert.ok(Math.abs(pan.y+.6/pan.scale-.7)<1e-6)
  const edge=cropView(pan,1,{x:1,y:0},{x:0,y:1})
  const beyond=cropView(edge,100,{x:1,y:0})
  assert.equal(beyond.scale,2.6)
  assert.equal(beyond.x+1/beyond.scale,1)
  assert.equal(beyond.y,0)
  assert.deepEqual(cropView(pan,.1,cursor),base)
})

test('预览中点击与双指缩放保留选定面向，单指转动后才退出固定面向',()=>{
  const canvas=Object.assign(new EventTarget(),{
    clientWidth:360,clientHeight:420,setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,width:360,height:420})
  })
  let crop=null
  const rotation=[]
  const input=bindPreviewInput(canvas,{
    setViewOffset(...values){crop=values},
    clearViewOffset(){crop=null}
  },(x,y)=>rotation.push([x,y]),()=>{})
  const touch=(type,pointerId,clientX)=>canvas.dispatchEvent(Object.assign(new Event(type),
    {pointerId,clientX,clientY:120,button:0}))
  touch('pointerdown',1,120)
  touch('pointermove',1,120)
  touch('pointerdown',2,210)
  touch('pointermove',2,300)
  touch('pointermove',1,108)
  touch('pointerup',2,300)
  touch('pointerup',1,108)
  assert.ok(crop[4]<180)
  assert.deepEqual(rotation,[])
  touch('dblclick',1,108)
  assert.equal(crop,null)
  touch('pointerdown',3,80)
  touch('pointermove',3,120)
  touch('pointercancel',3,120)
  touch('pointermove',3,135)
  assert.deepEqual(rotation,[[40,0]])
  input.dispose()
  touch('pointerdown',4,30)
  touch('pointermove',4,70)
  assert.equal(rotation.length,1)
})
