import * as T from 'three'

const skyFile=new URL('../assets/materials/sky.webp',import.meta.url)
const surfaceFile=new URL('../assets/materials/surfaces.webp',import.meta.url)

// 顶点在世界坐标系采样，铺装跨越相邻的道路实例时不会改变纹理尺寸与方向。
const coord=`
  vec4 sitePoint=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    sitePoint=instanceMatrix*sitePoint;
  #endif
  sitePosition=(modelMatrix*sitePoint).xyz;
`
const detail=`
  vec2 p=sitePosition.xz;
  vec3 fine=texture2D(siteSurface,p*.237).rgb-.528;
  vec3 broad=texture2D(siteSurface,p.yx*.073+vec2(.28,.65)).rgb-.528;
  float aggregate=fine.r*1.15+broad.r*.42;
  float grain=fine.g*.7+broad.g*.28;
  float turf=fine.b*.98+broad.b*.5;
  vec3 base=diffuseColor.rgb;
  bool slab=base.r>.31 && base.b>.18;
  bool green=base.g>base.r*1.16 && base.g>base.b*1.22;
  bool red=base.r>base.g*1.85&&base.b<.09;
  float value=aggregate;
  if(green)value=turf;
  else if(red)value=fine.b*1.6+grain*.52;
  else if(slab) {
    vec2 grid=p*vec2(1.7,3.4);
    vec2 size=max(fwidth(grid),vec2(.0001));
    vec2 edge=abs(fract(grid+.5)-.5);
    vec2 joints=1.-smoothstep(.009-size*.5,.011+size*.5,edge);
    value=grain-.2*max(joints.x,joints.y)*(1.-smoothstep(.08,.34,max(size.x,size.y)));
  }
  diffuseColor.rgb*=clamp(1.+value,.56,1.42);
`

function textured(material,map){
  const result=material.clone()
  result.customProgramCacheKey=()=> 'campus-road-grain'
  result.onBeforeCompile=shader=>{
    shader.uniforms.siteSurface={value:map}
    shader.vertexShader='varying vec3 sitePosition;\n'+shader.vertexShader
      .replace('#include <project_vertex>',coord+'\n#include <project_vertex>')
    shader.fragmentShader='uniform sampler2D siteSurface;\nvarying vec3 sitePosition;\n'+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+detail)
  }
  return result
}

// 天空随相机平移，太阳位于东侧。夜晚和雾天降低天空亮度，避免贴图替换时闪烁。
function skyDome(scene,texture){
  texture.colorSpace=T.SRGBColorSpace
  texture.wrapS=T.RepeatWrapping
  const geometry=new T.SphereGeometry(1,56,28)
  geometry.scale(-1,1,1)
  const material=new T.MeshBasicMaterial({map:texture,fog:false,depthWrite:false})
  const sky=new T.Mesh(geometry,material)
  sky.name='南山天空'
  sky.rotation.y=.454
  sky.renderOrder=8
  sky.visible=false
  scene.add(sky)
  function update(camera,day,weather){
    sky.position.copy(camera.position)
    sky.scale.setScalar(camera.far*.947)
    sky.visible=!!texture.image
    if(day){
      material.color.setScalar(weather==='晴天'?1:weather==='雨天'?.79:.89)
    }else material.color.setRGB(.005,.018,.058)
  }
  return {sky,update,dispose(){sky.removeFromParent();geometry.dispose();material.dispose()}}
}

// 漫游专用材质只在第一次进入时加载。关闭时归还原有材质和纹理的所有权。
export function createWalkMaterials(scene,terrain,site){
  const loader=new T.TextureLoader()
  const sky=loader.load(skyFile)
  const dome=skyDome(scene,sky)
  const map=loader.load(surfaceFile)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  const records=[],copies=new Map()
  let active=false
  terrain.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material.isMeshLambertMaterial)return
    const street=mesh.parent===site.roads&&!mesh.userData.kit
    const grass=mesh.parent===terrain&&mesh.material.map&&(mesh.name==='山坡'||mesh.position.y===1.43)
    if(!street&&!grass&&!['grounds · stone','街区道路和桥梁'].includes(mesh.name))return
    const old=mesh.material
    if(!copies.has(old))copies.set(old,textured(old,map))
    records.push({mesh,old,next:copies.get(old)})
  })
  function update(camera,day,weather){
    dome.update(camera,day,weather)
    if(active||!map.image)return
    for(const {mesh,next} of records)mesh.material=next
    active=true
  }
  function restore(){
    for(const {mesh,old} of records)mesh.material=old
    active=false
    dome.sky.visible=false
  }
  function dispose(){
    restore()
    for(const copy of copies.values())copy.dispose()
    dome.dispose()
    sky.dispose()
    map.dispose()
  }
  return {update,restore,dispose}
}
