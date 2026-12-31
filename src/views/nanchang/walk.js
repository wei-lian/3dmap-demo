import { MathUtils } from 'three'
import { bindInput } from '../campus/roam/input.js'

// 城市场景每单位 10 米，沿用绍兴的实际步速和视角参数。
const UNIT = .1
const STEP = .085 * UNIT
const EYE = 1.62 * UNIT

export function walkStep(point, dx, dz, blocked) {
  const count = Math.ceil(Math.hypot(dx, dz) / STEP)
  if (!count) return point
  const xStep = dx / count, zStep = dz / count
  let next = { ...point }
  for (let i = 0; i < count; i++) {
    const x = next.x + xStep, z = next.z + zStep
    if (!blocked(x, z)) { next = { x, z }; continue }
    // 分轴滑动，沿建筑边缘移动时不会整步停住。
    if (Math.abs(xStep) > 1e-8 && !blocked(x, next.z)) next = { x, z: next.z }
    else if (Math.abs(zStep) > 1e-8 && !blocked(next.x, z)) next = { x: next.x, z }
    else break
  }
  return next
}

export function createNanchangWalk({ canvas, camera, scene, heightAt, blocked = () => false, look = { id: 'yan' }, onState = () => {} }) {
  let point, spawn, eye = 0, yaw = 0, pitch = 0, distance = 0, stuck = 0
  let fast = false, third = false, loading = false, failed = false, live = true
  let fov = 60, range = 3.6 * UNIT, face = 0, gesture = 0, actor, job
  let previousState = ''
  const state = () => ({ x: point?.x ?? 0, z: point?.z ?? 0, yaw, bearing: (Math.round(MathUtils.radToDeg(yaw)) % 360 + 360) % 360,
    meters: Math.floor(distance), fast, blocked: stuck > .23, third, loading, failed })
  function report() {
    const next = state(), key = JSON.stringify(next)
    if (key !== previousState) { previousState = key; onState(next) }
  }
  function turn(dx, dy) {
    yaw = (yaw + dx) % (2 * Math.PI)
    pitch = MathUtils.clamp(pitch + dy, -1.36, 1.4)
  }
  function jump(next = spawn) {
    if (!next) return false
    spawn = { ...next }
    point = { x: next.x, z: next.z }
    eye = heightAt(point.x, point.z)
    yaw = Math.atan2(next.targetX - point.x, point.z - next.targetZ)
    pitch = Math.atan2(next.targetY - eye - EYE, Math.hypot(next.targetX - point.x, next.targetZ - point.z))
    face = Math.PI - yaw
    distance = stuck = gesture = 0
    input.clear()
    draw()
    return true
  }
  function wave(name = 'Wave') {
    if (!actor || !third) return
    actor.action(name, true)
    gesture = actor.gestureTime(name)
    face = -yaw
  }
  async function dress(next = look) {
    look = next
    job?.abort()
    actor?.dispose()
    actor = null
    third = loading = true
    failed = false
    report()
    const request = job = new AbortController()
    try {
      const { createActor } = await import('../campus/people/actor.js')
      if (request.signal.aborted) return
      const loaded = await createActor(look, request.signal)
      if (!live || request.signal.aborted) { loaded.dispose(); return }
      actor = loaded
      actor.root.scale.setScalar(UNIT)
      scene.add(actor.root)
      face = Math.PI - yaw
    } catch {
      if (!request.signal.aborted) { third = false; failed = true }
    } finally {
      if (!request.signal.aborted && live) { loading = false; report() }
    }
  }
  function switchView() {
    if (!third && !actor) { if (!loading) return dress(); return }
    third = !third
    pitch = 0
    report()
  }
  const input = bindInput(canvas, {
    turn, restart: () => jump(), switchView, wave, bow: () => wave('Bow'), toggleTrip() {},
    zoom(d) {
      if (third) range = MathUtils.clamp(range + d * .35 * UNIT, 2.1 * UNIT, 6.2 * UNIT)
      else fov = MathUtils.clamp(fov + d * 4, 28, 84)
    }
  })
  function draw() {
    if (!point) return
    let x = point.x, z = point.z, y = eye + EYE, tilt = pitch
    if (actor) {
      actor.root.position.set(point.x, eye, point.z)
      actor.root.rotation.y = face
      actor.root.visible = false
      if (third) {
        const at = eye + Math.min(1.17, actor.eye * .8) * UNIT
        const angle = pitch - .134, dx = -Math.sin(yaw) * range * Math.cos(angle)
        const dz = Math.cos(yaw) * range * Math.cos(angle), dy = -Math.sin(angle) * range
        let k = 1
        const samples = Math.ceil(range / (.13 * UNIT))
        for (let i = 1; i <= samples; i++) {
          if (blocked(point.x + dx * i / samples, point.z + dz * i / samples)) { k = (i - 1) / samples; break }
        }
        if (k * range > .82 * UNIT) {
          x += k * dx; z += k * dz
          y = Math.max(eye + .18 * UNIT, at + k * dy)
          tilt = angle
          actor.root.visible = true
        }
      }
    }
    camera.position.set(x, y, z)
    camera.rotation.set(tilt, -yaw, 0, 'YXZ')
    camera.fov = Math.min(94, fov + Math.max(0, 1 - camera.aspect) * 39)
    camera.updateProjectionMatrix()
    report()
  }
  function update(delta) {
    if (!live || !point) return
    const dt = Math.min(.1, Math.max(0, delta))
    const { forward, right, rotate, fast: shift, frozen } = input.read()
    if (frozen) return
    if (rotate) turn(rotate * dt * 1.7, 0)
    let moved = 0
    if (forward || right) {
      const step = dt * (shift || fast ? 3.65 : 1.55) * UNIT / Math.max(1, Math.hypot(forward, right))
      const s = Math.sin(yaw), c = Math.cos(yaw)
      const next = walkStep(point, (s * forward + c * right) * step, (-c * forward + s * right) * step, blocked)
      moved = Math.hypot(next.x - point.x, next.z - point.z)
      if (moved > 1e-8) {
        const heading = Math.atan2(next.x - point.x, next.z - point.z)
        face += Math.atan2(Math.sin(heading - face), Math.cos(heading - face)) * (1 - Math.exp(-dt * 16))
        gesture = 0
      }
      distance += moved / UNIT
      stuck = moved > 1e-8 ? 0 : stuck + dt
      point = next
    } else stuck = 0
    const ground = heightAt(point.x, point.z)
    eye = MathUtils.damp(eye, ground, 18, dt)
    if (third && actor) {
      if (gesture > 0) { gesture -= dt; actor.tick(dt) }
      else actor.walk(dt, moved / UNIT, true, shift || fast)
    }
    draw()
  }
  return { jump, update, dress, switchView, wave, state, stick: input.stick, pause: input.pause,
    north() { yaw = 0; pitch = 0; draw() },
    fast() { fast = !fast; report() },
    dispose() { live = false; job?.abort(); actor?.dispose(); input.dispose() } }
}
