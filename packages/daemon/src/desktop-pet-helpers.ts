import { z } from 'zod';
import type { TargetManager } from '@agy-oasis/host-bridge';
import {
  DesktopPetAnchorSchema, DesktopPetCharacterSchema, DesktopPetSizeSchema, DesktopPetStyleSchema, DesktopPetTemperamentSchema,
  formatMarketDeltaPct, isBuiltinDesktopPetCharacter, marketDisplayLabel,
  type BuiltinDesktopPetCharacter, type DesktopPetCharacter, type MarketQuote, type OasisConfig, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { TelemetryAggregator } from '@agy-oasis/telemetry';
import { getPresetMeta, oklchToHex } from '@agy-oasis/theme-engine';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { LiveSessionTrack } from './hook-receiver.js';
import { resolveHubTargetId } from './open-studio.js';
import type { PetBondEventKind } from './pet-bond.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export type DesktopPetMood = 'idle' | 'working' | 'reading' | 'waiting' | 'happy' | 'error';

export const TERMINAL_STALE_MS = 15_000;
export const MAX_TRACKED_CONVS = 256;
export const CANCEL_STOP_RE = /cancel|abort|interrupt|stop/i;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export type PetClickZone = 'head' | 'belly' | 'body';
export type PetChimeMotif = 'poke' | 'trick' | 'dance' | 'bump' | 'scroll' | 'chat';
export type PetFoleyKind = 'done' | 'error' | 'waiting' | 'bumpOffer' | 'cameo' | 'hydration';

export interface ExternalWorkerLike {
  readonly id?: string;
  readonly target?: string;
  readonly status?: string;
  readonly ownerConversationId?: string;
}

export interface DesktopPetSatellite {
  readonly id: string;
  readonly label: string;
  readonly status: 'running' | 'waiting' | 'error';
  readonly kind: 'session' | 'subagent' | 'worker';
  readonly conversationId?: string;
}

export const PetActionEventSchema = z.object({
  event: z.literal('pet.action'),
  action: z.enum([
    'setCharacter', 'setStyle', 'setSize', 'setAnchor', 'setAlwaysOnTop',
    'setShowSpeechBubble', 'setShowMarketTicker', 'setMarketPriceOnly',
    'setAutonomousRoam', 'setSmartPresence', 'setTemperament', 'moved', 'hide', 'poke', 'focusHost',
  ]),
  character: DesktopPetCharacterSchema.optional(),
  style: DesktopPetStyleSchema.optional(),
  size: DesktopPetSizeSchema.optional(),
  anchor: DesktopPetAnchorSchema.optional(),
  temperament: DesktopPetTemperamentSchema.optional(),
  alwaysOnTop: z.boolean().optional(),
  showSpeechBubble: z.boolean().optional(),
  showMarketTicker: z.boolean().optional(),
  marketPriceOnly: z.boolean().optional(),
  autonomousRoam: z.boolean().optional(),
  smartPresence: z.boolean().optional(),
  combo: z.boolean().optional(),
  chimeOnly: z.boolean().optional(),
  zone: z.enum(['head', 'belly', 'body']).optional(),
  motif: z.enum(['poke', 'trick', 'dance', 'bump', 'scroll', 'chat']).optional(),
  humorPct: z.number().int().min(0).max(100).optional(),
  streak: z.number().int().min(1).max(999).optional(),
  conversationId: z.string().max(128).optional(),
  x: z.number().finite().min(-32768).max(32768).optional(),
  y: z.number().finite().min(-32768).max(32768).optional(),
  value: z.unknown().optional(),
});

export const MovedCoordsSchema = z.object({
  x: z.number().finite().min(-32768).max(32768),
  y: z.number().finite().min(-32768).max(32768),
});

export const STATUS_LABELS: Record<'en' | 'zh', Record<DesktopPetMood, string>> = {
  en: { idle: 'Idle', working: 'Working', reading: 'Reading', waiting: 'Waiting', happy: 'Done', error: 'Error' },
  zh: { idle: '待机', working: '运行中', reading: '查阅中', waiting: '等待确认', happy: '已完成', error: '出错' },
};

export const POKE_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5 cheerful Maltese bounce
  golden: [72, 76, 79],  // C5-E5-G5 warm gentle Retriever triad
  whale: [64, 71, 78],   // E4-B4-F#5 crystalline deep-ocean Lydian chime
  rocky: [76, 83, 90],   // E5-B5-F#6 crystalline Eridian fifth+ninth
  joi: [81, 88, 95],     // A5-E6-B6 airy celesta shimmer
  tars: [69, 74, 81],    // A4-D5-A5 Interstellar quartal organ triad
};

