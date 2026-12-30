import { Vector3 } from 'three'
import { places, districts, campus, project } from './places.js'

// Labels use the same camera and height grid as the map. A short leader keeps
// the true coordinate visible even when neighbouring attractions are close.
export function mapLabels(host,terrain,select){
  const anchor=new Vector3()
  const points=[...places,campus]
  function make(label,kind,action){
    const el=document.createElement(action?'button':'span')
    el.className='sx-pin '+kind
    el.textContent=label
    if(action)el.addEventListener('click',action)
    if(kind==='landmark'){
      el.setAttribute('aria-label','查看'+label)
      el.append(document.createElement('i'))
    }
    host.append(el)
    return el
  }
  const pins=points.map(p=>({...p,at:project(p),button:make(p.name,'landmark',()=>select(p))}))
  const areas=districts.map(p=>({...p,at:project(p),button:make(p.name,'district',()=>select(p))}))
  const stations=terrain.locations.filter(p=>p.kind==='铁路').map(p=>({at:project(p),button:make(p.name,'station',()=>select(p))}))
  const selected=make('','landmark')
  const textNode=document.createTextNode('')
  selected.prepend(textNode)
  selected.setAttribute('aria-hidden','true')
  selected.style.pointerEvents='none'
  const streetLabels=Array.from({length:26},()=>make('','street'))
  const districtOffsets=[[2.3,-6],[-6.3,4.6],[2.4,-5],[-2,-5],[1,-4.1],[5,5.4]]
  function update(camera,distance,opts,inset,bottom,street,poi){
    const w=host.clientWidth,h=host.clientHeight
    const used=[]
    const mobile=w<=820||h<=535
    const launchWidth=w>=500&&h<=470?264:mobile?217:304
    const close=distance<33
    function screen(x,z){
      anchor.set(x,terrain.height(x,z)+Math.min(.04,distance*.004),z).project(camera)
      if(anchor.z>1||anchor.z< -1)return [-500,-500]
      return [(anchor.x+1)*w/2,(1-anchor.y)*h/2]
    }
    function fits(x,y,width,height){
      const l=x-width/2,r=x+width/2,t=y-height/2,b=y+height/2
      if(l<inset+6||r>w-10||t<(inset?8:59)||b>h-bottom-24||r>w-75&&b>h/2-125&&t<h/2+125)return false
      if(r>w-launchWidth&&t<(mobile?107:124))return false
      if(used.some(rect=>r>rect[0]&&l<rect[1]&&b>rect[2]&&t<rect[3]))return false
      used.push([l-4,r+4,t-3,b+3])
      return true
    }
    function place(el,x,y){
      el.hidden=false
      el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-50%)'
    }
    selected.hidden=true
    if(poi){
      const [x,y]=screen(...project(poi))
      textNode.data=poi.name
      selected.lastChild.style.width='36px'
      selected.lastChild.style.transform='rotate(90deg)'
      if(fits(x,y-36,poi.name.length*14+38,30))place(selected,x,y-36)
    }
    if(opts.sites)for(const [i,p] of pins.entries()){
      if(distance>92&&i>3&&!['xishi','dafu','caoe','yueju','lanting'].includes(p.id))continue
      const [x,y]=screen(...p.at)
      used.push([x-6,x+6,y-6,y+6])
    }
    for (const [i,p] of areas.entries()){
      p.button.hidden=true
      if(close||!opts.areas)continue
      const offset=districtOffsets[i]
      const [x,y]=screen(p.at[0]+offset[0],p.at[1]+offset[1])
      for(const [dx,dy] of [[0,0],[0,-14],[0,14],[12,-22],[-16,20],[-10,-31]]){
        if(fits(x+dx,y+dy,mobile?47:68,mobile?16:23)){
          place(p.button,x+dx,y+dy)
          break
        }
      }
    }
    for (const [i,p] of pins.entries()){
      const el=p.button
      el.hidden=true
      if(!opts.sites||distance>92&&i>3&&(mobile||!['xishi','dafu','caoe','yueju','lanting'].includes(p.id)))continue
      const [x,y]=screen(...p.at)
      if(x<inset-10||x>w||y<0||y>h-bottom)continue
      const width=(mobile?12:14)*p.name.length+34
      const sign=['keqiao','anchang','xishi','yueju','lanting'].includes(p.id)?-1:1
      const spots=[[0,-34],[sign*width*.75,-32],[-sign*width*.75,-32],[sign*width*.87,25],[-sign*width*.87,25],[0,44],[sign*width,-68],[-sign*width,-68],[sign*width,70],[-sign*width,70]]
      if(distance<1.15)spots.unshift([0,-Math.min(212,h*.28)],[-95,-156])
      if(distance>92){
        const preferred={luxun:[65,36],bazi:[82,-26],keqiao:[-70,-12],anchang:[-30,-64]}
        if(preferred[p.id])spots.unshift(preferred[p.id])
        if(mobile)spots.unshift(({luxun:[103,-82],bazi:[32,-138],keqiao:[-108,-53],anchang:[-57,-122]})[p.id])
      }
      for(const [dx,dy] of spots){
        if(!fits(x+dx,y+dy,width,31))continue
        place(el,x+dx,y+dy)
        el.lastChild.style.width=Math.hypot(dx,dy)+'px'
        el.lastChild.style.transform='rotate('+Math.atan2(-dy,-dx)+'rad)'
        break
      }
    }
    for(const s of stations){
      s.button.hidden=true
      if(!opts.roads||distance>37||poi?.name===s.button.textContent)continue
      const [x,y]=screen(...s.at)
      if(fits(x,y,s.button.textContent.length*13+20,20))place(s.button,x,y)
    }
    let count=0
    if(distance<62 && opts.roads){
      const active=street?[street,...terrain.names]:terrain.names
      for(const road of active){
        if(count>=streetLabels.length)break
        if(road.size<distance*17&&road!==street)continue
        const [x,y]=screen(road.x,road.z)
        if(!fits(x,y,road.name.length*13+16,18))continue
        const el=streetLabels[count++]
        el.textContent=road.name
        el.classList.toggle('is-selected',road===street)
        place(el,x,y)
      }
    }
    for(let i=count;i<streetLabels.length;i++)streetLabels[i].hidden=true
  }
  return update
}
