#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTarget;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
uniform float uAspect;
out vec4 fragColor;

void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  float d = dot(p, p);
  vec2 splat = uForce * exp(-d / uRadius);
  vec2 base = texture(uTarget, vUv).xy;
  fragColor = vec4(base + splat, 0.0, 1.0);
}