import * as T from 'three'

import { blend, distance, randomStream, approach, housingRows, inBelt, bank, townPlan } from './district-layout.js'
import { neighborhood } from './nanshan/neighborhood.js'
import { streetModel, edgeFeatures } from './nanshan/street-model.js'
import { avenuePlanting, homeFor, plotHouse } from './site-plan.js'
const at = ([x,z],h) => [x,h,z]

// 门窗按实际墙长、层数重复，只需两张小型昼夜贴图。
function windows(day){
  const size=256, pixels=new Uint8Array(size*size*4), random=randomStream(911)
  for(let row=0;row<16;row++)for(let col=0;col<16;col++){
    const lit=random()<.23, warm=random()<.55
    const pane=day?[77,111,138]:lit?(warm?[254,199,126]:[146,208,251]):[23,42,65]
    const wall=day?[189,198,201]:[52,77,103]
    const variation=.77+.23*random()
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const glass=x>=3&&x<=12&&x!==8&&y>=4&&y<=12
      const shade=glass?variation*(.86+y*.012):y<2||y===13?.74:1
      const color=glass?pane:wall
      const i=4*((row*16+y)*size+col*16+x)
      for(let k=0;k<3;k++)pixels[i+k]=color[k]*shade
      pixels[i+3]=255
    }
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// 同材质的四边形合并，避免为每一幢配景建筑、每一扇窗或每段标线单独发起绘制。
function surfaces(){
  const positions=[], colors=[], indices=[], uvs=[]
  const tint=new T.Color()
  function quad(a,b,c,d,color,brightness=1,uv){
    const i=positions.length/3
    tint.set(color).multiplyScalar(brightness)
    positions.push(...a,...b,...c,...d)
    for(let n=0;n<4;n++)colors.push(tint.r,tint.g,tint.b)
    indices.push(i,i+1,i+2,i,i+2,i+3)
    if(uv)uvs.push(...uv)
  }
  function strip(a,b,y,width,color,offset=0){
    const len=distance(a,b)
    if(len<.01)return
    const dx=(a[1]-b[1])/len,dz=(b[0]-a[0])/len
    const edge=(p,s)=>[p[0]+dx*s,y,p[1]+dz*s]
    const l=offset-width/2,r=offset+width/2
    quad(edge(a,l),edge(a,r),edge(b,r),edge(b,l),color)
  }
  function mesh(name,parent,material){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    if(uvs.length)geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    geometry.setIndex(indices)
    if(!material.isMeshBasicMaterial)geometry.computeVertexNormals()
    const obj=new T.Mesh(geometry,material)
    obj.name=name
    parent.add(obj)
    return obj
  }
  return {quad,strip,mesh}
}

function house(walls,roofs,site,floors,pitched,random){
  const wallColor=['#eaf4ff','#efebdc','#98b2cb','#bbc8cf','#d3dbe6'][Math.floor(random()*5)]
  const roofColor=pitched?'#4d626c':floors>7?'#718c9d':'#678296'
  const h=floors*10+1
  for(let i=0;i<4;i++){
    const a=site[i], b=site[(i+1)%4]
    const u=Math.floor(random()*16)/16,v=Math.floor(random()*16)/16
    const w=Math.max(2,Math.round(distance(a,b)/8))/16
    walls.quad(at(a,-1),at(a,h),at(b,h),at(b,-1),wallColor,[.69,.63,.97,.85][i],
      [u,v,u,v+floors/16,u+w,v+floors/16,u+w,v])
  }
  const [a,b,c,d]=site.map(p=>at(p,h))
  if(pitched){
    const l=blend(site[0],site[3],.5), r=blend(site[1],site[2],.5)
    const p=at(blend(l,r,.1),h+9), q=at(blend(l,r,.9),h+9)
    roofs.quad(a,p,q,b,roofColor)
    roofs.quad(d,c,q,p,roofColor)
    roofs.quad(a,d,p,p,roofColor)
    roofs.quad(c,b,q,q,roofColor)
  }else{
    roofs.quad(a,d,c,b,roofColor)
    const p=blend(site[0],site[3],.5),q=blend(site[1],site[2],.5)
    const depth=distance(site[0],site[3])
    roofs.strip(blend(p,q,.09),blend(p,q,.91),h+.45,depth*.74,'#516878')
    roofs.strip(blend(p,q,.16),blend(p,q,.4),h+.9,depth*.35,'#94a7b2')
    if(floors>5)roofs.strip(blend(p,q,.56),blend(p,q,.84),h+.9,depth*.4,'#375471')
  }
}

// 外圈山脊沿地平线逐渐升起，遮住远景道路的截断处。
function ridges(land){
  const vertex=(i,j)=>{
    const a=i*Math.PI/96, r=3010+j*196+194*Math.sin(5*a)+117*Math.sin(11*a+.43)
    const peak=1+.34*Math.sin(9*a+j*.34)+.22*Math.cos(17*a-j*.5)+.1*Math.sin(36*a)
    const height=j===0?-8:peak*(.55+.45*Math.sin(a+.33)**2)*(j*58+84*Math.sin(j*1.31))
    return [570+r*Math.cos(a),height,422+r*Math.sin(a)]
  }
  for(let j=0;j<12;j++)for(let i=0;i<192;i++){
    land.quad(vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1),j<4?'#3e6d62':'#3f636c',1-j*.026)
  }
}

