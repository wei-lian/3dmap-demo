import * as T from 'three'
import { places } from './places.js'
import { coverSampler, districtCover, paintFields } from './landscape.js'
import { waterSurfaceGLSL } from '../city-life/water-surface.js'

// Distances on the atlas are km. Mesh positions and sampling share the same grid.
function elevation(grid){
  return (x,z)=>{
    const X=T.MathUtils.clamp((x+72)/.375,0,383.999),Z=T.MathUtils.clamp((z+72)/.375,0,383.999)
    const i=Math.floor(X),j=Math.floor(Z),n=i+385*j
    const a=X-i,b=Z-j
    const h=(grid[n]*(1-a)+grid[n+1]*a)*(1-b)+(grid[n+385]*(1-a)+grid[n+386]*a)*b
    // Gentle relief exaggeration for the mountain ranges. Keep towns near grade.
    return h*.001+Math.max(0,h-65)*.0036
  }
}

export function surface(buffer,height){
  const [n]=new Uint32Array(buffer,0,2)
  const points=new Float32Array(buffer,8,2*n)
  const facets=new Uint32Array(buffer,8+8*n)
  const vertices=new Float32Array(3*n),uv=new Float32Array(2*n)
  for(let i=0;i<n;i++){
    const x=points[2*i],z=points[2*i+1]
    vertices.set([x,height(x,z),z],i*3)
    uv.set([.5+x/144,.5-z/144],i*2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setIndex(new T.BufferAttribute(facets,1))
  return geo
}

// Follow the same outline down to a solid, bevel-coloured map edge.
function edge(outline,height){
  const pos=[],colors=[],idx=[]
  const shape=new T.Shape()
  const levels=[new T.Color(0xb5d1bc),new T.Color(0x779e91),new T.Color(0x548681),new T.Color(0x295c5c)]
  for(let i=0;i<outline.length;i+=2){
    const x=outline[i]/1000,z=outline[i+1]/1000
    if(!i)shape.moveTo(x,-z)
    else shape.lineTo(x,-z)
    const h=height(x,z)
    for(const [j,y] of [h,h-.25,-1.85,-2.35].entries()){
      pos.push(x,y,z);colors.push(...levels[j].toArray())
      const k=2*i+j
      if(i&&j)idx.push(k-5,k-4,k,k-5,k,k-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  const group=new T.Group()
  group.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})))
  const shapeGeo=new T.ShapeGeometry(shape)
  shapeGeo.rotateX(-Math.PI/2)
  const base=new T.Mesh(shapeGeo,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x275d5c}))
  base.position.y=-2.35
  group.add(base)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=800
  const ctx=canvas.getContext('2d')
  ctx.beginPath()
  for(let i=0;i<outline.length;i+=2)ctx.lineTo(400+outline[i]/200,400+outline[i+1]/200)
  ctx.filter='blur(12px)';ctx.fill()
  const shadow=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),color:0x28545b,transparent:true,opacity:.4,depthWrite:false
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(1,-3.25,1.6)
  group.add(shadow)
  return group
}

function extent(points){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(let i=0;i<points.length;i+=2){
    x0=Math.min(x0,points[i]);x1=Math.max(x1,points[i])
    z0=Math.min(z0,points[i+1]);z1=Math.max(z1,points[i+1])
  }
  return [x0,z0,x1,z1]
}

// Keep the named paths for picking and highlighting; don't snap unrelated roads together.
export function streets(data){
  const result=new Map()
  for(const [name,rank,path] of data.names){
    const [x0,z0,x1,z1]=extent(path)
    const size=Math.hypot(x1-x0,z1-z0)
    const x=(x0+x1)/2000,z=(z0+z1)/2000
    const street=result.get(name)||{name,rank,size:0,paths:[]}
    if(size>street.size)Object.assign(street,{x,z,size,rank})
    street.paths.push(path)
    result.set(name,street)
  }
  // Treat touching fragments of the same street as a single destination.
  for(const road of result.values()){
    const contiguous=road.paths.filter(path=>{
      const [a,b,c,d]=extent(path)
      return Math.hypot((a+c)/2-road.x*1000,(b+d)/2-road.z*1000)<Math.max(1200,road.size)
    })
    const [a,b,c,d]=extent(contiguous.flat())
    road.x=(a+c)/2000;road.z=(b+d)/2000
    road.size=Math.hypot(c-a,d-b)
  }
  return [...result.values()].sort((a,b)=>a.rank-b.rank||b.size-a.size)
}

