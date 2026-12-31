import * as T from 'three'
import { touches } from '../shaoxing/street-plan.js'

// 只记录与地面步行高度相交的构件。高架部分不会挡住地面通行。
export function landmarkObstacles(root, groundY) {
  root.updateWorldMatrix(true, true)
  const boxes = []
  root.traverse(node => {
    if (node.userData.groundFootprints) {
      for (const footprint of node.userData.groundFootprints) {
        const ring = footprint.map(([x,z]) => {
          const p = new T.Vector3(x, 0, z).applyMatrix4(node.matrixWorld)
          return [p.x, p.z]
        })
        boxes.push({ ring })
      }
    }
    if (!node.isMesh || !node.geometry) return
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (parent.userData.groundFootprints) return
      if (parent === root) break
    }
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
    const box = node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld)
    if (box.min.y > groundY + .17 || box.max.y < groundY + .04) return
    boxes.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z })
  })
  return boxes
}

export function insideLandmarkObstacles(boxes, x, z, margin = .02) {
  return boxes.some(box => box.ring ? touches(box.ring, x, z, margin) : x >= box.minX - margin && x <= box.maxX + margin
    && z >= box.minZ - margin && z <= box.maxZ + margin)
}

// 示意树位避开完整地标及其入口通道，防止树冠遮住主体立面。
export function landmarkGreenExclusion(root, front = 'none') {
  const box = new T.Box3().setFromObject(root)
  if (box.isEmpty()) return null
  return {
    minX: box.min.x - 1.1,
    maxX: box.max.x + 1.1 + (front === 'east' ? 8 : 0),
    minZ: box.min.z - 1.1,
    maxZ: box.max.z + 1.1 + (front === 'south' ? 5 : 0)
  }
}

// 优先选择能看见地标的落脚点，避免镜头刚进入就被街区建筑挡住。
export function chooseWalkSpawn(x, z, offsets, buildingBlocked, obstacles = [], checkSight = true) {
  let best = null, bestScore = Infinity
  for (const [dx, dz] of offsets) {
    const sx = x + dx, sz = z + dz
    if (buildingBlocked(sx, sz, .02) || insideLandmarkObstacles(obstacles, sx, sz)) continue
    let hits = 0
    if (checkSight) {
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .25))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        if (buildingBlocked(sx - dx * t, sz - dz * t, 0)) hits++
      }
    }
    if (!hits) return [dx, dz]
    if (hits < bestScore) { best = [dx, dz]; bestScore = hits }
  }
  return best || offsets[0]
}