export const TRICK_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81, 86],
  golden: [72, 76, 79, 84],
  whale: [64, 68, 71, 76, 83],
  rocky: [76, 83, 88, 95],
  joi: [81, 85, 88, 93, 95],
  tars: [69, 74, 76, 81],
};

export const DANCE_MOTIFS: Readonly<Record<BuiltinDesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81, 86, 81, 86],
  golden: [72, 76, 79, 84, 79, 84],
  whale: [64, 71, 76, 78, 83, 88],
  rocky: [76, 83, 90, 88, 95, 90],
  joi: [76, 81, 88, 92, 95, 100],
  tars: [69, 74, 79, 81, 86, 81],
};

const builtinAudioKey = (character: DesktopPetCharacter): BuiltinDesktopPetCharacter =>
  (isBuiltinDesktopPetCharacter(character) ? character : 'pup');

export function buildPetChimeNotes(
  character: DesktopPetCharacter,
  motif: PetChimeMotif,
  combo: boolean,
  volume: number,
): Array<[number, number, number, number]> {
  const ch = builtinAudioKey(character);
  const vel = Math.max(24, Math.min(76, Math.round(58 * volume)));
  if (motif === 'bump') {
    const chord = ch === 'rocky' ? [64, 71, 76, 83, 90] : [...TRICK_MOTIFS[ch]];
    return chord.map((midi, i) => [midi, Math.max(28, vel + 8 - i * 2), i < 3 ? 0 : (i - 2) * 34, 420]);
  }
  if (motif === 'scroll' || motif === 'chat') {
    const base = POKE_MOTIFS[ch][0] ?? 74;
    return [[base, Math.max(20, vel - 10), 0, 145], [base + (motif === 'chat' ? 4 : 7), Math.max(18, vel - 14), 45, 190]];
  }
  const seq = motif === 'dance' ? DANCE_MOTIFS[ch] : motif === 'trick' ? TRICK_MOTIFS[ch] : POKE_MOTIFS[ch];
  const stepMs = motif === 'dance' ? 92 : motif === 'trick' ? 62 : 52;
  const notes: Array<[number, number, number, number]> = seq.map((midi, i) => [
    midi, Math.max(20, vel - i * 3), i * stepMs, 260 + i * 32,
  ]);
  if (combo) notes.push([Math.min(104, (seq[0] ?? 74) + 12), Math.min(80, vel + 6), seq.length * stepMs + 10, 380]);
  return notes;
}

/** Strict audio gate for click chimes & Micro-Foley (honors mute, screen-mirroring, and Zen silence). */
export function canPlayPetAudio(cfg: OasisConfig, mirrored: boolean, respectZen = true): boolean {
  if (!cfg.desktopPet.clickSound || cfg.sensory.muted || cfg.sensory.volume <= 0) return false;
  if (cfg.sensory.autoMuteOnMirror && mirrored) return false;
  if (respectZen && cfg.scene === 'zen') return false;
  return true;
}

/**
 * Velocity-attenuated Micro-Foley signatures (40%+ quieter than typing piano).
 * Keeps gain in MIDI velocity (14..42) to avoid stomping NativePianoSampler's sticky outputVolume.
 */
