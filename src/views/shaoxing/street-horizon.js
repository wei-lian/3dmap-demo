import * as T from 'three'
import { landWindow, extent } from './street-plan.js'
import { landTexture, paintBanks } from './street-land.js'
import { districtDetails, districtMeshes } from './district-detail.js'

// 640 米步行区保持原始水平基准。区外从相同边界平缓过渡到市域高程。
export function streetHorizon(plan,data,buildings,blocks){
  const {x,z}=plan,limit=2240,step=32
  const area=landWindow(data,x,z,limit)
  const district=districtDetails(area,limit,buildings,blocks,plan.coverAt,extent)
  const {ctx,texture}=landTexture(x,z,2*limit,2560,plan.coverAt)
  paintBanks(ctx,area)
  // 远处仅在地表画阴影，避免增加实时阴影贴图的覆盖半径。
  ctx.fillStyle='rgba(32,55,42,.35)'
  for(const [a,b,h] of district.trees){
    ctx.beginPath();ctx.ellipse(a-h*.28,b-h*.34,h*.67,h*.41,.82,0,2*Math.PI);ctx.fill()
  }
  ctx.fillStyle='rgba(49,53,46,.27)'
  for(const [a,b,w,d,h,yaw] of district.houses){
    ctx.save();ctx.translate(a-h*.38,b-h*.42);ctx.rotate(-yaw)
    ctx.fillRect(-w*.55,-d*.55,w*1.1,d*1.1);ctx.restore()
  }
  const altitude=(a,b)=>{
    const elevated=(data.heightAt?.((a+x)/1000,(b+z)/1000)??0)*1000
    return elevated<=65?elevated:65+(elevated-65)/4.6
  }
  const base=altitude(0,0)
  const height=(a,b)=>{
    const weight=T.MathUtils.smoothstep(Math.max(Math.abs(a),Math.abs(b)),extent,1070)
    return .94+weight*(altitude(a,b)-base)
  }
  const ground=new T.BufferGeometry()
  const positions=[],uv=[],indices=[],n=limit*2/step
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
    const a=j*step-limit,b=i*step-limit
    positions.push(a,height(a,b),b)
    uv.push(j/n,1-i/n)
    if(i===n||j===n||Math.max(Math.abs(a+step/2),Math.abs(b+step/2))<extent)continue
    const k=i*(n+1)+j
    indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)
  }
  ground.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  ground.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  ground.setIndex(indices)
  ground.computeVertexNormals()
  const surface=new T.Mesh(ground,new T.MeshStandardMaterial({map:texture,roughness:.87}))
  surface.name='市域起伏、田园与河网'
  const root=districtMeshes(district,height)
  root.name='街区外围'
  root.add(surface)
  return root
}
