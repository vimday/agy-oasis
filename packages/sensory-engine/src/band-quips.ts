/**
 * Shared types, Matrix rain initializer & bilingual (EN / ZH) programmer/LLM banter catalog
 * for Vibe Coding Band (`band`), automatically matching Antigravity's active UI language.
 */
export const BAND_HEIGHT = 56;
export const BAND_MIN_MEMBERS = 4;
export const BAND_MAX_MEMBERS = 10;
export type BandRole = 'keys' | 'guitar' | 'bass' | 'drums' | 'keytar' | 'sax' | 'dj' | 'violin' | 'perc' | 'vocal';
export type BandAction = 'solo' | 'encore';
export type BandPose = 'play' | 'toss' | 'catch' | 'duet' | 'highfive' | 'swap';
export type BandInteractionKind = 'none' | 'pass' | 'duet' | 'swap' | 'wave' | 'highfive';
export type BandGlyph = '0x' | '</>' | '=>' | '{}' | '♪' | '♫' | '✦';

export const BAND_CAST: readonly [BandRole, readonly [number, number]][] = [
  ['keys', [64, 71]], ['guitar', [76, 83]], ['bass', [52, 59]], ['drums', [69, 74]],
  ['keytar', [71, 78]], ['sax', [67, 74]], ['dj', [55, 62]], ['violin', [79, 86]], ['perc', [62, 69]], ['vocal', [72, 79]],
];

export function bandSlotX(index: number, count: number): number {
  const n = Math.max(BAND_MIN_MEMBERS, Math.min(BAND_MAX_MEMBERS, count));
  if (n === 4) return 0.19 + index * 0.18;
  return 0.085 + (index / Math.max(1, n - 1)) * 0.785;
}

export function bandTempoMul(tps: number): number {
  if (!Number.isFinite(tps) || tps <= 0) return 1;
  return Math.max(0.76, Math.min(2.6, 0.72 + Math.pow(tps / 42, 0.68) * 0.62));
}

export interface BandMember {
  role: BandRole; x: number; dx: number; targetDx: number; facing: -1 | 1; enter: number;
  pose: BandPose; poseMs: number; bob: number; play: number; jump: number; vy: number; spot: number; waveDelayMs: number;
}
export interface MatrixDrop { x: number; y: number; speed: number; len: number; seed: number; bright: number; }
export interface BandPacket { fromIdx: number; toIdx: number; progress: number; durationMs: number; label: '{}' | '0x' | '♪' | '=>'; }
export interface BandInteraction { kind: BandInteractionKind; a: number; b: number; ageMs: number; maxMs: number; tag: string; }
export interface BandBubble { memberIdx: number; text: string; delayMs: number; ageMs: number; maxMs: number; gold: boolean; }
export interface BandNoteFx { x: number; y: number; vx: number; vy: number; glyph: BandGlyph; gold: boolean; age: number; maxMs: number; }
export interface BandWaveFx { x: number; y: number; maxR: number; gold: boolean; age: number; maxMs: number; }
export interface BandPointerResult { action: BandAction; role: BandRole; midi: number; bonusMidi?: number; xRatio: number; }

export interface BandState {
  readonly members: readonly BandMember[];
  readonly activeCount: number;
  readonly liveTps: number;
  readonly tempoMul: number;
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

const QUIPS_EN = "NaN !== NaN;[object Object];Goroutine leak;Lifetime 'a?;Merge conflict!;Burning tokens;Alignment tax;Temp = 0.7;0xCAFEBABE;3AM hotfix".split(';');
const QUIPS_ZH = "NaN !== NaN;[object Object];goroutine 泄漏;Lifetime 'a?;Merge 冲突!;Token 烧太快;对齐税太高;温度设 0.7;0xCAFEBABE;凌晨三点修 Bug".split(';');
const QUIPS_ZH_TW = "NaN !== NaN;[object Object];goroutine 洩漏;Lifetime 'a?;Merge 衝突!;Token 燒太快;對齊稅太高;溫度設 0.7;0xCAFEBABE;凌晨三點修 Bug".split(';');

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
