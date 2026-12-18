import * as T from 'three'

// 纹理只在建模时生成，使用相同种子，切换校园、远近镜头时保持一致。
function texture(pixels, size) {
  const map = new T.DataTexture(pixels, size, size)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// 周期噪声可无缝重复。草地保留深浅斑驳，水面沿水平方向拉长高光。
export function groundCover(water = false) {
  const size = 256, pixels = new Uint8ClampedArray(size * size * 4)
  const field = new Float32Array(size * size)
  let seed = 2217
  for (const n of [4, 8, 16, 32, 64, 128, 256]) {
    const w = water ? n / 4 : n
    const noise = Float32Array.from({length: w * n}, () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5)
    for (let z = 0; z < size; z++) {
      const v = z * n / size, row = Math.floor(v) * w, next = (row + w) % noise.length
      for (let x = 0; x < size; x++) {
        const u = x * w / size, left = Math.floor(u), right = (left + 1) % w
        const a = T.MathUtils.lerp(noise[row + left], noise[row + right], u % 1)
        const b = T.MathUtils.lerp(noise[next + left], noise[next + right], u % 1)
        field[z * size + x] += T.MathUtils.lerp(a, b, v % 1)
      }
    }
  }
  field.forEach((value, i) => {
    const light = 195 + value * (water ? 35 : 29)
    pixels[i * 4] = water ? light + 25 * value : light
    pixels[i * 4 + 1] = light
    pixels[i * 4 + 2] = light - 12 * value
    pixels[i * 4 + 3] = 255
  })
  const map = texture(new Uint8Array(pixels.buffer), size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.setScalar(1 / (water ? 92 : 126))
  return map
}

// 一张纹理是一簇枝叶，保留叶片间的空隙。远处的树冠使用自动缩小的纹理。
export function leaves(pine) {
  const size = 256, pixels = new Uint8ClampedArray(size * size * 4)
  let seed = pine ? 1723 : 4891
  const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function leaf(x, y, length, angle, tint) {
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const width = length * (pine ? .22 : .55)
    const x0 = Math.max(0, Math.floor(x - length)), y0 = Math.max(0, Math.floor(y - length))
    for (let j = y0; j < Math.min(size, y + length); j++) {
      for (let i = x0; i < Math.min(size, x + length); i++) {
        const u = ((i - x) * cos + (j - y) * sin) / length
        const v = ((j - y) * cos - (i - x) * sin) / width
        if (u * u + Math.abs(v) > 1) continue
        const offset = (j * size + i) * 4
        const light = tint * (v > 0 ? 1 : .78)
        pixels[offset] = light * 1.04
        pixels[offset + 1] = light
        pixels[offset + 2] = light * .9
        pixels[offset + 3] = 255
      }
    }
  }
  if (pine) {
    for (let row = 0; row < 20; row++) {
      const y = row * 10 + 49
      for (const side of [-1, 1]) {
        const span = (1 - row / 21) * (81 + rng() * 36)
        for (let n = 0; n < span; n += .8) {
          const tip = n / span, x = 128 + n * side
          const z = y - 34 * tip + 14 * tip ** 3 + rng() * 17 - 14
          leaf(x, z, 6 + rng() * 9, side * (.8 - rng() * 1.8), 85 + rng() * 112 + tip * 49)
        }
      }
    }
  } else {
    for (let group = 0; group < 92; group++) {
      const radius = 97 * Math.sqrt(rng()), angle = rng() * 2 * Math.PI
      const x = 128 + Math.sin(angle) * radius, y = 128 + Math.cos(angle) * radius
      const value = 97 + rng() * 102 + (y - 100) * .22
      for (let i = 0; i < 34; i++) {
        const a = rng() * 2 * Math.PI, r = rng() * 24
        leaf(x + Math.cos(a) * r, y + Math.sin(a) * r, 4 + rng() * 7, a, value + rng() * 70)
      }
    }
  }
  const map = texture(new Uint8Array(pixels.buffer), size)
  map.anisotropy = 4
  return map
}

// 使用朝向冠层外侧的法线，叶片两面共享连续的光照，避免枝叶交界出现暗色十字。
export function canopy(pine) {
  const positions = [], normals = [], uvs = [], colors = [], indices = []
  const geometry = new T.BufferGeometry()
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI / 5
    const tilt = i < 3 ? .12 : pine ? .48 : 1.13
    const size = pine ? 1.16 : 1.25
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const depth = v * Math.sin(tilt)
      const height = v * Math.cos(tilt) + (i === 4 ? .22 : 0)
      const x = u * Math.cos(a) - depth * Math.sin(a)
      const z = u * Math.sin(a) + depth * Math.cos(a)
      positions.push(x * size, height * size, z * size)
      normals.push(x, 1.1 + height * .55, z)
      uvs.push((u + 1) / 2, (v + 1) / 2)
      const light = .88 + .48 * height
      colors.push(light, light, light)
    }
    const j = i * 4
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3, j, j + 2, j + 1, j, j + 3, j + 2)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.normalizeNormals()
  return geometry
}
