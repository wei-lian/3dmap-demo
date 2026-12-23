import { Color, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderTarget } from 'three'

// 把当前骨骼姿态沿日光投到脚下。独立的小纹理只画玩家，不重算整座校园的阴影。
export function walkingShadow(renderer,scene,ground,sun){
  const {scale}=ground,span=3.65*scale,altitude=4*scale
  const sx=sun.x/sun.y,sz=sun.z/sun.y
  const dx=-.72*scale*sx,dz=-.72*scale*sz
  const eye=new OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,altitude*2)
  eye.rotation.x=-Math.PI/2
  // 相机朝下，局部 Z 就是离地高度减去相机高度。
  const m=eye.projectionMatrix.elements
  m[8]=-2*sx/span
  m[9]=2*sz/span
  m[12]=m[8]*altitude
  m[13]=m[9]*altitude
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  const actors=new Scene()
  actors.background=new Color(0)
  const ink=new MeshBasicMaterial({side:DoubleSide,depthWrite:false,depthTest:false})
  const target=new WebGLRenderTarget(128,128,{depthBuffer:false,stencilBuffer:false})
  const shader=new MeshBasicMaterial({
    alphaMap:target.texture,color:0x10233c,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  })
  shader.onBeforeCompile=program=>{
    program.uniforms.center={value:[.5-dx/span,.5+dz/span]}
    program.fragmentShader='uniform vec2 center;\n'+program.fragmentShader.replace('#include <alphamap_fragment>',`
      vec2 uvShadow=vAlphaMapUv;
      vec2 off=vec2(.007,0.);
      float mask=texture2D(alphaMap,uvShadow).g*.28;
      mask+=.18*(texture2D(alphaMap,uvShadow+off.xy).g+texture2D(alphaMap,uvShadow-off.xy).g+
                 texture2D(alphaMap,uvShadow+off.yx).g+texture2D(alphaMap,uvShadow-off.yx).g);
      vec2 relative=uvShadow-center;
      float contact=exp(-dot(relative,relative)*155.);
      diffuseColor.a=mask*diffuseColor.a+(1.-mask*diffuseColor.a)*contact*.45;
    `)
  }
  const surface=new PlaneGeometry(span,span,10,10).rotateX(-Math.PI/2)
  const patch=new Mesh(surface,shader)
  patch.name='人物投影'
  patch.visible=false
  scene.add(actors,patch)
  const pos=surface.attributes.position
  // 人行道、台阶和山坡高度不同，移动时只更新脚下这一小块接收面。
  function place(p){
    const x=p.x+dx,z=p.z+dz
    if(patch.position.x===x&&patch.position.z===z)return
    patch.position.set(x,p.y+.012*scale,z)
    eye.position.set(x,p.y+altitude,z)
    for(let i=0;i<pos.count;i++){
      const y=ground.elevation(x+pos.getX(i),z+pos.getZ(i))
      pos.setY(i,y==null?-scale:y-p.y)
    }
    pos.needsUpdate=true
  }
  function draw(p,visible,day,weather){
    patch.visible=visible
    if(!visible)return
    shader.opacity=day?(weather==='晴天'?.42:.21):.23
    place(p)
    const previous=renderer.getRenderTarget()
    actors.overrideMaterial=ink
    try{
      renderer.setRenderTarget(target)
      renderer.render(actors,eye)
    }finally{
      actors.overrideMaterial=null
      renderer.setRenderTarget(previous)
    }
  }
  function dispose(){
    actors.removeFromParent()
    patch.removeFromParent()
    ink.dispose()
    shader.dispose()
    surface.dispose()
    target.dispose()
  }
  return {actors,draw,dispose}
}
