// The overview raster uses warm ink for roads. Render it in the same subdued
// asphalt palette as the street meshes while retaining the underlying relief.
export const mapSurfaceGLSL = `
  vec3 cityRoadInk(vec3 color) {
    float warm = smoothstep(.025, .13, color.r - color.g)
      * smoothstep(.035, .16, color.g - color.b);
    float lightness = dot(color, vec3(.25, .55, .20));
    vec3 asphalt = vec3(.20, .24, .24) * clamp(lightness / .48, .72, 1.35);
    return mix(color, asphalt, warm * .88);
  }
`
