uniform float uTime;
uniform float uFlare;

varying vec3 vNormal;
varying vec3 vPos;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vPos);
  float gran = fbm(dir * 3.8 + vec3(uTime * 0.08, -uTime * 0.06, uTime * 0.05));
  float rim = pow(clamp(1.0 - abs(vNormal.z), 0.0, 1.0), 2.4);
  vec3 deep = mix(vec3(0.92, 0.42, 0.08), vec3(0.98, 0.3, 0.06), uFlare * 0.6);
  vec3 hot = mix(vec3(1.0, 0.92, 0.68), vec3(1.0, 0.72, 0.32), uFlare * 0.5);
  vec3 col = mix(deep, hot, smoothstep(0.28, 0.78, gran)) + vec3(1.0, 0.58, 0.16) * rim * (0.55 + uFlare * 0.75);
  gl_FragColor = vec4(col, 1.0);
}
