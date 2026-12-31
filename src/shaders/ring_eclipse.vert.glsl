varying vec2 vLocalXZ;
varying vec3 vWorldPos;

void main() {
  vLocalXZ = position.xy;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
