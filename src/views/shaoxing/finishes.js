import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { canopy } from './canopy.js'
import { dressLand, streetLights } from './street-land.js'
import { studyScroll } from './models/study-scroll.js'

// 匾额贴在独立的几何面上，保留场景中实际朝向。长题字竖排时由右至左分列。
function lettering(data) {
  const {text,color='#ffe1a0',vertical=false}=data
  const w=data.width||data.w,h=data.height||data.h
  const surface=document.createElement('canvas')
  const lines=text.split('\n'),count=Math.max(...lines.map(l=>l.length))
  surface.width=Math.min(2048,Math.max(128,Math.round(w*240)))
  surface.height=Math.min(2048,Math.max(128,Math.round(h*240)))
  const ctx=surface.getContext('2d')
  ctx.scale(surface.width/w,surface.height/h)
  const col=w/(vertical?lines.length:count),row=h/(vertical?count:lines.length)
  const font=Math.min(row,col)
  ctx.fillStyle=color
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold 120px STXingkai, KaiTi, STKaiti, SimSun, serif'
  lines.forEach((line,i)=>[...line].forEach((char,j)=>{
    ctx.save()
    ctx.translate(col*(vertical?lines.length-i-.5:j+.5),row*(vertical?j+.54:i+.54))
    ctx.scale(font/120,font/120)
    ctx.fillText(char,0,0)
    ctx.restore()
  }))
  return surface
}

function inscription(data) {
  const w=data.width||data.w,h=data.height||data.h
  const texture=new T.CanvasTexture(lettering(data))
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
  face.name='题字 · '+data.text.slice(0,8)
  face.position.fromArray(data.center||[data.x,data.y,data.z])
  face.rotation.y=data.normal?Math.atan2(data.normal[0],data.normal[2]):data.yaw||0
  return face
}

const pigment=`
  vec3 dye=diffuseColor.rgb;
  vec3 surf=abs(normalize(localNormal));
  vec2 uvw=surf.y>.68 ? localPoint.xz : (surf.x>surf.z ? localPoint.zy : localPoint.xy);
  vec3 coarse=texture2D(grain,uvw*.117).rgb-.51;
  vec3 fine=texture2D(grain,uvw*.54).rgb-.51;
  float stone=coarse.g*.92+fine.r*1.26+fine.g*.6;
  float mult=stone;
  bool green=dye.g>dye.r*1.1 && dye.g>dye.b*1.22;
  bool red=dye.r>dye.g*1.75 && dye.b<.09;
  bool timber=red && dye.r<.48;
  bool plaster=dye.r>.55 && dye.b>.31;
  #ifdef USE_MAP
  mult=stone*.57+coarse.r*.55+texture2D(grain,uvw*.024).b*.94-.48;
  #else
  #ifdef WATERWAY
    vec2 waves=texture2D(grain,uvw*vec2(.082,.35)).gb-.51;
    float reflection=1.-normalize(cameraPosition-localPoint).y;
    dye=mix(vec3(.074,.303,.302),vec3(.31,.61,.64),reflection*.78+waves.x*.46);
    mult=waves.y*.64+coarse.b*.36+fine.r*.5;
  #else
  if (green) {
    mult=coarse.b*1.4+fine.b*1.55+fine.r;
    dye*=vec3(.84,.95,.9);
  } else if (timber) {
    vec2 grainUv=uvw*vec2(1.62,.09);
    grainUv.x+=.064*coarse.g+.017*sin(uvw.y*5.);
    mult=texture2D(grain,grainUv).g*1.65-.89+fine.r;
  } else if (plaster && surf.y<.6) {
    mult=stone*.44+coarse.r*.36-.18*(1.-smoothstep(.9,2.1,localPoint.y));
  } else if (surf.y>.97 && dye.r>.36 && dye.b>.18 && localPoint.y<4.4) {
    vec2 cell=uvw*vec2(.98,1.94);
    cell.x+=.5*mod(floor(cell.y),2.);
    vec2 v=abs(fract(cell)-.5);
    float e=max(v.x,v.y);
    float aa=max(.002,fwidth(e));
    float gap=smoothstep(.485-aa*.6,.497+aa*.6,e)*(1.-smoothstep(.04,.18,aa));
    mult=stone*.83+coarse.r*.56-gap*.34;
    dye*=vec3(.87,.92,.98);
  } else if (surf.y>.65 && dye.r<.15 && dye.b>dye.r && localPoint.y>3.) {
    vec2 ridge=vec2(localNormal.z,-localNormal.x);
    ridge=length(ridge)>.03?normalize(ridge):vec2(1.,0.);
    float u=dot(ridge,uvw)*31.4;
    mult=coarse.g+fine.r+.29*sin(u)*(1.-smoothstep(.2,2.,fwidth(u)));
  }
  #endif
  #endif
  #ifdef ROCK_WALL
    vec3 veins=texture2D(grain,uvw*vec2(.062,.025)).rgb-.52;
    mult+=veins.g*2.2+veins.b+coarse.r*.7;
    dye=mix(dye,dye*vec3(.43,.77,.48),smoothstep(-.03,.13,veins.b-coarse.r*.4));
  #endif
  #ifdef CANAL_STONE
    // 乌篷船视角中的水痕和瓦灰岩。高度来自同一局部米制水位，岸墙转角处保持连续。
    vec2 bank=localPoint.xz;
    vec2 weather=texture2D(grain,bank*.32+localPoint.y*.026).gb-.51;
    float y=localPoint.y+.37*weather.y+.09*fine.g;
    float damp=1.-smoothstep(.04,.76,y);
    float moss=(1.-smoothstep(.28,1.45,y))*smoothstep(.006,.155,.81*coarse.r+weather.x+.16*fine.r);
    dye=mix(dye,dye*vec3(.46,.59,.58),damp);
    dye=mix(dye,dye*vec3(.49,.74,.42),moss);
    mult+=.74*weather.x+.63*fine.b-.20*damp;
    mult-=.13*(1.-smoothstep(.1,.46,abs(y-.25)));
  #endif
  diffuseColor.rgb=dye*clamp(1.+mult,.33,1.72);
  #ifdef STREET_LIGHTS
    float glow=lampLevel;
  #else
    bool lantern=red && dye.r>.46 && dye.g<.115 && dye.b<.042;
    bool windowPane=!green && dye.r<.092 && dye.b>dye.r*1.26 && dye.g>dye.r*1.35 && surf.y<.015;
    float glow=float(lantern || windowPane);
  #endif
`

