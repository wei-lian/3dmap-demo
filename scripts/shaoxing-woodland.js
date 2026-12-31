// 从已有地类栅格生成绍兴远景林冠。坐标与市域建筑数据同为米。
import { readFileSync, writeFileSync } from 'node:fs'
import { coverSampler, noise } from '../src/views/shaoxing/landscape.js'
import { reserved } from '../src/views/shaoxing/local-sites.js'

const dir = new URL('../public/shaoxing/', import.meta.url)
const read = name => readFileSync(new URL(name, dir))
const city = JSON.parse(read('city.json'))
const coverBytes = read('cover.bin')
const cover = coverSampler(coverBytes.buffer.slice(coverBytes.byteOffset,coverBytes.byteOffset+coverBytes.byteLength))
const bin = read('blocks.bin'), homes = JSON.parse(read('buildings.json'))
const cell = 256, obstructions = new Map()
function register(l, t, r, b, item) {
  for (let x=Math.floor(l/cell); x<=Math.floor(r/cell); x++) {
    for (let z=Math.floor(t/cell); z<=Math.floor(b/cell); z++) {
      const key=x+','+z
      if (!obstructions.has(key)) obstructions.set(key, [])
      obstructions.get(key).push(item)
    }
  }
}
function segment(ax, az, bx, bz, margin) {
  register(Math.min(ax,bx)-margin,Math.min(az,bz)-margin,Math.max(ax,bx)+margin,Math.max(az,bz)+margin,
    (x,z) => {
      const dx=bx-ax,dz=bz-az, d=dx*dx+dz*dz
      const t=d?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/d)):0
      return (x-ax-t*dx)**2+(z-az-t*dz)**2<margin**2
    })
}
for (const [rank,path] of city.roads) {
  const width=[6,6,5.85,5,3.8,2.85,1.72,2.05,1.68][rank] || 4
  for(let i=2;i<path.length;i+=2)segment(path[i-2],path[i-1],path[i],path[i+1],width+24)
}
for (const [rank,path] of city.streams) {
  for(let i=2;i<path.length;i+=2)segment(path[i-2],path[i-1],path[i],path[i+1],rank?42:28)
}
function inRing(r,x,z) {
  let inside=false
  for(let i=0,j=r.length-2;i<r.length;j=i,i+=2) {
    if((r[i+1]>z)!==(r[j+1]>z) && x<r[i]+(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1]))inside=!inside
  }
  return inside
}
for (const rings of city.lakes) {
  const outer=rings[0]
  if(outer.length<6)continue
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(let i=0;i<outer.length;i+=2){l=Math.min(l,outer[i]);r=Math.max(r,outer[i]);t=Math.min(t,outer[i+1]);b=Math.max(b,outer[i+1])}
  register(l-10,t-10,r+10,b+10,(x,z)=>inRing(outer,x,z)&&!rings.slice(1).some(h=>inRing(h,x,z)))
  for(const ring of rings)for(let i=2;i<ring.length;i+=2)segment(ring[i-2],ring[i-1],ring[i],ring[i+1],24)
}
function building(x,z,r) {
  register(x-r,z-r,x+r,z+r,(a,b)=>(a-x)**2+(b-z)**2<r*r)
}
for(let i=0;i<bin.length;i+=16)building(bin.readInt32LE(i),bin.readInt32LE(i+4),Math.hypot(bin[i+8],bin[i+9])/2+24)
for(const [,p] of homes){
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(let i=0;i<p.length;i+=2){l=Math.min(l,p[i]);r=Math.max(r,p[i]);t=Math.min(t,p[i+1]);b=Math.max(b,p[i+1])}
  building((l+r)/2,(t+b)/2,Math.hypot(r-l,b-t)/2+24)
}

const records=[], step=152, outline=city.outline
// 扫描行政边界，避免在市界外生成树冠。位置扰动由绝对坐标决定。
for(let j=Math.floor(-72000/step);j<72000/step;j++) {
  const z0=(j+.5)*step, crossings=[]
  for(let i=0,k=outline.length-2;i<outline.length;k=i,i+=2) {
    const a=outline[i],b=outline[i+1],c=outline[k],d=outline[k+1]
    if((b>z0)!==(d>z0))crossings.push(a+(c-a)*(z0-b)/(d-b))
  }
  crossings.sort((a,b)=>a-b)
  for(let n=0;n+1<crossings.length;n+=2)for(let i=Math.ceil(crossings[n]/step);i*step<crossings[n+1];i++) {
    const x=(i+(noise(i,j)-.5)*.58)*step,z=z0+(noise(j,i+97)-.5)*step*.58
    if(x<crossings[n]+36||x>crossings[n+1]-36||cover(x,z)!==1||reserved(x/1000,z/1000,.036))continue
    const near=obstructions.get(Math.floor(x/cell)+','+Math.floor(z/cell))
    if(near?.some(test=>test(x,z)))continue
    records.push([Math.round(x),Math.round(z),9+Math.floor(noise(i+16,j)*6),
      145+Math.floor(noise(j-3,i)*52),Math.floor(noise(i,j-84)*4),Math.floor(noise(i+83,j)*256)])
  }
}
const out=Buffer.alloc(records.length*12)
for(const [i,[x,z,h,w,c,yaw]] of records.entries()){
  const at=i*12
  out.writeInt32LE(x,at);out.writeInt32LE(z,at+4)
  out[at+8]=h;out[at+9]=w;out[at+10]=c;out[at+11]=yaw
}
writeFileSync(new URL('woodland.bin',dir),out)
console.log('绍兴远景林冠',records.length,'组，',out.length,'字节')
