import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { createNanchangWalk, walkStep } from '../src/views/nanchang/walk.js'

test('南昌步行分段检测薄墙并可沿墙滑动', () => {
  const blocked = x => x >= .04 && x <= .06
  const stopped = walkStep({ x: 0, z: 0 }, .1, 0, blocked)
  assert.ok(stopped.x < .04)
  const sliding = walkStep({ x: 0, z: 0 }, .1, .1, blocked)
  assert.ok(sliding.x < .04 && sliding.z > .07)
})

test('南昌复用绍兴输入支持移动、转向、快走、滚轮及回入口', () => {
  const oldWindow = globalThis.window, oldDocument = globalThis.document
  const win = new EventTarget(), doc = new EventTarget(), canvas = new EventTarget()
  doc.hidden = false
  doc.querySelector = () => null
  canvas.hasPointerCapture = () => false
  canvas.setPointerCapture = () => {}
  globalThis.window = win
  globalThis.document = doc
  const emit = (target, type, properties) => {
    const event = new Event(type, { cancelable: true })
    for (const [key, value] of Object.entries(properties)) Object.defineProperty(event, key, { value })
    target.dispatchEvent(event)
  }
  const camera = new PerspectiveCamera(), scene = new Scene(), states = []
  const walk = createNanchangWalk({ canvas, camera, scene, heightAt: () => 2, onState: s => states.push(s) })
  try {
    walk.jump({ x: 0, z: 0, targetX: 0, targetZ: -1, targetY: 2.2 })
    assert.ok(Math.abs(camera.position.y - 2.162) < 1e-8)
    emit(win, 'keydown', { code: 'KeyW' })
    walk.update(.1)
    assert.ok(camera.position.z < -.01)
    emit(win, 'keyup', { code: 'KeyW' })
    emit(win, 'keydown', { code: 'ShiftLeft' })
    emit(win, 'keydown', { code: 'KeyW' })
    const before = camera.position.z
    walk.update(.1)
    assert.ok(before - camera.position.z > .03)
    emit(win, 'keydown', { code: 'KeyE' })
    walk.update(.1)
    assert.ok(walk.state().yaw > 0)
    emit(win, 'keyup', { code: 'KeyE' })
    const beforeDrag = walk.state().yaw
    emit(canvas, 'pointerdown', { button: 0, pointerId: 4, clientX: 10, clientY: 10 })
    emit(canvas, 'pointermove', { pointerId: 4, pointerType: 'mouse', clientX: 30, clientY: 10 })
    emit(canvas, 'pointerup', { pointerId: 4 })
    walk.update(.01)
    assert.ok(walk.state().yaw > beforeDrag + .07)
    walk.pause(true)
    const paused = camera.position.clone()
    walk.update(.1)
    assert.ok(camera.position.equals(paused))
    walk.pause(false)
    emit(canvas, 'wheel', { deltaY: -1 })
    walk.update(.01)
    assert.equal(camera.fov, 56)
    emit(win, 'keydown', { code: 'KeyR' })
    assert.equal(camera.position.z, 0)
    assert.equal(walk.state().meters, 0)
    assert.ok(states.length > 1)
  } finally {
    walk.dispose()
    globalThis.window = oldWindow
    globalThis.document = oldDocument
  }
})
