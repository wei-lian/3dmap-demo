import { Vector3 } from 'three'
import { createPedestrian } from '../models.js'
import { unit, gateArc } from '../nanshan/buildings.js'
import { humanScale, turf } from '../nanshan/grounds.js'
import { normalizeLook } from '../people/roster.js'
import { gatePoint,metre } from './ground.js'

// 门廊两条平行铺装带避开中间花坛与两侧柱子，体育中心只用景岳路西侧连续人行道。
export function extraWalks(walkways){
  const entry=side=>({
    start:-16*unit,end:21.5*unit,offset:8.32*side*unit,y:turf+.426*unit,
    angle:-gateArc.axis*Math.PI/180,point:(u,v)=>gatePoint(u/unit,v/unit)
  })
  return [entry(-1),entry(1),walkways.find(w=>w.index===39&&w.side===1)].filter(Boolean)
}

// 远景沿用轻量分节人物。镜头靠近后才请求对应学生的服装和骨骼，复用同一脚底和朝向。
export function studentsOnCampus(campus,roads,kit,walkers,walkways,sample){
  const scale=metre(campus)
  const residents=walkers.map((root,i)=>({root,id:['yan','chen','yue'][i]}))
  if(campus.wings)extraWalks(walkways).forEach((way,i)=>{
    const {root,walk}=createPedestrian(i,kit,humanScale)
    root.name='南山同学'
    roads.add(root)
    const start=[7,39,15][i]*unit,speed=[1.2,1.37,1.44][i]*unit
    const path={travel:0,sample:d=>sample(way,d)}
    residents.push({root,id:['he','chuan','qing'][i],move(time){
      path.travel=start+time*speed
      const p=path.sample(path.travel)
      root.position.set(p.x,p.y,p.z)
      root.rotation.y=p.heading
      walk(time,speed,path)
    }})
  })
  for(const item of residents){
    item.body=item.root.children.find(n=>n.userData.joint==='pelvis')
    item.previous=new Vector3()
  }
  let disposed=false
  function release(person){
    person.job?.abort()
    person.job=null
    person.actor?.dispose()
    person.actor=null
    if(person.body)person.body.visible=true
  }
  async function load(person){
    const job=person.job=new AbortController()
    try{
      const {createActor}=await import('../people/actor.js')
      if(job.signal.aborted)return
      const actor=await createActor(normalizeLook({id:person.id}),job.signal)
      if(disposed||job.signal.aborted){actor.dispose();return}
      actor.root.visible=false
      actor.root.scale.setScalar(scale)
      roads.add(actor.root)
      person.actor=actor
      person.previous.copy(person.root.position)
    }catch{
      // 一次失败保留远景替身，镜头远离再返回时允许重新加载。
    }
  }
  function update(camera,time,dt,enabled,player,day){
    for(const person of residents){
      if(enabled)person.move?.(time)
      const {root,actor,body}=person
      const distance=enabled?camera.position.distanceTo(root.position)/scale:Infinity
      // 当前角色已由玩家控制时，附近只保留一份形象。
      const same=player===person.id&&distance<55
      root.visible=!same
      if(!body||same||distance>54){
        if(person.job)release(person)
        continue
      }
      if(!person.job&&distance<43)load(person)
      if(!actor)continue
      body.visible=false
      actor.root.visible=true
      actor.daylight(day)
      actor.root.position.copy(root.position)
      actor.root.rotation.y=root.rotation.y+Math.PI/2
      const traveled=person.previous.distanceTo(root.position)/scale
      actor.walk(dt,traveled,dt>0)
      person.previous.copy(root.position)
    }
  }
  return {update,dispose(){disposed=true;residents.forEach(release)}}
}