function lampHalos(positions){
  const size=32, pixels=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const r=Math.hypot(i%size-15.5,Math.floor(i/size)-15.5)/16
    const glow=Math.max(0,1-r)
    pixels.set([255,188,101,Math.round(255*(.54*glow**3+.46*glow**22))],i*4)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const material=new T.PointsMaterial({map,size:54,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const lights=new T.Points(geometry,material)
  lights.name='沿路灯晕'
  return lights
}

// 接驳街和校门广场使用与插画一致的街角和房屋基底。
function campusEdge(campus,{land,streets,tree,houseAt,lamp,random,water},edge){
  const decorate=edge && streetModel(campus,streets)
  for(const route of approach(campus))for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],len=distance(a,b),width=decorate ? decorate(route,i) : 14
    const nx=(a[1]-b[1])/len,nz=(b[0]-a[0])/len
    if(!decorate){
      const from=blend(a,b,-5/len),to=blend(b,a,-5/len)
      streets.strip(from,to,.12,width+6,'#91a598')
      streets.strip(from,to,.38,width,'#48596a')
    }
    for(let t=13;t<len-6;t+=22){
      const [x,z]=blend(a,b,t/len)
      for(const side of [-1,1]){
        const k=(width/2+9)*side
        tree([x+nx*k,z+nz*k],12+random()*7)
        if(t%44===13)lamp([x+nx*k*.66,z+nz*k*.66],1.4)
      }
    }
  }
  if(!edge)return
  edgeFeatures({land,tree,houseAt,water},edge)
  for(const [x,z,slope,count,w,floors] of housingRows){
    const point=(u,v)=>[x+u-v*slope,z+u*slope+v]
    land.strip(point(-.5*w,0),point((count-.5)*w,0),-1.3,53,'#7e968d')
    for(let i=0;i<count;i++){
      const p=i*w,l=p-w*.39,r=p+w*.39
      houseAt([point(l,-14),point(r,-14),point(r,14),point(l,14)],floors,floors<=3)
      tree(point(p-12,21),12)
      tree(point(p+13,21),14)
    }
  }
  // 林带位于校外，入口与文澜书院之间留给真实校区地物。
  for(const [x,z,w,h,count] of [[80,57,116,78,42],[10,330,47,150,55],[1054,726,70,61,22],
    [957,76,48,24,20],[257,777,133,17,25],[1190,752,88,67,47],[1090,390,65,25,16]]){
    for(let n=0;n<count;n++){
      const a=random()*6.28,r=Math.sqrt(random())
      tree([x+w*r*Math.cos(a),z+h*r*Math.sin(a)],12+random()*15)
    }
  }
}

