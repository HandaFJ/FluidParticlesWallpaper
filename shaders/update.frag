#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uParticles;
uniform sampler2D uVelocity;
uniform sampler2D uHome;
uniform float uDt;
uniform float uDrag;
uniform float uReturnStrength;
out vec4 fragColor;

void main() {
  vec4 data = texture(uParticles, vUv);
  vec2 pos = data.xy;
  vec2 vel = data.zw;
  vec2 homePos = texture(uHome, vUv).xy;

  // 画面外（0.0〜1.0 の外）に出ていてもサンプリングが破綻しないようクランプして流体速度を取得
  vec2 samplePos = clamp(pos, 0.0, 1.0);
  vec2 fluidVel = texture(uVelocity, samplePos).xy;

  // 1. 流体からの力
  vec2 targetVel = fluidVel * 0.015;

  // 2. 元の位置へ戻る力（離れているほど強く引き戻す）
  vec2 toHome = homePos - pos;
  vel += toHome * uReturnStrength * uDt * 60.0;

  // 3. 流体への追従と摩擦（ぬるっと感の調整）
  float blendFactor = 1.0 - pow(1.0 - uDrag, uDt * 60.0);
  vel = mix(vel + targetVel * 0.25, targetVel, blendFactor * 0.35);
  vel *= pow(uDrag, uDt * 60.0);

  pos += vel * uDt * 60.0;

  fragColor = vec4(pos, vel);
}