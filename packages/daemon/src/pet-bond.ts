import { DESKTOP_PET_CHARACTERS, type DesktopPetCharacter } from '@agy-oasis/protocol';

export const PET_BOND_SETTING_KEY = 'desktop_pet_bond_v1';

export interface PetBondStorage {
  getSetting<T = unknown>(key: string): T | null;
  setSetting(key: string, value: unknown, nowMs?: number): void;
}

export interface PetBondLedgerOptions {
  readonly storage?: PetBondStorage;
  readonly debounceMs?: number;
  readonly nowMs?: () => number;
}

interface PersistedPetBondV1 {
  version: 1;
  byCharacter: Record<string, { xp: number; interactions: number }>;
  firstSeenDate: string;
  activeDays: number;
  lastActiveDate: string;
  humorPct: number;
}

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
  readonly firstSeenDate: string;
  readonly activeDays: number;
  readonly byCharacter: Readonly<Record<string, PetBondEntry>>;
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

function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Non-punitive Bond Ledger (Lv.1..Lv.5 per companion, including custom pets) + TARS live humor state.
 * Hydrates once from SQLite `settings` and persists via 5s debounced writes + guaranteed `flush()` on shutdown
 * for strict zero-I/O hot paths across restarts & upgrades.
 */
export class PetBondLedger {
  private readonly xpMap = new Map<string, number>();
  private readonly countMap = new Map<string, number>();
  private readonly storage?: PetBondStorage;
  private readonly debounceMs: number;
  private readonly now: () => number;
  private tarsHumorPct = 75;
  private firstSeenDate: string;
  private lastActiveDate = '';
  private activeDays = 1;
  private dirty = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: PetBondLedgerOptions = {}) {
    this.storage = opts.storage;
    this.debounceMs = Math.max(50, opts.debounceMs ?? 5000);
    this.now = opts.nowMs ?? (() => Date.now());
    this.firstSeenDate = dateKey(this.now());
    this.hydrate();
  }

  private hydrate(): void {
    if (!this.storage) return;
    try {
      const saved = this.storage.getSetting<PersistedPetBondV1>(PET_BOND_SETTING_KEY);
      if (!saved || typeof saved !== 'object' || saved.version !== 1) return;
      if (typeof saved.firstSeenDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.firstSeenDate)) {
        this.firstSeenDate = saved.firstSeenDate;
      }
      if (typeof saved.lastActiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.lastActiveDate)) {
        this.lastActiveDate = saved.lastActiveDate;
      }
      if (typeof saved.activeDays === 'number' && Number.isFinite(saved.activeDays) && saved.activeDays >= 1) {
        this.activeDays = Math.min(36500, Math.floor(saved.activeDays));
      }
      if (typeof saved.humorPct === 'number') this.snapHumor(saved.humorPct);
      if (saved.byCharacter && typeof saved.byCharacter === 'object') {
        let count = 0;
        for (const [charId, entry] of Object.entries(saved.byCharacter)) {
          if (count >= 64 || !entry || typeof entry !== 'object' || charId === '__proto__' || charId === 'constructor' || charId === 'prototype') continue;
          const xp = typeof entry.xp === 'number' && Number.isFinite(entry.xp) ? Math.max(0, Math.min(9999, Math.floor(entry.xp))) : 0;
          const interactions = typeof entry.interactions === 'number' && Number.isFinite(entry.interactions) ? Math.max(0, Math.min(9999, Math.floor(entry.interactions))) : 0;
          if (xp > 0 || interactions > 0) {
            this.xpMap.set(charId, xp);
            this.countMap.set(charId, interactions);
            count++;
          }
        }
      }
    } catch { /* ignore corrupted bond record */ }
  }

  private snapHumor(pct: number): number {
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

  private touchActiveDay(): void {
    const today = dateKey(this.now());
    if (!this.firstSeenDate) this.firstSeenDate = today;
    if (this.lastActiveDate && today > this.lastActiveDate) this.activeDays = Math.min(36500, this.activeDays + 1);
    if (!this.lastActiveDate || today >= this.lastActiveDate) this.lastActiveDate = today;
  }

  private schedulePersist(): void {
    if (!this.storage) return;
    this.dirty = true;
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => { this.flushTimer = null; this.flush(); }, this.debounceMs);
    this.flushTimer.unref?.();
  }

  flush(): void {
    if (this.flushTimer !== null) { clearTimeout(this.flushTimer); this.flushTimer = null; }
    if (!this.dirty || !this.storage) return;
    const byCharacter: Record<string, { xp: number; interactions: number }> = Object.create(null);
    const keys = new Set([...this.xpMap.keys(), ...this.countMap.keys()]);
    for (const k of keys) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      byCharacter[k] = { xp: this.xpMap.get(k) ?? 0, interactions: this.countMap.get(k) ?? 0 };
    }
    const payload: PersistedPetBondV1 = {
      version: 1,
      byCharacter: { ...byCharacter },
      firstSeenDate: this.firstSeenDate,
      activeDays: this.activeDays,
      lastActiveDate: this.lastActiveDate || this.firstSeenDate,
      humorPct: this.tarsHumorPct,
    };
    try {
      this.storage.setSetting(PET_BOND_SETTING_KEY, payload, this.now());
      this.dirty = false;
    } catch { this.schedulePersist(); }
  }

  pruneCharacter(character: string): void {
    const d1 = this.xpMap.delete(character);
    const d2 = this.countMap.delete(character);
    if (d1 || d2) this.schedulePersist();
  }

  record(character: DesktopPetCharacter, kind: PetBondEventKind): PetBondAwardResult {
    this.touchActiveDay();
    const prevXp = this.xpMap.get(character) ?? 0;
    const prevLevel = bondLevelForXp(prevXp).level;
    const delta = XP_BY_KIND[kind] ?? 2;
    const xp = Math.min(9999, prevXp + delta);
    const interactions = Math.min(9999, (this.countMap.get(character) ?? 0) + 1);
    this.xpMap.set(character, xp);
    this.countMap.set(character, interactions);
    this.schedulePersist();
    const { level, nextLevelXp } = bondLevelForXp(xp);
    return { xp, level, nextLevelXp, interactions, leveledUp: level > prevLevel, previousLevel: prevLevel };
  }

  getHumorPct(): number {
    return this.tarsHumorPct;
  }

  setHumorPct(pct: number): number {
    const prev = this.tarsHumorPct;
    const next = this.snapHumor(pct);
    if (next !== prev) this.schedulePersist();
    return next;
  }

  stepHumorPct(delta = 1): number {
    const idx = TARS_HUMOR_STEPS.indexOf(this.tarsHumorPct as (typeof TARS_HUMOR_STEPS)[number]);
    const base = idx >= 0 ? idx : 2;
    const nextIdx = (base + (delta >= 0 ? 1 : TARS_HUMOR_STEPS.length - 1)) % TARS_HUMOR_STEPS.length;
    this.tarsHumorPct = TARS_HUMOR_STEPS[nextIdx]!;
    this.schedulePersist();
    return this.tarsHumorPct;
  }

  getEntry(character: DesktopPetCharacter): PetBondEntry {
    const xp = this.xpMap.get(character) ?? 0;
    const { level, nextLevelXp } = bondLevelForXp(xp);
    return { xp, level, nextLevelXp, interactions: this.countMap.get(character) ?? 0 };
  }

  getSummary(activeCharacter: DesktopPetCharacter): PetBondSummary {
    const byCharacter: Record<string, PetBondEntry> = {};
    for (const ch of DESKTOP_PET_CHARACTERS) byCharacter[ch] = this.getEntry(ch);
    for (const ch of this.xpMap.keys()) if (!(ch in byCharacter)) byCharacter[ch] = this.getEntry(ch as DesktopPetCharacter);
    const active = byCharacter[activeCharacter] ?? this.getEntry(activeCharacter);
    return {
      activeCharacter,
      level: active.level,
      xp: active.xp,
      nextLevelXp: active.nextLevelXp,
      interactions: active.interactions,
      humorPct: this.tarsHumorPct,
      firstSeenDate: this.firstSeenDate,
      activeDays: this.activeDays,
      byCharacter,
    };
  }

  close(): void {
    this.flush();
  }

  reset(): void {
    if (this.flushTimer !== null) { clearTimeout(this.flushTimer); this.flushTimer = null; }
    this.dirty = false;
    this.xpMap.clear();
    this.countMap.clear();
    this.tarsHumorPct = 75;
    this.firstSeenDate = dateKey(this.now());
    this.lastActiveDate = '';
    this.activeDays = 1;
  }
}
