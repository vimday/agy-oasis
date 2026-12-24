/**
 * Architectural 9x5 Braun / Teenage-Engineering Micro LED Screen (`dot-matrix`).
 * Pure `createElementNS` SVG builder (zero innerHTML, 0% idle CPU):
 * - 3-level phosphor intensity (`0` off, `1` dim glow, `2` bright white-hot phosphor)
 * - 6 click-to-cycle channels (`auto`, `face`, `eq`, `invader`, `cat`, `matrix`)
 * - Reactive scenes for typing, AI working/reading/waiting, complete, error & calm idle.
 */
import type { InstrumentVisualState } from './living-stage-archetypes.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const DOT_MATRIX_CHANNELS = ['auto', 'face', 'eq', 'invader', 'cat', 'matrix'] as const;
export type DotMatrixChannel = (typeof DOT_MATRIX_CHANNELS)[number];

export function nextDotMatrixChannel(current: DotMatrixChannel): DotMatrixChannel {
  const idx = DOT_MATRIX_CHANNELS.indexOf(current);
  return DOT_MATRIX_CHANNELS[(idx + 1) % DOT_MATRIX_CHANNELS.length] ?? 'auto';
}

export function dotMatrixChannelLabel(channel: DotMatrixChannel): string {
  switch (channel) {
    case 'face': return 'LED · FACE';
    case 'eq': return 'LED · EQ';
    case 'invader': return 'LED · ALIEN';
    case 'cat': return 'LED · CAT';
    case 'matrix': return 'LED · MATRIX';
    default: return 'LED · AUTO';
  }
}

export class DotMatrixController {
  channel: DotMatrixChannel = 'auto';
  frame = 0;
  typing = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private burstTimer: ReturnType<typeof setInterval> | null = null;

  snapshot() { return { frame: this.frame, channel: this.channel, typing: this.typing }; }
  step(delta = 1) { this.frame = (this.frame + delta) & 0x7fff; }
  onType() { this.typing = true; this.step(1); }
  onTypeEnd() { this.typing = false; this.step(6); }
  cycleChannel(): string { this.channel = nextDotMatrixChannel(this.channel); this.step(1); return dotMatrixChannelLabel(this.channel); }

  burst(ticks: number, intervalMs: number, onTick: () => void): void {
    if (this.burstTimer !== null) { clearInterval(this.burstTimer); this.burstTimer = null; }
    let left = Math.max(0, Math.floor(ticks));
    if (left === 0 || this.timer !== null) return;
    this.burstTimer = setInterval(() => {
      left -= 1;
      this.step(1);
      onTick();
      if (left <= 0 && this.burstTimer !== null) { clearInterval(this.burstTimer); this.burstTimer = null; }
    }, intervalMs);
  }

  syncActive(active: boolean, onTick: () => void): void {
    if (active && this.timer === null) {
      if (this.burstTimer !== null) { clearInterval(this.burstTimer); this.burstTimer = null; }
      this.timer = setInterval(() => { this.step(1); onTick(); }, 360);
    } else if (!active) {
      if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
      if (this.burstTimer !== null) { clearInterval(this.burstTimer); this.burstTimer = null; }
    }
  }
  stop(): void {
    this.typing = false;
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
    if (this.burstTimer !== null) { clearInterval(this.burstTimer); this.burstTimer = null; }
  }
}

type Frame9x5 = readonly [string, string, string, string, string];

const INVADER_FRAMES: readonly Frame9x5[] = [
  ['..1...1..', '...1.1...', '..22222..', '.2.222.2.', '1.1...1.1'],
  ['..1...1..', '1..1.1..1', '1.22222.1', '.2.222.2.', '..1...1..'],
];

const CAT_FRAMES: readonly Frame9x5[] = [
  ['.2.....2.', '.2111112.', '.12.1.21.', '.1..2..1.', '..11111..'],
  ['.2.....2.', '.2111112.', '.11.1.11.', '.1.2.2.1.', '..11111..'],
  ['.2.....2.', '.2111112.', '.12.1.11.', '.1..2..1.', '..11111..'],
];

type SceneTint = 'accent' | 'matrix' | 'rose' | 'amber' | 'gold' | 'error';
interface ResolvedScene { readonly grid: Frame9x5; readonly tint: SceneTint; }

