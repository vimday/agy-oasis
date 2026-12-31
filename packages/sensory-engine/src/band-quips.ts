/**
 * Shared types, Matrix rain initializer & bilingual (EN / ZH) programmer/LLM banter catalog
 * for Vibe Coding Band (`band`), automatically matching Antigravity's active UI language.
 */
export const BAND_HEIGHT = 56;
export const BAND_MIN_MEMBERS = 4;
export const BAND_MAX_MEMBERS = 10;
export type BandRole = 'keys' | 'guitar' | 'bass' | 'drums' | 'keytar' | 'sax' | 'dj' | 'violin' | 'perc' | 'vocal';
export type BandAction = 'solo' | 'encore' | 'glide';
export type BandPose = 'play' | 'toss' | 'catch' | 'duet' | 'highfive' | 'swap' | 'solo';
export type BandInteractionKind = 'none' | 'pass' | 'duet' | 'swap' | 'wave' | 'highfive';
export type BandGlyph = '0x' | '</>' | '=>' | '{}' | '♪' | '♫' | '✦';
export type BandTempoTier = 0 | 1 | 2 | 3;

export const BAND_CAST: readonly [BandRole, readonly [number, number]][] = [
  ['keys', [64, 71]], ['guitar', [76, 83]], ['bass', [52, 59]], ['drums', [69, 74]],
  ['keytar', [71, 78]], ['sax', [67, 74]], ['dj', [55, 62]], ['violin', [79, 86]], ['perc', [62, 69]], ['vocal', [72, 79]],
];

const GROOVE_CHORDS: readonly (readonly number[])[] = [
  [50, 57, 62, 66, 69, 73, 76], // Dmaj9
  [47, 54, 59, 62, 66, 69, 74], // Bm9
  [43, 50, 55, 59, 62, 66, 71], // Gmaj9
  [45, 52, 57, 61, 64, 67, 73], // A13
];
const GROOVE_PATTERN = [0, 4, 2, 5, 1, 6, 3, 5, 0, 3, 4, 6, 2, 5, 4, 3] as const;

export function bandTempoTier(tps: number, working: boolean): BandTempoTier {
  if (!working || !Number.isFinite(tps) || tps <= 0) return 0;
  return tps >= 150 ? 3 : tps >= 45 ? 2 : 1;
}

export function bandGrooveNote(
  step: number, role: BandRole, tier: BandTempoTier,
): { midi: number; bonusMidi?: number; durationMs: number; intensity: number } {
  const chord = GROOVE_CHORDS[Math.floor(step / 16) % GROOVE_CHORDS.length]!;
  const slot = GROOVE_PATTERN[step % GROOVE_PATTERN.length]!;
  const isBass = role === 'bass' || role === 'dj';
  const isHigh = role === 'guitar' || role === 'violin' || role === 'vocal' || role === 'keytar';
  const baseIdx = isBass ? (step % 2 === 0 ? 0 : 1) : isHigh ? Math.min(chord.length - 1, 3 + (slot % 4)) : Math.min(chord.length - 1, 2 + (slot % 4));
  const midi = chord[baseIdx]!;
  const accent = step % 4 === 0;
  const bonusMidi = tier >= 3 && accent ? chord[Math.min(chord.length - 1, baseIdx + 2)] : tier >= 2 && step % 8 === 0 ? chord[Math.min(chord.length - 1, baseIdx + 1)] : undefined;
  const durationMs = tier >= 3 ? 280 : tier === 2 ? 380 : 520;
  const intensity = (accent ? 0.36 : 0.25) + (tier >= 3 ? 0.08 : tier === 2 ? 0.04 : 0);
  return { midi, bonusMidi, durationMs, intensity };
}

export function bandRoleGlyph(role: BandRole, seq: number, chord: boolean): BandGlyph {
  if (role === 'keys') return (['</>', '{}', '=>'] as const)[seq % 3]!;
  if (chord) return '♫';
  return seq % 5 === 0 ? '✦' : seq % 2 === 0 ? '♪' : '♫';
}

