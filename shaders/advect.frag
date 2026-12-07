#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
uniform float uDt;
uniform float uDissipation;
uniform float uCurl;
out vec4 fragColor;

void main() {
  vec2 vel = texture(uVelocity, vUv).xy;
  vec2 coord = vUv - vel * uDt * uTexelSize * 15.0;
  vec2 newVel = texture(uVelocity, coord).xy;

  float L = texture(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
  float R = texture(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
  float B = texture(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
  float vorticity = (R - L) - (T - B);
  
  vec2 curlForce = vec2(T - B, L - R);
  float len = length(curlForce) + 0.0001;
  curlForce = (curlForce / len) * vorticity * uCurl * uDt;

  newVel = (newVel + curlForce) * uDissipation;
  fragColor = vec4(newVel, 0.0, 1.0);
}