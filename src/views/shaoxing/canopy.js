import * as T from 'three'

// 一束原创枝叶作为镂空纹理。用明暗不同的小叶片和细枝打破树冠边缘的多边形。
function spray(rand) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  function twig(x,y,angle,length,width){
    const f=Math.sin(angle),g=-Math.cos(angle),xx=x+f*length,yy=y+g*length
    ctx.strokeStyle='#594738'
    ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke()
    for(let j=0;j<9;j++){
      const k=j*.111
      for(const sign of [-1,1]){
        ctx.save()
        ctx.translate(x+(xx-x)*k,y+(yy-y)*k)
        ctx.rotate(angle+sign*(.49+rand()*.84))
        const size=12+rand()*17
        ctx.scale(size*.59,size)
        ctx.beginPath()
        ctx.moveTo(0,0);ctx.bezierCurveTo(-.64,-.3,-.33,-.68,.08,-1.1)
        ctx.bezierCurveTo(.43,-.65,.69,-.29,0,0)
        const light=Math.round(93+rand()*140)
        ctx.fillStyle='rgb('+light+','+Math.min(255,light+10)+','+(light-22)+')'
        ctx.fill()
        ctx.restore()
      }
    }
  }
  for(let j=0;j<15;j++){
    const a=2.4*j
    twig(128+rand()*16-8,134+rand()*16-8,a,68+rand()*39,1.2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// 在三角面上按面积均匀取样，枝叶沿法线外伸。原有树枝和树冠始终保留。
export function canopy(model) {
  let seed=78
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const rows=[]
  for (const mesh of model.children) {
    const attrs=mesh.geometry?.attributes
    if(!attrs?.color)continue
    const p=attrs.position.array,n=attrs.normal.array,c=attrs.color.array
    for(let i=0;i<p.length;i+=9){
      const blossom=mesh.name==='园木' && c[i]>.4 && c[i+2]>.1
      if(p[i+1]<2.55 || (!blossom && (c[i+1]<c[i]*1.075 || c[i+1]<c[i+2]*1.23)))continue
      const x=p[i],y=p[i+1],z=p[i+2]
      const a=p[i+3]-x,b=p[i+4]-y,d=p[i+5]-z,e=p[i+6]-x,f=p[i+7]-y,g=p[i+8]-z
      const area=Math.hypot(b*g-d*f,d*e-a*g,a*f-b*e)/2
      if(area<.04 || area>22)continue
      const density=area<.7?2.5:1.22
      const count=Math.min(7,Math.floor(area*density+rand()))
      for(let k=0;k<count;k++){
        const r=Math.sqrt(rand()),u=rand()*r,v=r-u
        const size=(.64+rand()*.78)*Math.min(1.26,Math.sqrt(area)+.34)
        const color=new T.Color().fromArray(c,i).multiplyScalar((1.4+rand()*.94)*(n[i+1]*.31+.96))
        rows.push({x:x+u*a+v*e+n[i]*.07,y:y+u*b+v*f+n[i+1]*.07,z:z+u*d+v*g+n[i+2]*.07,
          size,color,yaw:Math.atan2(n[i],n[i+2])+(rand()-.5)*1.49,pitch:-Math.asin(n[i+1])+(rand()-.5)})
      }
    }
  }
  if(!rows.length)return
  const glyph=spray(rand)
  const material=new T.MeshLambertMaterial({map:glyph,alphaTest:.41,side:T.DoubleSide})
  const leaves=new T.InstancedMesh(new T.PlaneGeometry(),material,Math.min(16000,rows.length))
  const obj=new T.Object3D()
  for(let i=0;i<leaves.count;i++){
    const {x,y,z,pitch,yaw,size,color}=rows[Math.floor(i*rows.length/leaves.count)]
    obj.position.set(x,y,z)
    obj.rotation.set(pitch,yaw,rand()*6.28,'YXZ')
    obj.scale.setScalar(size)
    obj.updateMatrix()
    leaves.setMatrixAt(i,obj.matrix)
    leaves.setColorAt(i,color)
  }
  leaves.receiveShadow=true
  leaves.name='树冠细枝'
  return leaves
}
