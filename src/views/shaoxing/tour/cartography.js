import * as T from 'three'
import { districts, project } from '../places.js'

// 经纬投影统一为千米，源折线仍保留米。缩放时只在跨级或移出窗口后重绘局部纹理。
function indexed(rows, polygon = false) {
  const features = []
  for (const row of rows) {
    const p = polygon ? row[0] : row[1]
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    for (let i=0;i<p.length;i+=2) {
      left=Math.min(left,p[i]);right=Math.max(right,p[i]);top=Math.min(top,p[i+1]);bottom=Math.max(bottom,p[i+1])
    }
    features.push({left,top,right,bottom,kind:polygon?0:row[0],paths:polygon?row:[p]})
  }
  return features
}

function spatial(data) {
  return {roads:indexed(data.roads),rivers:indexed(data.streams),lakes:indexed(data.lakes,true),plots:indexed(data.plots)}
}

function atlas(data,city,size,bounds,canvas,cache) {
  const {roads,rivers,lakes,plots}=bounds
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy=4
  const rect=new T.Vector3()
  let cx=0,cz=0,side,key
  const heat=city.themes.find(t=>t.rank==='population')?.counts || []
  function draw(x,z,span,layers,area) {
    const major=layers.includes('traffic'),population=layers.includes('population')
    const state=[span,area,major,population].join('/')
    if (key===state && (side===144||Math.hypot(cx-x,cz-z)<span*.14)) return
    const sheet=!area&&!major&&!population&&cache?.get(span)
    if(sheet&&Math.hypot(sheet.x-x,sheet.z-z)<span*.14) {
      key=state;side=span;cx=sheet.x;cz=sheet.z
      rect.set(.5+cx/144,.5-cz/144,144/span)
      ctx.clearRect(0,0,size,size)
      ctx.drawImage(sheet.bitmap,0,0)
      texture.needsUpdate=true
      return
    }
    key=state;side=span;cx=span===144?0:x;cz=span===144?0:z
    rect.set(.5+cx/144,.5-cz/144,144/span)
    const scale=size/(span*1000), left=(cx-span*.5)*1000,top=(cz-span*.5)*1000
    const right=left+span*1000,bottom=top+span*1000
    const visible=p=>p.left<right&&p.right>left&&p.top<bottom&&p.bottom>top
    const line=path=>{
      ctx.moveTo((path[0]-left)*scale,(path[1]-top)*scale)
      for(let i=2;i<path.length;i+=2)ctx.lineTo((path[i]-left)*scale,(path[i+1]-top)*scale)
    }
    const stroke=(color,width)=>{
      ctx.lineWidth=width
      ctx.strokeStyle=color
      ctx.stroke()
    }
    const trace=group=>{
      ctx.beginPath()
      group.forEach(item=>item.paths.forEach(line))
    }
    ctx.clearRect(0,0,size,size)
    ctx.lineJoin='round';ctx.lineCap='round'
    if (span<60) {
      for(const plot of plots) if(visible(plot)){
        trace([plot])
        ctx.fillStyle=plot.kind==='industrial'?'#46789888':'#477f9566'
        ctx.fill()
      }
    }
    if(area && data.districts[area]){
      ctx.beginPath()
      data.districts[area].forEach(line)
      ctx.fillStyle='#3cd5cc46';ctx.fill('evenodd')
      stroke('#33fff74d',12);stroke('#9cfff7',2.2)
    }
    for (const lake of lakes) if(visible(lake)){
      trace([lake]);ctx.fillStyle='#1088b9';ctx.fill('evenodd')
    }
    const water=rivers.filter(visible)
    trace(water.filter(p=>p.kind))
    stroke('#229bce',Math.max(3,scale*48))
    trace(water.filter(p=>!p.kind))
    stroke('#24a6cfad',Math.max(1.35,scale*12))
    const streets=roads.filter(visible)
    const ink=['#ffcb78','#ffda88','#9be4eb','#79cccc','#65a6bc','#6d9aaf','#5098a6','#7b9ba6','#89a7c1']
    const widths=[5.5,4.4,3.2,2.25,1.55,1.2,1,1,2.3]
    for (let rank=8;rank>=0;rank--) {
      if(rank!==8 && (span>70&&rank>4||span>20&&rank>5))continue
      trace(streets.filter(p=>p.kind===rank))
      const width=Math.max(widths[rank],scale*[23,21,17,14,8,6,3,4,7][rank])
      const highway=major&&rank<3
      const color=highway?'#ffca70':ink[rank]
      if(rank<3) stroke(color+'33',width+5)
      if(rank===8)ctx.setLineDash([7,5])
      stroke(color+(highway?'ff':rank<=1?'cf':rank<4?'93':'73'),width*(highway?1.5:1))
      ctx.setLineDash([])
    }
    if(population && heat.length) {
      const max=Math.max(...heat)
      // 区县总量不能外推成街道统计。放大时减弱色带，保留下方水系和路网。
      ctx.save()
      ctx.globalAlpha=.22+.67*T.MathUtils.smoothstep(span,10,78)
      for (const district of districts) {
        const count=heat[city.districts.indexOf(district.name)]
        if(!count)continue
        const [a,b]=project(district),u=(a*1000-left)*scale,v=(b*1000-top)*scale
        const radius=scale*(5000+12500*count/max)
        const gradient=ctx.createRadialGradient(u,v,0,u,v,radius)
        for (const [where,color] of [[0,'#ff6b40f5'],[.28,'#ffae45d7'],[.6,'#ffc9748a'],[1,'#ffb33c00']])gradient.addColorStop(where,color)
        ctx.fillStyle=gradient;ctx.fillRect(u-radius,v-radius,2*radius,2*radius)
      }
      ctx.restore()
    }
    ctx.beginPath()
    for (const rings of Object.values(data.districts))rings.forEach(line)
    stroke('#8bd8ecc0',2.2)
    ctx.beginPath();line(data.outline)
    stroke('#0aaec840',30)
    stroke('#29cbe594',11)
    stroke('#a3ffff',4.3)
    texture.needsUpdate=true
  }
  return {texture,rect,draw}
}

