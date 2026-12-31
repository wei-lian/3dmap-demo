import * as T from 'three'
import { grade } from './city-blocks.js'

// 远景林冠采用实际林地内的抽样位置。近景由街区林带接替。
const colors=[0x527b49,0x65874d,0x487651,0x75934e]
function canopy(detail) {
  const positions=[],colors=[]
  function tri(a,b,c,shade){
    positions.push(...a,...b,...c)
    for(let i=0;i<3;i++)colors.push(shade,shade,shade)
  }
  function crown(x,y,z,w,h,phase){
    const ring=[]
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+phase
      ring.push([x+Math.cos(a)*w*.5,y+Math.sin(i*2.1)*h*.075,z+Math.sin(a)*w*.5])
    }
    const top=[x+w*.08,y+h*.5,z-w*.07],low=[x,y-h*.5,z]
    for(let i=0;i<6;i++){
      const j=(i+1)%6
      tri(ring[i],top,ring[j],1)
      tri(ring[j],low,ring[i],.72)
    }
  }
  if(detail){
    crown(-.24,.61,.02,.53,.62,.2)
    crown(.22,.64,.12,.55,.63,.8)
    crown(.01,.74,-.18,.57,.52,.4)
    // 藏在树冠下方的树干随树群一起绘制。
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,b=(i+1)*Math.PI/2
      const p=[Math.cos(a)*.025,-.08,Math.sin(a)*.025],q=[Math.cos(b)*.025,-.08,Math.sin(b)*.025]
      const r=[q[0],.48,q[2]],s=[p[0],.48,p[2]]
      tri(p,s,r,.36);tri(p,r,q,.36)
    }
  }else crown(0,.64,0,1,.69,.2)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export function woodland(buffer,heightAt){
  const root=new T.Group(),cells=new Map(),bin=new DataView(buffer),cellSize=4
  root.name='山林远景'
  if(bin.byteLength%12)throw new Error('林冠数据不完整')
  for(let i=0;i<bin.byteLength;i+=12){
    const x=bin.getInt32(i,true)/1000,z=bin.getInt32(i+4,true)/1000
    const a=Math.floor(x/cellSize),b=Math.floor(z/cellSize),key=a+','+b
    if(!cells.has(key))cells.set(key,{x:(a+.5)*cellSize,z:(b+.5)*cellSize,sites:[]})
    cells.get(key).sites.push(i)
  }
  const shapes=[canopy(false),canopy(true)]
  const near={value:new T.Vector3()},material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.woodlandNear=near
    shader.vertexShader='uniform vec3 woodlandNear;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 delta=abs(instanceMatrix[3].xz-woodlandNear.xy);
      if(max(delta.x,delta.y)<woodlandNear.z) transformed=vec3(0.0);
    `)
  }
  function make(cell){
    const mesh=new T.InstancedMesh(shapes[0],material,cell.sites.length)
    const m=new T.Matrix4(),s=new T.Vector3(),c=new T.Color()
    for(const [j,i] of cell.sites.entries()){
      const x=bin.getInt32(i,true)/1000,z=bin.getInt32(i+4,true)/1000
      const h=bin.getUint8(i+8)/1000,w=h*bin.getUint8(i+9)/100
      mesh.setMatrixAt(j,m.makeRotationY(bin.getUint8(i+11)*Math.PI/128).scale(s.set(w,h,w)).setPosition(x,grade(x,z,heightAt).y,z))
      mesh.setColorAt(j,c.setHex(colors[bin.getUint8(i+10)%colors.length]))
    }
    mesh.computeBoundingSphere()
    root.add(mesh)
    cell.mesh=mesh
  }
  let order=[...cells.values()],key=''
  function update(x,z,distance){
    root.visible=true
    near.value.set(x,z,distance<2.3?.94:0)
    const next=Math.floor(x/4)+','+Math.floor(z/4)
    if(next!==key){
      key=next
      order.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
    }
    const range=distance*2.8+9,start=performance.now()
    let pending=false
    for(const cell of order){
      const r=Math.hypot(cell.x-x,cell.z-z),visible=r<range
      if(!visible){if(cell.mesh)cell.mesh.visible=false;continue}
      if(!cell.mesh){
        if(performance.now()-start>5){pending=true;continue}
        make(cell)
      }
      cell.mesh.visible=true
      cell.mesh.geometry=shapes[distance<8&&r<8?1:0]
    }
    return pending
  }
  return {root,update,dispose(){
    root.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
    shapes.forEach(g=>g.dispose());material.dispose();root.clear();cells.clear()
  }}
}
