import { isAiCompanionId, type VectorCompanionId } from '@agy-oasis/sensory-engine';
import { buildStageMesh, JOINTS, PORTRAIT_SIZE, RIG_MARGIN, stageTransforms } from './pet-stage-rig.js';
import type { StageMotion, StageVariant } from './pet-stage-motion.js';

export function eyeSplitRatio(id: VectorCompanionId, variant?: StageVariant): number {
  if (id === 'joi') return 0.112;
  if (id === 'whale') return variant === 'chibi' ? 0.391 : 0.203;
  if (id === 'claude') return 0.194;
  if (id === 'gemini' || id === 'chatgpt') return 0.203;
  if (id === 'grok') return 0.181;
  if (id === 'golden') return 0.425;
  if (id === 'pup') return 0.405;
  return 0.46;
}

const EDGE = PORTRAIT_SIZE + RIG_MARGIN * 2;
const VERTEX = `#version 300 es\nlayout(location=0) in vec2 position;layout(location=1) in vec4 upper;layout(location=2) in vec4 lower;layout(location=3) in vec4 legs;layout(location=4) in vec4 arms;uniform vec3 delta[${JOINTS * 2}];out vec2 uv;out float motion;void main(){uv=position/${PORTRAIT_SIZE}.0;vec3 p=vec3(position,1.);vec2 v=position;for(int i=0;i<${JOINTS};i++){float w=i<4?upper[i]:i<8?lower[i-4]:i<12?legs[i-8]:arms[i-12];v+=vec2(dot(delta[2*i],p),dot(delta[2*i+1],p))*w;}motion=float(any(notEqual(v,position)));gl_Position=vec4((v-${PORTRAIT_SIZE / 2}.0)*vec2(1.,-1.)/${EDGE / 2}.0,0.,1.);}`;
const FRAGMENT = `#version 300 es\nprecision highp float;uniform highp sampler2D portrait;in vec2 uv;in float motion;out vec4 pixel;void main(){pixel=texture(portrait,clamp(uv,vec2(0.),vec2(1.)));}`;

