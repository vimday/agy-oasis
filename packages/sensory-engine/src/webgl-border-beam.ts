import type { OasisMotionClock } from './motion-clock.js';
import type { BeamPaletteKey, QuotaTone } from './types.js';
import { BEAM_FRAG_SRC, BEAM_VERT_SRC, resolveBeamColors, type Rgba4 } from './webgl-border-beam-shaders.js';

export {
  BEAM_FRAG_SRC,
  BEAM_MONOCHROME_LIGHT,
  BEAM_PALETTES,
  BEAM_QUOTA_PALETTES,
  BEAM_VERT_SRC,
  resolveBeamColors,
  type Rgba4,
} from './webgl-border-beam-shaders.js';

export interface BorderBeamConfig {
  active: boolean;
  width: number;
  height: number;
  radius: number;
  paletteKey: BeamPaletteKey;
  quotaTone?: QuotaTone;
  speedScale?: number;
  thicknessScale?: number;
  isDark?: boolean;
  accentRgb?: readonly [number, number, number];
  themeStops?: readonly Rgba4[];
}

interface BeamGlState {
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  buf: WebGLBuffer;
  loc: Record<string, WebGLUniformLocation | null>;
}

export class WebGLBorderBeamEngine {
  private readonly clock: OasisMotionClock;
  private readonly subId: string;
  private canvas: HTMLCanvasElement | null = null;
  private glState: BeamGlState | null = null;
  private glFailed = false;
  private unsub: (() => void) | null = null;
  private readonly flatColors = new Float32Array(32);

  private config: BorderBeamConfig = {
    active: false,
    width: 0,
    height: 0,
    radius: 16,
    paletteKey: 'oasis',
    speedScale: 1,
    thicknessScale: 1,
    isDark: true,
  };

  private phase = 0.62;
  private fade = 0;
  private colorCount = 0;
  private uniformsDirty = true;
  private lastDpr = 0;
  private onFallbackChange?: (fallback: boolean) => void;

  constructor(clock: OasisMotionClock, id = 'oasis-border-beam', onFallbackChange?: (fallback: boolean) => void) {
    this.clock = clock;
    this.subId = id;
    this.onFallbackChange = onFallbackChange;
  }

  attach(canvas: HTMLCanvasElement, observeTarget?: Element | null): boolean {
    this.detach();
    this.canvas = canvas;
    this.glFailed = false;
    this.uniformsDirty = true;
    this.glState = this.initGl(canvas);
    if (!this.glState) {
      this.glFailed = true;
      this.onFallbackChange?.(true);
      return false;
    }
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
    this.unsub = this.clock.subscribe(this.subId, (_now, dtMs) => this.step(dtMs / 1000), {
      target: observeTarget ?? canvas,
      pauseOnBlur: false,
      onVisibilityChange: (visible) => {
        if (!visible) this.clearCanvas();
      },
    });
    if (this.config.active || this.fade > 0.001) this.clock.wake(this.subId);
    return true;
  }

  setObserveTarget(target: Element | null): void {
    if (this.unsub) this.clock.setTarget(this.subId, target ?? this.canvas);
  }

  detach(): void {
    this.unsub?.();
    this.unsub = null;
    this.canvas?.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.canvas?.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    if (this.glState) {
      try {
        const { gl, prog, buf } = this.glState;
        if (!gl.isContextLost()) {
          gl.deleteBuffer(buf);
          gl.deleteProgram(prog);
          const ext = gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null;
          ext?.loseContext?.();
        }
      } catch {}
    }
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.glState = null;
    this.canvas = null;
    this.uniformsDirty = true;
    this.lastDpr = 0;
    this.fade = 0;
  }

  /** Non-destructively pauses rendering and hides the beam canvas without forcing WEBGL_lose_context mid-transition. */
  suspend(): void {
    this.config = { ...this.config, active: false };
    this.fade = 0;
    if (this.unsub) this.clock.sleep(this.subId);
    this.clearCanvas();
    if (this.canvas?.style) this.canvas.style.display = 'none';
  }

  /** Restores visibility of a suspended beam canvas before normal update()/wake(). */
  resume(): void {
    if (this.canvas?.style && this.canvas.style.display === 'none') {
      this.canvas.style.display = '';
      this.uniformsDirty = true;
    }
  }

  update(patch: Partial<BorderBeamConfig>): void {
    this.config = { ...this.config, ...patch };
    this.uniformsDirty = true;
    if (this.config.active) this.resume();
    if (!this.glFailed && (this.config.active || this.fade > 0.001) && this.config.width >= 20 && this.config.height >= 20) {
      this.clock.wake(this.subId);
    }
  }

  getPadPx(): number {
    const thick = Math.max(0.25, Math.min(2.0, this.config.thicknessScale ?? 1));
    return Math.max(6, Math.ceil(4.4 * thick + 1.6));
  }

  getFade(): number {
    return this.fade;
  }

