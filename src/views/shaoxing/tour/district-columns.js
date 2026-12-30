import { BoxGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'

// 只在专题汇报中比较同一统计口径。柱位采用区县标签锚点，高度是相对数值。
export function districtColumns(items,city) {
  const root=new Group()
  root.name='区县专题对比'
  root.visible=false
  const bar=new BoxGeometry(1.47,1,1.47).translate(0,.5,0)
  const colors=[],v=bar.attributes.position
  for(let i=0;i<v.count;i++){
    const light=v.getY(i)?1:.3
    const side=bar.attributes.normal.getX(i)?.8:1
    colors.push(light*side,light*side,light*side)
  }
  bar.setAttribute('color',new Float32BufferAttribute(colors,3))
  const cap=new BoxGeometry(1.68,.17,1.68)
  const rim=new RingGeometry(1.61,1.89,40).rotateX(-Math.PI/2)
  const columns=items.filter(i=>i.layer==='district').map(item=>{
    const paint=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.93})
    const edge=new MeshBasicMaterial()
    const body=new Mesh(bar,paint),head=new Mesh(cap,edge),base=new Mesh(rim,edge)
    const holder=new Group()
    holder.position.copy(item.point)
    holder.rotation.y=Math.PI/6
    holder.add(body,head,base)
    holder.userData.district=item
    root.add(holder)
    const label={point:item.point.clone(),value:'',first:false}
    return {item,body,head,holder,label,index:city.districts.indexOf(item.name)}
  })
  let active=null
  function update(theme,progress) {
    if(!theme?.counts.length)theme=null
    if(theme!==active) {
      active=theme
      root.visible=!!theme
      const max=theme?Math.max(0,...theme.counts):0
      const metric=theme&&city.metrics.find(m=>m.id===theme.rank)
      for(const col of columns){
        const {index,label,item,body,head}=col
        const value=theme?.counts[index]
        col.holder.visible=Number.isFinite(value)&&value>0
        if(!Number.isFinite(value)){item.column=null;continue}
        label.first=value===max&&max>0
        label.value=value.toLocaleString('zh-CN',{maximumFractionDigits:6})+metric.unit
        col.height=max>0?13.2*value/max:0
        item.column=label
        const tint=new Color(label.first?0xffc86b:0x57ebda)
        body.material.color.copy(tint)
        head.material.color.copy(tint).lerp(new Color(0xffffff),.6)
      }
    }
    if(!theme)return
    for(const {item,label,body,head,height} of columns){
      if(!item.column)continue
      const h=Math.max(.02,height*progress)
      head.position.y=body.scale.y=h
      label.point.y=item.point.y+h
    }
  }
  function pick(ray) {
    if(!root.visible)return
    const hit=ray.intersectObjects(root.children.filter(h=>h.visible))[0]
    return hit?.object.parent.userData.district
  }
  return {root,update,pick}
}
