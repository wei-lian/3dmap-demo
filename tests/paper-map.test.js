import test from 'node:test'
import assert from 'node:assert/strict'
import { frameCamera, gestureView, limitView, wheelZoom } from '../src/views/campus/paper-camera.js'
import { districtSprites, drawSprites, spriteWindow } from '../src/views/campus/district-sprites.js'

const initial = {x:600,z:409,zoom:1}
const bounds = {base:.85,lower:.46,w:1400,h:808,origin:{x:810,y:404}}
const world = ({x,z,zoom},px,py) => [
  x+(px-bounds.origin.x)/(zoom*bounds.base),
  z+(py-bounds.origin.y)/(zoom*bounds.base)
]
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' ≠ '+b)

test('连续滚轮保持指针锚点，触控板小幅移动只缩放一小步', () => {
  const before = world(initial,505,325)
  let view = initial
  for (let i=0;i<20;i++) view = gestureView(view,bounds,wheelZoom({deltaY:-5,deltaMode:0}),505,325)
  near(view.zoom,1.13)
  world(view,505,325).forEach((value,i) => near(value,before[i]))
  near(wheelZoom({deltaY:3,deltaMode:1}),wheelZoom({deltaY:96,deltaMode:0}))
  near(wheelZoom({deltaY:0}),1)
  assert.ok(wheelZoom({deltaY:-4000}) < 1.3)
})

test('双指同时平移和缩放，原中心下的地点随新中心移动', () => {
  const before = world(initial,560,410)
  const next = gestureView(initial,bounds,1.6,560,410,45,-18)
  world(next,605,392).forEach((value,i) => near(value,before[i]))
  const back = gestureView(next,bounds,1/1.6,605,392,-45,18)
  near(back.x,initial.x)
  near(back.z,initial.z)
})

test('连续缩放和平移在视图边界停止，反向移动可立即退出边界', () => {
  const out = gestureView(initial,bounds,.01,810,404)
  assert.equal(out.zoom,bounds.lower)
  assert.deepEqual(gestureView(out,bounds,.5,25,150),out)
  const edge = limitView({x:1e6,z:-1e6,zoom:100},bounds)
  assert.deepEqual(edge,{x:1690,z:-350,zoom:5})
  const next = gestureView(edge,bounds,1,810,404,8,-2)
  assert.ok(next.x<edge.x && next.z>edge.z)
})

test('同帧只提交一次，所有移动量累加，飞行接管与销毁均取消旧任务', () => {
  const queue = new Map(), published = []
  let id = 0
  const camera = frameCamera(initial, view => published.push(view),
    fn => { queue.set(++id,fn); return id }, key => queue.delete(key))
  for (let i=0;i<100;i++) camera.queue(gestureView(camera.read(),bounds,1,810,404,2,1))
  assert.equal(queue.size,1)
  assert.equal(published.length,0)
  const flush = queue.get(id)
  queue.delete(id)
  flush()
  assert.equal(published.length,1)
  near(published[0].x,initial.x-200/bounds.base)
  near(published[0].z,initial.z-100/bounds.base)
  camera.queue({...initial,x:601})
  camera.set(initial)
  assert.equal(queue.size,0)
  camera.set({...initial})
  assert.equal(published.length,2)
  camera.queue({...initial,x:610})
  camera.stop()
  assert.equal(queue.size,0)
})

test('短距离平移和小幅缩放复用静态图，越界与高倍率重新绘制', () => {
  const view = {w:1500,h:810,x:120,y:80,scale:1}
  const first = spriteWindow(view,null,1)
  assert.equal(spriteWindow({...view,x:380,y:225},first,1),first)
  assert.equal(spriteWindow({...view,scale:1.2},first,1),first)
  for (const change of [{x:-300},{y:420},{scale:2},{scale:.5}]) {
    const next = spriteWindow({...view,...change},first,1)
    assert.notEqual(next,first)
  }
  const large = spriteWindow({...view,w:5120,h:2880},first,3)
  assert.ok(large.w*large.h < 2_810_000 && large.w<=4096)
  assert.ok(Math.abs((large.right-large.left)*large.resolution-large.w)<1)
})

test('同型同色共用一份外观，视口内按原图顺序绘制，屏幕外不绘制', () => {
  const house = {kind:'flats',color:'#aabbcc',x:100,y:100,width:1,height:1}
  const {styles,items} = districtSprites(
    [house,{...house,x:300},{...house,color:'#dddddd',x:6000}],
    [{x:80,y:90,scale:.5,kind:'elm'}])
  assert.equal(styles.length,3)
  const draws = []
  const canvas = {style:{},getContext:() => ({
    resetTransform(){},clearRect(){},setTransform(){},drawImage(...args){draws.push(args)}
  })}
  drawSprites(canvas,{},items,spriteWindow({x:0,y:0,w:800,h:500,scale:1},null,1))
  assert.equal(draws.length,3)
  assert.equal(draws[0][1],draws[1][1])
  assert.equal(draws[1][5]-draws[0][5],200)
  assert.equal(draws[2][7]/draws[2][3],draws[0][7]/draws[0][3]/2)
})