  private prefersReducedMotion(): boolean {
    try {
      return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  step(dtSec: number): boolean {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    const speed = Math.max(0.25, Math.min(2.0, this.config.speedScale ?? 1));
    const reduced = this.prefersReducedMotion();
    if (reduced) {
      this.fade = this.config.active ? 1 : 0;
    } else {
      this.fade = this.config.active ? Math.min(1, this.fade + dt / 0.32) : Math.max(0, this.fade - dt / 0.55);
      this.phase = (this.phase + (dt * speed) / 2.8) % 1;
    }

    if (!this.glState || !this.canvas) return false;
    const { gl, loc, prog } = this.glState;
    if (gl.isContextLost()) {
      this.handleContextLost();
      return false;
    }

    if (this.fade <= 0.001) {
      this.clearCanvas();
      return false; // Strict 0 fps fade-out stop!
    }

    const pad = this.getPadPx();
    const thickness = Math.max(0.25, Math.min(2.0, this.config.thicknessScale ?? 1));
    const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    const pxW = Math.max(1, Math.round((this.config.width + pad * 2) * dpr));
    const pxH = Math.max(1, Math.round((this.config.height + pad * 2) * dpr));

    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
      gl.viewport(0, 0, pxW, pxH);
      this.uniformsDirty = true;
    }

    gl.useProgram(prog);
    if (this.uniformsDirty || dpr !== this.lastDpr || reduced) {
      const isDark = Boolean(this.config.isDark);
      const colors = resolveBeamColors(this.config.paletteKey, this.config.quotaTone, this.config.accentRgb, isDark, this.config.themeStops);
      const nextCount = Math.min(8, colors.length);
      for (let i = 0; i < nextCount; i++) {
        for (let c = 0; c < 4; c++) this.flatColors[i * 4 + c] = Math.fround(colors[i][c] ?? 1);
      }
      this.colorCount = nextCount;
      gl.uniform2f(loc.res, pxW, pxH);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform2f(loc.size, this.config.width, this.config.height);
      gl.uniform1f(loc.pad, pad);
      gl.uniform1f(loc.radius, Math.max(4, Math.min(this.config.radius, this.config.width / 2, this.config.height / 2)));
      gl.uniform1f(loc.arc, reduced ? 0.999 : 0.34);
      gl.uniform1f(loc.glow, (isDark ? 12.5 : 9.0) * thickness);
      gl.uniform1f(loc.thickness, thickness);
      gl.uniform1f(loc.intensity, reduced ? (isDark ? 0.68 : 0.64) : (isDark ? 0.96 : 0.90));
      gl.uniform1f(loc.dark, isDark ? 1.0 : 0.0);
      gl.uniform4fv(loc.colors, this.flatColors);
      gl.uniform1i(loc.count, this.colorCount);
      this.lastDpr = dpr;
      this.uniformsDirty = false;
    }

    const easedFade = reduced ? 0.82 : this.fade * this.fade * (3 - 2 * this.fade);
    gl.uniform1f(loc.phase, this.phase);
    gl.uniform1f(loc.fade, easedFade);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (reduced) return false; // Static halo at strict 0 fps under prefers-reduced-motion!
    return this.config.active || this.fade > 0.001;
  }

  private clearCanvas(): void {
    const gl = this.glState?.gl;
    if (!gl || gl.isContextLost()) return;
    try {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } catch {}
  }

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.handleContextLost();
  };

  private readonly onContextRestored = (): void => {
    if (!this.canvas) return;
    const restored = this.initGl(this.canvas);
    if (!restored) return;
    this.glState = restored;
    this.glFailed = false;
    this.uniformsDirty = true;
    this.lastDpr = 0;
    this.onFallbackChange?.(false);
    if ((this.config.active || this.fade > 0.001) && this.config.width >= 20 && this.config.height >= 20) {
      this.clock.wake(this.subId);
    }
  };

  private handleContextLost(): void {
    this.clock.sleep(this.subId);
    this.glState = null;
    this.glFailed = true;
    this.onFallbackChange?.(true);
  }

  private initGl(canvas: HTMLCanvasElement): BeamGlState | null {
    const opts: WebGLContextAttributes = {
      alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false, preserveDrawingBuffer: false,
    };
    const gl =
      (canvas.getContext('webgl', opts) as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl', opts) as WebGLRenderingContext | null);
    if (!gl) return null;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, BEAM_VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, BEAM_FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }

    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); return null; }

    const buf = gl.createBuffer();
    if (!buf) { gl.deleteProgram(prog); return null; }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);

    const u = (name: string) => gl.getUniformLocation(prog, name);
    return {
      gl, prog, buf,
      loc: {
        res: u('u_res'), dpr: u('u_dpr'), size: u('u_size'), pad: u('u_pad'), radius: u('u_radius'),
        phase: u('u_phase'), arc: u('u_arc'), glow: u('u_glow'), thickness: u('u_thickness'),
        intensity: u('u_intensity'), fade: u('u_fade'), dark: u('u_dark'), colors: u('u_colors[0]'), count: u('u_count'),
      },
    };
  }
}
