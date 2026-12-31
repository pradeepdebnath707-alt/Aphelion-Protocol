uniform vec3 uSunDir;
uniform vec3 uAtmoColor;
uniform vec3 uSunsetColor;
uniform float uIntensity;

varying vec3 vNormalWorld;
varying vec3 vPosWorld;

void main() {
  vec3 viewDir = normalize(cameraPosition - vPosWorld);
  vec3 n = normalize(vNormalWorld);
  float ndv = clamp(dot(-n, viewDir), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 3.6);
  float sunDot = dot(n, normalize(uSunDir));
  float terminator = smoothstep(-0.35, 0.45, sunDot);
  vec3 col = mix(uSunsetColor, uAtmoColor, smoothstep(-0.1, 0.5, sunDot));
  float alpha = fresnel * (0.08 + 0.52 * terminator) * uIntensity;
  gl_FragColor = vec4(col * 0.95, clamp(alpha, 0.0, 0.58));
}