export function buildPetFoleyNotes(
  character: DesktopPetCharacter,
  kind: PetFoleyKind,
  volume: number,
): Array<[number, number, number, number]> {
  const baseVel = Math.max(14, Math.min(40, Math.round(32 * Math.max(0.15, Math.min(1, volume)))));
  if (character === 'rocky') {
    const chord = kind === 'error' ? [62, 66, 69] : kind === 'bumpOffer' ? [64, 71, 76, 83] : [64, 71, 76];
    return chord.map((m, i) => [m, Math.max(14, baseVel - i * 3), i === 0 ? 0 : i * 28, 220]);
  }
  if (character === 'tars') {
    const pair = kind === 'error' ? [64, 62] : kind === 'waiting' ? [69, 76] : [69, 74, 81];
    return pair.map((m, i) => [m, Math.max(14, baseVel - i * 3), i * 36, 125]);
  }
  if (character === 'joi') {
    const pair = kind === 'error' ? [74, 72] : [76, 83];
    return pair.map((m, i) => [m, Math.max(14, baseVel - 4 - i * 2), i * 52, 230]);
  }
  if (character === 'whale') {
    const pair = kind === 'error' ? [64, 61] : [64, 71];
    return pair.map((m, i) => [m, Math.max(14, baseVel - 3 - i * 2), i * 44, 185]);
  }
  const root = character === 'golden' ? 72 : 74;
  const seq = kind === 'error' ? [root, root - 2] : kind === 'hydration' ? [root, root + 4, root + 7] : [root, root + 7];
  return seq.map((m, i) => [m, Math.max(14, baseVel - 2 - i * 2), i * 42, 165]);
}

export async function focusHostConversation(
  targetManager: TargetManager | null,
  hubActiveCascades: ReadonlyMap<string, string | null>,
  conversationId?: string,
  diagnostics?: DiagnosticsRing,
): Promise<boolean> {
  if (!targetManager) return false;
  const targetId = resolveHubTargetId(targetManager, undefined, conversationId, hubActiveCascades);
  if (!targetId) return false;
  const ok = await targetManager.bringToFront(targetId).catch(() => false);
  if (conversationId) {
    const safeCid = JSON.stringify(conversationId);
    const expr = `(() => { try { window.dispatchEvent(new CustomEvent('oasis:focus-conversation', { detail: { conversationId: ${safeCid} } })); return true; } catch { return false; } })()`;
    await targetManager.evaluateTarget(targetId, expr, { timeoutMs: 1500 }).catch(() => false);
  }
  if (!ok) diagnostics?.record('info', 'cdp', 'PET_FOCUS_HOST_NOOP', 'Antigravity host window could not be focused via CDP');
  return Boolean(ok);
}

export function resolveDesktopPetMood(mode: ProgressOrbMode | null | undefined, updatedAt?: number): DesktopPetMood {
  if ((mode === 'error' || mode === 'done') && typeof updatedAt === 'number' && Date.now() - updatedAt > TERMINAL_STALE_MS) {
    return 'idle';
  }
  if (mode === 'error') return 'error';
  if (mode === 'breathing') return 'waiting';
  if (mode === 'searching') return 'reading';
  if (mode === 'done') return 'happy';
  if (mode === 'connecting' || mode === 'solving' || mode === 'composing' || mode === 'working') return 'working';
  return 'idle';
}

export function resolveAccentHex(cfg: OasisConfig, host: HostAppearanceReport | null, isDark: boolean): string {
  if (cfg.theme.enabled) {
    return oklchToHex({
      l: isDark ? 0.72 : 0.52,
      c: Math.max(0.05, Math.min(0.28, cfg.theme.params.accentChroma)),
      h: cfg.theme.params.accentHue,
    });
  }
  const hostPrimary = host?.vars?.['--primary'] ?? host?.vars?.['--accent'];
  if (typeof hostPrimary === 'string' && HEX_COLOR_RE.test(hostPrimary.trim())) return hostPrimary.trim();
  return getPresetMeta(cfg.theme.preset).preview.primary;
}

