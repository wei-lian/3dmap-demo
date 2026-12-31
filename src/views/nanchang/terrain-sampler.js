// Sample the rendered triangles rather than the higher-resolution DEM. This
// keeps eye height, building bases and roads on the same surface as the GPU.
// The compiled surface uses 200 m cells (20 scene units). The fallback grid
// can pass a larger cell size matching its longest triangle edge.
export function createTerrainSampler(geometry, cellSize = 20) {
  const positions = geometry.getAttribute('position')?.array
  const indices = geometry.getIndex()?.array
  if (!positions || !indices || !indices.length || !(cellSize > 0)) return () => null

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); maxX = Math.max(maxX, positions[i])
    minZ = Math.min(minZ, positions[i + 2]); maxZ = Math.max(maxZ, positions[i + 2])
  }
  const x0 = Math.floor(minX / cellSize) - 1, z0 = Math.floor(minZ / cellSize) - 1
  const cols = Math.ceil(maxX / cellSize) - x0 + 2
  const rows = Math.ceil(maxZ / cellSize) - z0 + 2
  const heads = new Int32Array(cols * rows)
  const next = new Int32Array(indices.length / 3)
  for (let i = 0, triangle = 0; i < indices.length; i += 3, triangle++) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
    const x = (positions[a] + positions[b] + positions[c]) / 3
    const z = (positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3
    const cell = (Math.floor(z / cellSize) - z0) * cols + Math.floor(x / cellSize) - x0
    next[triangle] = heads[cell]
    heads[cell] = triangle + 1
  }

  function sampleCell(cx, cz, x, z) {
    if (cx < 0 || cx >= cols || cz < 0 || cz >= rows) return null
    for (let entry = heads[cz * cols + cx]; entry; entry = next[entry - 1]) {
      const i = (entry - 1) * 3
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
      const ax = positions[a], az = positions[a + 2]
      const bx = positions[b] - ax, bz = positions[b + 2] - az
      const dx = positions[c] - ax, dz = positions[c + 2] - az
      const det = bx * dz - bz * dx
      if (Math.abs(det) < 1e-9) continue
      const u = ((x - ax) * dz - (z - az) * dx) / det
      const v = (bx * (z - az) - bz * (x - ax)) / det
      if (u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7) {
        return positions[a + 1] * (1 - u - v) + positions[b + 1] * u + positions[c + 1] * v
      }
    }
    return null
  }

  return (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z) || x < minX || x > maxX || z < minZ || z > maxZ) return null
    const cx = Math.floor(x / cellSize) - x0, cz = Math.floor(z / cellSize) - z0
    const direct = sampleCell(cx, cz, x, z)
    if (direct !== null) return direct
    // Boundary triangles can be assigned to the neighbouring cell by their
    // centroid, including points exactly on the lattice edge.
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue
      const height = sampleCell(cx + dx, cz + dz, x, z)
      if (height !== null) return height
    }
    return null
  }
}