// A sliding transparent cartographic layer draped over the DEM. Only redraw after a
// meaningful change in scale or extent, and only process features within the window.
function overlay(data,texture){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const ctx=canvas.getContext('2d')
  const rectangle=new T.Vector3()
  const roads=Array.from({length:9},()=>[])
  const rivers=[[],[]]
  for(const [kind,p] of data.roads)roads[kind].push([...extent(p),p])
  for(const [kind,p] of data.streams)rivers[kind].push([...extent(p),p])
  const lakes=data.lakes.map(r=>[...extent(r[0]),r])
  const plots=data.plots.map(([kind,p])=>[...extent(p),p,kind])
  const zoning={industrial:'#cbd3cf',residential:'#eee9d8',commercial:'#ecddc3',retail:'#f3e7d2'}
  const lines=new T.CanvasTexture(canvas)
  lines.colorSpace=T.SRGBColorSpace
  lines.anisotropy=4
  const ground=new T.MeshBasicMaterial({map:texture})
  ground.onBeforeCompile=shader=>{
    shader.uniforms.atlas={value:lines}
    shader.uniforms.rect={value:rectangle}
    shader.vertexShader='varying vec2 vShaoxingMetres;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vShaoxingMetres = position.xz * 1000.0;
    `)
    shader.fragmentShader='varying vec2 vShaoxingMetres;\n'+waterSurfaceGLSL+'uniform sampler2D atlas; uniform vec3 rect;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 localUv = (vMapUv-rect.xy)*rect.z+0.5;
      if (all(greaterThanEqual(localUv, vec2(0.0))) && all(lessThanEqual(localUv, vec2(1.0)))) {
        vec4 ink = texture2D(atlas,localUv);
        float pixel = max(length(dFdx(vShaoxingMetres)), length(dFdy(vShaoxingMetres)));
        float water = cityWaterMask(ink.rgb);
        if (water > 0.01) ink.rgb *= mix(1.0, cityWaterSurface(vShaoxingMetres, pixel), water);
        diffuseColor.rgb = mix(diffuseColor.rgb,ink.rgb,ink.a);
      }`)
  }
  let cx,cz,side,lastKey
  function update(x,z,d,options,street,aspect){
    const span=Math.min(144,Math.pow(1.6,Math.ceil(Math.log(d*Math.max(1.7,aspect*1.18))/Math.log(1.6))))
    const detailed=span<=4.1&&!!data.coverAt
    const key=[span,detailed,options.roads,options.borders,street?.name].join(',')
    if(key===lastKey&&(side===144||Math.hypot(x-cx,z-cz)<side*.15))return
    lastKey=key
    cx=span===144?0:x;cz=span===144?0:z;side=span
    rectangle.set(.5+cx/144,.5-cz/144,144/span)
    const px=2048/(span*1000),left=(cx-span*.5)*1000,top=(cz-span*.5)*1000
    const right=left+span*1000,bottom=top+span*1000
    ctx.clearRect(0,0,2048,2048)
    ctx.lineCap='round';ctx.lineJoin='round'
    function path(p){
      ctx.moveTo((p[0]-left)*px,(p[1]-top)*px)
      for(let i=2;i<p.length;i+=2)ctx.lineTo((p[i]-left)*px,(p[i+1]-top)*px)
    }
    function visible([a,b,c,e]){return a<right&&c>left&&b<bottom&&e>top}
    function stroke(color,width){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
    }
    function trace(group){
      ctx.beginPath()
      for (const line of group)if(visible(line))path(line[4])
    }
    if(detailed){
      ctx.globalAlpha=span>3?.38:.76
      paintFields(ctx,left,top,span*1000,data.coverAt)
      ctx.globalAlpha=1
    }
    if(span<32)for(const plot of plots)if(visible(plot)){
      ctx.fillStyle=zoning[plot[5]]||'#e4ead6'
      ctx.beginPath();path(plot[4]);ctx.fill()
      if(detailed)stroke('#bfc8b0',Math.max(1,px*1.4))
    }
    ctx.fillStyle=detailed?'#63acae':'#59b3c2'
    for(const water of lakes)if(visible(water)){
      ctx.beginPath()
      for(const shore of water[4])path(shore)
      if(detailed){stroke('#90b17e',px*6);stroke('#c7cdac',px*2)}
      ctx.fill('evenodd')
    }
    trace(rivers[1]);stroke('#4ea7bc',Math.max(3,px*48))
    if(span<=95){trace(rivers[0]);stroke('#56acbf',Math.max(1.8,px*12))}
    if(options.roads){
        const colors=['#647277','#6d797c','#758084','#808a8b','#8e9693','#a1a59b','#b8b6a4','#b1b3a2','#777e7d']
      for(let i=8;i>=0;i--){
        if((span>110&&i>3&&i!==8)||(span>50&&i>=5&&i!==8)||(span>15&&i>=6&&i!==8))continue
        const w=Math.max([4.8,3.6,2.8,2,1.9,1.5,1.4,1.3,2][i],px*[27,23,20,16,11,7,3,4,7][i])
        trace(roads[i])
        if(detailed&&i<6){
          stroke('#b6b7a3',w+px*5)
          stroke('#e3deca',w+px*4)
          stroke('#77848a',w)
          stroke('#f5efdd',w-.45*px)
          stroke('#818c8e',w-1.05*px)
          if(px>1&&i<5){
            if(i>=3)ctx.setLineDash([3*px,4*px])
            stroke('#ffdc8d',Math.max(.62,.22*px))
            ctx.setLineDash([])
          }
          continue
        }
        if(i<4||span<50)stroke(i<2?'#b9b9a6':'rgba(143,139,111,.54)',w+(i<2?2:1))
        stroke(colors[i],w)
        if(i===8){
          ctx.setLineDash([6,6]);stroke('#f2f3eb',w*.5);ctx.setLineDash([])
        }
      }
    }
    if(options.borders){
      ctx.beginPath()
      for(const rings of Object.values(data.districts))for(const ring of rings)path(ring)
      stroke('rgba(255,255,240,.82)',4.6)
      ctx.setLineDash([8,5]);stroke('#417669',2.1);ctx.setLineDash([])
    }
    if(street){
      ctx.beginPath()
      for(const p of street.paths)path(p)
      stroke('#fff',13);stroke('#ba3923',8)
    }
    lines.needsUpdate=true
  }
  return {material:ground,update,dispose:()=>lines.dispose()}
}