// Preact also runs cleanup before reusing a mounted canvas. Release the GPU
// context only after the commit, when the canvas has actually left the DOM.
export function releaseDetachedContext(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  queueMicrotask(() => {
    if (canvas.isConnected === false && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  });
}

// The original <img> remains available when GPU rendering is disabled, a
// texture fails to load or a browser recycles the WebGL context.
export function createStageRenderer(canvas: HTMLCanvasElement, id: VectorCompanionId, typing = false, variant?: StageVariant, size = PORTRAIT_SIZE) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl || gl.isContextLost()) return null;
  // The composite has an explicit portrait size. Use that and the rig margin,
  // never the transient width of a hidden or CSS-transitioning canvas.
  const syncSize = (initial = false) => {
    const dpr = typeof window !== 'undefined' ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;
    const raw = Math.ceil((size * EDGE / PORTRAIT_SIZE * dpr) / 128) * 128;
    const target = Math.min(EDGE, Math.max(384, raw));
    if (!initial && canvas.width === target && canvas.height === target) return;
    if (canvas.width !== target) canvas.width = target;
    if (canvas.height !== target) canvas.height = target;
    gl.viewport(0, 0, target, target);
  };
  syncSize(true);
  gl.disable(gl.DITHER);
  if (id === 'joi' || id === 'whale' || id === 'tars' || isAiCompanionId(id)) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  } else gl.disable(gl.BLEND);
  const program = gl.createProgram();
  if (!program) return null;
  const textures = new Map<string, WebGLTexture>();
  const vertices = gl.createBuffer(), indices = gl.createBuffer();
  const destroy = () => {
    for (const tex of textures.values()) gl.deleteTexture(tex);
    textures.clear();
    gl.deleteBuffer(vertices);
    gl.deleteBuffer(indices);
    gl.useProgram(null);
    gl.deleteProgram(program);
    releaseDetachedContext(canvas, gl);
  };
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) { destroy(); return null; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) || !vertices || !indices) {
    destroy();
    return null;
  }
  const delta = gl.getUniformLocation(program, 'delta[0]');
  gl.useProgram(program);
  const mesh = buildStageMesh(id, typing, variant);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  for (const [location, n, offset] of [[0, 2, 0], [1, 4, 2], [2, 4, 6], [3, 4, 10], [4, 4, 14]]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, n, gl.FLOAT, false, (JOINTS + 2) * 4, offset * 4);
  }
  const rows = new Float32Array(JOINTS * 6);
  const paint = (image: HTMLImageElement, motion: StageMotion, blinkOverlay?: HTMLImageElement | null) => {
    if (gl.isContextLost()) return false;
    syncSize();
    const baseSrc = image.currentSrc || image.src;
    if (!baseSrc) return false;
    const blinkSrc = blinkOverlay && blinkOverlay !== image ? (blinkOverlay.currentSrc || blinkOverlay.src) : '';
    const srcKey = blinkSrc ? `${baseSrc}|blink:${blinkSrc}` : baseSrc;
    let texture = textures.get(srcKey);
    if (!texture) {
      const candidate = gl.createTexture();
      if (!candidate) return false;
      gl.bindTexture(gl.TEXTURE_2D, candidate);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // Decode once at native resolution per expression (and optional blink+talk composite), then release staging backing store.
      const staging = document.createElement('canvas');
      staging.width = staging.height = PORTRAIT_SIZE;
      const ctx = staging.getContext('2d');
      let eyeCanvas: HTMLCanvasElement | null = null;
      let uploaded = false;
      try {
        if (ctx) {
          ctx.drawImage(image, 0, 0);
          if (blinkOverlay && blinkSrc) {
            const splitY = Math.max(16, Math.min(PORTRAIT_SIZE - 16, Math.round(PORTRAIT_SIZE * eyeSplitRatio(id, variant))));
            const feather = (id === 'joi' || isAiCompanionId(id)) ? 2 : 6, bandH = Math.min(PORTRAIT_SIZE, splitY + feather);
            const makeMask = (c: CanvasRenderingContext2D) => {
              const g = c.createLinearGradient(0, Math.max(0, splitY - feather), 0, bandH);
              g.addColorStop(0, 'rgba(0,0,0,1)');
              g.addColorStop(1, 'rgba(0,0,0,0)');
              return g;
            };
            eyeCanvas = document.createElement('canvas');
            eyeCanvas.width = PORTRAIT_SIZE;
            eyeCanvas.height = bandH;
            const ectx = eyeCanvas.getContext('2d');
            if (ectx) {
              ectx.drawImage(blinkOverlay, 0, 0);
              ectx.globalCompositeOperation = 'destination-in';
              ectx.fillStyle = makeMask(ectx);
              ectx.fillRect(0, 0, PORTRAIT_SIZE, bandH);
              ctx.globalCompositeOperation = 'destination-out';
              ctx.fillStyle = makeMask(ctx);
              ctx.fillRect(0, 0, PORTRAIT_SIZE, bandH);
              ctx.globalCompositeOperation = 'lighter';
              ctx.drawImage(eyeCanvas, 0, 0);
              ctx.globalCompositeOperation = 'source-over';
            }
          }
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, staging);
          gl.generateMipmap(gl.TEXTURE_2D);
          uploaded = gl.getError() === gl.NO_ERROR;
        }
      } catch {
        uploaded = false;
      } finally {
        staging.width = staging.height = 0;
        if (eyeCanvas) eyeCanvas.width = eyeCanvas.height = 0;
      }
      if (!uploaded) {
        gl.deleteTexture(candidate);
        return false;
      }
      if (textures.size >= 6) {
        const oldest = textures.keys().next().value;
        if (oldest !== undefined) {
          const oldTex = textures.get(oldest);
          if (oldTex) gl.deleteTexture(oldTex);
          textures.delete(oldest);
        }
      }
      textures.set(srcKey, candidate);
      texture = candidate;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3fv(delta, stageTransforms(id, motion, rows, typing, variant));
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    return true;
  };
  return { paint, destroy };
}
