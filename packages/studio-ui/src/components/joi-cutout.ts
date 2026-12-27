import { releaseDetachedContext } from './pet-stage-webgl.js';

// Both halves of a video frame share one clock. The left is straight RGB,
// the right is a grey matte. Blend premultiplied colours at the handoff so
// a disappearing strand of hair never picks up the black matte background.
export function unpackJoi(pixels: Uint8ClampedArray, side: number, old?: Uint8ClampedArray, mix = 1) {
  const stride = side * 4;
  for (let y = 0; y < side; y++) {
    const start = y * stride * 2;
    for (let i = start; i < start + stride; i += 4) {
      const matte = pixels[i + stride + 1]!;
      const alpha = matte < 4 ? 0 : matte > 251 ? 255 : matte;
      if (!old || mix >= 1) { pixels[i + 3] = alpha; continue; }
      const a = old[i + 3]! * (1 - mix), b = alpha * mix;
      pixels[i + 3] = a + b;
      if (a + b > 0) for (let j = i; j < i + 3; j++) pixels[j] = (old[j]! * a + pixels[j]! * b) / (a + b);
    }
  }
}

const VS = '#version 300 es\nout vec2 v;void main(){vec2 p=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1);v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}';
const FS = '#version 300 es\nprecision mediump float;in vec2 v;uniform sampler2D a,b;uniform float m;out vec4 o;vec4 s(sampler2D t){vec2 u=vec2(min(v.x*.5,.4985),v.y);float g=texture(t,vec2(max(.5015,.5+v.x*.5),v.y)).g;float al=g<.016?0.:g>.984?1.:g;return vec4(texture(t,u).rgb*al,al);}void main(){vec4 c=s(a);o=m<1.?mix(s(b),c,m):c;}';

function createGlCutout(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl || gl.isContextLost()) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type); if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (gl.deleteShader(s), null);
  };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS), p = gl.createProgram();
  if (!vs || !fs || !p) {
    gl.deleteShader(vs); gl.deleteShader(fs); gl.deleteProgram(p);
    return null;
  }
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
  const mkTex = () => {
    const t = gl.createTexture();
    if (!t) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const cur = mkTex(), prev = mkTex();
  const dispose = () => {
    gl.deleteTexture(cur); gl.deleteTexture(prev); gl.useProgram(null); gl.deleteProgram(p);
    releaseDetachedContext(canvas, gl);
  };
  if (!cur || !prev) { dispose(); return null; }
  gl.useProgram(p);
  gl.uniform1i(gl.getUniformLocation(p, 'a'), 0);
  gl.uniform1i(gl.getUniformLocation(p, 'b'), 1);
  const uMix = gl.getUniformLocation(p, 'm');
  let hasPrev = false;
  return {
    uploadPrev(movie: HTMLVideoElement) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prev);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, movie);
      hasPrev = true;
    },
    draw(movie: HTMLVideoElement, mix: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cur);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, movie);
      gl.uniform1f(uMix, hasPrev ? mix : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (mix >= 1) hasPrev = false;
    },
    dispose,
  };
}

export function paintJoi(canvas: HTMLCanvasElement, idle: HTMLVideoElement, talk: HTMLVideoElement, fail: (reason: 'gpu' | 'media') => void) {
  if (!idle.requestVideoFrameCallback) { fail('gpu'); return; }
  const gpu = typeof WebGL2RenderingContext !== 'undefined' ? createGlCutout(canvas) : null;
  const out = gpu ? null : canvas.getContext('2d');
  if (!gpu && !out) { fail('gpu'); return; }
  const side = canvas.width;
  const buffer = gpu ? null : document.createElement('canvas');
  const src = buffer?.getContext('2d', { willReadFrequently: true }) ?? null;
  if (buffer && !src) { fail('gpu'); return; }
  if (buffer) { buffer.width = side * 2; buffer.height = side; }
  let source: HTMLVideoElement | undefined, start = 0, stopped = false;
  let last: ImageData | undefined, from: ImageData | undefined;

  const isValidDim = (w: number, h: number) => h >= 320 && h <= 720 && w === h * 2;
  const observe = (movie: HTMLVideoElement) => {
    const draw = (now: number) => {
      if (stopped) return;
      if (!isValidDim(movie.videoWidth, movie.videoHeight)) { dispose(); fail('media'); return; }
      if (movie !== (talk.paused ? idle : talk)) {
        id = movie.requestVideoFrameCallback(draw);
        return;
      }
      if (movie !== source) {
        if (gpu && source && isValidDim(source.videoWidth, source.videoHeight)) { try { gpu.uploadPrev(source); } catch {} }
        start = now;
        source = movie;
        from = last;
        if (movie === talk) { idle.pause(); idle.currentTime = 0; }
      }
      const t = Math.max(0, Math.min(1, (now - start) / (movie === talk ? 110 : 180)));
      if (t >= 1) from = undefined;
      try {
        if (gpu) {
          gpu.draw(movie, t * t * (3 - 2 * t));
        } else {
          src!.drawImage(movie, 0, 0, side * 2, side);
          // The packed seam can bleed chroma into the transparent margin during scaling.
          src!.clearRect(side, 0, 1, side);
          last = src!.getImageData(0, 0, side * 2, side);
          unpackJoi(last.data, side, from?.data, t * t * (3 - 2 * t));
          out!.putImageData(last, 0, 0, 0, 0, side, side);
        }
      } catch {
        dispose();
        fail('gpu');
        return;
      }
      if (!canvas.dataset.ready) canvas.dataset.ready = '1';
      if (!stopped) id = movie.requestVideoFrameCallback(draw);
    };
    let id = movie.requestVideoFrameCallback(draw);
    return () => movie.cancelVideoFrameCallback(id);
  };
  const endIdle = observe(idle), endTalk = observe(talk);
  const lost = (e: Event) => { e.preventDefault(); dispose(); fail('gpu'); };
  const dispose = () => {
    if (stopped) return;
    stopped = true;
    if (gpu) canvas.removeEventListener('webglcontextlost', lost);
    endIdle();
    endTalk();
    gpu?.dispose();
    if (buffer) buffer.width = buffer.height = 0;
    last = from = undefined;
    delete canvas.dataset.ready;
  };
  if (gpu) canvas.addEventListener('webglcontextlost', lost);
  return dispose;
}
