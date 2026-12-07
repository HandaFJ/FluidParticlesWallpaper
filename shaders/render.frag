#version 300 es
precision highp float;
in float vSpeed;
in vec2 vPos;

uniform float uColorScale;
uniform vec3 uSlowColor;
uniform vec3 uFastColor;
uniform float uTime;

out vec4 fragColor;

void main() {
  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord);
  if (dist > 0.5) discard;

  // 中心が強く光り、外側に向かって滑らかに減衰するグロー表現
  float alpha = pow(1.0 - dist * 2.0, 2.0);

  // 速度に応じた色のブレンド
  float speedFactor = clamp(vSpeed * uColorScale, 0.0, 1.0);
  vec3 color = mix(uSlowColor, uFastColor, speedFactor);

  // 高速移動時に白く発光させるアクセント
  color += vec3(0.4) * pow(speedFactor, 3.0);

  fragColor = vec4(color * alpha, alpha * 0.85);
}