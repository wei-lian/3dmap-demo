// 与地形同一 144 km 范围。只保存每段的起始像元和地类，不展开整幅栅格。
export function coverSampler(buffer) {
  const bytes=new DataView(buffer), runs=new Uint32Array(bytes.byteLength)
  let start=0,count=0
  for(let i=0;i<bytes.byteLength;){
    const byte=bytes.getUint8(i++)
    runs[count++]=start*4+(byte&3)
    const n=byte>>>2 || bytes.getUint16(i,true)
    if(byte<4)i+=2
    if(!n)throw new Error('无效植被数据')
    start+=n
  }
  if(start!==9000*9000)throw new Error('植被数据范围不完整')
  // 0 未标注，1 林地，2 农田，3 草地或湿地。坐标单位为米。
  return (x,z)=>{
    if(x< -72000||x>=72000||z< -72000||z>=72000)return 0
    const cell=Math.floor(x/16+4500)+9000*Math.floor(z/16+4500)
    let lo=0,hi=count
    while(hi-lo>1){
      const mid=(lo+hi)>>>1
      if((runs[mid]>>>2)>cell)hi=mid
      else lo=mid
    }
    return runs[lo]&3
  }
}

// 未标注地类的街区用周边两公里的路网密度区分城镇与乡野，不覆盖已知林地、田地。
export function districtCover(roads,sample) {
  const grid=new Float32Array(360*360)
  const cell=v=>Math.floor(v/400)+180
  for(const [rank,p] of roads){
    if(rank<2||rank>7)continue
    for(let i=2;i<p.length;i+=2){
      const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1]
      const length=Math.hypot(dx,dz),steps=Math.ceil(length/220)
      for(let j=0;j<steps;j++){
        const f=(j+.5)/steps,a=cell(p[i-2]+dx*f),b=cell(p[i-1]+dz*f)
        if(a>=0&&b>=0&&a<360&&b<360)grid[b*360+a]+=length/steps
      }
    }
  }
  const urban=new Uint8Array(grid.length)
  for(let i=2;i<358;i++)for(let j=2;j<358;j++){
    let length=0
    for(let z=i-2;z<=i+2;z++)for(let x=j-2;x<=j+2;x++)length+=grid[z*360+x]
    if(length>22500)urban[i*360+j]=4
  }
  return (x,z)=>{
    const i=cell(x),j=cell(z)
    if(i<0||j<0||i>=360||j>=360)return 0
    return sample?.(x,z)||urban[j*360+i]
  }
}

// 按米制坐标固定图案，平移和从市域进入街道时保持同一片田地的纹理。
export function noise(x,z) {
  let n=Math.imul(x,374761393)+Math.imul(z,668265263)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}

const crops=['#a9b971','#95b268','#b2c17e','#bac584','#a4b86b','#cebf79','#91ac6d','#b3bc73','#babe75']
const mix=(a,b,k)=>[a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])]
const c=Math.cos(.29),s=Math.sin(.29)

// 倾斜的田块共享边线。窄田埂、种植行和土路在像素不足时逐级省略。
export function paintFields(ctx,left,top,span,coverAt) {
  const px=ctx.canvas.width/span, x=left+span/2,z=top+span/2
  const col=Math.floor((x*c+z*s)/107),row=Math.floor((z*c-x*s)/81)
  const rx=Math.ceil(span*.64/107)+1,rz=Math.ceil(span*.64/81)+1
  const corner=(i,j)=>{
    const u=i*107+(noise(i,j)-.5)*33,v=j*81+(noise(j,-i)-.5)*23
    return [u*c-v*s,u*s+v*c]
  }
  ctx.save()
  ctx.setTransform(px,0,0,px,-left*px,-top*px)
  ctx.fillStyle='#94aa6b'
  ctx.fillRect(left,top,span,span)
  ctx.lineJoin='round'
  for(let i=col-rx;i<=col+rx;i++)for(let j=row-rz;j<=row+rz;j++){
    const a=corner(i,j),b=corner(i+1,j),d=corner(i+1,j+1),e=corner(i,j+1)
    if(a[0]>left+span+65||a[0]<left-150||a[1]>top+span+16||a[1]<top-154)continue
    const seed=noise(i+71,j)
    const pts=seed>.63?[b,d,e,a]:[a,b,d,e]
    const n=2+Math.floor(3*noise(i,j-20))
    let [l,r]=[pts[0],pts[1]]
    for(let k=0;k<n;k++){
      const h=noise(i*7+k,j)
      const f=k+1===n?1:(k+.8+.4*h)/n
      const u=mix(pts[0],pts[3],f),v=mix(pts[1],pts[2],f)
      const kind=coverAt?.(...mix(l,v,.5))
      const meadow=kind===3||(!kind&&seed<.16)
      if(kind===4)ctx.fillStyle=h>.42?'#a9bf8d':'#b5c796'
      else if(kind===1)ctx.fillStyle=h>.52?'#729363':'#809c67'
      else if(meadow)ctx.fillStyle=h>.4?'#9eb67b':'#a6bc7d'
      else ctx.fillStyle=crops[Math.floor(h*crops.length)]
      ctx.beginPath();ctx.moveTo(...l);ctx.lineTo(...r);ctx.lineTo(...v);ctx.lineTo(...u);ctx.closePath()
      ctx.fill()
      ctx.lineWidth=kind===1||meadow?1.6:.92
      ctx.strokeStyle=kind===1||kind===4||meadow?ctx.fillStyle:'#859857'
      ctx.stroke()
      if(kind===4){
        ctx.lineWidth=k?1.6:3.6
        ctx.strokeStyle='#d9d4b9'
        ctx.beginPath();ctx.moveTo(...l);ctx.lineTo(...r)
        if(!k)ctx.lineTo(...v)
        ctx.stroke()
      }else if(kind!==1&&!meadow){
        if(px>.7){
          ctx.strokeStyle='rgba(71,97,47,.25)'
          ctx.lineWidth=.36
          ctx.beginPath()
          const steps=Math.floor(Math.hypot(l[0]-u[0],l[1]-u[1])/(1.05+h*.85))
          for(let m=1;m<steps;m++){
            ctx.moveTo(...mix(l,u,m/steps));ctx.lineTo(...mix(r,v,m/steps))
          }
          ctx.stroke()
        }
        ctx.strokeStyle=k?'#d1c990':'#c6bb8c'
        ctx.lineWidth=k?.43:1.26
        ctx.beginPath();ctx.moveTo(...l);ctx.lineTo(...r)
        if(seed<.36)ctx.lineTo(...v)
        ctx.stroke()
      }
      l=u;r=v
    }
  }
  ctx.restore()
}
