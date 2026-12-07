#version 300 es
uniform sampler2D uParticles;
uniform float uPointSize;
uniform float uTexSize;
out float vSpeed;
out vec2 vPos;

void main() {
  float id = float(gl_VertexID);
  vec2 uv = vec2(mod(id, uTexSize), floor(id / uTexSize)) / uTexSize + (0.5 / uTexSize);
  
  vec4 data = texture(uParticles, uv);
  vec2 pos = data.xy * 2.0 - 1.0;
  vPos = data.xy;
  vSpeed = length(data.zw) * 60.0;

  gl_Position = vec4(pos, 0.0, 1.0);
  gl_PointSize = uPointSize + min(vSpeed * 1.5, 2.5);
}