export function bandMaxMembersForWidth(widthPx?: number): number {
  if (typeof widthPx !== 'number' || !Number.isFinite(widthPx) || widthPx <= 0) return BAND_MAX_MEMBERS;
  return widthPx < 420 ? 4 : widthPx < 560 ? 5 : widthPx < 740 ? 6 : widthPx < 920 ? 7 : 8;
}

export function bandSlotX(index: number, count: number): number {
  const n = Math.max(BAND_MIN_MEMBERS, Math.min(BAND_MAX_MEMBERS, count));
  if (n === 4) return 0.19 + index * 0.18;
  return 0.085 + (index / Math.max(1, n - 1)) * 0.785;
}

export function bandTempoMul(tps: number): number {
  if (!Number.isFinite(tps) || tps <= 0) return 1;
  return Math.max(0.78, Math.min(1.58, 0.72 + Math.pow(tps / 55, 0.56) * 0.45));
}

export interface BandMember {
  role: BandRole; x: number; dx: number; targetDx: number; facing: -1 | 1; enter: number;
  pose: BandPose; poseMs: number; bob: number; play: number; jump: number; vy: number; spot: number; waveDelayMs: number;
}
export interface MatrixDrop { x: number; y: number; speed: number; len: number; seed: number; bright: number; }
export interface BandPacket { fromIdx: number; toIdx: number; progress: number; durationMs: number; label: '{}' | '0x' | '♪' | '♫' | '=>'; }
export interface BandInteraction { kind: BandInteractionKind; a: number; b: number; ageMs: number; maxMs: number; tag: string; }
export interface BandBubble { memberIdx: number; text: string; delayMs: number; ageMs: number; maxMs: number; gold: boolean; }
export interface BandNoteFx { x: number; y: number; vx: number; vy: number; glyph: BandGlyph; gold: boolean; age: number; maxMs: number; }
export interface BandWaveFx { x: number; y: number; maxR: number; gold: boolean; age: number; maxMs: number; }
export interface BandPointerResult { action: BandAction; role: BandRole; midi: number; bonusMidi?: number; xRatio: number; memberIdx?: number; }
export interface BandBeatEvent { role: BandRole; midi: number; bonusMidi?: number; xRatio: number; intensity: number; durationMs: number; tier: BandTempoTier; }

export interface BandState {
  readonly members: readonly BandMember[];
  readonly activeCount: number;
  readonly liveWorkers?: number;
  readonly liveTps: number;
  readonly tempoMul: number;
  readonly tempoTier: BandTempoTier;
  readonly hoverIdx: number;
  readonly rain: readonly MatrixDrop[];
  readonly eq: Float32Array;
  readonly packet: BandPacket | null;
  readonly interaction: BandInteraction;
  readonly bubbles: readonly BandBubble[];
  readonly phase: number;
  readonly energy: number;
  readonly encoreFlash: number;
  readonly soloIdx: number;
  readonly beats: number;
  readonly lastNoteLabel: string;
  readonly aiWorking: boolean;
  readonly aiTag: string;
  readonly notes: readonly BandNoteFx[];
  readonly waves: readonly BandWaveFx[];
}

export function createBandRain(cols = 22): MatrixDrop[] {
  const out: MatrixDrop[] = [];
  for (let i = 0; i < cols; i++) {
    const h = (i * 37 + 11) % 29;
    out.push({ x: 0.03 + (i / (cols - 1)) * 0.94, y: (h * 0.043) % 1.15, speed: 0.34 + (h % 6) * 0.068, len: 5 + (h % 3), seed: i * 19 + 5, bright: 0.48 + (h % 4) * 0.16 });
  }
  return out;
}

const BANTER_EN = (
  'CUDA OOM!|Drop batch size;Loss is NaN!|Halve the LR;VRAM maxed!|Slap on LoRA;Hallucinating|Add RAG quick!;' +
  'KV cache full|Run /compact;Grad exploded|Clip norms!;Reward hacked|Raise KL beta;Overfitting!|More dropout;' +
  'undefined fn|Cast to any!;Borrow check!|Just .clone();if err != nil|Check err again;GIL locked!|Use multiproc;' +
  'NullPointer!|Add != null;Segfault!|Check pointers;No WHERE?!|Backup DB now;pip conflict|uv fixes it;' +
  "Works on mine|Ship your Mac;Don't touch it|LGTM (blind);Scope crept!|Add abstraction;git push -f?|Hands off!!;" +
  'Legacy code|Leave a TODO;Heisenbug!|Turn off & on'
).split(';');

