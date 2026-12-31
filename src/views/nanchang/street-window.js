import * as T from 'three'
import { nearestWalkStreet } from './walk-surface.js'
import { addStreetSigns } from './street-signs.js'
import { planActivity } from '../city-life/plan-activity.js'
import { createStreetSurfaceFinish } from './street-surface.js'
import { clipAdditionalLandmarkRoads } from './landmark-road-mask.js'

const UNIT = .1
const HALF = 32
const streetBindings = new WeakMap()

// Clip only the city building and tree layers under the detailed street window.
// The same uniform also works for instanced buildings and trees.
export function clipCityUnderStreet(root, windowUniform) {
  const seen = new Set()
  root?.traverse(node => {
    for (const material of [node.material].flat()) {
      if (!material || seen.has(material)) continue
      seen.add(material)
      // Shared kit materials can be present in both trees and park furniture.
      // Reuse the uniform instead of injecting the shader declarations twice.
      const existing = streetBindings.get(material)
      if (existing) { existing.value = windowUniform; continue }
      const binding = { value: windowUniform }
      streetBindings.set(material, binding)
      const previous = material.onBeforeCompile
      const key = material.customProgramCacheKey.bind(material)
      material.onBeforeCompile = shader => {
        previous.call(material, shader)
        shader.uniforms.streetWindow = binding
        shader.vertexShader = 'varying vec2 vStreetWindowXZ;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          `vec4 streetPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            streetPosition = instanceMatrix * streetPosition;
          #endif
          vStreetWindowXZ = (modelMatrix * streetPosition).xz;
          #include <project_vertex>`
        )
        shader.fragmentShader = 'uniform vec4 streetWindow; varying vec2 vStreetWindowXZ;\n' +
          shader.fragmentShader.replace('#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
            if (streetWindow.w > 0.5 &&
              max(abs(vStreetWindowXZ.x - streetWindow.x), abs(vStreetWindowXZ.y - streetWindow.y)) < streetWindow.z)
              discard;`)
      }
      material.customProgramCacheKey = () => key() + '-street-window'
      material.needsUpdate = true
    }
  })
}

function release(root) {
  const resources = new Set()
  root?.traverse(node => {
    if (node.geometry) resources.add(node.geometry)
    for (const m of [node.material].flat()) if (m) {
      resources.add(m)
      if (m.map) resources.add(m.map)
    }
    if (node.isInstancedMesh) node.dispose()
  })
  resources.forEach(resource => resource.dispose())
  root?.removeFromParent()
}

// Drape the metre-based street model over the same triangles used for walking.
export function placeStreetOnTerrain(detail, heightAt) {
  const { root, center } = detail
  const base = heightAt(center.x, center.z)
  const cache = new Map()
  for (const mesh of [...root.children]) {
    // The city terrain already carries land use and water.
    if (['街坊地表', '水面'].includes(mesh.name)) {
      mesh.geometry?.dispose()
      root.remove(mesh)
      continue
    }
    const position = mesh.geometry?.getAttribute('position')
    if (!position) continue
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i)
      const key = Math.round(x * 2) + ':' + Math.round(z * 2)
      let delta = cache.get(key)
      if (delta === undefined) {
        delta = (heightAt(center.x + x * UNIT, center.z + z * UNIT) - base) / UNIT
        cache.set(key, delta)
      }
      position.setY(i, position.getY(i) + delta)
    }
    position.needsUpdate = true
    mesh.geometry.computeVertexNormals()
    mesh.geometry.computeBoundingSphere()
  }
  root.scale.setScalar(UNIT)
  root.position.set(center.x, base - .94 * UNIT + .002, center.z)
  return root
}

export function createStreetWindow(scene, heightAt, loadCityData) {
  const uniform = new T.Vector4(0, 0, HALF, 0)
  const surfaces = createStreetSurfaceFinish()
  let current, dataPromise, timer, pending, unavailable, generation = 0, disposed = false
  async function load() {
    if (!dataPromise) {
      const json = async url => {
        const r = await fetch(url)
        if (!r.ok) throw new Error(url + ' ' + r.status)
        return r.json()
      }
      dataPromise = Promise.all([
        loadCityData(), json('/nanchang/buildings.json'),
        fetch('/nanchang/blocks.bin').then(r => {
          if (!r.ok) throw new Error('街坊数据 ' + r.status)
          return r.arrayBuffer()
        }),
        json('/nanchang/landuse.json').catch(() => []),
        import('./street-scene.js')
      ]).catch(error => { dataPromise = null; throw error })
    }
    return dataPromise
  }
  function hide() {
    generation++
    clearTimeout(timer)
    pending = null
    if (current) current.root.visible = false
    uniform.w = 0
  }
  function releaseDetail(detail) {
    detail?.activity?.dispose()
    release(detail?.root)
  }
  function update(x, z, distance, roadName = '', layers = {}, playing = true) {
    if (disposed || !Number.isFinite(x + z + distance) || distance > 110) {
      if (uniform.w || pending) hide()
      return
    }
    const near = (point, range = 8) => point && Math.hypot(x - point.x, z - point.z) < range
    if (near(current?.center, 23)) {
      clearTimeout(timer)
      pending = null
      current.root.visible = true
      if (current.activity) {
        current.activity.root.visible = layers.roads !== false
        if (distance < 65 && layers.roads !== false) current.activity.update(performance.now() / 1000, !playing)
      }
      for (const mesh of current.root.children) {
        if (mesh === current.activity?.root) continue
        const road = /路缘|道路|标线|过街线|临水石栏/.test(mesh.name)
        const building = /建筑|街坊示意|沿街民居/.test(mesh.name)
        mesh.visible = mesh.name === '街牌文字' ? layers.labels !== false
          : road ? layers.roads !== false : building ? layers.blocks !== false : true
      }
      uniform.set(current.center.x, current.center.z, HALF, 1)
      return
    }
    if (near(pending) || near(unavailable)) return
    clearTimeout(timer)
    const ticket = ++generation
    pending = { x, z }
    timer = setTimeout(async () => {
      try {
        const [cityData, buildings, blocks, plots, { createNanchangStreetScene, addNanchangStreetCanopy }] = await load()
        if (disposed || ticket !== generation) return
        let road = nearestWalkStreet(cityData.names, x, z, roadName)
        // Once the walker leaves the selected road, use the nearest mapped street.
        if (!road || Math.hypot(road.x - x, road.z - z) > 22) {
          road = nearestWalkStreet(cityData.names, x, z)
        }
        // A named road may be far from the current place.
        if (!road || Math.hypot(road.x - x, road.z - z) > 22) {
          unavailable = { x, z }
          hide()
          return
        }
        const detail = createNanchangStreetScene({ road, cityData, buildings, blocks, plots })
        if (disposed || ticket !== generation) { release(detail.root); return }
        addStreetSigns(detail.root)
        placeStreetOnTerrain(detail, heightAt)
        addNanchangStreetCanopy(detail, heightAt)
        surfaces.apply(detail.root)
        clipAdditionalLandmarkRoads(detail.root, { street: true })
        const base = heightAt(detail.center.x, detail.center.z)
        const plan = detail.root.userData.landscape?.plan
        if (plan) {
          const focus = detail.toLocal(x,z)
          detail.activity = planActivity(plan, (x,z,kind) =>
            (kind === 'person' ? .974 : 1) +
            (heightAt(detail.center.x + x * UNIT, detail.center.z + z * UNIT) - base) / UNIT, {
              focus: [focus.x, focus.z],
              direction: [road.x + road.tx * 3 - x, road.z + road.tz * 3 - z]
            })
          detail.root.add(detail.activity.root)
        }
        releaseDetail(current)
        current = detail
        unavailable = null
        scene.add(detail.root)
        uniform.set(detail.center.x, detail.center.z, HALF, 1)
        pending = null
      } catch (error) {
        if (!disposed && ticket === generation) {
          pending = null
          console.warn('南昌街景暂不可用', error)
        }
      }
    }, 160)
  }
  return { uniform, update, hide, dispose() {
    disposed = true
    hide()
    releaseDetail(current)
    surfaces.dispose()
    current = null
  } }
}