export async function loadGeography(signal){
  const url='/shaoxing/'
  async function load(file){
    const r=await fetch(url+file,{signal})
    if(!r.ok)throw new Error(file)
    return file.endsWith('.json')?r.json():r.arrayBuffer()
  }
  const [data,raw,heights,map,plots,poi]=await Promise.all([load('city.json'),load('surface.bin'),load('height.bin'),
    new T.TextureLoader().loadAsync(url+'relief.webp'),load('landuse.json'),load('locations.json')])
  const locations=poi.filter(p=>!places.some(site=>site.name===p.name))
  data.plots=plots
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const height=elevation(new Uint16Array(heights))
  return {map,data,raw,height,locations,load}
}

export async function createTerrain(){
  const {map,data,raw,height,locations,load}=await loadGeography()
  // 植被只随近景加载。旧版静态资源缺失时仍可使用路网和建筑。
  const loadCover=async()=>{
    let sample
    try{sample=coverSampler(await load('cover.bin'))}
    catch(e){console.warn('未加载植被图层，沿用基础地表',e)}
    data.coverAt=districtCover(data.roads,sample)
  }
  data.heightAt=height
  const layer=overlay(data,map)
  const root=new T.Group()
  root.userData.heightAt=height
  root.add(new T.Mesh(surface(raw,height),layer.material),edge(data.outline,height))
  const names=streets(data)
  return {root,height,names,locations,load,loadCover,data,update:layer.update,dispose:layer.dispose}
}
