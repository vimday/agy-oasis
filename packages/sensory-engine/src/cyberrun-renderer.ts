/**
 * Vector Runner (`cyberrun`) — Interactive Architectural Wireframe Cyberpunk Visualizer.
 * 30px borderless DPR-scaled strip: perspective floor, minimalist skyline, Cyber-Strider + 3 echo trails,
 * typing/AI-hook/click gameplay, right-rail tabular micro-HUD, and strict 0% idle CPU.
 */
import type { VisualizerPulseEvent } from './types.js';

export const CYBERRUN_HEIGHT = 30;
const MAX_OBSTACLES = 6, MAX_SPARKS = 18, MAX_ECHOES = 3;
const SKY_PROFILE: readonly number[] = [0.22, 0.22, 0.56, 0.56, 0.34, 0.34, 0.78, 0.78, 0.28, 0.48, 0.48, 0.18, 0.66, 0.66, 0.38, 0.22];

export type CyberRunAction = 'jump' | 'dash';
export type CyberRunObstacleKind = 'hurdle' | 'gate' | 'hazard';
export interface CyberRunObstacle { x: number; kind: CyberRunObstacleKind; tag: string; height: number; passed: boolean; passAnim: number; }
export interface CyberRunSpark { x: number; y: number; vx: number; vy: number; age: number; maxAgeMs: number; tone: 'cyan' | 'violet' | 'hazard'; }
export interface CyberRunEcho { x: number; jumpY: number; pitch: number; alpha: number; }
export interface CyberRunState {
  readonly speed: number; readonly energy: number; readonly meters: number; readonly combo: number;
  readonly runnerX: number; readonly jumpY: number; readonly dash: number; readonly pitch: number;
  readonly gridPhase: number; readonly skyPhase: number; readonly aiWorking: boolean; readonly aiTag: string;
  readonly obstacles: readonly CyberRunObstacle[]; readonly sparks: readonly CyberRunSpark[];
  readonly echoes: readonly CyberRunEcho[]; readonly lastAction: CyberRunAction | 'pulse' | 'gate' | null;
}

function inferBeaconTag(mood?: string, caption?: string): string {
  const m = (mood ?? '').toLowerCase(), c = (caption ?? '').toLowerCase();
  if (m === 'error') return 'ERR';
  if (/(read|search|grep|find|list|inspect|fetch|view|glob)/.test(c)) return 'READ';
  if (/(edit|write|patch|create|update|fix|refactor|format)/.test(c)) return 'EDIT';
  if (/(run|exec|bash|shell|cmd|test|build|npm|git|tool)/.test(c)) return 'RUN';
  if (m === 'reading' || m === 'searching') return 'READ';
  if (m === 'composing') return 'EDIT';
  return m === 'happy' || m === 'done' ? 'OK' : 'RUN';
}

export class CyberRunPhysics implements CyberRunState {
  speed = 0; energy = 0; meters = 0; combo = 0; runnerX = 0.19;
  jumpY = 0; jumpVy = 0; dash = 0; pitch = 0; gridPhase = 0; skyPhase = 0;
  aiWorking = false; aiMood = 'idle'; aiTag = '';
  lastAction: CyberRunAction | 'pulse' | 'gate' | null = null;
  readonly obstacles: CyberRunObstacle[] = [];
  readonly sparks: CyberRunSpark[] = [];
  readonly echoes: CyberRunEcho[] = [];
  private seq = 0; private pulseCount = 0; private aiSpawnMs = 0; private echoTick = 0;