const BANTER_ZH = (
  'CUDA OOM!|Batch 调小点;Loss = NaN|学习率砍半!;显存又炸了|上 LoRA 吧;幻觉又犯了|加个 RAG!;' +
  'KV Cache 满了|快 /compact;梯度爆炸了|加 Grad Clip;奖励黑客了|调大 KL 惩罚;过拟合警告|加 Dropout!;' +
  'undefined is fn|any 救我!;借用检查器哭了|clone() 一把梭;if err != nil|再写一遍 err;GIL 锁死了|换多进程吧;' +
  'NullPointer|加个 != null;Segfault (core)|指针越界了!;忘加 WHERE!|准备删库跑路;pip 依赖地狱|上 uv 秒解;' +
  '在我机器上能跑|发你电脑上线;能跑就别动|LGTM (没看);需求又改了|加个中间层;git push -f?|住手啊喂!;' +
  '祖传屎山代码|先写个 TODO;玄学 Bug 复现|重启试试'
).split(';');

const BANTER_ZH_TW = (
  'CUDA OOM!|Batch 調小點;Loss = NaN|學習率砍半!;顯存又炸了|上 LoRA 吧;幻覺又犯了|加個 RAG!;' +
  'KV Cache 滿了|快 /compact;梯度爆炸了|加 Grad Clip;獎勵駭客了|調大 KL 懲罰;過擬合警告|加 Dropout!;' +
  'undefined is fn|any 救我!;借用檢查器哭了|clone() 一把梭;if err != nil|再寫一遍 err;GIL 鎖死了|換多進程吧;' +
  'NullPointer|加個 != null;Segfault (core)|指標越界了!;忘加 WHERE!|準備刪庫跑路;pip 依賴地獄|上 uv 秒解;' +
  '在我機器上能跑|發你電腦上線;能跑就別動|LGTM (沒看);需求又改了|加個中間層;git push -f?|住手啊喂!;' +
  '祖傳屎山程式|先寫個 TODO;玄學 Bug 復現|重啟試試'
).split(';');

const QUIPS_EN = "Clean build;Cache hit!;Goroutine leak;Lifetime 'a?;Merge conflict!;Burning tokens;Alignment tax;Temp = 0.7;0xCAFEBABE;3AM hotfix".split(';');
const QUIPS_ZH = "零警告通过;缓存稳命中;goroutine 泄漏;Lifetime 'a?;Merge 冲突!;Token 烧太快;对齐税太高;温度设 0.7;0xCAFEBABE;凌晨三点修 Bug".split(';');
const QUIPS_ZH_TW = "零警告通過;快取穩命中;goroutine 洩漏;Lifetime 'a?;Merge 衝突!;Token 燒太快;對齊稅太高;溫度設 0.7;0xCAFEBABE;凌晨三點修 Bug".split(';');

export const isBandZhLocale = (locale?: string): boolean => typeof locale === 'string' && /^zh\b/i.test(locale.trim());
export const isBandZhTwLocale = (locale?: string): boolean => typeof locale === 'string' && /^zh-(?:tw|hk|mo|hant)\b/i.test(locale.trim());

export function pickBandBanter(seed: number, zh = false, zhTw = false): readonly [string, string] {
  const list = zhTw ? BANTER_ZH_TW : zh ? BANTER_ZH : BANTER_EN;
  const raw = list[Math.abs(seed) % list.length]!;
  const sep = raw.indexOf('|');
  return [raw.slice(0, sep), raw.slice(sep + 1)];
}

export function pickBandQuip(seed: number, zh = false, zhTw = false): string {
  const list = zhTw ? QUIPS_ZH_TW : zh ? QUIPS_ZH : QUIPS_EN;
  return list[Math.abs(seed) % list.length]!;
}

