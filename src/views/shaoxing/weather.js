import * as T from 'three'

// 两种比例共用天气状态。市域底图为不受光材质，单独调节日照色和道路灯光。
export function weatherLight(scene,sun,sky,canvas) {
  const points=[]
  for(let i=0;i<1250;i++) {
    const x=Math.random()-.5,y=Math.random(),z=Math.random()-.5
    points.push(x,y,z,x+.001,y-.021,z)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const rain=new T.LineSegments(geometry,new T.LineBasicMaterial({
    color:0xc5e0f6,transparent:true,opacity:.45,depthWrite:false,fog:false
  }))
  rain.visible=false
  scene.add(rain)
  const fog=new T.Fog(0xd0e3e7,30,335)
  const state={day:true,weather:'晴天',playing:true}
  let last=0,fall=0
  function apply(root,city) {
    const {day,weather}=state,clear=weather==='晴天',mist=weather==='雾天'
    sky.color.setHex(day?0xf3f8ff:0xa3c9ff)
    sky.groundColor.setHex(day?0xdbd4c9:0x7781a6)
    sky.intensity=day?(clear?1.57:1.92):.51
    sun.color.setHex(day?(clear?0xffecd4:0xd0e4f3):0x889cff)
    sun.intensity=day?(clear?2.31:.7):.47
    canvas.style.background=city?'':day?'#bfd5e2':'#142238'
    if (city && root) root.children[0].material.color.setHex(day?(clear?0xffffff:0xc8d7e4):0x617bac)
    rain.visible=weather==='雨天'
    scene.fog=city&&!mist?null:fog
    fog.color.setHex(day?(mist?0xdce6e4:clear?0xd5e4e6:0xb6c7ce):0x20334c)
  }
  function update(camera,city,walking,distance) {
    const mist=state.weather==='雾天'
    if (scene.fog) {
      fog.near=city?distance*.42:walking?(mist?2:42):distance*.79
      fog.far=city?distance*1.67:walking?(mist?74:state.weather==='雨天'?170:395):distance+(mist?125:600)
    }
    if (!rain.visible) return false
    const size=walking?23:distance*.85
    const t=performance.now()
    if (state.playing) fall=(fall+Math.min(100,t-last)*.00068)%1
    last=t
    const pos=geometry.attributes.position
    const arr=pos.array
    for(let j=1;j<arr.length;j+=6) {
      const y=((j*.463714-fall+1)%1)-.5
      arr[j]=y
      arr[j+3]=y-.014
    }
    pos.needsUpdate=true
    rain.position.copy(camera.position)
    rain.scale.setScalar(size)
    return state.playing && !document.hidden
  }
  return {state,apply,update,dispose(){geometry.dispose();rain.material.dispose()}}
}
