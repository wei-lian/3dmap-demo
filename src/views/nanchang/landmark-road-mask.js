import { TENGWANG_CENTER_METRES, TENGWANG_GROUND_RECTS, TENGWANG_MODEL_SCALE } from './landmark-footprints.js'

const STREET_SURFACES = new Set(['路缘与人行道', '道路与步道', '标线', '过街线'])
const MODEL_METRES = TENGWANG_MODEL_SCALE * 10
const glsl = n => Number(n).toFixed(4)
const footprintTests = TENGWANG_GROUND_RECTS.map(([x,z,w,d]) =>
  `(abs(vTengwangXZ.x - ${glsl(x)}) <= ${glsl(w / 2)} && abs(vTengwangXZ.y - ${glsl(z)}) <= ${glsl(d / 2)})`
).join(' ||\n')

// Clip the rendered road surfaces under the podium, stairs and side wings.
// The city network uses scene units, while the street workshop uses local metres.
export function clipTengwangRoads(root, { originX = 0, originZ = 0, sceneUnits = false, street = false } = {}) {
  if (!root) return root
  const [centerX, centerZ] = TENGWANG_CENTER_METRES
  const frame = { value: [originX - centerX, originZ - centerZ, sceneUnits ? 10 : 1] }
  const materials = new Map()
  root.traverse(node => {
    if (!node.isMesh || !node.material || street && !STREET_SURFACES.has(node.name)) return
    const source = node.material
    if (!materials.has(source)) {
      const material = source.clone()
      const previous = source.onBeforeCompile
      const previousKey = source.customProgramCacheKey.bind(source)
      material.onBeforeCompile = shader => {
        previous.call(source, shader)
        shader.uniforms.tengwangFrame = frame
        shader.vertexShader = `uniform vec3 tengwangFrame; varying vec2 vTengwangXZ;\n${shader.vertexShader}`
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec2 metres = position.xz * tengwangFrame.z + tengwangFrame.xy;
            vTengwangXZ = vec2(-metres.y, metres.x) / ${glsl(MODEL_METRES)};`)
        shader.fragmentShader = `varying vec2 vTengwangXZ;\n${shader.fragmentShader}`
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            if (abs(vTengwangXZ.x) < 145.0 && vTengwangXZ.y > -64.0 && vTengwangXZ.y < 120.0) {
              if (${footprintTests}) discard;
            }`)
      }
      material.customProgramCacheKey = () => `${previousKey()}-tengwang-road-mask-v1`
      material.needsUpdate = true
      materials.set(source, material)
    }
    node.material = materials.get(source)
  })
  return root
}