export function pickLiveSession(sessions: readonly LiveSessionTrack[], aggregator?: TelemetryAggregator): LiveSessionTrack | null {
  if (!sessions.length) return null;
  const primary = sessions.filter((s) => !aggregator?.isSubagent(s.conversationId));
  const pool = primary.length ? primary : sessions;
  return pool.find((s) => isSessionActive(s.orbMode)) ?? pool[0] ?? null;
}

export function readRoundedMetrics(cfg: OasisConfig, session: LiveSessionTrack | null, aggregator?: TelemetryAggregator) {
  if (!cfg.telemetry.enabled || !aggregator) return { tps: null as number | null, ctxPct: null as number | null };
  const list = aggregator.toConversationMetricsList();
  const metric = (session ? list.find((m) => m.conversationId === session.conversationId) : null) ?? list[0];
  if (!metric) return { tps: null, ctxPct: null };
  const tps = Number.isFinite(metric.avgDecodeTps) && metric.avgDecodeTps > 0 ? Math.round(metric.avgDecodeTps) : null;
  const ctxPct = metric.context.totalTokens > 0 && Number.isFinite(metric.context.usagePct)
    ? Math.max(0, Math.min(100, Math.round(metric.context.usagePct)))
    : null;
  return { tps, ctxPct };
}

export function mapActionToBondKind(motif?: PetChimeMotif, zone?: PetClickZone): PetBondEventKind {
  if (motif === 'bump') return 'fistBump';
  if (motif === 'trick') return 'trick';
  if (motif === 'dance') return 'dance';
  if (motif === 'scroll') return 'scroll';
  return zone === 'head' ? 'headPat' : zone === 'belly' ? 'bellyTickle' : 'poke';
}

export function mapPlayEventToBondKind(kind: string): PetBondEventKind | null {
  const m: Record<string, PetBondEventKind> = {
    poke: 'poke', treat: 'treat', spin: 'spin', stroll: 'stroll', chase: 'chase', trick: 'trick', dance: 'dance', chat: 'poke',
  };
  return m[kind] ?? null;
}

export function parsePetConfigActionPatch(d: z.infer<typeof PetActionEventSchema>): Record<string, unknown> | null {
  if (d.action === 'setCharacter') { const r = DesktopPetCharacterSchema.safeParse(d.character ?? d.value); return r.success ? { character: r.data } : null; }
  if (d.action === 'setStyle') { const r = DesktopPetStyleSchema.safeParse(d.style ?? d.value); return r.success ? { style: r.data } : null; }
  if (d.action === 'setSize') { const r = DesktopPetSizeSchema.safeParse(d.size ?? d.value); return r.success ? { size: r.data } : null; }
  if (d.action === 'setAnchor') { const r = DesktopPetAnchorSchema.safeParse(d.anchor ?? d.value); return r.success && r.data !== 'custom' ? { anchor: r.data, x: null, y: null } : null; }
  if (d.action === 'setAlwaysOnTop') { const r = z.boolean().safeParse(d.alwaysOnTop ?? d.value); return r.success ? { alwaysOnTop: r.data } : null; }
  if (d.action === 'setShowSpeechBubble') { const r = z.boolean().safeParse(d.showSpeechBubble ?? d.value); return r.success ? { showSpeechBubble: r.data } : null; }
  if (d.action === 'setShowMarketTicker') { const r = z.boolean().safeParse(d.showMarketTicker ?? d.value); return r.success ? { showMarketTicker: r.data } : null; }
  if (d.action === 'setMarketPriceOnly') { const r = z.boolean().safeParse(d.marketPriceOnly ?? d.value); return r.success ? { marketPriceOnly: r.data } : null; }
  if (d.action === 'setAutonomousRoam') { const r = z.boolean().safeParse(d.autonomousRoam ?? d.value); return r.success ? { autonomousRoam: r.data } : null; }
  if (d.action === 'setSmartPresence') { const r = z.boolean().safeParse(d.smartPresence ?? d.value); return r.success ? { smartPresence: r.data } : null; }
  if (d.action === 'setTemperament') { const r = DesktopPetTemperamentSchema.safeParse(d.temperament ?? d.value); return r.success ? { temperament: r.data } : null; }
  if (d.action === 'moved') { const r = MovedCoordsSchema.safeParse({ x: d.x, y: d.y }); return r.success ? { anchor: 'custom', x: Math.round(r.data.x), y: Math.round(r.data.y) } : null; }
  if (d.action === 'hide') return { enabled: false };
  return null;
}

