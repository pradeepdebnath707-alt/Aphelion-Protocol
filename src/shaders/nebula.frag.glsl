uniform float uTime;
uniform float uFlare;
uniform vec3 uSunDir;
uniform vec3 uNebulaCyan;
uniform vec3 uNebulaAmber;

varying vec3 vWorldDir;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * noise3(p);
    p = p * 2.03 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return value;
}

float starLayer(vec3 d, float scale, float threshold) {
  vec3 gv = d * scale;
  vec3 id = floor(gv);
  vec3 f = fract(gv) - 0.5;
  float r = hash31(id);
  if (r < threshold) return 0.0;
  vec3 jitter = vec3(
    fract(r * 17.3) - 0.5,
    fract(r * 41.7) - 0.5,
    fract(r * 83.1) - 0.5
  ) * 0.48;
  float dist = length(f - jitter);
  float core = smoothstep(0.16, 0.01, dist);
  float twinkle = 0.8 + 0.2 * sin(uTime * 1.4 + r * 90.0);
  return core * twinkle * smoothstep(threshold, 1.0, r);
}

void main() {
  vec3 d = normalize(vWorldDir);
  float band = exp(-abs(d.y * 2.4 + d.x * 0.48));
  vec3 q = d * 2.4 + vec3(uTime * 0.003, -uTime * 0.0015, 0.0);
  float n1 = fbm(q);
  float n2 = fbm(q * 2.1 + vec3(4.2, 1.7, 8.9));

  vec3 baseVoid = vec3(0.012, 0.02, 0.036);
  vec3 cyanCloud = uNebulaCyan * smoothstep(0.36, 0.84, n1) * band * 0.28;
  vec3 amberDust = uNebulaAmber * smoothstep(0.46, 0.88, n2) * band * 0.16;

  // Star halo & solar flare coronal wash
  float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
  float sunGlow = pow(sunDot, 28.0) * (0.55 + uFlare * 0.75);
  float wideHalo = pow(sunDot, 4.5) * (0.09 + uFlare * 0.2);
  vec3 sunColor = mix(vec3(0.96, 0.79, 0.36), vec3(1.0, 0.52, 0.1), uFlare);

  vec3 col = baseVoid + cyanCloud + amberDust + sunColor * (sunGlow + wideHalo);

  // Smooth circular pinpoint starfield across two depth layers
  float s1 = starLayer(d, 72.0, 0.968);
  float s2 = starLayer(d + vec3(1.7, 2.3, 0.9), 125.0, 0.978);
  col += vec3(0.84, 0.92, 1.0) * s1 * 1.15;
  col += vec3(1.0, 0.91, 0.74) * s2 * 0.85;

  gl_FragColor = vec4(col, 1.0);
}
