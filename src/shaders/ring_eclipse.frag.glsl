uniform float uInnerRadius;
uniform float uOuterRadius;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform vec3 uSunDir;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vLocalXZ;
varying vec3 vWorldPos;

void main() {
  float r = length(vLocalXZ);
  float t = clamp((r - uInnerRadius) / max(uOuterRadius - uInnerRadius, 0.001), 0.0, 1.0);

  // Cassini-style ring bands
  float fine = 0.55 + 0.45 * sin(t * 74.0) * cos(t * 29.0);
  float gap1 = smoothstep(0.37, 0.39, t) * (1.0 - smoothstep(0.43, 0.45, t));
  float gap2 = smoothstep(0.71, 0.72, t) * (1.0 - smoothstep(0.75, 0.76, t));
  float density = fine * (1.0 - gap1 * 0.88) * (1.0 - gap2 * 0.7);
  density *= smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.92, 1.0, t));

  // Analytic ray-sphere intersection for real-time eclipse shadow across the rings
  vec3 ro = vWorldPos - uPlanetCenter;
  vec3 rd = normalize(uSunDir);
  float b = dot(ro, rd);
  float shadow = 1.0;
  if (b < 0.0) {
    float c = dot(ro, ro) - uPlanetRadius * uPlanetRadius;
    float disc = b * b - c;
    if (disc > 0.0) {
      shadow = 0.1;
    } else {
      float penumbra = smoothstep(0.0, uPlanetRadius * 0.25, sqrt(max(-disc, 0.0)));
      shadow = mix(0.28, 1.0, penumbra);
    }
  }

  vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(t * 16.0));
  gl_FragColor = vec4(col * (0.28 + 0.92 * shadow), clamp(density * 0.78, 0.0, 0.92));
}
