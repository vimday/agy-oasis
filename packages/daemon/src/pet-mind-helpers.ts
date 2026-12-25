import type { DesktopPetCharacter } from '@agy-oasis/protocol';
import type { PetQuipCategory } from './pet-quip-bank.js';

export type ToolFamily = 'test' | 'git' | 'web' | 'edit' | 'search' | 'shell';
export type FlowCadenceTier = 'calm' | 'steady' | 'flow';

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

export function cameoStyleFor(character: DesktopPetCharacter): string {
  if (character === 'pup' || character === 'golden') return 'duo';
  if (character === 'tars') return 'case';
  if (character === 'rocky') return 'eva';
  if (character === 'whale') return 'r1';
  return 'rain';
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
