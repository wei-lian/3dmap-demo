import { offset, point, unit, wings } from './buildings.js'

// 导览站保留在路口。以下支路接至模型门前，门位依楼体开间和院落推定，非现场测绘。
// 校园和 Blender 共用公寓门的朝向与偏移，避免书院内的折翼朝墙开门。
export function entryPaths(sites){
  const paths={}
  function add(id,door,stop,corners=[],details={}){
    paths[id]={door:point(...door),line:[sites[id],...corners,stop].map(p=>point(...p)),...details}
  }
  function facade(id,side,corners=[],gap=6.6,along=0,wing=0){
    const wall=wings.filter(v=>v.id===id&&['school','library','apartment','highrise'].includes(v.kind))[wing]
    const [ox,oz]=point(0,0)
    const local=(u,d)=>offset((wall.x-ox)/unit,(wall.z-oz)/unit,wall.angle,u,side*(wall.d/(2*unit)+d))
    const via=typeof corners==='function'?corners(local):corners
    add(id,local(along,0),local(along,gap),via,{side,along})
  }
  add('east',[98,54.16],[104.5,54.16],[[109,54.16]])
  add('lab',[170,116],[170,122],[[170,128]])
  add('food',[-21.64,383],[-9,383])
  facade('library',1,[[-306,-7]])
  facade('west',-1)
  facade('class',1,[[12,-69],[12,-47],[53,-47]])
  facade('teaching3',-1,[[12,-47],[53,-47]])
  facade('teaching5',1,local=>[local(-34,10),local(0,10)])
  facade('teaching8',1)
  facade('teaching9',1,[[-142,-53],[-185,-53]])
  facade('teaching10',-1,[[-209,-135]],6.6,0,1)
  facade('teaching11',1)
  facade('teaching12',-1,[[-318,0]])
  paths.teaching12.also='library'
  for(const [n,z] of [[14,-18],[15,32],[16,79]]){
    facade('teaching'+n,1,[[-373,z],[-418,z]])
  }
  for(const n of [1,2,3,4,5,6,7,8,9,10,11,13]){
    const id=n===4?'dorm':'apt'+n
    facade(id,[3,5,6,9,10].includes(n)?1:-1,[],n===2?4.3:5.4)
  }
  facade('apt12',1,[[76,580]])
  // 14 幢紧邻围合小院，入口取北面最西一跨。
  facade('apt14',-1,[[86.75,595]],5.4,-19.25)
  // 两对公寓各共用一条院内步道，换目的地时可直接过院子。
  for(const [n,x,z,len] of [[15,-26.5,756.5,-39],[17,-126.5,727.5,39]]){
    const court=[offset(x,z,15,len,0),[x,z]]
    facade('apt'+n,1,court,5.4)
    facade('apt'+(n+1),-1,court,5.4)
  }
  facade('apt19',-1,[],5.4)
  return paths
}

// 支路铺装同时供手绘图、校园装配与树木避让使用。共享的教学楼内庭只铺一次。
export function entryPaving(paths){
  const slabs=new Map()
  for(const {line,door} of Object.values(paths)){
    for(let i=0;i<line.length;i++){
      const a=line[i],b=line[i+1]??door
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
      const key=[a.join(','),b.join(',')].sort().join('/')
      const width=3.3*unit
      slabs.set(key,{x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,w:length+width*.76,d:width,
        angle:Math.atan2(dz,dx)*180/Math.PI,finish:'path'})
    }
  }
  return [...slabs.values()]
}