  onPulse(evt: VisualizerPulseEvent, _playheadRatio = 0.5, intensity = 0.92, _nowMs = 0): void {
    const amp = Math.max(0.32, Math.min(1.0, intensity));
    this.seq = (this.seq + 1) & 0x7fff;
    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) { this.triggerDash(1.0); return; }
    if (evt.kind === 'key' && evt.special === 'space') { this.triggerJump(1.0); return; }
    if (evt.kind === 'token') {
      this.speed = Math.min(1.38, Math.max(this.speed, 0.86 + amp * 0.16));
      this.energy = Math.max(this.energy, 0.78);
      if ((this.seq % 4) === 0) this.spawnObstacle('gate', inferBeaconTag(this.aiMood));
      this.autoVaultNearby(); this.lastAction = 'pulse'; return;
    }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') {
      this.speed = Math.max(this.speed, evt.kind === 'petStep' ? 0.78 : 0.62);
      this.energy = Math.max(this.energy, 0.68);
      if (evt.kind === 'petStep' && this.jumpY < 0.5) this.jumpVy = 2.8;
      this.lastAction = 'pulse'; return;
    }
    this.pulseCount += 1;
    this.speed = Math.min(1.36, Math.max(this.speed + 0.2, 0.76 + amp * 0.24));
    this.energy = Math.min(1.0, Math.max(this.energy, 0.74 + amp * 0.22));
    if (evt.special !== 'backspace' && (this.pulseCount % 3 === 1 || this.obstacles.length === 0)) {
      const kind: CyberRunObstacleKind = this.pulseCount % 9 === 0 ? 'gate' : 'hurdle';
      this.spawnObstacle(kind, kind === 'gate' ? 'SYNC' : '');
    }
    this.autoVaultNearby(); this.lastAction = 'pulse';
  }

  setAiWorking(active: boolean, mood?: string): void {
    const prev = this.aiWorking;
    this.aiWorking = Boolean(active);
    this.aiMood = mood || (this.aiWorking ? 'working' : 'idle');
    this.aiTag = this.aiWorking ? inferBeaconTag(this.aiMood) : '';
    if (this.aiWorking && !prev) { this.speed = Math.max(this.speed, 0.82); this.energy = Math.max(this.energy, 0.78); this.aiSpawnMs = 340; }
  }

  triggerHookEvent(mood: string, caption?: string, _nowMs = 0): void {
    const tag = inferBeaconTag(mood, caption);
    this.aiTag = tag; this.speed = Math.max(this.speed, 1.06); this.energy = 1.0;
    if (mood === 'error') { this.spawnObstacle('hazard', 'ERR', 0.82); this.emitSparks(this.runnerX + 0.05, 5, 4, 'hazard'); }
    else if (mood === 'happy') { this.triggerDash(0.95); this.spawnObstacle('gate', 'OK', 0.74); }
    else { this.spawnObstacle('gate', tag, 0.86); this.emitSparks(this.runnerX + 0.03, 4, 3, 'violet'); }
    this.lastAction = 'gate';
  }

  triggerPointer(xRatio: number, _nowMs = 0): CyberRunAction {
    const xr = Math.max(0, Math.min(1, Number.isFinite(xRatio) ? xRatio : 0.5));
    const clearAhead = this.obstacles.every((o) => o.passed || o.x < this.runnerX + 0.1);
    if (xr >= 0.66) { this.triggerDash(1.0); if (clearAhead) this.spawnObstacle('gate', 'DASH', 0.76); return 'dash'; }
    this.triggerJump(1.0); if (clearAhead) this.spawnObstacle('hurdle', '', 0.62); return 'jump';
  }

  step(dtMs: number): number {
    const dt = Math.max(8, Math.min(64, dtMs)), dtScale = dt / 28.0;
    if (this.aiWorking) {
      this.speed += (0.88 - this.speed) * Math.min(1, 0.16 * dtScale);
      this.energy = Math.max(this.energy * Math.pow(0.92, dtScale), 0.68);
      this.dash *= Math.pow(0.66, dtScale);
      if (this.dash < 0.012) this.dash = 0;
      this.aiSpawnMs += dt;
      if (this.aiSpawnMs >= 520) { this.aiSpawnMs = 0; this.spawnObstacle('gate', inferBeaconTag(this.aiMood)); }
    } else {
      this.speed *= Math.pow(0.74, dtScale); this.energy *= Math.pow(0.76, dtScale); this.dash *= Math.pow(0.66, dtScale);
      if (this.speed < 0.01) this.speed = 0; if (this.energy < 0.01) this.energy = 0; if (this.dash < 0.012) this.dash = 0;
    }

    const dx = this.speed * 0.044 * dtScale;
    if (dx > 0) { this.gridPhase = (this.gridPhase + dx * 4.8) % 1; this.skyPhase = (this.skyPhase + dx * 0.72) % 1000; this.meters += dx * 24; }
    if (this.jumpY > 0 || this.jumpVy !== 0) {
      this.jumpY += this.jumpVy * dtScale; this.jumpVy -= 0.86 * dtScale;
      if (this.jumpY <= 0) { const hard = this.jumpVy < -2.4; this.jumpY = 0; this.jumpVy = 0; if (hard) this.emitSparks(this.runnerX, 0.5, 2, 'cyan'); }
    }
    const targetX = 0.19 + Math.min(0.1, this.speed * 0.036 + this.dash * 0.055);
    this.runnerX += (targetX - this.runnerX) * Math.min(1, 0.28 * dtScale);
    const targetPitch = this.jumpY > 0.25 ? Math.max(-0.34, Math.min(0.28, -this.jumpVy * 0.08)) : -this.dash * 0.08;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, 0.42 * dtScale);

    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const e = this.echoes[i];
      e.x -= Math.max(0.012, dx * 0.72); e.alpha *= Math.pow(0.62, dtScale);
      if (e.alpha < 0.035) this.echoes.splice(i, 1);
    }
    this.echoTick += dt;
    if ((this.speed > 0.14 || this.jumpY > 0.5 || this.dash > 0.08) && this.echoTick >= 24) {
      this.echoTick = 0;
      if (this.echoes.length >= MAX_ECHOES) this.echoes.shift();
      this.echoes.push({ x: this.runnerX - 0.008, jumpY: this.jumpY, pitch: this.pitch, alpha: 0.44 + this.dash * 0.34 });
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      ob.x -= dx * 1.16;
      if (!ob.passed && (ob.kind === 'hurdle' || ob.kind === 'hazard') && this.speed > 0.32 && ob.x > this.runnerX + 0.01 && ob.x < this.runnerX + 0.13 && this.jumpY < 1.2) {
        this.jumpVy = Math.max(this.jumpVy, ob.kind === 'hazard' ? 4.3 : 3.9);
      }
      if (!ob.passed && ob.x <= this.runnerX + 0.012) {
        ob.passed = true; ob.passAnim = 1.0; this.combo = Math.min(99, this.combo + 1); this.energy = Math.min(1.0, this.energy + 0.25);
        this.emitSparks(this.runnerX + 0.01, ob.kind === 'gate' ? 7 : Math.max(3, this.jumpY * 0.6), ob.kind === 'gate' ? 6 : 4, ob.kind === 'hazard' ? 'hazard' : ob.kind === 'gate' ? 'violet' : 'cyan');
      }
      if (ob.passed) ob.passAnim *= Math.pow(0.7, dtScale);
      if (ob.x < -0.06 || (ob.passed && ob.passAnim < 0.04)) this.obstacles.splice(i, 1);
    }

    let maxSpark = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt / sp.maxAgeMs;
      if (sp.age >= 1.0) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dtScale; sp.y += sp.vy * dtScale; sp.vy -= 0.14 * dtScale;
      maxSpark = Math.max(maxSpark, (1 - sp.age) * 0.45);
    }
    const maxA = Math.max(this.speed, this.energy, this.dash, this.jumpY > 0 ? 0.5 : 0, maxSpark, this.echoes.length ? this.echoes[this.echoes.length - 1].alpha : 0, this.aiWorking ? 0.6 : 0);
    if (maxA === 0) { this.pitch = 0; this.runnerX = 0.19; }
    return maxA;
  }

  reset(): void {
    this.speed = 0; this.energy = 0; this.jumpY = 0; this.jumpVy = 0; this.dash = 0; this.pitch = 0; this.runnerX = 0.19; this.combo = 0; this.aiTag = '';
    this.obstacles.length = 0; this.sparks.length = 0; this.echoes.length = 0;
  }

  private triggerJump(power: number): void {
    this.jumpVy = this.jumpY < 2 ? 4.2 * power : Math.max(this.jumpVy, 2.5);
    this.speed = Math.min(1.42, Math.max(this.speed, 1.0)); this.energy = Math.max(this.energy, 0.94);
    this.emitSparks(this.runnerX, 1, 4, 'cyan'); this.lastAction = 'jump';
  }

  private triggerDash(power: number): void {
    this.dash = Math.max(this.dash, power); this.speed = Math.max(this.speed, 1.48 * power);
    this.energy = 1.0; this.combo = Math.min(99, this.combo + 1);
    this.emitSparks(this.runnerX - 0.01, Math.max(3, this.jumpY + 2), 6, 'violet'); this.lastAction = 'dash';
  }

  private autoVaultNearby(): void {
    if (this.jumpY >= 1.2) return;
    for (const ob of this.obstacles) {
      if (!ob.passed && (ob.kind === 'hurdle' || ob.kind === 'hazard') && ob.x > this.runnerX + 0.01 && ob.x < this.runnerX + 0.17) { this.jumpVy = 4.05; return; }
    }
  }

  private spawnObstacle(kind: CyberRunObstacleKind, tag: string, xStart = 1.03): void {
    if (xStart > 0.9 && this.obstacles.some((o) => !o.passed && o.x > 0.78)) return;
    if (this.obstacles.length >= MAX_OBSTACLES) this.obstacles.shift();
    this.obstacles.push({ x: xStart, kind, tag, height: kind === 'gate' ? 14 : kind === 'hazard' ? 8.5 : 7 + (this.seq % 3), passed: false, passAnim: 0 });
  }

  private emitSparks(x: number, y: number, count: number, tone: CyberRunSpark['tone']): void {
    for (let i = 0; i < count; i++) {
      this.seq = (this.seq + 1) & 0x7fff;
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      this.sparks.push({ x, y, vx: -0.014 - (this.seq % 4) * 0.006 + ((this.seq % 7) - 3) * 0.004, vy: 0.55 + (this.seq % 5) * 0.34, age: 0, maxAgeMs: 250 + (this.seq % 4) * 28, tone });
    }
  }
}

