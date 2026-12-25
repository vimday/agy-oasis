import { DESKTOP_PET_CHARACTERS, type DesktopPetCharacter } from '@agy-oasis/protocol';

export type PetBondEventKind =
  | 'poke'
  | 'headPat'
  | 'bellyTickle'
  | 'rub'
  | 'scroll'
  | 'treat'
  | 'spin'
  | 'stroll'
  | 'chase'
  | 'trick'
  | 'dance'
  | 'fistBump'
  | 'taskDone'
  | 'errorRecovery'
  | 'streak'
  | 'focusMilestone';

export interface PetBondEntry {
  readonly xp: number;
  readonly level: number;
  readonly nextLevelXp: number | null;
  readonly interactions: number;
}

export interface PetBondSummary {
  readonly activeCharacter: DesktopPetCharacter;
  readonly level: number;
  readonly xp: number;
  readonly nextLevelXp: number | null;
  readonly interactions: number;
  readonly humorPct: number;
  readonly byCharacter: Readonly<Record<DesktopPetCharacter, PetBondEntry>>;
}

export interface PetBondAwardResult extends PetBondEntry {
  readonly leveledUp: boolean;
  readonly previousLevel: number;
}

const LEVEL_THRESHOLDS = [0, 12, 30, 60, 100] as const;
const TARS_HUMOR_STEPS = [0, 60, 75, 90, 100] as const;

const XP_BY_KIND: Readonly<Record<PetBondEventKind, number>> = {
  poke: 2,
  headPat: 2,
  bellyTickle: 3,
  rub: 3,
  scroll: 2,
  treat: 4,
  spin: 4,
  stroll: 4,
  chase: 4,
  trick: 5,
  dance: 5,
  fistBump: 6,
  taskDone: 3,
  errorRecovery: 3,
  streak: 5,
  focusMilestone: 5,
};

export function bondLevelForXp(xp: number): { level: number; nextLevelXp: number | null } {
  const safe = Math.max(0, Math.floor(xp));
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (safe >= LEVEL_THRESHOLDS[i]!) level = i + 1;
  }
  const nextLevelXp = level < LEVEL_THRESHOLDS.length ? LEVEL_THRESHOLDS[level]! : null;
  return { level, nextLevelXp };
}

/**
 * Non-punitive in-memory session Bond Ledger (Lv.1..Lv.5 per companion) plus TARS live humor state.
 * Never decays, never nags, and stays strictly zero-I/O on the hot path.
 */
export class PetBondLedger {
  private readonly xpMap = new Map<DesktopPetCharacter, number>();
  private readonly countMap = new Map<DesktopPetCharacter, number>();
  private tarsHumorPct = 75;

  record(character: DesktopPetCharacter, kind: PetBondEventKind): PetBondAwardResult {
    const prevXp = this.xpMap.get(character) ?? 0;
    const prevLevel = bondLevelForXp(prevXp).level;
    const delta = XP_BY_KIND[kind] ?? 2;
    const xp = Math.min(9999, prevXp + delta);
    const interactions = Math.min(9999, (this.countMap.get(character) ?? 0) + 1);
    this.xpMap.set(character, xp);
    this.countMap.set(character, interactions);
    const { level, nextLevelXp } = bondLevelForXp(xp);
    return { xp, level, nextLevelXp, interactions, leveledUp: level > prevLevel, previousLevel: prevLevel };
  }

  getHumorPct(): number {
    return this.tarsHumorPct;
  }

  setHumorPct(pct: number): number {
    if (!Number.isFinite(pct)) return this.tarsHumorPct;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    let nearest: number = TARS_HUMOR_STEPS[0];
    let bestDiff = Math.abs(clamped - nearest);
    for (const step of TARS_HUMOR_STEPS) {
      const diff = Math.abs(clamped - step);
      if (diff < bestDiff) { bestDiff = diff; nearest = step; }
    }
    this.tarsHumorPct = nearest;
    return this.tarsHumorPct;
  }

  stepHumorPct(delta = 1): number {
    const idx = TARS_HUMOR_STEPS.indexOf(this.tarsHumorPct as (typeof TARS_HUMOR_STEPS)[number]);
    const base = idx >= 0 ? idx : 2;
    const nextIdx = (base + (delta >= 0 ? 1 : TARS_HUMOR_STEPS.length - 1)) % TARS_HUMOR_STEPS.length;
    this.tarsHumorPct = TARS_HUMOR_STEPS[nextIdx]!;
    return this.tarsHumorPct;
  }

  getEntry(character: DesktopPetCharacter): PetBondEntry {
    const xp = this.xpMap.get(character) ?? 0;
    const { level, nextLevelXp } = bondLevelForXp(xp);
    return { xp, level, nextLevelXp, interactions: this.countMap.get(character) ?? 0 };
  }

  getSummary(activeCharacter: DesktopPetCharacter): PetBondSummary {
    const byCharacter = {} as Record<DesktopPetCharacter, PetBondEntry>;
    for (const ch of DESKTOP_PET_CHARACTERS) byCharacter[ch] = this.getEntry(ch);
    const active = byCharacter[activeCharacter] ?? this.getEntry('pup');
    return {
      activeCharacter,
      level: active.level,
      xp: active.xp,
      nextLevelXp: active.nextLevelXp,
      interactions: active.interactions,
      humorPct: this.tarsHumorPct,
      byCharacter,
    };
  }

  reset(): void {
    this.xpMap.clear();
    this.countMap.clear();
    this.tarsHumorPct = 75;
  }
}
