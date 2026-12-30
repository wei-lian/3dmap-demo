import { Vector3 } from 'three'

// 用屏幕坐标避让标签，连线始终指向地图原位。节点复用，避免每帧重建 DOM。
export function markerLayer(host,city,select) {
  const colors=Object.fromEntries(city.layers.map(l=>[l.id,l.color]))
  const anchor=new Vector3()
  let current,labels=[],reportLabels=[]
  function mount(items) {
    current=items
    host.replaceChildren()
    labels=items.map(item=>{
      const label=document.createElement('button')
      const name=item.title || item.name
      const district=item.layer==='district', feature=item.layer==='feature'
      const main=feature||city.stops.some(s=>s.id===item.id)
      label.setAttribute('aria-label',(district?'定位':'查看')+name)
      label.className='tour-label '+item.layer+(main?' primary':'')
      label.style.setProperty('--point-color',colors[item.layer]||'#ffdc94')
      label.title=name;label.hidden=true
      const line=document.createElement('i'),text=document.createElement('span'),pin=document.createElement('b')
      const count=district?document.createElement('small'):null
      text.textContent=name
      if(count){count.hidden=true;text.append(count)}
      label.append(pin,line,text)
      label.addEventListener('click',()=>select(item))
      host.append(label)
      return {label,text,item,line,district,feature,main,name,count}
    })
    reportLabels=[...labels].sort((a,b)=>Number(b.district)-Number(a.district))
  }
  function update(camera,items,{distance,layers,highlight,area,compact,report}) {
    if(current!==items)mount(items)
    const width=host.clientWidth, height=host.clientHeight
    const fit=[], small=width<850
    const side=compact || width<=1010 || height<590?8:Math.max(248,Math.min(width*.222,434))
    const heading=width<=680?88:width<=1010||height<590?56:height<=730?59:Math.min(95,Math.max(65,height*.084))
    const ribbon=width<=1010||height<590?60:height<=730?66:Math.min(112,Math.max(71,height*.096))
    const top=height<=560?47:report?heading+(compact?0:ribbon)+4:compact?62:small?88:height<710?112:144
    if(items[0]?.layer==='feature')fit.push([side,top,side+237,top+154])
    function clear(x,y,w,h) {
      const rect=[x-w/2-4,y-h/2-3,x+w/2+4,y+h/2+3]
      if(rect[0]<side||rect[2]>width-side||rect[1]<top||rect[3]>height-(height<560?83:compact?115:144))return false
      if(rect[2]>width-side-61&&rect[1]<height*.68&&rect[3]>height*.39)return false
      if(fit.some(p=>p[0]<rect[2]&&p[2]>rect[0]&&p[1]<rect[3]&&p[3]>rect[1]))return false
      fit.push(rect)
      return true
    }
    for(const {label,text,item,line,district,feature,main,name,count} of report?reportLabels:labels) {
      const active=highlight.includes(item.id)||item.name===area
      const visible=district?distance>38:feature?active:layers.includes(item.layer)
      if(!visible) {label.hidden=true;continue}
      const column=item.column
      anchor.copy(column?.point||item.point).project(camera)
      const x=(anchor.x+1)*width/2,y=(1-anchor.y)*height/2
      if(Math.abs(anchor.z)>1||x<side-5||y<top-8||x>width-side+5||y>height-78) {label.hidden=true;continue}
      label.classList.toggle('active',active)
      let show=false,offsetX=0,offsetY=0
      if(district) {
        count.hidden=!column
        label.classList.toggle('has-value',!!column)
        label.classList.toggle('highest',!!column?.first)
        if(column&&count.textContent!==column.value)count.textContent=column.value
        const dy0=Math.max(top+28-y,-34)
        const dir=x<width/2?-1:1
        const positions=column?
          [[0,dy0],...[16,32,48,66,84].map(d=>[d*dir,dy0]),[-46*dir,dy0],[-82*dir,dy0],
            [0,-86],[60,26],[-60,26],[0,62],[94,26],[-94,26]]:
          [[0,0],[0,-22],[10,23],[18,-20],[-18,27],[0,-38]]
        for(const [dx,dy] of positions) {
          if(!clear(x+dx,y+dy,column?(small?70:85):small?40:62,column?48:23))continue
          offsetX=dx;offsetY=dy
          if(column) {
            line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
            line.style.width=Math.hypot(dx,dy)+'px'
          }
          show=true;break
        }
        label.hidden=!show
      }else{
        const place=!report&&(main || (item.priority>4 && distance<95) || distance<21 || item.campus ||
          (item.priority>=6 && item.layer!=='heritage'))
        if(place) {
          const sign=item.id==='bazi'?1:-1
          const pad=(name.length*13+32)/2
          const choices=feature?[[96,-92],[-103,-72],[0,-108],[71,-48],[-56,-58]]:
            [[sign*(pad+17),-57],[sign*(pad+19),-39],[0,-62],[sign*pad,38],[-sign*pad,-39],[0,44]]
          if(feature&&item.marker)choices.unshift([Math.min(225,width*.19),-29],[-Math.min(240,width*.21),-12])
          for (const [dx,dy] of choices) {
            if(!clear(x+dx,y+dy,pad*2,31))continue
            line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
            line.style.width=Math.hypot(dx,dy)+'px'
            offsetX=dx;offsetY=dy
            show=true;break
          }
        }
        label.hidden=!show&&(!main||!!report)&&!clear(x,y,8,8)
        text.hidden=line.hidden=!show
      }
      if(!label.hidden) {
        // 可点击区域跟随避让后的文字，点和连线仍然指向投影原位。
        label.classList.toggle('named',show)
        label.style.setProperty('--dx',offsetX+'px')
        label.style.setProperty('--dy',offsetY+'px')
        label.style.transform='translate3d('+(x+offsetX).toFixed(1)+'px,'+(y+offsetY).toFixed(1)+'px,0) translate(-50%,-50%)'
      }
    }
  }
  return {update,clear(){mount([])}}
}