interface CyberRunPalette { cyan: string; violet: string; accent: string; hazard: string; core: string; hud: string; }

function resolvePalette(isDark: boolean, accentHex?: string): CyberRunPalette {
  const m = accentHex ? /^#?([0-9a-f]{6})$/i.exec(accentHex.trim()) : null;
  const n = m ? parseInt(m[1], 16) : -1;
  const rgb: [number, number, number] | null = n >= 0 ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : null;
  if (isDark) {
    const f = rgb && (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) < 96 ? 1.45 : 1;
    const a = rgb ? `${Math.min(255, Math.round(rgb[0] * f))},${Math.min(255, Math.round(rgb[1] * f))},${Math.min(255, Math.round(rgb[2] * f))}` : '56,242,230';
    return { cyan: '56,242,230', violet: '167,139,250', accent: a, hazard: '251,113,133', core: '240,253,255', hud: '203,245,242' };
  }
  const f = rgb && (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) > 135 ? 0.56 : 0.82;
  const a = rgb ? `${Math.round(rgb[0] * f)},${Math.round(rgb[1] * f)},${Math.round(rgb[2] * f)}` : '29,78,216';
  return { cyan: '15,118,142', violet: '67,56,202', accent: a, hazard: '220,38,38', core: '15,23,42', hud: '30,58,95' };
}