const IDLE_SCENES: readonly ResolvedScene[] = [
  // Expressive friendly cyber-face (overridden dynamically by buildFaceFrame)
  { tint: 'accent', grid: ['.........', '..2...2..', '.........', '..1...1..', '...121...'] },
  // Pixel cat
  { tint: 'accent', grid: ['.2.....2.', '.2111112.', '.12.1.21.', '.1..2..1.', '..11111..'] },
  // Retro arcade invader
  { tint: 'accent', grid: ['..1...1..', '...1.1...', '..22222..', '.2.222.2.', '1.1...1.1'] },
  // Steaming coffee cup
  { tint: 'amber', grid: ['...1.1...', '..22222..', '..211121.', '..21112..', '...222...'] },
  // Crescent moon & twinkling star
  { tint: 'gold', grid: ['..22...1.', '.21....2.', '.21...1..', '.21......', '..22..1..'] },
  // Mini orbital rocket
  { tint: 'accent', grid: ['....2....', '...212...', '..21212..', '.1.222.1.', '...1.1...'] },
  // Sparkling pixel heart
  { tint: 'rose', grid: ['.12...21.', '2222.2222', '.2222222.', '..12221..', '....2....'] },
];

const COMPLETE_FRAMES: readonly Frame9x5[] = [
  // Sparkling beating heart
  ['.12...21.', '2222.2222', '.2222222.', '..12221..', '....2....'],
  // Happy ^‿^ + sparkles
  ['1.......1', '.21...12.', '.........', '..1...1..', '...121...'],
  // Star burst
  ['....2....', '..1.2.1..', '222222222', '..1.2.1..', '....2....'],
];

const WAITING_FRAMES: readonly Frame9x5[] = [
  ['...222...', '..1...2..', '.....2...', '.........', '....2....'],
  ['...111...', '..1...1..', '....12...', '.........', '....1....'],
];

const ERROR_FRAMES: readonly Frame9x5[] = [
  ['.2.2.2.2.', '..2...2..', '.2.2.2.2.', '.........', '..12221..'],
  ['....2....', '...222...', '....2....', '.........', '....2....'],
];

const NOTE_FRAMES: readonly Frame9x5[] = [
  ['....222..', '....2..2.', '....2....', '..222....', '..22.....'],
  ['...2222..', '...2..2..', '...2..2..', '.222.22..', '.22......'],
];

function buildFaceFrame(gazeX: number, blinking: boolean, typing: boolean, frame: number): Frame9x5 {
  const shift = gazeX < -0.35 ? -1 : gazeX > 0.35 ? 1 : 0;
  const le = Math.max(1, Math.min(3, 2 + shift));
  const re = Math.max(5, Math.min(7, 6 + shift));
  const wink = typing && frame % 4 === 1;
  const grid = Array.from({ length: 5 }, () => Array(9).fill('.'));
  if (blinking) {
    grid[1]![le] = '1'; grid[1]![re] = '1';
  } else {
    grid[1]![le] = '2'; grid[1]![re] = wink ? '1' : '2';
    if (typing && !wink) { grid[0]![le] = '1'; grid[0]![re] = '1'; }
  }
  if (typing) {
    grid[3]![2] = '1'; grid[3]![6] = '1';
    grid[4]![3] = '2'; grid[4]![4] = '2'; grid[4]![5] = '2';
  } else {
    grid[3]![3] = '1'; grid[3]![4] = '2'; grid[3]![5] = '1';
  }
  return grid.map((r) => r.join('')) as unknown as Frame9x5;
}

function buildEqFrame(frame: number, boost: boolean): Frame9x5 {
  const grid = Array.from({ length: 5 }, () => Array(9).fill('.'));
  for (let c = 0; c < 9; c++) {
    const wave = Math.sin(frame * 0.85 + c * 0.92) * 0.5 + 0.5;
    const wave2 = Math.cos(frame * 0.55 - c * 0.6) * 0.5 + 0.5;
    const h = Math.max(1, Math.min(5, Math.round((boost ? 1.4 : 0.8) + wave * 2.4 + wave2 * 1.4)));
    for (let r = 5 - h; r < 5; r++) {
      grid[r]![c] = r === 5 - h ? '2' : '1';
    }
  }
  return grid.map((r) => r.join('')) as unknown as Frame9x5;
}

