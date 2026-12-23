import * as T from 'three'
import { randomStream } from '../district-layout.js'
import { turf } from './grounds.js'
import { paneCoordinates, windowMaterials } from './glazing.js'

// 校内石材与树冠共用两张程序纹理。周期采样加上缩小过滤，远景看不到突兀的拼接缝。
function grain(foliage) {
  const side=128, pixels=new Uint8ClampedArray(side*side*4), field=new Float32Array(side*side)
  const rng=randomStream(foliage?421:926)
  for(const n of [4,8,16,32,64,128]){
    const cells=Float32Array.from({length:n*n},()=>rng()-.5)
    const weight=foliage ? (n<16 ? 55 : 112) : (n<32 ? 5 : 14)
    for(let y=0;y<side;y++){
      const v=y*n/side,a=Math.floor(v)*n,b=(a+n)%cells.length
      for(let x=0;x<side;x++){
        const u=x*n/side,l=Math.floor(u),r=(l+1)%n
        const p=T.MathUtils.lerp(cells[a+l],cells[a+r],u%1)
        const q=T.MathUtils.lerp(cells[b+l],cells[b+r],u%1)
        field[y*side+x]+=weight*T.MathUtils.lerp(p,q,v%1)
      }
    }
  }
  for(let i=0;i<field.length;i++){
    const joint=i%16===0 || Math.floor(i/side)%8===0
    const light=field[i]+(foliage ? 175 : joint ? 212 : 249)
    pixels.set([light,light,light,255],i*4)
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),side,side)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// 沿立面与屋面各自的方向铺设表面纹理。檐下、下部窗洞和墙脚减弱环境光。
function finishFacade(geometry,stone){
  const {position,normal,color}=geometry.attributes
  const uv=stone && new T.BufferAttribute(new Float32Array(position.count*2),2)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),y=position.getY(i)-turf
    const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i)
    if(uv){
      if(Math.abs(ny)>.63)uv.setXY(i,x/8,z/8)
      else uv.setXY(i,(x*nz-z*nx)/8,y/8)
    }
    const height=T.MathUtils.smoothstep(y,0,16)
    const shade=stone ? (.73+.27*height+.18*Math.max(0,ny))*(ny<-.6 ? .77 : 1) : .74+.35*height
    const k=Math.min(shade,stone ? 1 : 1.1)
    color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k)
  }
  if(uv)geometry.setAttribute('uv',uv)
}

// 只在相接的树叶面间平均法线和色调，保留独立树枝、不同冠簇和原有远近模型。
function finishCrown(geometry){
  const {position,normal,color}=geometry.attributes
  const groups=new Map(),uv=new T.BufferAttribute(new Float32Array(position.count*2),2)
  const c=new T.Color(),n=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    // 沿几何面主方向投影，枝叶的细节跟着实例的朝向和大小变化。
    const ax=Math.abs(normal.getX(i)),ay=Math.abs(normal.getY(i)),az=Math.abs(normal.getZ(i))
    const top=ay>ax&&ay>az
    uv.setXY(i,(top||az>ax ? x : z)/8,(top?z:y)/8)
    if(color.getY(i)<color.getX(i)*.63)continue
    const key=x+'|'+y+'|'+z
    if(!groups.has(key))groups.set(key,{ids:[],tint:new T.Color(0),axis:new T.Vector3()})
    const group=groups.get(key)
    group.ids.push(i)
    group.tint.add(c.fromBufferAttribute(color,i))
    group.axis.add(n.fromBufferAttribute(normal,i))
  }
  for(const {ids,tint,axis} of groups.values()){
    axis.normalize()
    tint.multiplyScalar(1/ids.length)
    for(const i of ids){
      n.fromBufferAttribute(normal,i).lerp(axis,.83).normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
      c.fromBufferAttribute(color,i).lerp(tint,.73)
      color.setXYZ(i,c.r,c.g,c.b)
    }
  }
  geometry.setAttribute('uv',uv)
}

// 进入南山时只处理一次原型。全校共享材质，三角面、拾取范围和绘制批次保持不变。
export function campusFinishes(assets) {
  const panes=windowMaterials()
  const masonry=new T.MeshLambertMaterial({map:grain(false),vertexColors:true})
  const leaves=new T.MeshLambertMaterial({map:grain(true),vertexColors:true})
  leaves.color.setRGB(1.43,1.26,1.08)
  for(const [name,parts] of assets){
    const plant=/^(camphor|cedar|grove|ginkgo)(_far)?$/.test(name)
    const facade=name.startsWith('shell_')||['academic','residential','pavilions','sports_center'].includes(name)
    if(!plant&&!facade)continue
    for(const part of parts){
      const {geometry,role}=part
      if(role==='stone'){
        if(plant)finishCrown(geometry)
        else finishFacade(geometry,true)
        part.finish=plant?leaves:masonry
      }else if(facade&&(role==='glass'||role==='light')){
        if(role==='glass')finishFacade(geometry,false)
        paneCoordinates(geometry)
        part.finish=panes[role]
      }
    }
  }
  function dispose(){
    panes.dispose()
    for(const material of [masonry,leaves]){
      material.map.dispose()
      material.dispose()
    }
  }
  return {masonry,daylight:panes.daylight,dispose}
}
