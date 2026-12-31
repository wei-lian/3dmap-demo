import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const campusCityKitUrl = new URL('./assets/campus-streets.glb', import.meta.url)
const names = ['bench', 'bin', 'lantern', 'planter', 'camphor', 'ginkgo', 'cedar', 'grove',
  'courtyard', 'residence', 'shop', 'tower']
const roles = ['stone', 'glass', 'light', 'accent']

// 城市只加载从智慧园区提取的静态部件，不加载楼层和人物资源。
export async function loadCampusCityKit(signal) {
  const response = await fetch(campusCityKitUrl, { signal })
  if (!response.ok) throw new Error(`园区街景资源加载失败 ${response.status}`)
  const bytes = await response.arrayBuffer()
  signal?.throwIfAborted()
  const kit = await parseCampusCityKit(bytes)
  if (signal?.aborted) { kit.dispose(); signal.throwIfAborted() }
  return kit
}

// GLB 保留顶点色。几何和材质由资源包持有，场景实例只持有实例矩阵。
export async function parseCampusCityKit(bytes) {
  const { scene } = await new GLTFLoader().parseAsync(bytes, '')
  const assets = new Map(), originals = new Set(), geometries = new Set()
  const materials = new Map(roles.map(role => [role, new T.MeshLambertMaterial({ vertexColors: true })]))
  for (const node of scene.children) {
    const parts = [], bounds = new T.Box3()
    node.traverse(mesh => {
      if (!mesh.isMesh) return
      const role = mesh.material.name.replace('Campus_', '')
      originals.add(mesh.material)
      geometries.add(mesh.geometry)
      if (!materials.has(role) || !mesh.geometry.attributes.color) return
      mesh.geometry.computeBoundingBox()
      bounds.union(mesh.geometry.boundingBox)
      parts.push({ geometry: mesh.geometry, material: materials.get(role), role })
    })
    assets.set(node.userData.asset, { parts, bounds })
  }
  for (const material of originals) material.dispose()
  if (names.some(name => !assets.get(name)?.parts.length || assets.get(name).bounds.isEmpty())) {
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    throw new Error('园区街景资源不完整')
  }
  return {
    get: name => assets.get(name),
    dispose() {
      geometries.forEach(geometry => geometry.dispose())
      materials.forEach(material => material.dispose())
      assets.clear()
    }
  }
}

// 坐标和尺寸使用米。模型底面居中，远景替身与近景保持相同的位置和缩放。
export function createCampusCityLayer(kit, placements) {
  const root = new T.Group(), groups = new Map()
  root.name = '智慧园区街景模型'
  const matrix = new T.Matrix4(), rotation = new T.Quaternion(), up = new T.Vector3(0, 1, 0)
  const position = new T.Vector3(), scale = new T.Vector3(), center = new T.Vector3()
  for (const item of placements) {
    if (!kit.get(item.name)?.parts.length) continue
    if (!groups.has(item.name)) groups.set(item.name, [])
    groups.get(item.name).push(item)
  }
  const batches = []
  for (const [name, items] of groups) {
    const asset = kit.get(name), simple = kit.get(name + '_far')
    asset.bounds.getCenter(center)
    center.y = asset.bounds.min.y
    const entries = items.map(({ x, y = 0, z, angle = 0, sx = 1, sy = 1, sz = 1 }) => {
      rotation.setFromAxisAngle(up, angle)
      scale.set(sx, sy, sz)
      position.set(x, y, z).sub(center.clone().multiply(scale).applyQuaternion(rotation))
      return { x, y, z, matrix: matrix.compose(position, rotation, scale).clone(), level: -1 }
    })
    function bucket(parts) {
      return parts.map(({ geometry, material }) => {
        const mesh = new T.InstancedMesh(geometry, material, entries.length)
        mesh.name = name
        mesh.count = 0
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        root.add(mesh)
        return mesh
      })
    }
    batches.push({ entries, near: bucket(asset.parts), far: simple && bucket(simple.parts) })
  }
  // 远近切换只在实例所属层变化时更新矩阵。
  function update(camera, near = 180, far = Infinity) {
    for (const batch of batches) {
      let changed = false
      for (const item of batch.entries) {
        const d = Math.hypot(item.x - camera.x, item.y - camera.y, item.z - camera.z)
        const level = d > far ? -1 : batch.far && d > near ? 1 : 0
        if (level !== item.level) { item.level = level; changed = true }
      }
      if (!changed) continue
      for (const [level, meshes] of [[0, batch.near], [1, batch.far]]) {
        if (!meshes) continue
        let count = 0
        for (const item of batch.entries) if (item.level === level) {
          for (const mesh of meshes) mesh.setMatrixAt(count, item.matrix)
          count++
        }
        for (const mesh of meshes) {
          mesh.count = count
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    }
  }
  return { root, update, dispose() {
    root.traverse(mesh => { if (mesh.isInstancedMesh) mesh.dispose() })
    root.clear()
  } }
}