function buildMatrixMiniFrame(frame: number): Frame9x5 {
  const grid = Array.from({ length: 5 }, () => Array(9).fill('.'));
  for (let c = 0; c < 9; c++) {
    const speed = (c % 3) + 1;
    const head = (frame * speed + c * 3) % 8;
    for (let r = 0; r < 5; r++) {
      const dist = head - r;
      if (dist === 0) grid[r]![c] = '2';
      else if (dist === 1 || dist === 2) grid[r]![c] = '1';
    }
  }
  return grid.map((r) => r.join('')) as unknown as Frame9x5;
}

function buildScannerFrame(frame: number): Frame9x5 {
  const grid = Array.from({ length: 5 }, () => Array(9).fill('.'));
  const cycle = frame % 16;
  const pos = cycle < 9 ? cycle : 16 - cycle;
  const dir = cycle < 9 ? 1 : -1;
  for (let r = 1; r <= 3; r++) grid[r]![pos] = r === 2 ? '2' : '1';
  const t1 = pos - dir;
  const t2 = pos - dir * 2;
  if (t1 >= 0 && t1 < 9) grid[2]![t1] = '1';
  if (t2 >= 0 && t2 < 9) { grid[1]![t2] = '1'; grid[3]![t2] = '1'; }
  // Subtle top/bottom telemetry pips
  grid[0]![(frame * 2) % 9] = '1';
  grid[4]![8 - ((frame * 2) % 9)] = '1';
  return grid.map((r) => r.join('')) as unknown as Frame9x5;
}

function buildReadingFrame(frame: number): Frame9x5 {
  const grid = Array.from({ length: 5 }, () => Array(9).fill('.'));
  for (let r = 0; r < 5; r++) {
    const len = 3 + ((r * 3 + frame) % 6);
    for (let c = 0; c < len; c++) {
      grid[r]![c] = c === len - 1 ? '2' : '1';
    }
  }
  return grid.map((r) => r.join('')) as unknown as Frame9x5;
}

function resolveMatrixScene(s: InstrumentVisualState): ResolvedScene {
  const frame = Math.max(0, Math.floor(s.matrixFrame ?? 0));
  const channel = s.matrixChannel ?? 'auto';
  const typing = Boolean(s.typing);

  if (channel === 'face') return { tint: 'accent', grid: buildFaceFrame(s.gazeX, s.blinking, typing || s.status === 'working', frame) };
  if (channel === 'eq') return { tint: 'accent', grid: buildEqFrame(frame, typing || s.status === 'working') };
  if (channel === 'invader') return { tint: 'accent', grid: INVADER_FRAMES[frame % INVADER_FRAMES.length]! };
  if (channel === 'cat') return { tint: 'accent', grid: CAT_FRAMES[frame % CAT_FRAMES.length]! };
  if (channel === 'matrix') return { tint: 'matrix', grid: buildMatrixMiniFrame(frame) };

  // `auto` smart reactive mode
  if (s.status === 'error') return { tint: 'error', grid: ERROR_FRAMES[frame % ERROR_FRAMES.length]! };
  if (s.status === 'complete') {
    const idx = frame % COMPLETE_FRAMES.length;
    return { tint: idx === 0 ? 'rose' : idx === 2 ? 'gold' : 'accent', grid: COMPLETE_FRAMES[idx]! };
  }
  if (s.status === 'waiting') return { tint: 'amber', grid: WAITING_FRAMES[frame % WAITING_FRAMES.length]! };
  if (s.status === 'reading') return { tint: 'accent', grid: buildReadingFrame(frame) };
  if (s.status === 'working') {
    const phase = Math.floor(frame / 10) % 3;
    if (phase === 0) return { tint: 'accent', grid: buildScannerFrame(frame) };
    if (phase === 1) return { tint: 'matrix', grid: buildMatrixMiniFrame(frame) };
    return { tint: 'accent', grid: buildEqFrame(frame, true) };
  }
  if (typing) {
    const phase = Math.floor(frame / 8) % 3;
    if (phase === 0) return { tint: 'accent', grid: buildEqFrame(frame, true) };
    if (phase === 1) return { tint: 'accent', grid: buildFaceFrame(s.gazeX, false, true, frame) };
    return { tint: 'gold', grid: NOTE_FRAMES[frame % NOTE_FRAMES.length]! };
  }
  // Idle: calm varied micro-scenes shifting cleanly after activity bursts
  const sceneIdx = Math.floor(frame / 6) % IDLE_SCENES.length;
  if (sceneIdx === 0) return { tint: 'accent', grid: buildFaceFrame(s.gazeX, s.blinking, false, frame) };
  return IDLE_SCENES[sceneIdx]!;
}

