import * as T from 'three'

// The same grain and metre-scale paving pattern used by the Shaoxing atlas.
// Only the material changes. The street mesh keeps its terrain drape and
// existing depth offsets, so no extra coplanar surface is introduced.
export function finishStreetSurface(root, grain) {
  for (const mesh of root.children) {
    if (!mesh.isMesh || !['路缘与人行道', '道路与步道'].includes(mesh.name)) continue
    const material = mesh.material.clone()
    material.customProgramCacheKey = () => 'nanchang-street-surface'
    material.onBeforeCompile = shader => {
      shader.uniforms.streetGrain = { value: grain }
      shader.vertexShader = 'varying vec3 streetPoint, streetNormal;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstreetPoint=position; streetNormal=normal;'
      )
      shader.fragmentShader = 'varying vec3 streetPoint, streetNormal; uniform sampler2D streetGrain;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec3 dye=diffuseColor.rgb;
          vec3 surf=abs(normalize(streetNormal));
          vec2 uvw=streetPoint.xz;
          vec3 coarse=texture2D(streetGrain,uvw*.117).rgb-.51;
          vec3 fine=texture2D(streetGrain,uvw*.54).rgb-.51;
          float mult=coarse.g*.92+fine.r*1.26+fine.g*.6;
          if (surf.y>.97 && dye.r>.36 && dye.b>.18) {
            vec2 cell=uvw*vec2(.98,1.94);
            cell.x+=.5*mod(floor(cell.y),2.);
            vec2 v=abs(fract(cell)-.5);
            float e=max(v.x,v.y);
            float aa=max(.002,fwidth(e));
            float gap=smoothstep(.485-aa*.6,.497+aa*.6,e)*(1.-smoothstep(.04,.18,aa));
            mult=mult*.83+coarse.r*.56-gap*.34;
            dye*=vec3(.87,.92,.98);
          } else {
            mult*=.7;
          }
          diffuseColor.rgb=dye*clamp(1.+mult,.33,1.72);`)
    }
    mesh.material = material
  }
}

export function createStreetSurfaceFinish() {
  let grain
  return {
    apply(root) {
      if (!grain) {
        const url = new URL('../campus/assets/materials/surfaces.webp', import.meta.url).href
        grain = new T.TextureLoader().load(url)
        grain.wrapS = grain.wrapT = T.RepeatWrapping
        grain.anisotropy = 4
      }
      finishStreetSurface(root, grain)
    },
    dispose() { grain?.dispose(); grain = null }
  }
}
