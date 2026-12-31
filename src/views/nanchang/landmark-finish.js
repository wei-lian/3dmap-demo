import * as T from 'three'

// Reuse the project's existing surface grain. World-space coordinates keep
// stone and tile detail continuous across merged meshes and model scales.
let grain
const ready = { value: 0 }

function surfaceGrain() {
  if (grain || typeof document === 'undefined') return grain
  const url = new URL('../campus/assets/materials/surfaces.webp', import.meta.url).href
  grain = new T.TextureLoader().load(url, () => { ready.value = 1 })
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.anisotropy = 4
  return grain
}

export function finishLandmark(root) {
  const texture = surfaceGrain()
  if (!texture) return root
  const materials = new Set()
  root.traverse(node => {
    if (!node.isMesh || materials.has(node.material)) return
    const material = node.material
    materials.add(material)
    const hex = material.color.getHex()
    const r = hex >> 16, g = (hex >> 8) & 255, b = hex & 255
    // Horizontal stone courses belong on masonry, not timber or metal roofs.
    const masonry = r > 105 && g > 70 && r < g * 1.5 && b > 55
    const tile = r < 105 && g > r * 1.12 && b > r * 1.08
    material.customProgramCacheKey = () => `nanchang-landmark-grain-${masonry}-${tile}`
    material.onBeforeCompile = shader => {
      shader.uniforms.landmarkGrain = { value: texture }
      shader.uniforms.landmarkGrainReady = ready
      const varyings = 'varying vec3 landmarkPoint; varying vec3 landmarkNormal;\n'
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        landmarkPoint = (modelMatrix * vec4(position, 1.0)).xyz;
        landmarkNormal = normalize(mat3(modelMatrix) * normal);`)
      shader.fragmentShader = varyings + 'uniform sampler2D landmarkGrain; uniform float landmarkGrainReady;\n'
        + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec3 n = abs(normalize(landmarkNormal));
          vec2 uv = n.y > max(n.x, n.z) ? landmarkPoint.xz : (n.x > n.z ? landmarkPoint.zy : landmarkPoint.xy);
          vec3 coarse = texture2D(landmarkGrain, uv * 0.21).rgb - 0.51;
          vec3 fine = texture2D(landmarkGrain, uv * 1.35).rgb - 0.51;
          float grainTone = coarse.g * 0.54 + fine.r * 0.45 + fine.b * 0.22;
          ${masonry ? `
          vec2 course = uv * vec2(10.5, 22.0);
          course.x += mod(floor(course.y), 2.0) * 0.5;
          vec2 line = abs(fract(course) - 0.5);
          float edge = max(line.x, line.y);
          float aa = max(0.005, fwidth(edge));
          float joint = smoothstep(0.48 - aa, 0.495 + aa, edge) * (1.0 - smoothstep(0.06, 0.22, aa));
          grainTone -= joint * 0.15 * (1.0 - n.y);` : ''}
          ${tile ? `
          float tiles = (n.x > n.z ? landmarkPoint.z : landmarkPoint.x) * 42.0;
          float tileAA = fwidth(tiles);
          float flute = cos(tiles * 6.2831853) * (1.0 - smoothstep(0.1, 0.7, tileAA));
          grainTone += flute * 0.12 * smoothstep(0.25, 0.65, n.y);` : ''}
          diffuseColor.rgb *= mix(1.0, clamp(1.0 + grainTone, 0.77, 1.23), landmarkGrainReady);`)
    }
    material.needsUpdate = true
  })
  return root
}