function resolveTintHex(tint: SceneTint, accentHex: string, isDark: boolean): string {
  switch (tint) {
    case 'matrix': return isDark ? '#4ADE80' : '#059669';
    case 'rose': return isDark ? '#FB7185' : '#E11D48';
    case 'amber': return isDark ? '#FBBF24' : '#D97706';
    case 'gold': return isDark ? '#FDE047' : '#CA8A04';
    case 'error': return isDark ? '#F87171' : '#DC2626';
    default: return accentHex;
  }
}

function el<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export function buildDotMatrixScreenSvg(doc: Document, s: InstrumentVisualState): SVGSVGElement {
  const svg = el(doc, 'svg', {
    viewBox: '0 0 58 36',
    width: Math.round(s.sizePx * 1.28),
    height: Math.round(s.sizePx * 0.8),
    'aria-hidden': 'true',
  });
  const bg = s.isDark ? '#101216' : '#F3F1EB';
  const well = s.isDark ? '#0A0C0F' : '#EAE7DF';
  const border = s.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(20,20,20,0.16)';
  const topHighlight = s.isDark ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.75)';
  const offDot = s.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(20,20,20,0.09)';

  const scene = resolveMatrixScene(s);
  const isErr = s.status === 'error';
  const isWarn = s.contextPct >= 80 && !isErr;
  const primaryDot = resolveTintHex(isErr ? 'error' : scene.tint, s.accentHex, s.isDark);
  const hotDot = isErr ? '#FCA5A5' : s.isDark ? '#F8FAFC' : primaryDot;

  // Hardware bezel + top specular highlight + recessed screen aperture
  svg.appendChild(el(doc, 'rect', { x: 1, y: 1, width: 56, height: 34, rx: 6.5, fill: bg, stroke: border, 'stroke-width': 1 }));
  svg.appendChild(el(doc, 'line', { x1: 7, y1: 1.7, x2: 51, y2: 1.7, stroke: topHighlight, 'stroke-width': 0.8, 'stroke-linecap': 'round' }));
  svg.appendChild(el(doc, 'rect', { x: 4, y: 4.5, width: 50, height: 27, rx: 3.5, fill: well }));

  // Tiny hardware status LED on bezel corner (amber indicates >=80% context without tinting pixel art)
  const activeLed = s.typing || s.status !== 'idle' || isWarn;
  svg.appendChild(el(doc, 'circle', {
    cx: 53.6, cy: 4.2, r: 0.9,
    fill: isErr ? '#EF4444' : isWarn ? '#F59E0B' : activeLed ? primaryDot : offDot,
    opacity: activeLed || isErr ? 0.92 : 0.7,
  }));

  const grid = scene.grid;
  for (let row = 0; row < 5; row++) {
    const line = grid[row] ?? '.........';
    for (let col = 0; col < 9; col++) {
      const cell = line[col] ?? '.';
      const cx = 7.4 + col * 5.4;
      const cy = 8.4 + row * 4.8;
      if (cell === '2') {
        if (s.isDark) {
          svg.appendChild(el(doc, 'circle', { cx, cy, r: 2.35, fill: primaryDot, opacity: 0.24 }));
        }
        svg.appendChild(el(doc, 'circle', { cx, cy, r: 1.55, fill: primaryDot }));
        svg.appendChild(el(doc, 'circle', { cx, cy, r: 0.72, fill: hotDot, opacity: s.isDark ? 0.82 : 0.45 }));
      } else if (cell === '1') {
        svg.appendChild(el(doc, 'circle', { cx, cy, r: 1.32, fill: primaryDot, opacity: s.isDark ? 0.68 : 0.72 }));
      } else {
        svg.appendChild(el(doc, 'circle', { cx, cy, r: 0.95, fill: offDot }));
      }
    }
  }
  return svg;
}