// 使用米制坐标投射石材、木纹与灰泥。重复开间的纹理跨模型接缝连续。
function enhance(material,texture,dark,{rock,water,street,canalStone}={}) {
  material.customProgramCacheKey=()=>canalStone?'canal-stone':rock?'stone-cliff':water?'street-water':street?'street':'heritage'
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:texture}
    shader.uniforms.night=dark
    const fields='varying vec3 localPoint, localNormal;\n'+(street?'#define STREET_LIGHTS\nvarying float lampLevel;\n':'')
    shader.vertexShader=fields+(street?'attribute float lightLevel;\n':'')+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalPoint=position;localNormal=normal;'+(street?'lampLevel=lightLevel;':''))
    shader.fragmentShader=fields+'uniform sampler2D grain; uniform float night;\n'+(canalStone?'#define CANAL_STONE\n':rock?'#define ROCK_WALL\n':water?'#define WATERWAY\n':'')+
      shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+pigment)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=night*glow*vec3(.73,.26,.045)*(.68+coarse.g);')
  }
}

// 专用低分辨率反射纹理只在近景启用。反射相机使用水面裁剪，波纹按米缩放。
function canalReflection(w,h,texture,dark) {
  const water=new Reflector(new T.PlaneGeometry(w,h),{textureWidth:512,textureHeight:320,multisample:0,shader:{
    uniforms:Reflector.ReflectorShader.uniforms,
    vertexShader:`
      uniform mat4 textureMatrix;
      varying vec4 mirror;
      varying vec2 coord;
      void main(){
        coord=position.xy;
        mirror=textureMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 mirror;
      varying vec2 coord;
      uniform sampler2D tDiffuse,grain;
      uniform float night, flow;
      void main(){
        vec2 ripple=texture2D(grain,coord*vec2(.08,.35)+flow*vec2(.013,.043)).gb-.51;
        ripple+=.4*(texture2D(grain,coord*vec2(.026,.064)-flow*vec2(.009,.027)).rg-.51);
        vec3 image=texture2D(tDiffuse,clamp(mirror.xy/mirror.w+ripple*vec2(.042,.114),.002,.998)).rgb;
        vec3 pool=vec3(.033,.182,.145)*(1.-.82*night);
        vec3 reflected=mix(pool,min(image,vec3(1.)),clamp(.3+ripple.x,.13,.53));
        gl_FragColor=vec4(reflected*(.97+ripple.y),1.);
        #include <colorspace_fragment>
      }`
  }})
  water.material.uniforms.grain={value:texture}
  water.material.uniforms.night=dark
  water.material.uniforms.flow={value:0}
  water.rotation.x=-Math.PI/2
  water.position.y=.036
  water.name='水面倒影'
  return water
}