// 建模工作线程复用同一份地理数据，按路线中心预绘 6 级路网。
// 手动移动、切图层或不支持 OffscreenCanvas 时继续使用实时绘制。
const localSize=1536
export function warmAtlas(data,origin,deliver) {
  if(typeof OffscreenCanvas==='undefined')return
  const canvas=new OffscreenCanvas(localSize,localSize)
  const detail=atlas(data,{themes:[]},localSize,spatial(data),canvas)
  for(const span of [64,32,16,8,4,2]){
    detail.draw(origin[0]/1000,origin[1]/1000,span,[],'')
    deliver(span,canvas.transferToImageBitmap())
  }
  detail.texture.dispose()
}

export function cartography(geo,city,origin) {
  const cache=new Map(),bounds=spatial(geo.data)
  const overview=atlas(geo.data,city,2048,bounds,document.createElement('canvas'))
  const detail=atlas(geo.data,city,localSize,bounds,document.createElement('canvas'),cache)
  function addMap({span,bitmap}) {
    cache.get(span)?.bitmap.close()
    cache.set(span,{x:origin[0]/1000,z:origin[1]/1000,bitmap})
  }
  const uniforms={
    relief:{value:geo.map}, overview:{value:overview.texture}, detail:{value:detail.texture},
    rect:{value:detail.rect}, detailMix:{value:0}
  }
  const material=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 vMap;
      varying float h;
      void main(){
        vMap=uv; h=position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vMap;
      varying float h;
      uniform sampler2D relief,overview,detail;
      uniform vec3 rect;
      uniform float detailMix;
      void main(){
        // 山地明暗来自原始地形晕渲。色带在显示空间混合以保持细路清晰。
        vec3 base=texture2D(relief,vMap).rgb;
        float slope=clamp(.12+base.g*.65+base.r*.35,0.,1.);
        vec3 ink=mix(vec3(.016,.124,.216),vec3(.158,.445,.522),slope);
        ink+=vec3(.012,.125,.116)*clamp(h*.84,0.,1.);
        float alt=h*3.;
        float stepW=max(.018,fwidth(alt));
        ink+=.035*(1.-smoothstep(.0,stepW,abs(fract(alt)-.5)))*(1.-smoothstep(.26,.68,stepW));
        vec4 roads=texture2D(overview,vMap);
        vec2 local=(vMap-rect.xy)*rect.z;
        if(detailMix>0. && max(abs(local.x),abs(local.y))<.5) {
          float alpha=1.-smoothstep(.405,.5,max(abs(local.x),abs(local.y)));
          roads=mix(roads,texture2D(detail,local+.5),alpha*detailMix);
        }
        gl_FragColor=vec4(mix(ink,roads.rgb,roads.a),1.);
      }`
  })
  function update(x,z,d,aspect,layers,area){
    overview.draw(0,0,144,layers,area)
    const span=2**Math.ceil(Math.log2(d*Math.max(1.5,aspect*1.16)))
    uniforms.detailMix.value=span>64?0:1-T.MathUtils.smoothstep(d,28,49)
    if(!uniforms.detailMix.value)return
    detail.draw(x,z,span,layers,area)
  }
  function dispose(){
    for(const {bitmap} of cache.values())bitmap.close()
    cache.clear()
    overview.texture.dispose();detail.texture.dispose();geo.map.dispose()
  }
  return {material,update,dispose,addMap}
}
