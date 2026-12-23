import { Vector3, Group } from 'three'
import { normalizeLook } from '../people/roster.js'
import { metre } from './ground.js'
import { extraWalks,cadence } from './footpaths.js'
import { distantCrowd } from './crowd.js'
export { extraWalks } from './footpaths.js'

function dress(i,runner){
  const id=['he','chuan','qing','yue','chen','yan'][i%6]
  if(i<3&&!runner)return normalizeLook({id})
  const outfit=runner?'tee':['knit','coat','tee'][(Math.floor(i/6)+i)%3]
  const accessory=['none','glasses','audio','none','glasses'][(i*3+Math.floor(i/5))%5]
  return normalizeLook({id,outfit,accessory})
}

// 全校 38 个独立位置，近处最多保留五位同学的完整模型。镜头附近不会同时显示玩家的替身。
export function studentsOnCampus(campus,roads,kit,walkers,walkways,sample){
  const scale=metre(campus)
  const residents=walkers.map((root,i)=>({root,body:root.children.find(n=>n.userData.joint==='pelvis'),
    look:normalizeLook({id:['yan','chen','yue'][i]})}))
  const paths=campus.wings?extraWalks(walkways,campus):[]
  const batch=paths.length?distantCrowd(roads,kit,paths.length):null
  paths.forEach((way,i)=>{
    const root=new Group(),length=way.end-way.start
    const runner=[39,40,46].includes(way.index)&&length>13
    // 持书人沿正门一侧慢行。玩家选用陆游时，近景和远景同步隐藏替身。
    const scholar=!!campus.wings&&i===1
    const speed=(scholar?.46:runner?2.16+(i%4)*.13:1.05+(i*17%14)*.035)*scale
    const start=([7,7.4,15,3,9][i]??(((i*.437)%1)*length/scale))*scale
    const path={travel:0,sample:d=>sample(way,d)}
    residents.push({root,path,speed,runner,style:(i+1)%3,look:scholar?normalizeLook({id:'luyou'}):dress(i,runner),
      move(time){
        const rhythm=runner?{elapsed:time,waiting:false}:cadence(scholar?0:i,time)
        path.travel=start+rhythm.elapsed*speed
        this.waiting=rhythm.waiting
        this.gesture=rhythm.gesture
        const p=path.sample(path.travel)
        root.position.set(p.x,p.y,p.z)
        root.rotation.y=p.heading
      }})
  })
  for(const person of residents)person.previous=new Vector3()
  let disposed=false,inflight=0
  function release(person){
    person.job?.abort()
    person.job=null
    person.actor?.dispose()
    person.actor=null
    person.greeting=false
    if(person.body)person.body.visible=true
  }
  async function load(person){
    const job=person.job=new AbortController()
    inflight++
    try{
      const {createActor}=await import('../people/actor.js')
      if(job.signal.aborted)return
      const actor=await createActor(person.look,job.signal)
      if(disposed||job.signal.aborted){actor.dispose();return}
      actor.root.visible=false
      actor.root.scale.setScalar(scale)
      roads.add(actor.root)
      person.actor=actor
      person.previous.copy(person.root.position)
    }catch{
      // 请求失败时继续使用远景替身，离开再靠近可重试。
    }finally{inflight--}
  }
  function update(camera,time,dt,enabled,player,day){
    const nearest=[]
    batch?.begin(camera)
    for(const person of residents){
      if(enabled)person.move?.(time)
      const d=enabled?camera.position.distanceTo(person.root.position)/scale:Infinity
      person.root.visible=!(player===person.look.id&&(person.look.id==='luyou'||d<55))
      if(!person.root.visible||d>(person.job?54:43))continue
      person.priority=d-(person.job?3:0)
      nearest.push(person)
    }
    nearest.sort((a,b)=>a.priority-b.priority)
    const keep=new Set(nearest.slice(0,5))
    for(const person of residents){
      if(!keep.has(person)&&person.job)release(person)
    }
    for(const person of keep)if(!person.job&&inflight<1)load(person)
    for(const person of residents){
      const {root,actor,body}=person
      const visible=enabled&&root.visible&&(!batch||batch.inView(root.position))
      if(person.path&&visible)batch.add(person,time,!!actor)
      if(!actor)continue
      if(body)body.visible=false
      // 视野外仍推进位置和动作，回头时沿用同一套衣物、骨骼和步态。
      actor.root.visible=visible
      actor.daylight(day)
      actor.root.position.copy(root.position)
      actor.root.rotation.y=root.rotation.y+Math.PI/2
      const traveled=person.previous.distanceTo(root.position)/scale
      const salute=person.waiting&&person.gesture>=0&&person.gesture<actor.gestureTime('Wave')
      if(salute){
        if(!person.greeting)actor.action('Wave')
        actor.tick(dt)
      }else actor.walk(dt,traveled,dt>0,person.runner)
      person.greeting=salute
      person.previous.copy(root.position)
    }
    batch?.end()
  }
  return {update,dispose(){disposed=true;residents.forEach(release)}}
}
