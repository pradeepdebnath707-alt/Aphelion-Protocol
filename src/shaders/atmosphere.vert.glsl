varying vec3 vNormalWorld;
varying vec3 vPosWorld;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vPosWorld = wp.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