function drawStrider(ctx: CanvasRenderingContext2D, x: number, y: number, pitch: number, strokeCol: string, coreCol: string, alpha: number, isCore: boolean): void {
  const cos = pitch ? Math.cos(pitch) : 1, sin = pitch ? Math.sin(pitch) : 0;
  const pt = (lx: number, ly: number): [number, number] => [x + lx * cos - ly * sin, y + lx * sin + ly * cos];
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const pts = [pt(7.2, -2.1), pt(1.2, -5.8), pt(-4.8, -5.2), pt(-6.6, -2.4), pt(-4.2, -0.6), pt(4.6, -0.6)];
  const trace = () => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  if (isCore) { ctx.strokeStyle = `rgba(${strokeCol},${(alpha * 0.32).toFixed(3)})`; ctx.lineWidth = 2.8; trace(); ctx.stroke(); }
  ctx.strokeStyle = `rgba(${isCore ? coreCol : strokeCol},${alpha.toFixed(3)})`; ctx.lineWidth = isCore ? 1.4 : 1.05; trace(); ctx.stroke();
  if (isCore) {
    const [v1x, v1y] = pt(0.8, -4.4), [v2x, v2y] = pt(4.4, -2.5), [tx, ty] = pt(-6.4, -2.1);
    ctx.strokeStyle = `rgba(${strokeCol},${(alpha * 0.92).toFixed(3)})`; ctx.lineWidth = 1.0; ctx.beginPath(); ctx.moveTo(v1x, v1y); ctx.lineTo(v2x, v2y); ctx.stroke();
    ctx.fillStyle = `rgba(${strokeCol},${(alpha * 0.95).toFixed(3)})`; ctx.beginPath(); ctx.arc(tx, ty, 1.15, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawCyberRunStage(
  ctx: CanvasRenderingContext2D, width: number, height: number, padX: number, state: CyberRunState, isDark: boolean, accentHex?: string,
): void {
  const inset = Math.max(12, Math.round(padX)), trackW = Math.max(120, width - inset * 2);
  const stageH = Math.min(CYBERRUN_HEIGHT, Math.max(18, height));
  const topY = height - stageH, bottomY = height - 0.5, horizonY = topY + Math.round(stageH * 0.58), groundY = height - 4.2;
  const energy = Math.max(0, Math.min(1, state.energy)), pal = resolvePalette(isDark, accentHex);

  // 1. Minimal distant geometric skyline silhouette (whisper-subtle hairline)
  const skyGrad = ctx.createLinearGradient(inset, topY, inset + trackW, topY);
  const skyA = (isDark ? 0.16 : 0.14) + energy * 0.12;
  skyGrad.addColorStop(0, `rgba(${pal.violet},0)`); skyGrad.addColorStop(0.14, `rgba(${pal.violet},${skyA.toFixed(3)})`);
  skyGrad.addColorStop(0.86, `rgba(${pal.violet},${skyA.toFixed(3)})`); skyGrad.addColorStop(1, `rgba(${pal.violet},0)`);
  ctx.strokeStyle = skyGrad; ctx.lineWidth = 0.75;
  const segW = Math.max(16, trackW / 16), skyShift = (state.skyPhase * 28) % segW, skyIdx0 = Math.floor((state.skyPhase * 28) / segW);
  ctx.beginPath();
  for (let i = -1; i <= 18; i++) {
    const sx = Math.max(inset, Math.min(inset + trackW, inset + i * segW - skyShift));
    const sy = horizonY - SKY_PROFILE[((i + skyIdx0) % SKY_PROFILE.length + SKY_PROFILE.length) % SKY_PROFILE.length] * (horizonY - topY - 4);
    if (i === -1) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  // 2. Perspective 1px wireframe floor grid + track rail
  const cols = 12, vpX = inset + trackW * 0.5;
  ctx.lineWidth = 0.8;
  for (let i = 0; i <= cols; i++) {
    const u = (i - state.gridPhase) / cols;
    if (u < 0 || u > 1) continue;
    const bx = inset + u * trackW;
    ctx.strokeStyle = `rgba(${pal.cyan},${(((isDark ? 0.16 : 0.15) + energy * 0.18) * Math.sin(u * Math.PI)).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(vpX + (bx - vpX) * 0.46, horizonY); ctx.lineTo(bx, bottomY); ctx.stroke();
  }
  for (const frac of [0, 0.48, 0.94]) {
    const y = horizonY + frac * (bottomY - horizonY), a = (frac === 0.94 ? (isDark ? 0.34 : 0.32) : (isDark ? 0.16 : 0.14)) + energy * 0.22;
    const lg = ctx.createLinearGradient(inset, y, inset + trackW, y);
    lg.addColorStop(0, `rgba(${pal.cyan},0)`); lg.addColorStop(0.12, `rgba(${pal.cyan},${a.toFixed(3)})`);
    lg.addColorStop(0.5, `rgba(${frac === 0 ? pal.violet : pal.accent},${Math.min(0.9, a * 1.25).toFixed(3)})`);
    lg.addColorStop(0.88, `rgba(${pal.cyan},${a.toFixed(3)})`); lg.addColorStop(1, `rgba(${pal.cyan},0)`);
    ctx.strokeStyle = lg; ctx.lineWidth = frac === 0.94 ? 1.0 : 0.75;
    ctx.beginPath(); ctx.moveTo(inset, y); ctx.lineTo(inset + trackW, y); ctx.stroke();
  }

  // 3. Wireframe prism hurdles, glowing AI Data Relay Gates & error hazard spikes
  for (const ob of state.obstacles) {
    const ox = inset + ob.x * trackW;
    if (ox < inset - 8 || ox > inset + trackW + 8) continue;
    const fade = ob.passed ? ob.passAnim : 1, tone = ob.kind === 'hazard' ? pal.hazard : ob.kind === 'gate' ? pal.violet : pal.accent;
    ctx.strokeStyle = `rgba(${tone},${(fade * (isDark ? 0.88 : 0.86)).toFixed(3)})`; ctx.lineWidth = ob.kind === 'gate' ? 1.25 : 1.15;
    if (ob.kind === 'gate') {
      const top = Math.max(topY + 4, groundY - ob.height);
      ctx.beginPath(); ctx.moveTo(ox - 3.5, groundY); ctx.lineTo(ox - 3.5, top + 3); ctx.lineTo(ox, top); ctx.lineTo(ox + 3.5, top + 3); ctx.lineTo(ox + 3.5, groundY); ctx.stroke();
      if (ob.tag && typeof ctx.fillText === 'function' && !ob.passed) {
        ctx.font = '600 6.5px ui-monospace,SFMono-Regular,Menlo,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = `rgba(${pal.hud},${(fade * 0.86).toFixed(3)})`; ctx.fillText(ob.tag, ox, Math.max(topY + 9, top - 0.5));
      }
    } else if (ob.kind === 'hazard') {
      ctx.beginPath(); ctx.moveTo(ox - 4.5, groundY); ctx.lineTo(ox - 1.5, groundY - ob.height); ctx.lineTo(ox + 0.5, groundY - 2); ctx.lineTo(ox + 2.5, groundY - ob.height * 0.85); ctx.lineTo(ox + 5, groundY); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(ox - 4.2, groundY); ctx.lineTo(ox, groundY - ob.height); ctx.lineTo(ox + 4.2, groundY); ctx.moveTo(ox, groundY - ob.height); ctx.lineTo(ox + 1.2, groundY); ctx.stroke();
    }
  }

  // 4. Phase-Dash slipstream streaks + 3 afterimage echoes + Cyber-Strider wireframe silhouette
  const rx = inset + state.runnerX * trackW, ry = groundY - state.jumpY;
  if (state.dash > 0.04) {
    const len = 18 + state.dash * 24;
    for (let s = 0; s < 3; s++) {
      const sy = ry - 1.5 - s * 2.3;
      const sg = ctx.createLinearGradient(rx - len, sy, rx - 4, sy);
      sg.addColorStop(0, `rgba(${pal.cyan},0)`); sg.addColorStop(1, `rgba(${s === 1 ? pal.violet : pal.cyan},${(state.dash * (0.82 - s * 0.16)).toFixed(3)})`);
      ctx.strokeStyle = sg; ctx.lineWidth = s === 0 ? 1.3 : 0.9;
      ctx.beginPath(); ctx.moveTo(Math.max(inset, rx - len), sy); ctx.lineTo(rx - 4, sy); ctx.stroke();
    }
  }
  for (const echo of state.echoes) drawStrider(ctx, inset + echo.x * trackW, groundY - echo.jumpY, echo.pitch, pal.violet, pal.violet, echo.alpha, false);
  drawStrider(ctx, rx, ry, state.pitch, pal.cyan, pal.core, isDark ? 0.96 : 0.94, true);

  // 5. Geometric shard sparks + 6. Architectural micro-HUD on right rail (8px tabular monospace)
  for (const sp of state.sparks) {
    const fade = Math.max(0, 1 - sp.age), sx = inset + sp.x * trackW, sy = groundY - sp.y, sz = 1.8 * fade + 0.6;
    ctx.strokeStyle = `rgba(${sp.tone === 'hazard' ? pal.hazard : sp.tone === 'violet' ? pal.violet : pal.cyan},${(fade * 0.92).toFixed(3)})`;
    ctx.lineWidth = 1.0; ctx.beginPath(); ctx.moveTo(sx - sz, sy); ctx.lineTo(sx, sy - sz); ctx.lineTo(sx + sz, sy); ctx.closePath(); ctx.stroke();
  }
  if (typeof ctx.fillText === 'function' && trackW >= 150) {
    const hudX = Math.min(inset + trackW - 4, width - Math.max(inset + 6, width * 0.06)), hudA = state.speed > 0.02 || state.aiWorking ? (isDark ? 0.86 : 0.88) : (isDark ? 0.42 : 0.5);
    const label = `${state.aiTag ? `${state.aiTag} · ` : ''}${String(Math.min(9999, Math.floor(state.meters))).padStart(4, '0')}m${state.combo >= 2 ? ` · ×${state.combo}` : ''}`;
    ctx.font = '600 8px ui-monospace,SFMono-Regular,Menlo,monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillStyle = `rgba(${pal.hud},${hudA.toFixed(3)})`; ctx.fillText(label, hudX, topY + 6.5);
  }
}
