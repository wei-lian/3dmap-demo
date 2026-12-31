import { nanchangPlaces } from './places.js'

// Scene units per authored model metre. Match the scale in atlas.vue.
export const TENGWANG_MODEL_SCALE = .036
const METRES_PER_SCENE_UNIT = 10

// makeTengwang rotates the model by +90° around Y. Transform its local
// ground coordinates to the same world coordinates used by the terrain.
function worldOutline(points, centerX, centerZ) {
  const scale = TENGWANG_MODEL_SCALE * METRES_PER_SCENE_UNIT
  return points.flatMap(([x, z]) => [centerX + z * scale, centerZ - x * scale])
}

// The podium and stair treads in makeTengwang, projected onto the ground.
// This is a rendering exclusion only. It does not change the OSM road data.
export function tengwangGroundOutline(centerX, centerZ) {
  const side = [[83, -63], [83, 63], [47, 63]]
  for (let i = 8; i >= 0; i--) {
    const halfWidth = 35 + i * 1.5
    const end = 104 - i * 5 + 3.5
    side.push([halfWidth, end])
    if (i > 0) side.push([halfWidth - 1.5, end])
  }
  const outline = [...side, ...side.slice().reverse().map(([x, z]) => [-x, z])]
  return worldOutline(outline, centerX, centerZ)
}

const pavilion = nanchangPlaces.find(place => place.id === 'tengwang')
const centerX = pavilion.x * METRES_PER_SCENE_UNIT, centerZ = pavilion.z * METRES_PER_SCENE_UNIT
export const TENGWANG_CENTER_METRES = [centerX, centerZ]

// Grounded boxes in the authored model's X/Z frame, including the stair treads.
export const TENGWANG_GROUND_RECTS = [
  [0, 0, 166, 126],
  ...Array.from({ length: 10 }, (_, i) => [0, 104 - i * 5, 70 + i * 3, 7]),
  ...[-1, 1].flatMap(sign => [
    [sign * 120, 0, 40, 42], [sign * 90, 0, 56, 32], [sign * 43, 110, 18, 18]
  ])
]
const rectangle = (x, z, width, depth) => worldOutline([
  [x - width / 2, z - depth / 2], [x + width / 2, z - depth / 2],
  [x + width / 2, z + depth / 2], [x - width / 2, z + depth / 2]
], centerX, centerZ)

// Side wings, corridors and lion plinths are also grounded in makeTengwang.
// Separate clips make their overlapping footprints a union.
export const tengwangSurfaceMasks = [
  tengwangGroundOutline(centerX, centerZ),
  ...[-1, 1].flatMap(sign => [
    rectangle(sign * 120, 0, 40, 42), rectangle(sign * 90, 0, 56, 32),
    rectangle(sign * 43, 110, 18, 18)
  ])
]
