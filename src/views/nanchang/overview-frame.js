import * as T from 'three'

// Fit the complete municipal relief in the space to the right of the sidebar.
export function overviewFrame(bounds, width, height, inset = 0, fov = 38, positions = null) {
  const target = bounds.getCenter(new T.Vector3())
  const direction = new T.Vector3(0, 1, .69).normalize()
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), direction).normalize()
  const up = new T.Vector3().crossVectors(direction, right)
  const aspect = Math.max(.25, (width - inset) / Math.max(1, height))
  const tangent = Math.tan(fov * Math.PI / 360)
  let distance = 0
  if (positions) {
    const p = new T.Vector3()
    for (let i = 0; i < positions.count; i++) {
      p.fromBufferAttribute(positions, i).sub(target)
      const along = p.dot(direction)
      const horizontal = Math.abs(p.dot(right)) / aspect
      const vertical = Math.abs(p.dot(up))
      distance = Math.max(distance, along + Math.max(horizontal, vertical) / tangent)
      // The bottom of the relief is visible along its outer edge.
      p.y = bounds.min.y - 140 - target.y
      distance = Math.max(distance, p.dot(direction) + Math.max(Math.abs(p.dot(right)) / aspect, Math.abs(p.dot(up))) / tangent)
    }
  } else for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y - 140, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        const p = new T.Vector3(x, y, z).sub(target)
        distance = Math.max(distance, p.dot(direction) + Math.max(Math.abs(p.dot(right)) / aspect, Math.abs(p.dot(up))) / tangent)
      }
    }
  }
  return { target, position: direction.multiplyScalar(distance * 1.1).add(target) }
}
