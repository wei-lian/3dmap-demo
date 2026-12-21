// 先累加同一帧内的输入，再一起提交。拖动松手时也会保留最后一次位移。
export function frameCamera(initial, publish, request = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let latest = initial, committed = initial, pending = null
  function flush() {
    pending = null
    if (latest.x === committed.x && latest.z === committed.z && latest.zoom === committed.zoom) return
    committed = latest
    publish(latest)
  }
  function stop() {
    if (pending !== null) cancel(pending)
    pending = null
  }
  return {
    read: () => latest,
    queue(next) {
      latest = next
      if (pending === null) pending = request(flush)
    },
    // 镜头飞行和跟随已经在动画帧中运行，无需再排一帧。
    set(next) {
      stop()
      latest = next
      flush()
    },
    stop
  }
}

export function limitView({x,z,zoom}, {w,h,base,lower}) {
  zoom = Math.max(lower, Math.min(5, zoom))
  const scale = base * zoom
  const dx = Math.max(130, Math.min(1090, 2480 - w/(2*scale)))
  const dz = Math.max(220, Math.min(860, 2040 - h/(2*scale)))
  return {
    x: Math.max(600-dx, Math.min(600+dx, x)),
    z: Math.max(510-dz, Math.min(510+dz, z)),
    zoom
  }
}

// 将旧手势中心下的世界坐标移到新手势中心。单指拖动和滚轮是它的特例。
export function gestureView(current, bounds, factor, x, y, dx = 0, dy = 0) {
  const {origin,base,lower} = bounds
  const zoom = Math.max(lower, Math.min(5, current.zoom * factor))
  const after = base * zoom
  const delta = 1/(base * current.zoom) - 1/after
  return limitView({
    x: current.x + (x-origin.x)*delta - dx/after,
    z: current.z + (y-origin.y)*delta - dy/after,
    zoom
  }, bounds)
}

export function wheelZoom({deltaY,deltaMode}) {
  const pixels = deltaY * (deltaMode === 1 ? 32 : deltaMode === 2 ? 160 : 1)
  return 1.13 ** (-Math.max(-200, Math.min(200, pixels)) / 100)
}
