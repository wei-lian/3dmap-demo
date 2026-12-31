import * as T from 'three'
import { createCampusCityLayer } from '../city-life/campus-kit.js'
import { furniturePrototype } from '../city-life/street-furniture.js'
import { fitParkLayout } from './park-layout.js'

function fallbackKit() {
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const assets = new Map()
  for (const name of ['bench', 'bin']) {
    const geometry = furniturePrototype(name)
    geometry.computeBoundingBox()
    assets.set(name, { bounds: geometry.boundingBox, parts: [{ geometry, material }] })
  }
  return { get: name => assets.get(name), dispose() {
    for (const asset of assets.values()) asset.parts[0].geometry.dispose()
    material.dispose()
  } }
}

export function createNanchangParkLayer(placements, heightAt, sharedKit, treeBlocked = () => false) {
  const fitted = fitParkLayout(placements.filter(item =>
    !treeBlocked(item.x * .1, item.z * .1, item.name === 'bench' ? .14 : .08)), heightAt)
  const ownKit = sharedKit ? null : fallbackKit()
  const kit = sharedKit || ownKit
  // 园区模型以米为单位。回退模型尺寸已经是米，需按目标外形换算。
  const rows = ownKit ? fitted.map(item => {
    const size = kit.get(item.name).bounds.getSize(new T.Vector3())
    const target = item.name === 'bench' ? [1.87, .90, .67] : [.97, .89, .47]
    return { ...item, sx: target[0]/size.x, sy: target[1]/size.y, sz: target[2]/size.z }
  }) : fitted
  const layer = createCampusCityLayer(kit, rows)
  const root = new T.Group()
  root.name = '南昌公园设施'
  root.scale.setScalar(.1)
  root.add(layer.root)
  let last = ''
  function update(x, z, distance) {
    root.visible = Number.isFinite(x + z + distance) && distance < 150
    if (!root.visible) return
    const key = `${Math.floor(x/3)}:${Math.floor(z/3)}`
    if (key === last) return
    last = key
    const y = heightAt(x, z)
    layer.update({ x: x*10, y: Number.isFinite(y) ? y*10 : 0, z: z*10 }, 180, 550)
  }
  return { root, update, dispose() { layer.dispose(); ownKit?.dispose() } }
}

// 大范围道路与建筑索引在工作线程构建，避免阻塞首屏和漫游。
export function startParkLayout(data) {
  const worker = new Worker(new URL('./park-layout-worker.js', import.meta.url), { type: 'module' })
  let rejectPending
  const promise = new Promise((resolve, reject) => {
    rejectPending = reject
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(new Error(data.error))
      else resolve(data.placements)
    }
    worker.onerror = error => { worker.terminate(); reject(error) }
    worker.postMessage(data)
  })
  return { promise, cancel() { worker.terminate(); rejectPending(new Error('公园布局已取消')) } }
}
