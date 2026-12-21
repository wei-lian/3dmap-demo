// 房屋和树木保留各自的坐标、尺寸和绘制顺序，只有重复的外观共享位图。
// 房屋局部范围约为 [-43,51] × [-92,16]，树木更小，图块周围留白避免插值串色。
const tile = 120, anchorX = 58, anchorY = 98, density = 2, columns = 5

export function districtSprites(houses, trees) {
  const styles = new Map()
  const items = [...houses,...trees].map(({kind,color,x,y,width,height,scale}) => {
    const key = kind + (color || '')
    if (!styles.has(key)) {
      const index = styles.size
      styles.set(key,{kind,color,tx:index%columns*tile,ty:Math.floor(index/columns)*tile})
    }
    const {tx,ty} = styles.get(key)
    const w = width ?? scale, h = height ?? scale
    // 只复制有内容的区域，避免缩放时反复采样树冠四周的透明像素。
    const left = color ? 46 : 29, top = color ? 96 : 58
    const sw = color ? 100 : 58, sh = color ? 115 : 68
    return {
      sx:(tx+anchorX-left)*density, sy:(ty+anchorY-top)*density, sw:sw*density, sh:sh*density,
      x:x-left*w, y:y-top*h, w:sw*w, h:sh*h
    }
  })
  return {styles:[...styles.values()],items}
}

// 直接复用本页内置的 SVG 定义，昼夜和季节变化才重建图集。
export async function makeAtlas(source, styles, night, season) {
  const width = columns*tile, height = Math.ceil(styles.length/columns)*tile
  const xml = new XMLSerializer()
  const defs = [...source.querySelectorAll('defs')].map(d => xml.serializeToString(d)).join('')
  const trees = season === 'autumn' ? 'hue-rotate(-49deg) saturate(1.45)' :
    season === 'winter' ? 'saturate(.45) brightness(1.1)' : 'none'
  const uses = styles.map(({tx,ty,kind,color}) =>
    '<use x="'+(tx+anchorX)+'" y="'+(ty+anchorY)+'" href="#'+kind+'" '+
    (color ? 'color="'+color+'"' : 'class="tree"')+'/>').join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width*density+'" height="'+height*density+
    '" viewBox="0 0 '+width+' '+height+'" stroke-linecap="round" stroke-linejoin="round">'+
    '<style>.tree{filter:'+trees+'}'+(night ? '.pane{fill:#ffdb88}' : '')+'</style>'+defs+uses+'</svg>'
  const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const atlas = document.createElement('canvas')
    atlas.width = width*density
    atlas.height = height*density
    atlas.getContext('2d').drawImage(image,0,0)
    return atlas
  } finally {
    URL.revokeObjectURL(url)
  }
}

// 每边额外保留 25% 的视口。平移未越界时仅移动整个图层，放大超过阈值才换清晰度。
export function spriteWindow(view, cached, pixelRatio) {
  const {w,h,scale,x,y} = view
  const left = -x/scale, top = -y/scale, width = w/scale, height = h/scale
  if (cached && scale <= cached.scale*1.4 && cached.pixelRatio === pixelRatio &&
    left >= cached.left && top >= cached.top &&
    left+width <= cached.right && top+height <= cached.bottom) return cached
  // 缓存上限约 11 MiB，避免高分屏按整个街区大小分配画布。
  const ratio = Math.min(pixelRatio,Math.sqrt(2_800_000/(w*h*2.25)),4096/(Math.max(w,h)*1.5))
  return {
    left:left-width/4,top:top-height/4,right:left+width*1.25,bottom:top+height*1.25,
    scale,pixelRatio,resolution:scale*ratio,w:Math.ceil(w*1.5*ratio),h:Math.ceil(h*1.5*ratio)
  }
}

export function drawSprites(canvas, atlas, items, region) {
  const {left,top,right,bottom,resolution,w,h} = region
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  canvas.style.transform = 'translate('+left+'px,'+top+'px) scale('+1/resolution+')'
  const ctx = canvas.getContext('2d')
  ctx.resetTransform()
  ctx.clearRect(0,0,w,h)
  ctx.setTransform(resolution,0,0,resolution,-left*resolution,-top*resolution)
  for (const p of items) {
    if (p.x+p.w < left || p.y+p.h < top || p.x > right || p.y > bottom) continue
    ctx.drawImage(atlas,p.sx,p.sy,p.sw,p.sh,p.x,p.y,p.w,p.h)
  }
}
