import { z } from 'zod';
import {
  DesktopPetAnchorSchema, DesktopPetCharacterSchema, DesktopPetSizeSchema, DesktopPetStyleSchema,
  type DesktopPetCharacter, type OasisConfig, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { TelemetryAggregator } from '@agy-oasis/telemetry';
import { getPresetMeta, oklchToHex } from '@agy-oasis/theme-engine';
import type { LiveSessionTrack } from './hook-receiver.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export type DesktopPetMood = 'idle' | 'working' | 'reading' | 'waiting' | 'happy' | 'error';

export const TERMINAL_STALE_MS = 15_000;
export const MAX_TRACKED_CONVS = 256;
export const CANCEL_STOP_RE = /cancel|abort|interrupt|stop/i;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const PetActionEventSchema = z.object({
  event: z.literal('pet.action'),
  action: z.enum([
    'setCharacter', 'setStyle', 'setSize', 'setAnchor', 'setAlwaysOnTop',
    'setShowSpeechBubble', 'moved', 'hide', 'poke', 'focusHost',
  ]),
  character: DesktopPetCharacterSchema.optional(),
  style: DesktopPetStyleSchema.optional(),
  size: DesktopPetSizeSchema.optional(),
  anchor: DesktopPetAnchorSchema.optional(),
  alwaysOnTop: z.boolean().optional(),
  showSpeechBubble: z.boolean().optional(),
  combo: z.boolean().optional(),
  streak: z.number().int().min(1).max(999).optional(),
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

export const POKE_MOTIFS: Readonly<Record<DesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5 cheerful Maltese bounce
  golden: [72, 76, 79],  // C5-E5-G5 warm gentle Retriever triad
  whale: [64, 71, 78],   // E4-B4-F#5 crystalline deep-ocean Lydian chime
  rocky: [76, 83, 90],   // E5-B5-F#6 crystalline Eridian fifth+ninth
  joi: [81, 88, 95],     // A5-E6-B6 airy celesta shimmer
  tars: [69, 74, 81],    // A4-D5-A5 Interstellar quartal organ triad
};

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

export function touchSet(set: Set<string>, val: string): void {
  set.delete(val); set.add(val);
  if (set.size > MAX_TRACKED_CONVS) { const k = set.values().next().value; if (k !== undefined) set.delete(k); }
}

export function touchMap<V>(map: Map<string, V>, key: string, val: V): void {
  map.delete(key); map.set(key, val);
  if (map.size > MAX_TRACKED_CONVS) { const k = map.keys().next().value; if (k !== undefined) map.delete(k); }
}
