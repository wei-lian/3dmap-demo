import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'

// 沿路木牌、店招和指路牌按题字复用，保留各自在三维街道上的位置和朝向。
// 贴图间留白，远处的字经缩小过滤后也不会串到相邻牌匾。
export function shopSigns(notes,lettering) {
  const tiles=new Map()
  const padding=10
  let x=padding,y=padding,bottom=0,width=2048
  const signs=notes.map(note=>{
    const key=[note.text,note.w,note.h,note.color,note.vertical].join('/')
    if(!tiles.has(key)){
      const image=lettering(note)
      width=Math.max(width,image.width+padding*2)
      if(x+image.width+padding>width){x=padding;y=bottom+padding}
      tiles.set(key,{image,x,y})
      bottom=Math.max(bottom,y+image.height+padding)
      x+=image.width+padding*2
    }
    return tiles.get(key)
  })
  const sheet=document.createElement('canvas')
  sheet.width=width
  sheet.height=bottom
  const ctx=sheet.getContext('2d')
  for(const {image,x,y} of tiles.values())ctx.drawImage(image,x,y)
  const positions=[],uv=[]
  for(const [i,n] of notes.entries()) {
    const box=signs[i],c=Math.cos(n.yaw),s=Math.sin(n.yaw)
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
      const dx=(u-.5)*n.w
      positions.push(n.x+c*dx,n.y+(v-.5)*n.h,n.z-s*dx)
      uv.push((box.x+u*box.image.width)/width,1-(box.y+(1-v)*box.image.height)/bottom)
    }
  }
  const map=new CanvasTexture(sheet)
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  const mesh=new Mesh(geometry,new MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  mesh.name='店招与指路牌题字'
  return mesh
}
