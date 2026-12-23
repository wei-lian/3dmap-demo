import * as T from 'three'
import { unit } from './buildings.js'

// 每片玻璃的四角在 glTF 中保留独立法线。按实际朝向计算米制坐标，兼容箱体和弧形门廊。
// 共用原索引和顶点，不影响拾取、剖面与漫游分区。
export function paneCoordinates(geometry){
  const {position:p,normal:n}=geometry.attributes
  const idx=geometry.index?.array
  const panes=new T.BufferAttribute(new Float32Array(p.count*4),4)
  geometry.setAttribute('pane',panes)
  if(!idx)return
  for(let i=0;i+5<idx.length;i+=6){
    const a=idx[i],nx=n.getX(a),nz=n.getZ(a)
    if(Math.abs(n.getY(a))>.05)continue
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(let k=i;k<i+6;k++){
      const j=idx[k],u=p.getX(j)*nz-p.getZ(j)*nx,y=p.getY(j)
      left=Math.min(left,u)
      right=Math.max(right,u)
      bottom=Math.min(bottom,y)
      top=Math.max(top,y)
    }
    const w=right-left,h=top-bottom
    // 保留窄横梁、灯带、金属装饰的原材质。
    if(h<.52*unit||w<.65*unit)continue
    for(let k=i;k<i+6;k++){
      const j=idx[k],u=p.getX(j)*nz-p.getZ(j)*nx
      panes.setXYZW(j,(u-left)/w,(p.getY(j)-bottom)/h,w/unit,h/unit)
    }
  }
}

const varyings=`
  varying vec4 vPane;
  varying vec3 vPanePos;
  varying vec3 vPaneNormal;
`
const coordinates=`
  mat4 toWorld = modelMatrix;
  #ifdef USE_INSTANCING
    toWorld = toWorld * instanceMatrix;
  #endif
  vPanePos = (toWorld * vec4(transformed,1.)).xyz;
  vPaneNormal = mat3(toWorld) * normal;
  vPane = pane;
`

// 沿视线推算窗洞后的侧墙、顶棚和帘布。远处只保留冷暖和明暗变化，淡出窄边框。
const glazing=`
  vec2 span = vPane.zw;
  vec2 uv = vPane.xy;
  vec2 panel = max(vec2(1.),floor(span/vec2(3.9,4.8)+.5));
  vec2 bay = fract(uv*panel);
  vec2 sizeM = span / panel;
  vec2 pixelM = max(fwidth(uv)*span,vec2(.001));
  if(span.x>0. && span.y>0.){
    vec3 eye = cameraPosition-vPanePos;
    float depth = max(length(eye),.01);
    vec3 view = eye/depth;
    vec3 face = normalize(vPaneNormal);
    vec3 across = vec3(face.z,0.,-face.x);
    float incidence = max(.05,dot(face,view));
    float edge = 1.-incidence;
    float reflectivity = edge*edge;
    float nearDetail = 1.-smoothstep(48.,112.,depth);
    float sky = smoothstep(-.08,.31,-view.y);
    vec3 haze = mix(vec3(.033,.060,.059),vec3(.22,.338,.427),sky);
    haze *= mix(.046,1.,paneDay);
    outgoingLight = mix(outgoingLight,haze,(.13+.4*reflectivity)*(.28+.72*paneDay));
    if(nearDetail>.0){
      vec2 sight = vec2(dot(view,across),view.y) / incidence;
      vec2 borders = min(bay,1.-bay) * sizeM;
      vec2 limits = smoothstep(.026-pixelM*.52,.052+pixelM*.52,borders);
      float rail = (1.-min(limits.x,limits.y))*(1.-smoothstep(.04,.19,max(pixelM.x,pixelM.y)));
      vec2 penetration = clamp(bay-sight*.16/max(sizeM,vec2(.4)),0.,1.);
      float recess = smoothstep(0.,.083,min(min(penetration.x,1.-penetration.x),min(penetration.y,1.-penetration.y)));
      vec3 tone = outgoingLight;
      if(sizeM.y>1.3){
        // 在同一窗格的每个像素使用同一个种子，移动镜头时窗帘不会跳动。
        vec3 corner = vPanePos-(across*bay.x*sizeM.x+vec3(0.,bay.y*sizeM.y,0.))*${unit};
        float seed = fract(dot(floor(corner*1.9+.333),vec3(.167,.351,.763)));
        vec2 ray = sight / max(vec2(.7),sizeM);
        vec2 wallHit = mix(1.-bay,bay,step(vec2(0.),ray))/max(abs(ray),vec2(.00001));
        float distIn = min(min(wallHit.x,wallHit.y),3.9);
        vec2 back = bay-ray*distIn;
        float ceiling = smoothstep(.946,1.,back.y);
        float sideWall = 1.-smoothstep(.018,.13,min(back.x,1.-back.x));
        float lamp = (1.-smoothstep(.10,.18,abs(fract(distIn*.506+.03)-.5)))*
                     (1.-smoothstep(.28,.38,abs(back.x-.5))) * ceiling;
        float divider = 1.-smoothstep(.016,.045,abs(back.x-.65));
        tone *= .77+.13*sideWall+.22*ceiling+.2*back.y-.13*divider;
        tone += vec3(.122,.134,.142)*lamp*(.47+.5*seed);
        if(seed>.42 && sizeM.x>1.34){
          float cloth = penetration.x*sizeM.x;
          float pleat = cos(cloth*49.);
          float curtain = 1.-smoothstep(.02,.05,cloth-(seed-.37)*.98-.036*penetration.y);
          float shade = .82+.08*pleat+.08*cos(cloth*23.);
          tone = mix(tone,(tone*.69+vec3(.21,.19,.164)*(.18+.82*paneDay))*shade,curtain*.76);
        }
        if(seed<.16){
          float part = smoothstep(.49+seed*2.,.505+seed*2.,penetration.y);
          tone = mix(tone,tone*.53+vec3(.101,.117,.121)*(.15+.85*paneDay),part);
        }
      }
      tone *= mix(.4,1.,recess)*(.76+.24*smoothstep(.0,.24,borders.y));
      tone = mix(tone,haze,(.08+.2*reflectivity)*paneDay);
      vec3 trim = mix(vec3(.017,.021,.025),vec3(.19,.218,.217),paneDay);
      outgoingLight = mix(outgoingLight,mix(tone,trim,rail),nearDetail);
    }
  }
`

export function windowMaterials(){
  const day={value:0}
  const glass=new T.MeshLambertMaterial({vertexColors:true})
  const light=new T.MeshBasicMaterial({vertexColors:true})
  for(const material of [glass,light]){
    material.customProgramCacheKey=()=> 'nanshan-panes'
    material.onBeforeCompile=shader=>{
      shader.uniforms.paneDay=day
      shader.vertexShader='attribute vec4 pane;\n'+varyings+shader.vertexShader
        .replace('#include <project_vertex>',coordinates+'\n#include <project_vertex>')
      shader.fragmentShader='uniform float paneDay;\n'+varyings+shader.fragmentShader
        .replace('#include <opaque_fragment>',glazing+'\n#include <opaque_fragment>')
    }
  }
  function daylight(isDay){
    day.value=isDay?1:0
    glass.color.set(isDay?'#f0faff':'#a4c3db')
    if(isDay)light.color.set('#849eae')
    else light.color.setRGB(2.75,1.86,1.05)
  }
  return {glass,light,daylight,dispose(){glass.dispose();light.dispose()}}
}
