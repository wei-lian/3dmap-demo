import { project } from '../paths.js'

// 截取当前视口可见路段。透视图中路的两个端点都在屏幕外时，仍能在路中间排字。
function clip(a,b,left,right,top,bottom){
  if(!a||!b)return null
  let lo=0,hi=1
  const dx=b[0]-a[0],dy=b[1]-a[1]
  for(const [delta,d] of [[-dx,a[0]-left],[dx,right-a[0]],[-dy,a[1]-top],[dy,bottom-a[1]]]){
    if(!delta){if(d<0)return null;continue}
    if(delta<0)lo=Math.max(lo,d/delta)
    else hi=Math.min(hi,d/delta)
    if(lo>hi)return null
  }
  const x=a[0]+dx*lo,y=a[1]+dy*lo,u=dx*(hi-lo),v=dy*(hi-lo)
  return {x,y,u,v,length:Math.hypot(u,v)}
}

// 小比例尺取主干街道，近景补充步道。同一路名只保留一处，竖向道路用直排字体避免倒字。
export function arrangeStreets(roads,screen,view,areas=[],active='',options={}){
  const {w,h,left=0,right=0}=view,end=w-right,compact=w<=760
  const {district=true,campus=true,detail=false,paper=false,local=true,overview=false}=options
  const blocked=areas.slice()
  if(!paper&&!overview&&!detail){
    blocked.push({x:left+(compact?45:64),z:compact?105:126,rx:compact?44:53,rz:56})
    blocked.push({x:left+(active?84:52),z:compact?170:203,rx:active?84:52,rz:23})
  }
  if(paper&&compact&&active)blocked.push({x:115,z:122,rx:115,rz:57})
  if(!paper&&!overview){
    blocked.push({x:end-(compact?107:158),z:51,rx:compact?107:158,rz:45})
    const shift=!compact&&h<=472?62:0
    blocked.push({x:end-(compact?79:132)-shift,z:107,rx:compact?79:132,rz:33})
    if(!compact)blocked.push({x:end-45,z:h/2,rx:30,rz:86})
  }
  const top=overview?20:compact?56:14,bottom=h-(overview?14:paper?16:compact?102:94)
  const labels=[],segments=[]
  if(end-left<80||bottom<top)return {labels,segments}
  const sorted=active?[...roads].sort((a,b)=>Number(b.name===active)-Number(a.name===active)):roads
  for(const road of sorted){
    const {name,title,type}=road
    const selected=name===active
    const external=type==='city'||type==='planned'
    if(external?!district:!campus)continue
    if(!selected&&!local&&type==='path')continue
    const lines=[]
    for(const {a,b} of road.segments){
      const start=screen(a),finish=screen(b)
      if(selected){
        const hit=clip(start,finish,0,w,0,h)
        if(hit)segments.push('M'+hit.x+' '+hit.y+'l'+hit.u+' '+hit.v)
      }
      const line=clip(start,finish,left+9,end-9,top,bottom)
      if(line&&line.length>2)lines.push(line)
    }
    if(!lines.length)continue
    const size=(overview?11:compact?12:14)+(selected?1:type==='path'?-1:0)
    const length=title.length*(size+1)+6
    const minLength=selected?0:type==='path'?length*.87:type==='planned'?length*.53:length*.39
    const special=type==='city'&&name==='文渊路'
    // 文渊路在图内只有北门的短接驳段，用短引线指向路口，不把配景延长线标为正式街道。
    let placed=false
    for(const line of lines.sort((a,b)=>b.length-a.length)){
      if(!special&&line.length<minLength)break
      const {x,y,u,v}=line
      const vertical=!special&&Math.abs(v)>1.5*Math.abs(u)
      const raw=Math.atan2(v,u)*180/Math.PI
      const angle=special?0:raw+(vertical?(v>0?-90:90):u>=0?0:raw>0?-180:180)
      const cos=Math.abs(Math.cos(angle*Math.PI/180)),sin=Math.abs(Math.sin(angle*Math.PI/180))
      const rx=(vertical?(size+6)*cos+length*sin:length*cos+(size+6)*sin)/2
      const rz=(vertical?(size+6)*sin+length*cos:length*sin+(size+6)*cos)/2
      const offsets=special?[[0,-27],[-31,-14],[33,-11],[0,0]]:[[0,0]]
      for(const t of [.5,.32,.68,.15,.85,.055,.945]){
        const ax=x+t*u,ay=y+t*v
        const spot=offsets.find(([dx,dy])=>{
          const px=ax+dx,py=ay+dy
          return px-rx>left+3&&px+rx<end-3&&py-rz>top-10&&py+rz<bottom+9&&
            !blocked.some(r=>Math.abs(r.x-px)<rx+r.rx+4&&Math.abs(r.z-py)<rz+r.rz+4)
        })
        if(!spot)continue
        const [dx,dy]=spot,px=Math.round(ax+dx),py=Math.round(ay+dy)
        blocked.push({x:px,z:py,rx,rz})
        labels.push({name,title,type,selected,x:px,y:py,size,vertical,length,angle:Math.round(angle*10)/10,dx,dy})
        placed=true
        break
      }
      if(placed)break
    }
    // 北侧校门、楼群与市政街道常在同一小片屏幕内。无处沿线排字时用短引线指回原道路。
    if(!placed&&(type==='city'||type==='campus'||selected)){
      const rx=length/2,rz=(size+6)/2
      outer:for(const d of [26,43,62,80]){
        for(const {x,y,u,v} of lines){
          for(const t of [.5,.23,.77]){
            const a=x+t*u,b=y+t*v
            for(const [dx,dy] of [[0,-d],[d*.73,-d],[-d*.73,-d],[0,d],[d,0],[-d,0],[-d,-d],[d,-d]]){
              const px=Math.round(a+dx),py=Math.round(b+dy)
              if(px-rx<left+4||px+rx>end-4||py-rz<top-8||py+rz>bottom)continue
              if(blocked.some(r=>Math.abs(r.x-px)<rx+r.rx+4&&Math.abs(r.z-py)<rz+r.rz+4))continue
              blocked.push({x:px,z:py,rx,rz})
              labels.push({name,title,type,selected,x:px,y:py,size,vertical:false,length,angle:0,dx,dy})
              break outer
            }
          }
        }
      }
    }
    if(labels.length>=(compact?10:17))break
  }
  return {labels,segments}
}

// 手绘地图与三维共用街道中心线和避让规则，使用手绘底图的斜投影转换。
export function paperStreets(roads,view,areas,active,local=true){
  const {x,y,scale}=view
  return arrangeStreets(roads,([u,v])=>{
    const p=project(u,v)
    return [x+p.x*scale,y+p.z*scale]
  },view,areas,active,{paper:true,local:local&&scale>.93})
}
