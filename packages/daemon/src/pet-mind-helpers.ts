import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { DesktopPetCharacter } from '@agy-oasis/protocol';
import type { PetQuipCategory } from './pet-quip-bank.js';

export type ToolFamily = 'test' | 'git' | 'web' | 'edit' | 'search' | 'shell';
export type FlowCadenceTier = 'calm' | 'steady' | 'flow';

export interface PetQuipContext {
  readonly branch?: string | null;
  readonly focusMinutes?: number | null;
  readonly tps?: number | null;
  readonly quota5hPct?: number | null;
  readonly marketDelta?: string | null;
}

const BRANCH_SAFE_RE = /[^\w./-]+/g;
const DETACHED_HEX_RE = /^[0-9a-f]{7,40}$/i;

function parseGitHead(raw: string): string | null {
  const line = raw.trim().split(/\r?\n/, 1)[0]?.trim() ?? '';
  if (!line) return null;
  if (line.startsWith('ref:')) {
    const ref = line.slice(4).trim().replace(/^refs\/heads\//, '');
    const clean = ref.replace(BRANCH_SAFE_RE, '').slice(0, 24);
    return clean || null;
  }
  return DETACHED_HEX_RE.test(line) ? line.slice(0, 7) : null;
}

/** Non-blocking `.git/HEAD` reader (0 shell spawns, 30s TTL) for zero-LLM branch quip interpolation. */
export class GitBranchCache {
  private readonly ttlMs: number;
  private cachedRoot = '';
  private cachedBranch: string | null = null;
  private expiresAt = 0;
  private inflight: Promise<string | null> | null = null;

  constructor(ttlMs = 30_000) { this.ttlMs = Math.max(1000, ttlMs); }

  async refresh(roots: readonly string[]): Promise<string | null> {
    const root = roots[0]?.trim() ?? '';
    if (!root) { this.cachedRoot = ''; this.cachedBranch = null; this.expiresAt = Date.now() + this.ttlMs; return null; }
    if (this.inflight && root === this.cachedRoot) return this.inflight;
    this.cachedRoot = root;
    let task!: Promise<string | null>;
    task = (async (): Promise<string | null> => {
      try {
        const dotGit = join(root, '.git');
        let headPath = join(dotGit, 'HEAD');
        let raw: string | null = null;
        try { raw = await readFile(headPath, 'utf8'); } catch {
          const ptr = await readFile(dotGit, 'utf8').catch(() => '');
          const m = /^gitdir:\s*(.+)$/im.exec(ptr);
          if (m?.[1]) { headPath = join(resolve(root, m[1].trim()), 'HEAD'); raw = await readFile(headPath, 'utf8').catch(() => null); }
        }
        const branch = raw ? parseGitHead(raw) : null;
        if (this.cachedRoot === root) { this.cachedBranch = branch; this.expiresAt = Date.now() + this.ttlMs; }
        return branch;
      } catch {
        if (this.cachedRoot === root) { this.cachedBranch = null; this.expiresAt = Date.now() + this.ttlMs; }
        return null;
      } finally { if (this.inflight === task) this.inflight = null; }
    })();
    this.inflight = task;
    return task;
  }

  get(roots: readonly string[]): string | null {
    const root = roots[0]?.trim() ?? '';
    if (!root) return null;
    if (root !== this.cachedRoot || Date.now() >= this.expiresAt) void this.refresh(roots);
    return root === this.cachedRoot ? this.cachedBranch : null;
  }

  reset(): void { this.cachedRoot = ''; this.cachedBranch = null; this.expiresAt = 0; this.inflight = null; }
}

const CONTEXT_TEMPLATES: Partial<Record<PetQuipCategory, {
  req: keyof PetQuipContext;
  prob: number;
  en: readonly string[];
  zh: readonly string[];
}>> = {
  tool_git: { req: 'branch', prob: 0.65, en: ['Shipping cleanly on {branch}!', 'Branch {branch} locked & tidy.'], zh: ['分支 {branch} 稳稳推进中！', '{branch} 提交打磨得很干净'] },
  done: { req: 'branch', prob: 0.38, en: ['All green on {branch}!', 'Clean wrap on {branch}.'], zh: ['{branch} 全绿收工啦！', '{branch} 这一段漂亮完成'] },
  fastSpeed: { req: 'tps', prob: 0.65, en: ['Zooming at {tps} t/s!', '{tps} t/s — pure velocity!'], zh: ['飙到 {tps} t/s 啦！', '{tps} t/s 丝滑全速推进！'] },
  codingFlow: { req: 'tps', prob: 0.45, en: ['Locked in flow at {tps} t/s!', 'Smooth {tps} t/s rhythm!'], zh: ['心流全开 · {tps} t/s！', '{tps} t/s 节奏太顺畅啦'] },
  quotaLow: { req: 'quota5hPct', prob: 0.7, en: ['5h quota at {quota}% — steady pace.', '{quota}% left on 5h window.'], zh: ['5h 配额剩 {quota}%，稳着点用哦', '5h 额度还有 {quota}%，省着来'] },
  focusMilestone: { req: 'focusMinutes', prob: 0.65, en: ['{focus}m focused today — proud!', '{focus} min deep focus unlocked!'], zh: ['今天已专注 {focus} 分钟，真棒！', '累计专注 {focus} 分钟达标！'] },
  hydration: { req: 'focusMinutes', prob: 0.6, en: ['{focus}m in — time for water!', '{focus} min focused, sip & stretch!'], zh: ['已专注 {focus} 分钟，喝口水吧！', '专注满 {focus} 分钟，歇歇眼睛～'] },
  marketUp: { req: 'marketDelta', prob: 0.55, en: ['{market} — sunny tape today!', '{market} climbing nicely!'], zh: ['行情 {market}，顺风暖洋洋！', '{market} 往上走呢，稳住写代码'] },
  marketDown: { req: 'marketDelta', prob: 0.55, en: ['{market} — code stays loyal.', '{market} dipping; deep breath.'], zh: ['{market} 有点回调，专心写代码吧', '行情 {market}，先深呼吸不盯盘'] },
  spontaneous: { req: 'branch', prob: 0.24, en: ['Still keeping watch on {branch}.', 'Good progress on {branch} today.'], zh: ['还在陪你守着 {branch} 分支哦', '今天在 {branch} 上推进很稳呢'] },
};

/** Zero-LLM context interpolation; never leaks unresolved `{token}` placeholders and caps at 64 chars. */
export function interpolateContextQuip(
  baseLine: string,
  category: PetQuipCategory,
  isZh: boolean,
  ctx?: PetQuipContext,
  rng: () => number = Math.random,
): string {
  if (!ctx) return baseLine.slice(0, 64);
  const spec = CONTEXT_TEMPLATES[category];
  if (!spec || rng() >= spec.prob) return baseLine.slice(0, 64);
  const val = ctx[spec.req];
  if (val === null || val === undefined || val === '') return baseLine.slice(0, 64);
  if (spec.req === 'tps' && (typeof val !== 'number' || !Number.isFinite(val) || val < 40)) return baseLine.slice(0, 64);
  if (spec.req === 'focusMinutes' && (typeof val !== 'number' || !Number.isFinite(val) || val < 15)) return baseLine.slice(0, 64);
  if (spec.req === 'quota5hPct' && (typeof val !== 'number' || !Number.isFinite(val))) return baseLine.slice(0, 64);
  const pool = isZh ? spec.zh : spec.en;
  const tpl = pool[Math.floor(rng() * pool.length) % pool.length] ?? pool[0]!;
  const rendered = tpl
    .replaceAll('{branch}', ctx.branch ? String(ctx.branch).slice(0, 20) : '')
    .replaceAll('{tps}', typeof ctx.tps === 'number' ? String(Math.round(ctx.tps)) : '')
    .replaceAll('{quota}', typeof ctx.quota5hPct === 'number' ? String(Math.max(0, Math.min(100, Math.round(ctx.quota5hPct)))) : '')
    .replaceAll('{focus}', typeof ctx.focusMinutes === 'number' ? String(Math.max(0, Math.round(ctx.focusMinutes))) : '')
    .replaceAll('{market}', ctx.marketDelta ? String(ctx.marketDelta).slice(0, 18) : '');
  if (!rendered.trim() || /\{[a-z]+\}/i.test(rendered)) return baseLine.slice(0, 64);
  return rendered.slice(0, 64);
}

export interface FlowCadenceSample {
  readonly cadence: number;
  readonly tier: FlowCadenceTier;
}

/** 2-second sliding cadence estimator for typing/tool-flow resonance. */
export class FlowCadenceTracker {
  private readonly windowMs: number;
  private stamps: number[] = [];

  constructor(windowMs = 2000) {
    this.windowMs = Math.max(500, windowMs);
  }

  record(nowMs: number): FlowCadenceSample {
    const cutoff = nowMs - this.windowMs;
    this.stamps = this.stamps.filter((t) => t >= cutoff);
    this.stamps.push(nowMs);
    if (this.stamps.length > 48) this.stamps = this.stamps.slice(-48);
    const rate = (this.stamps.length / this.windowMs) * 1000;
    const cadence = Math.max(1, Math.min(12, Math.round(rate * 2)));
    const tier: FlowCadenceTier = rate >= 2.5 ? 'flow' : rate >= 1.25 ? 'steady' : 'calm';
    return { cadence, tier };
  }

  reset(): void {
    this.stamps = [];
  }
}

export function cameoStyleFor(character: DesktopPetCharacter): string | undefined {
  if (character === 'pup' || character === 'golden') return 'duo';
  if (character === 'tars') return 'case';
  if (character === 'rocky') return 'eva';
  if (character === 'whale') return 'r1';
  if (character === 'joi') return 'rain';
  return undefined;
}

function shuffledIndices(n: number, avoidFirst: number, rng: () => number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  if (n > 1 && arr[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(rng() * (n - 1));
    [arr[0], arr[swapIdx]] = [arr[swapIdx]!, arr[0]!];
  }
  return arr;
}

export class QuipShuffleBag {
  private readonly bags = new Map<string, { order: number[]; cursor: number; lastIdx: number }>();
  constructor(private readonly rng: () => number = Math.random) {}

  next(key: string, poolSize: number): number {
    if (poolSize <= 1) return 0;
    let bag = this.bags.get(key);
    if (!bag || bag.order.length !== poolSize) {
      bag = { order: shuffledIndices(poolSize, -1, this.rng), cursor: 0, lastIdx: -1 };
      this.bags.set(key, bag);
    }
    if (bag.cursor >= bag.order.length) {
      bag.order = shuffledIndices(poolSize, bag.lastIdx, this.rng);
      bag.cursor = 0;
    }
    const idx = bag.order[bag.cursor++]!;
    bag.lastIdx = idx;
    return idx;
  }

  clear(): void { this.bags.clear(); }
}

const TEST_RE = /test|verify|check|typecheck|lint|pytest|vitest|jest|playwright|audit|validate|run_checks/i;
const GIT_RE = /\bgit\b|commit|push|pull_request|release|tag|merge|rebase|changelog/i;
const WEB_RE = /search_web|web_?search|fetch|browse|http|curl|docs|literature|openalex|arxiv|pubmed|research/i;
const EDIT_RE = /edit|write|create|patch|replace|apply_edits|refactor|insert|delete_file|rename/i;
const SEARCH_RE = /read|grep|glob|find|search|outline|slice|list|inspect|stat|scan|\bls\b/i;

export function classifyToolFamily(toolName: string): ToolFamily {
  const s = toolName.trim();
  if (!s) return 'shell';
  if (TEST_RE.test(s)) return 'test';
  if (GIT_RE.test(s)) return 'git';
  if (WEB_RE.test(s)) return 'web';
  if (EDIT_RE.test(s)) return 'edit';
  if (SEARCH_RE.test(s)) return 'search';
  return 'shell';
}

export const TOOL_CATEGORY: Readonly<Record<ToolFamily, PetQuipCategory>> = {
  test: 'tool_test', git: 'tool_git', web: 'tool_web', edit: 'tool_edit', search: 'tool_search', shell: 'tool_shell',
};

export function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
