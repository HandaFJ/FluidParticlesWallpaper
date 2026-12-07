const config = {
  simResolution: 128,
  particleCount: 65536,       // 256 x 256
  velocityDissipation: 0.985,
  particleDrag: 0.96,
  mouseForce: 35.0,
  mouseRadius: 0.08,
  curlStrength: 1.2,
  particleSize: 1.5,
  colorSpeedScale: 0.08,
  // 色のカスタマイズ用（RGB: 0.0 ~ 1.0）
  slowColor: [0.08, 0.18, 0.35],
  fastColor: [0.35, 0.85, 1.0],
  bgColor: [0.02, 0.02, 0.03],
  returnStrength: 0.015, // 元の位置へじわじわ戻る強さ（0.005〜0.05）
};



// 外部シェーダーファイルを読み込む関数（file://環境対応）
function loadShaderFile(url) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onload = () => {
      if (xhr.status === 200 || xhr.status === 0) { // status 0 はローカルファイル成功時
        resolve(xhr.responseText);
      } else {
        reject(new Error(`Failed to load shader: ${url} (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error(`Network error loading shader: ${url}`));
    xhr.send();
  });
}

async function init() {
  const canvas = document.getElementById('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) {
    console.error('WebGL2 is not supported.');
    return;
  }

  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');

  // 全シェーダーを並列ロード
  const [
    baseVertSrc,
    splatFragSrc,
    advectFragSrc,
    updateFragSrc,
    renderVertSrc,
    renderFragSrc
  ] = await Promise.all([
    loadShaderFile('shaders/base.vert'),
    loadShaderFile('shaders/splat.frag'),
    loadShaderFile('shaders/advect.frag'),
    loadShaderFile('shaders/update.frag'),
    loadShaderFile('shaders/render.vert'),
    loadShaderFile('shaders/render.frag')
  ]);

  function createProgram(vsSource, fsSource) {
    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
      }
      return shader;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(prog);
    return prog;
  }

  const splatProg = createProgram(baseVertSrc, splatFragSrc);
  const advectProg = createProgram(baseVertSrc, advectFragSrc);
  const updateProg = createProgram(baseVertSrc, updateFragSrc);
  const renderProg = createProgram(renderVertSrc, renderFragSrc);

  function createDoubleFBO(width, height, initialData = null) {
    const createFBO = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, initialData);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    };
    let fbo1 = createFBO();
    let fbo2 = createFBO();
    return {
      get read() { return fbo1; },
      get write() { return fbo2; },
      swap() { [fbo1, fbo2] = [fbo2, fbo1]; }
    };
  }

  const quadBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  function blit(targetFbo) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const simRes = config.simResolution;
  const velocityFBO = createDoubleFBO(simRes, simRes);

  const pTexSize = Math.ceil(Math.sqrt(config.particleCount));
  const actualParticles = pTexSize * pTexSize;
  const initialParticles = new Float32Array(actualParticles * 4);
  for (let i = 0; i < actualParticles; i++) {
    initialParticles[i * 4 + 0] = Math.random();
    initialParticles[i * 4 + 1] = Math.random();
    initialParticles[i * 4 + 2] = 0.0;
    initialParticles[i * 4 + 3] = 0.0;
  }
  const particleFBO = createDoubleFBO(pTexSize, pTexSize, initialParticles);

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  const pointer = { x: 0.5, y: 0.5, prevX: 0.5, prevY: 0.5, moved: false };
  window.addEventListener('mousemove', (e) => {
    pointer.x = e.clientX / window.innerWidth;
    pointer.y = 1.0 - (e.clientY / window.innerHeight);
    pointer.moved = true;
  });
  // 初期座標（ホーム位置）を保存するテクスチャを作成
  const homeData = new Float32Array(actualParticles * 4);
  for (let i = 0; i < actualParticles; i++) {
    homeData[i * 4 + 0] = initialParticles[i * 4 + 0]; // homeX
    homeData[i * 4 + 1] = initialParticles[i * 4 + 1]; // homeY
    homeData[i * 4 + 2] = 0.0;
    homeData[i * 4 + 3] = 0.0;
  }
  const homeFBO = createDoubleFBO(pTexSize, pTexSize, homeData);

  // Wallpaper Engineのユーザープロパティ受信フック
  window.wallpaperPropertyListener = {
    applyUserProperties: function(properties) {
      if (properties.slowcolor) {
        config.slowColor = properties.slowcolor.value.split(' ').map(Number);
      }
      if (properties.fastcolor) {
        config.fastColor = properties.fastcolor.value.split(' ').map(Number);
      }
      if (properties.curlstrength) {
        config.curlStrength = properties.curlstrength.value;
      }
    }
  };

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.033);
    lastTime = now;

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // 1. Splat（マウス入力）
    gl.viewport(0, 0, simRes, simRes);
    if (pointer.moved) {
      const dx = (pointer.x - pointer.prevX) * config.mouseForce;
      const dy = (pointer.y - pointer.prevY) * config.mouseForce;

      gl.useProgram(splatProg);
      gl.uniform1i(gl.getUniformLocation(splatProg, 'uTarget'), 0);
      gl.uniform2f(gl.getUniformLocation(splatProg, 'uPoint'), pointer.x, pointer.y);
      gl.uniform2f(gl.getUniformLocation(splatProg, 'uForce'), dx, dy);
      gl.uniform1f(gl.getUniformLocation(splatProg, 'uRadius'), config.mouseRadius * config.mouseRadius);
      gl.uniform1f(gl.getUniformLocation(splatProg, 'uAspect'), canvas.width / canvas.height);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.tex);
      blit(velocityFBO.write.fbo);
      velocityFBO.swap();
      pointer.moved = false;
    }
    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;

    // 2. Advect（流体シミュレーション）
    gl.useProgram(advectProg);
    gl.uniform1i(gl.getUniformLocation(advectProg, 'uVelocity'), 0);
    gl.uniform2f(gl.getUniformLocation(advectProg, 'uTexelSize'), 1.0 / simRes, 1.0 / simRes);
    gl.uniform1f(gl.getUniformLocation(advectProg, 'uDt'), dt);
    gl.uniform1f(gl.getUniformLocation(advectProg, 'uDissipation'), config.velocityDissipation);
    gl.uniform1f(gl.getUniformLocation(advectProg, 'uCurl'), config.curlStrength);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.tex);
    blit(velocityFBO.write.fbo);
    velocityFBO.swap();

    // 3. Update（パーティクル座標更新）
    gl.viewport(0, 0, pTexSize, pTexSize);
    gl.useProgram(updateProg);
    gl.uniform1i(gl.getUniformLocation(updateProg, 'uParticles'), 0);
    gl.uniform1i(gl.getUniformLocation(updateProg, 'uVelocity'), 1);
    gl.uniform1i(gl.getUniformLocation(updateProg, 'uHome'), 2);
    gl.uniform1f(gl.getUniformLocation(updateProg, 'uDt'), dt);
    gl.uniform1f(gl.getUniformLocation(updateProg, 'uDrag'), config.particleDrag);
    gl.uniform1f(gl.getUniformLocation(updateProg, 'uReturnStrength'), config.returnStrength);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, particleFBO.read.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, velocityFBO.read.tex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, homeFBO.read.tex);
    blit(particleFBO.write.fbo);
    particleFBO.swap();

    // 4. Render（描画）
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.clearColor(config.bgColor[0], config.bgColor[1], config.bgColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(renderProg);
    gl.uniform1i(gl.getUniformLocation(renderProg, 'uParticles'), 0);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'uPointSize'), config.particleSize);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'uTexSize'), pTexSize);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'uColorScale'), config.colorSpeedScale);
    gl.uniform3fv(gl.getUniformLocation(renderProg, 'uSlowColor'), config.slowColor);
    gl.uniform3fv(gl.getUniformLocation(renderProg, 'uFastColor'), config.fastColor);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'uTime'), now * 0.001);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, particleFBO.read.tex);
    gl.drawArrays(gl.POINTS, 0, actualParticles);
    gl.disable(gl.BLEND);

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

init();