export function touchSet(set: Set<string>, val: string): void {
  set.delete(val); set.add(val);
  if (set.size > MAX_TRACKED_CONVS) { const k = set.values().next().value; if (k !== undefined) set.delete(k); }
}

export function touchMap<V>(map: Map<string, V>, key: string, val: V): void {
  map.delete(key); map.set(key, val);
  if (map.size > MAX_TRACKED_CONVS) { const k = map.keys().next().value; if (k !== undefined) map.delete(k); }
}

const SAT_PRIORITY: Record<DesktopPetSatellite['status'], number> = { error: 3, waiting: 2, running: 1 };

/** Builds up to 4 concurrent satellite status dots (other sessions, subagents & external workers), sorted error > waiting > running. */
export function buildPetSatellites(opts: {
  liveSessions: readonly LiveSessionTrack[];
  externalWorkers?: readonly ExternalWorkerLike[];
  primaryConversationId: string | null;
  isSubagent?: (conversationId: string) => boolean;
}): DesktopPetSatellite[] {
  const out: DesktopPetSatellite[] = [];
  for (const s of opts.liveSessions) {
    if (opts.primaryConversationId && s.conversationId === opts.primaryConversationId) continue;
    const mood = resolveDesktopPetMood(s.orbMode, s.updatedAt);
    const status: DesktopPetSatellite['status'] | null =
      mood === 'error' ? 'error' : mood === 'waiting' ? 'waiting' : (mood === 'working' || mood === 'reading') ? 'running' : null;
    if (!status) continue;
    const sub = Boolean(opts.isSubagent?.(s.conversationId));
    const rawLabel = (s.lastToolName?.trim() || s.conversationId.slice(0, 12)).slice(0, 24);
    out.push({ id: `s:${s.conversationId.slice(0, 32)}`, label: rawLabel, status, kind: sub ? 'subagent' : 'session', conversationId: s.conversationId });
  }
  for (const w of opts.externalWorkers ?? []) {
    const st = String(w.status ?? '').toLowerCase();
    const status: DesktopPetSatellite['status'] | null =
      st === 'error' || st === 'failed' ? 'error'
        : st === 'waiting' || st === 'blocked' || st === 'queued' ? 'waiting'
          : st === 'running' || st === 'active' || st === 'working' ? 'running' : null;
    if (!status) continue;
    const id = String(w.id ?? w.target ?? out.length).slice(0, 32);
    const label = String(w.target ?? w.id ?? 'Worker').slice(0, 24);
    out.push({ id: `w:${id}`, label, status, kind: 'worker', ...(w.ownerConversationId ? { conversationId: w.ownerConversationId } : {}) });
  }
  out.sort((a, b) => SAT_PRIORITY[b.status] - SAT_PRIORITY[a.status]);
  return out.slice(0, 4);
}

export function formatTopMarketDelta(items: readonly MarketQuote[] | undefined, locale: string): string | null {
  if (!items?.length) return null;
  const valid = items.filter((q) => typeof q.changePct === 'number' && Number.isFinite(q.changePct));
  if (!valid.length) return null;
  let top = valid[0]!;
  for (const q of valid) if (Math.abs(q.changePct!) > Math.abs(top.changePct!)) top = q;
  return `${marketDisplayLabel(top, locale).slice(0, 8)} ${formatMarketDeltaPct(top.changePct)}`.trim();
}