export function finishes(model,id,extent,refresh,renderer,around,composeSigns) {
  const group=new T.Group()
  const loader=new T.TextureLoader()
  const surface=loader.load(new URL('../campus/assets/materials/surfaces.webp',import.meta.url).href,refresh)
  surface.wrapS=surface.wrapT=T.RepeatWrapping
  surface.anisotropy=4
  const sky=loader.load(new URL('../campus/assets/materials/sky.webp',import.meta.url).href,refresh)
  sky.colorSpace=T.SRGBColorSpace
  sky.wrapS=T.RepeatWrapping
  const dome=new T.Mesh(new T.SphereGeometry(1900,56,28).scale(-1,1,1),
    new T.MeshBasicMaterial({map:sky,depthWrite:false,fog:false}))
  dome.name='绍兴天空'
  if(model.userData.landscape)dome.scale.setScalar(2.45)
  dome.rotation.y=.454
  dome.renderOrder=8
  const dark={value:0}
  const lamps=streetLights(model.userData.landscape?.plan.lamps)
  if(lamps)group.add(lamps)
  if(model.userData.landscape){
    group.add(dressLand(model))
    const terrain=around?.getObjectByName('市域起伏、田园与河网')
    if(terrain)enhance(terrain.material,surface,dark)
  }
  let stoneMaterial
  for (const mesh of model.children) {
    if (!mesh.isMesh) continue
    const rock=/岩壁|洞门|采石遗迹/.test(mesh.name)
    const canalStone=id==='bazi'&&/驳岸|主孔|石月梁|西坡|辅桥|东南坡|东北坡/.test(mesh.name)
    if(canalStone){
      stoneMaterial??=mesh.material.clone()
      mesh.material=stoneMaterial
    }
    if (rock) mesh.material=mesh.material.clone()
    const street=mesh.geometry.hasAttribute('lightLevel')
    enhance(mesh.material,surface,dark,{rock,street,canalStone,water:street&&mesh.name==='水面'})
  }
  const notes=[...(model.userData.inscriptions||[])]
  if (id==='luxun') {
    group.add(studyScroll())
    const text=model.getObjectByName('景墙墨宝')
    if (text) text.visible=false
    notes.push({text:'鲁迅故里',x:101.354,y:6.01,z:33.65,w:4.78,h:1.36,yaw:Math.PI/2,color:'#282522'})
  }
  if(composeSigns&&notes.length)group.add(composeSigns(notes,lettering))
  else for (const note of notes) group.add(inscription(note))
  const trees=canopy(model)
  if (trees) group.add(trees)
  const hasWater=!['dayu','dafu','street'].includes(id)
  const reflection=hasWater && renderer.extensions.has('EXT_color_buffer_float') && canalReflection(...extent,surface,dark)
  if (reflection) group.add(reflection)
  group.rotation.y=model.rotation.y
  return {group,dome,update(camera,day,weather,near,time=0){
    dome.position.copy(camera.position)
    dome.material.color.setScalar(day?weather==='晴天'?1:.67:.048)
    dark.value=day?0:1
    if(lamps)lamps.visible=!day
    if (reflection) {
      reflection.visible=near
      reflection.material.uniforms.flow.value=time
    }
  },dispose(){
    if (reflection) reflection.getRenderTarget().dispose()
    surface.dispose()
  }}
}
