import { TENGWANG_CENTER_METRES, TENGWANG_GROUND_RECTS, TENGWANG_MODEL_SCALE } from './landmark-footprints.js'
import { jiangxiMuseumFootprint } from './museum-landmark.js'
import { nanchangPlaces } from './places.js'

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

// The museum outline is in local metres. The temple's compact illustrative
// courtyard follows its authored hall, side wings, gate and paving. Road
// meshes can be in any parent frame, so the shader uses world scene units.
const museum = nanchangPlaces.find(place => place.id === 'jiangxi-museum')
const wanshou = nanchangPlaces.find(place => place.id === 'wanshougong')
const rectangle = (x,z,w,d) => [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]
const wanshouRects = [
  [0,-9,16,10], [-13,1,4.9,13], [13,1,4.9,13], [0,13,12,5.2], [0,3.5,19,14]
]
const museumMid = jiangxiMuseumFootprint.reduce(([x,z],[a,b]) => [x+a/jiangxiMuseumFootprint.length,z+b/jiangxiMuseumFootprint.length],[0,0])
// Match the museum plinth's 1.015 expansion and its front steps.
const museumPlinth = jiangxiMuseumFootprint.map(([x,z]) => [
  museumMid[0]+(x-museumMid[0])*1.015, museumMid[1]+(z-museumMid[1])*1.015
])
const museumYaw = Math.PI / 2 - 26.3 * Math.PI / 180
const museumSteps = rectangle(4,54.48,23,5.84).map(([x,z]) => [
  Math.cos(museumYaw)*x+Math.sin(museumYaw)*z, -Math.sin(museumYaw)*x+Math.cos(museumYaw)*z
])

export const additionalLandmarkMasks = [
  { center: [museum.x,museum.z], rings: [museumPlinth,museumSteps] },
  { center: [wanshou.x,wanshou.z], rings: wanshouRects.map(args => rectangle(...args)) }
]

function maskCode({center,rings}, index) {
  const p = `landmarkLocal${index}`
  const bounds = rings.flat().reduce(([a,b,c,d],[x,z]) => [Math.min(a,x),Math.min(b,z),Math.max(c,x),Math.max(d,z)],
    [Infinity,Infinity,-Infinity,-Infinity])
  const polygons = rings.map((ring, ringIndex) => {
    const inside = `landmarkInside${index}_${ringIndex}`
    const edges = ring.map(([x,z],i) => {
      const [bx,bz] = ring[(i+1)%ring.length]
      if (Math.abs(bz-z) < 1e-8) return ''
      // The half-open edge test also handles concave outlines.
      return `if ((${glsl(z)} > ${p}.y) != (${glsl(bz)} > ${p}.y) &&\n` +
        `    ${p}.x < ${glsl(x)} + (${p}.y - (${glsl(z)})) * ${glsl((bx-x)/(bz-z))}) ${inside} = !${inside};`
    }).join('\n')
    return `bool ${inside} = false;\n${edges}\nif (${inside}) discard;`
  }).join('\n')
  return `{
    vec2 ${p} = (vAdditionalWorldXZ - vec2(${glsl(center[0])}, ${glsl(center[1])})) * 10.0;
    if (${p}.x >= ${glsl(bounds[0])} && ${p}.y >= ${glsl(bounds[1])} &&
        ${p}.x <= ${glsl(bounds[2])} && ${p}.y <= ${glsl(bounds[3])}) {
      ${polygons}
    }
  }`
}

const additionalMaskCode = additionalLandmarkMasks.map(maskCode).join('\n')

export function clipAdditionalLandmarkRoads(root, { street = false } = {}) {
  if (!root) return root
  const materials = new Map()
  function masked(source) {
    if (!source || source.userData.additionalLandmarkRoadMask) return source
    if (materials.has(source)) return materials.get(source)
    const material = source.clone()
    const previous = source.onBeforeCompile
    const previousKey = source.customProgramCacheKey.bind(source)
    material.userData.additionalLandmarkRoadMask = true
    material.onBeforeCompile = shader => {
      previous.call(material, shader)
      shader.vertexShader = 'varying vec2 vAdditionalWorldXZ;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', `vec4 additionalPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            additionalPosition = instanceMatrix * additionalPosition;
          #endif
          vAdditionalWorldXZ = (modelMatrix * additionalPosition).xz;
          #include <project_vertex>`)
      shader.fragmentShader = 'varying vec2 vAdditionalWorldXZ;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${additionalMaskCode}`)
    }
    material.customProgramCacheKey = () => `${previousKey()}-additional-landmark-road-mask-v1`
    material.needsUpdate = true
    materials.set(source, material)
    return material
  }
  root.traverse(node => {
    if (!node.isMesh || !node.material || street && !STREET_SURFACES.has(node.name)) return
    node.material = Array.isArray(node.material) ? node.material.map(masked) : masked(node.material)
  })
  return root
}