export function district(campus, kit){
  const root=new T.Group()
  root.name='周边街区'
  const random=randomStream(741+campus.name.charCodeAt(0))
  const land=surfaces(), streets=surfaces(), walls=surfaces(), roofs=surfaces()
  const water=surfaces(), lights=surfaces()
  const groves=[],halos=[],housing=[],avenueTrees=[]
  const plan=townPlan(campus)
  const edge=campus.wings?neighborhood():null
  const green=['#497565','#527c65','#477264','#5b8167']
  const sidewalk='#7b959e', asphalt='#394f64'
  function doorstep(item,row=false,depth){
    const {x,z,angle,sx,sz,name}=item
    const dx=Math.sin(angle),dz=Math.cos(angle)
    const point=(s,t)=>[x+dz*s+dx*t,z-dx*s+dz*t]
    const y=row?-1.23:-1.04
    const entrance={width:name==='shop'?54*sx:9,end:depth??(row?26.5:17*sz+7)}
    housing.push(campus.wings?{...item,sy:item.sy*.42,tint:item.tint*.82,entrance}:{...item,entrance})
    // 墙脚压暗，沿街入口与外侧步道齐平。店铺铺装覆盖三间门面。
    if(row)land.strip(point(-29*sx,0),point(32*sx,0),y,33*sz,'#526968')
    land.strip(point(0,13*sz),point(0,entrance.end),y+.06,entrance.width,'#a0aba5')
  }
  function tree(p,h){
    const color=green[Math.floor(random()*green.length)]
    if(kit){
      // 校门到周边住宅的人行道保留树干，让近景能看到树冠下的街面。
      const s=h/20*(campus.wings ? .64 : 1)
      avenueTrees.push({name:'grove',x:p[0],y:-1.96,z:p[1],angle:avenueTrees.length*2.4,
        sx:s,sy:s,sz:s,tint:.85+(h%4)*.06})
    } else groves.push([p,h,color])
  }
  function lamp(p,y){
    const [x,z]=p
    lights.strip([x-1.75,z],[x+1.75,z],y,3.5,'#ffce88')
    halos.push(x,y+1.5,z)
  }
  function avenue(a,b,main,bridge=false){
    const len=distance(a,b), width=main?31:18, y=bridge?1.85:-.65
    const begin=blend(a,b,-width*.48/len), end=blend(b,a,-width*.48/len)
    streets.strip(begin,end,y,width,asphalt)
    const direction=[(a[1]-b[1])/len,(b[0]-a[0])/len]
    const offset=(t,d)=>[a[0]+(b[0]-a[0])*t+direction[0]*d,a[1]+(b[1]-a[1])*t+direction[1]*d]
    const l=blend(a,b,20/len),r=blend(b,a,20/len)
    if(main){
      streets.strip(l,r,y+.21,2,'#ab9364')
      lights.strip(l,r,y+.32,1.3,'#b68851')
    }
    for(const side of [-1,1]){
      streets.strip(l,r,y+.18,bridge?3.1:1.3,bridge?'#b4c3c1':'#91a5a8',side*width*.46)
      if(bridge||main){
        if(bridge){
          const p=offset(.1,side*14),q=offset(.9,side*14)
          streets.strip(p,q,y+4.5,1.6,'#c6d5cf')
          streets.quad(at(p,y),at(q,y),at(q,y+4.3),at(p,y+4.3),'#627780')
        }
        const count=Math.floor(len/(bridge?26:59))
        for(let n=0;n<count;n++)lamp(offset((n+.5)/count,side*width*.46),y+(bridge?5:.48))
      }
      if(!bridge&&main&&inBelt(...a)){
        // 林荫大道与窄支路使用不同的标线和路口。
        for(let i=30;i<len-22;i+=20)streets.strip(offset(i/len,0),offset((i+7)/len,0),y+.24,.65,'#abbab9',side*7.3)
        for(let i=-3;i<=3;i++){
          const d=side===1?23:len-23
          streets.strip(offset((d-2)/len,0),offset((d+2)/len,0),y+.29,1.6,'#c4d1cf',i*3.2)
        }
      }
    }
  }
  function block(lot){
    const {corners,w,h,park,pond,walk,towers,radius,near,center,point,padX,padZ,plots,oldTown,lawn}=lot
    const pave=(points,y,color)=>land.quad(...[0,3,2,1].map(k=>at(points[k],y)),color)
    pave(corners,-1.45,sidewalk)
    pave(lawn,-1.14,park?'#487867':towers?'#668188':'#608277')
    if(park){
      if(radius<2400){
        for(let i=1;i<walk.length;i++)land.strip(walk[i-1],walk[i],-.87,5,'#a8ae99')
        if(pond){
          for(let n=0;n<14;n++){
            const edge=i=>[center[0]+w*.17*Math.cos(i*Math.PI/7),center[1]+h*.12*Math.sin(i*Math.PI/7)]
            water.quad(at(center,-.66),at(edge(n+1),-.66),at(edge(n),-.66),at(center,-.66),'#3a8c9d')
          }
        }
      }
      for(let i=0;i<(near?34:15);i++){
        const p=point(.15+.7*random(),.15+.7*random())
        if(distance(p,center)>w*.17)tree(p,14+random()*19)
      }
      return
    }
    for(const parcel of plots){
      const {site:plot,floors:count,tree:pos}=parcel
      const shadow=plot.map(([px,pz])=>[px+count*2.3,pz-count*1.7])
      pave(shadow,-1.04,'#415966')
      if(kit && radius<1120){
        doorstep(plotHouse(lot,parcel,campus.name.charCodeAt(0)))
      }else house(walls,roofs,plot,count,oldTown,random)
      if(near)tree(pos,12+random()*9)
    }
    if(near)for(let i=0;i<6;i++){
      tree(point(padX+(i+.5)/6*(1-2*padX),1-padZ),13+random()*7)
    }
  }

  // 沿连续曲线生成河道、石岸、滨水绿带，桥梁延用道路交叉点。
  function canal(i){
    const shore=(t,s)=>bank(i,t,s)
    for(let k=0;k<12;k++){
      const t=k/12,u=(k+1)/12
      water.quad(at(shore(t,-1),-.8),at(shore(t,1),-.8),at(shore(u,1),-.8),at(shore(u,-1),-.8),'#328ba7')
      for(const s of [-1,1]){
        const a=shore(t,s),b=shore(u,s)
        land.strip(a,b,-.46,6,'#829da0')
        lights.strip(a,b,-.26,1.9,'#5999aa')
        const p=shore(t,s*1.24),q=shore(u,s*1.24)
        land.strip(p,q,-.4,6,'#95a49c')
        if(k>0&&k<11&&random()<.82)tree(shore(t,s*1.48),13+random()*12)
        if(k%2===1)lamp(a,.03)
      }
    }
  }
  for(const {a,b,main,bridge} of plan.roads)avenue(a,b,main,bridge)
  for(const lot of plan.lots)block(lot)
  for(const i of plan.river)canal(i)
  function houseAt(site,floors,pitched,orientation){
    if(!kit)return house(walls,roofs,site,floors,pitched,random)
    const center=(site[0][1]+site[2][1])/2
    const facing=orientation??(center>810||center<40?-1:1)
    const item=homeFor(site,floors,pitched,facing,campus.name.charCodeAt(0))
    if(orientation)item.sy*=.85
    doorstep({...item,y:-1.32},true,orientation?distance(site[0],site[3])/2+5:undefined)
  }
  campusEdge(campus,{land,streets,tree,houseAt,lamp,random,water},edge)
  // 人行绿带衔接滨河和沿街一侧的街坊，支路交叉口留空。
  for(const {a,b} of plan.roads){
      const mid=blend(a,b,.5)
      if(Math.abs(mid[0]-570)>745||Math.abs(mid[1]-420)>571)continue
      const north=mid[1]<0&&Math.abs(a[0]-b[0])>120
      const east=mid[0]>1160&&Math.abs(a[1]-b[1])>120
      const [start,end]=north||east?[a,b]:[b,a]
      const len=distance(start,end)
      land.strip(start,end,-1.55,19,'#517961',26)
      land.strip(start,end,-1.1,4,'#879d92',33)
      for(let t=27;t<len-17;t+=23){
        const [x,z]=blend(start,end,t/len)
        tree([x+(start[1]-end[1])/len*23,z+(end[0]-start[0])/len*23],14+random()*9)
      }
  }
  ridges(land)
  const mass=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  land.mesh('街坊与远山',root,mass)
  roofs.mesh('街区屋顶',root,mass)
  streets.mesh('街区道路和桥梁',root,mass)
  water.mesh('滨水河道',root,mass)
  const dayMap=windows(true),nightMap=windows(false)
  const facade=walls.mesh('街区立面',root,new T.MeshBasicMaterial({vertexColors:true,map:nightMap,side:T.DoubleSide}))
  const lamps=lights.mesh('街区夜灯',root,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  const glow=lampHalos(halos)
  root.add(glow)
  if(kit)kit.place(root,[...housing,...avenuePlanting(campus,plan.roads,housing,avenueTrees,edge)],false)
  else{
    const trees=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),groves.length)
    const pose=new T.Object3D()
    groves.forEach(([[x,z],h,color],i)=>{
      pose.position.set(x,h*.46-1,z)
      pose.scale.set(h*.43,h*.54,h*.4)
      pose.rotation.y=i*2.4
      pose.updateMatrix()
      trees.setMatrixAt(i,pose.matrix)
      trees.setColorAt(i,new T.Color(color))
    })
    trees.name='街区绿化'
    root.add(trees)
  }
  function daylight(day){
    facade.material.map=day?dayMap:nightMap
    glow.visible=lamps.visible=!day
  }
  function dispose(){
    dayMap.dispose()
    nightMap.dispose()
    glow.material.map.dispose()
    root.traverse(o=>{
      if(!o.userData.kit){
        o.geometry?.dispose()
        o.material?.dispose()
      }
      if(o.isInstancedMesh)o.dispose()
    })
  }
  return {root,daylight,dispose}
}