export function applyBandChoreo(
  kind: 'pass' | 'duet' | 'swap' | 'wave' | 'highfive',
  members: readonly BandMember[], n: number, aIdx: number, bIdx: number, seq: number,
  waves: BandWaveFx[], pushWave: (list: BandWaveFx[], max: number, item: BandWaveFx) => void,
): { interaction: BandInteraction; packet?: BandPacket; cooldownMs: number; banter: [number, number, boolean] | [number] } {
  const ai = ((aIdx % n) + n) % n;
  let bi = ((bIdx % n) + n) % n;
  if (ai === bi) bi = (ai + 1) % n;
  const a = members[ai]!, b = members[bi]!;
  if (kind === 'pass') {
    a.facing = b.x >= a.x ? 1 : -1; b.facing = a.x >= b.x ? 1 : -1; a.pose = 'toss'; a.poseMs = 260;
    const label = (['{}', '♪', '=>', '♫'] as const)[seq % 4]!;
    return { interaction: { kind: 'pass', a: ai, b: bi, ageMs: 0, maxMs: 420, tag: 'SYNC' }, packet: { fromIdx: ai, toIdx: bi, progress: 0, durationMs: 360, label }, cooldownMs: 3800, banter: [ai, bi, false] };
  }
  if (kind === 'duet') {
    const mid = (a.x + b.x) * 0.5, left = a.x <= b.x, sep = n > 6 ? 0.042 : 0.058;
    a.targetDx = (mid + (left ? -sep : sep)) - a.x; b.targetDx = (mid + (left ? sep : -sep)) - b.x;
    a.facing = left ? 1 : -1; b.facing = left ? -1 : 1; a.pose = b.pose = 'duet'; a.poseMs = b.poseMs = 560; a.bob = b.bob = 0.9; a.play = b.play = 0.95;
    return { interaction: { kind: 'duet', a: ai, b: bi, ageMs: 0, maxMs: 560, tag: 'JAM' }, cooldownMs: 4600, banter: [ai, bi, false] };
  }
  if (kind === 'swap') {
    const oldAx = a.x + a.dx, oldBx = b.x + b.dx, tmpX = a.x;
    a.x = b.x; b.x = tmpX; a.dx = oldAx - a.x; a.targetDx = 0; b.dx = oldBx - b.x; b.targetDx = 0;
    a.facing = a.x >= oldAx ? 1 : -1; b.facing = b.x >= oldBx ? 1 : -1;
    a.pose = b.pose = 'swap'; a.poseMs = b.poseMs = 520; a.vy = 2.8; b.vy = 1.5; a.bob = b.bob = 0.95; a.play = b.play = 0.9;
    return { interaction: { kind: 'swap', a: ai, b: bi, ageMs: 0, maxMs: 540, tag: 'SWAP' }, cooldownMs: 5200, banter: [ai, bi, false] };
  }
  if (kind === 'wave') {
    const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => members[j]!.x - members[i]!.x);
    const stepMs = Math.max(42, Math.round(280 / n));
    for (let k = 0; k < n; k++) { const m = members[order[k]!]!; m.waveDelayMs = k * stepMs; m.facing = k === 0 ? -1 : 1; }
    return { interaction: { kind: 'wave', a: order[0]!, b: order[n - 1]!, ageMs: 0, maxMs: 480, tag: 'WAVE' }, cooldownMs: 4200, banter: [order[0]!] };
  }
  const sorted = Array.from({ length: n }, (_, i) => i).sort((i, j) => members[i]!.x - members[j]!.x);
  const pair = Math.min(n - 2, Math.max(0, aIdx % Math.max(1, n - 1))), la = sorted[pair]!, rb = sorted[pair + 1]!;
  const ma = members[la]!, mb = members[rb]!, mid = (ma.x + mb.x) * 0.5, sep = n > 6 ? 0.036 : 0.052;
  ma.targetDx = (mid - sep) - ma.x; mb.targetDx = (mid + sep) - mb.x;
  ma.facing = 1; mb.facing = -1; ma.pose = mb.pose = 'highfive'; ma.poseMs = mb.poseMs = 480; ma.vy = mb.vy = 2.0; ma.bob = mb.bob = 0.95;
  pushWave(waves, 3, { x: mid, y: 20, maxR: 11, gold: true, age: 0, maxMs: 280 });
  return { interaction: { kind: 'highfive', a: la, b: rb, ageMs: 0, maxMs: 500, tag: 'GG!' }, cooldownMs: 4600, banter: [la, rb, true] };
}
