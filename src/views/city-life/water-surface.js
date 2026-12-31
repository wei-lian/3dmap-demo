// Surface variation is evaluated in metres and filtered by its projected size.
// This keeps broad currents visible from above without shimmering during orbit.
export const waterSurfaceGLSL = `
  float cityWaterHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float cityWaterNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cityWaterHash(i), cityWaterHash(i + vec2(1., 0.)), f.x),
      mix(cityWaterHash(i + vec2(0., 1.)), cityWaterHash(i + vec2(1.)), f.x), f.y);
  }
  // Canvas map colours are sampled in linear space. Only the blue-green
  // waterways in the cartographic layer receive this treatment.
  float cityWaterMask(vec3 c) {
    return smoothstep(1.24, 1.65, c.b / max(c.r, .015)) *
      smoothstep(1.20, 1.55, c.g / max(c.r, .015)) *
      smoothstep(.88, .98, c.b / max(c.g, .015));
  }
  float cityWaterSurface(vec2 metres, float pixel) {
    vec2 p = mat2(.94, -.34, .34, .94) * metres;
    float broad = (cityWaterNoise(p / vec2(170., 85.)) - .5) * .13
      * (1.0 - smoothstep(20., 85., pixel));
    float mid = (cityWaterNoise(p / vec2(24., 5.)) - .5) * .10
      * (1.0 - smoothstep(1., 5., pixel));
    float fine = (cityWaterNoise(p / vec2(3.8, .85)) - .5) * .075
      * (1.0 - smoothstep(.12, .85, pixel));
    return 1.0 + broad + mid + fine;
  }
`
