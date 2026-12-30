import * as T from 'three'
import { noise } from './landscape.js'

// 一簇叶子的轮廓贴图。细枝在各个朝向共用，深浅来自枝条和冠层高度。
function foliage(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  for(let i=0;i<90;i++){
    const theta=i*2.4,r=Math.sqrt(noise(i,405))*(90+8*Math.sin(theta*5))
    const x=128+Math.sin(theta)*r,y=128+Math.cos(theta)*r
    const luma=164+(127-y)*.49+noise(i,324)*51
    for(let k=0;k<76;k++){
      const a=k*2.4,d=Math.sqrt(noise(i,k))*24
      const light=Math.min(255,Math.round(luma+noise(i,k+431)*76-36))
      ctx.fillStyle='rgb('+light+','+light+','+light+')'
      ctx.beginPath()
      ctx.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d,2+noise(k,i)*4,1.5+noise(i,k+56)*2.8,a,0,2*Math.PI)
      ctx.fill()
    }
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

// 一棵树共用一套交错枝叶和树干，顶部另铺斜枝，在俯视时也保持树冠体积。
function crown(close){
  const vertices=[],uv=[]
  function branch(x,y,z,w,h,yaw,tilt){
    const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,yaw,0,'YXZ'))
    const p=new T.Vector3()
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      p.set((a-.5)*w,(b-.5)*h,0).applyMatrix4(m)
      vertices.push(x+p.x,y+p.y,z+p.z);uv.push(a,b)
    }
  }
  for(let i=0;i<5;i++){
    const a=i*2.4
    branch(.12*Math.sin(a),.62+i*.022,.12*Math.cos(a),.59,.57,a,-.25-i*.055)
  }
  for(let i=0;i<3;i++){
    const a=i*2.094
    branch(.084*Math.sin(a),.795+i*.021,.084*Math.cos(a),.48,.46,a,-.63)
  }
  // 近处沿冠缘增加大小不一的叶簇，保留枝丫间的透光空隙。
  if(close)for(let i=0;i<10;i++){
    const a=i*2.4,r=.21+noise(i,83)*.079
    const w=.2+noise(i,54)*.15
    branch(Math.sin(a)*r,.53+noise(i,72)*.26,Math.cos(a)*r,w,w*.94,a+.45,-.16-noise(i,24)*.57)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  return geo
}

// 每行是地面坐标、树高、冠幅系数和叶色。只用两个批次绘制整个林带。
export function grove(rows,shadows=false,trunkCount=rows.length){
  const root=new T.Group()
  root.name='林带与岸边树丛'
  if(!rows.length)return root
  const bark=new T.CylinderGeometry(.011,.026,.61,5,1,true).translate(0,.29,0)
  const trunks=new T.InstancedMesh(bark,new T.MeshLambertMaterial({color:0x634f39}),trunkCount)
  const crowns=new T.InstancedMesh(crown(shadows),new T.MeshLambertMaterial({
    map:foliage(),alphaTest:.44,side:T.DoubleSide
  }),rows.length)
  const mat=new T.Matrix4(),scale=new T.Vector3(),color=new T.Color()
  for(const [i,[x,y,z,h,width,ink]] of rows.entries()){
    mat.makeRotationY(i*2.4).scale(scale.set(h*width,h,h*width)).setPosition(x,y,z)
    if(i<trunkCount)trunks.setMatrixAt(i,mat)
    crowns.setMatrixAt(i,mat)
    crowns.setColorAt(i,color.setHex(ink).multiplyScalar(1.35))
  }
  trunks.castShadow=crowns.castShadow=shadows
  trunks.receiveShadow=crowns.receiveShadow=shadows
  root.add(trunks,crowns)
  return root
}
