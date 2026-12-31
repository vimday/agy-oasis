import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n';
import { z } from 'zod';
import type { TargetManager } from '@agy-oasis/host-bridge';
import {
  DesktopPetAnchorSchema, DesktopPetCharacterSchema, DesktopPetSizeSchema, DesktopPetStyleSchema, DesktopPetTemperamentSchema,
  formatMarketDeltaPct, marketDisplayLabel,
  type DesktopPetConfig, type MarketQuote, type OasisConfig, type OasisPaths, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { TelemetryAggregator } from '@agy-oasis/telemetry';
import { compileFromThemeConfig, getPresetMeta, oklchToHex } from '@agy-oasis/theme-engine';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { LiveSessionTrack } from './hook-receiver.js';
import { resolveHubTargetId } from './open-studio.js';
import { loadDesktopPetArtAsset } from './pet-assets.js';
import type { PetBondEventKind } from './pet-bond.js';
import {
  DANCE_MOTIFS, POKE_MOTIFS, TRICK_MOTIFS, buildPetChimeNotes, buildPetFoleyNotes, canPlayPetAudio,
  type PetChimeMotif, type PetClickZone, type PetFoleyKind,
} from './pet-chime-foley.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export {
  DANCE_MOTIFS, POKE_MOTIFS, TRICK_MOTIFS, buildPetChimeNotes, buildPetFoleyNotes, canPlayPetAudio,
  type PetChimeMotif, type PetClickZone, type PetFoleyKind,
};

export type DesktopPetMood = 'idle' | 'working' | 'reading' | 'waiting' | 'happy' | 'error';

// HTTP, CLI and the host bridge should never award bond points for a walk
// that has no matching artwork or would slide a front-facing portrait.
export function petWalkIssue(
  kind: string, id: OasisConfig['desktopPet']['character'], baseDir: string | undefined,
  paths: Pick<OasisPaths, 'oasisHome'>,
): string | undefined {
  if (kind !== 'stroll' && kind !== 'chase') return;
  if (baseDir && (id === 'pup' || id === 'golden' || id === 'joi' || id === 'rocky') && !loadDesktopPetArtAsset(id, baseDir, paths, 'walk')) {
    return `Add a walk.png or walk.webp sheet under pet-art/${id}/ to enable walking.`;
  }
  if (kind === 'chase' && id !== 'rocky' && !id.startsWith('custom:')) {
    return 'This companion faces forward. Use stroll to bring it closer.';
  }
}

export function resolvePetEventDispatch(opts: {
  kind: string; character: OasisConfig['desktopPet']['character']; finalQuip: string;
  baseDir?: string; paths: Pick<OasisPaths, 'oasisHome'>; locale: string; hostLang?: string | null;
}): { ok: true; dispatchKind: string; effectiveQuip: string; frontFacingChase: boolean; note?: string } | { ok: false; error: string } {
  const frontFacingChase = opts.kind === 'chase' && opts.character !== 'rocky' && !opts.character.startsWith('custom:');
  const dispatchKind = frontFacingChase ? 'stroll' : opts.kind;
  const issue = petWalkIssue(dispatchKind, opts.character, opts.baseDir, opts.paths);
  if (issue) return { ok: false, error: issue };
  if (!frontFacingChase) return { ok: true, dispatchKind, effectiveQuip: opts.finalQuip, frontFacingChase: false };
  const loc = resolveEffectiveLocale(opts.locale as Parameters<typeof resolveEffectiveLocale>[0], opts.hostLang ?? null);
  const zhLine = '正面伴侣不支持侧向追光标，已为你切换互动漫步！✦';
  const effectiveQuip = opts.finalQuip || (loc.startsWith('zh') ? (loc === 'zh-TW' ? toZhTw(zhLine) : zhLine)
    : 'Front-facing stride active — strolling with you instead of cursor chase! ✦');
  return {
    ok: true, dispatchKind, effectiveQuip, frontFacingChase: true,
    note: `Front-facing companion (${opts.character}) does not chase sideways; switched to interactive stroll.`,
  };
}

export const TERMINAL_STALE_MS = 15_000;
export const MAX_TRACKED_CONVS = 256;
export const CANCEL_STOP_RE = /cancel|abort|interrupt|stop/i;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function parseAnyCssHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (HEX_COLOR_RE.test(s)) return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
  const rgb = /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)/i.exec(s);
  if (rgb) {
    const ch = (v: string) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0');
    return `#${ch(rgb[1]!)}${ch(rgb[2]!)}${ch(rgb[3]!)}`;
  }
  const ok = /^oklch\(\s*([0-9.]+%?)\s+([0-9.]+%?)\s+([0-9.+-]+)/i.exec(s);
  if (ok) {
    const l = ok[1]!.endsWith('%') ? Number.parseFloat(ok[1]!) / 100 : Number.parseFloat(ok[1]!);
    const c = ok[2]!.endsWith('%') ? (Number.parseFloat(ok[2]!) / 100) * 0.4 : Number.parseFloat(ok[2]!);
    const h = Number.parseFloat(ok[3]!);
    if (Number.isFinite(l) && Number.isFinite(c) && Number.isFinite(h)) return oklchToHex({ l, c, h });
  }
  return null;
}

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
  zone: z.enum([
    'head', 'belly', 'body', 'noseBoop', 'earFlick', 'tailTug', 'ahoge',
    'plushSqueeze', 'clawTap', 'carapaceChime', 'oledTap', 'slabTap', 'hemSwish', 'squeeze',
  ]).optional(),
  motif: z.enum(['poke', 'trick', 'dance', 'bump', 'scroll', 'scrollUp', 'scrollDown', 'squeeze', 'recover', 'chat']).optional(),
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

export function resolvePetThemePalette(
  cfg: OasisConfig, host: HostAppearanceReport | null, isDark: boolean,
): { accentHex: string; surfaceHex: string; fgHex: string } {
  if (cfg.theme.applyToHost) {
    const t = compileFromThemeConfig(cfg.theme, { systemMode: isDark ? 'dark' : 'light' }).tokens;
    return { accentHex: t.accent.primary, surfaceHex: t.surfaces.s4, fgHex: t.inks.foreground };
  }
  const meta = getPresetMeta(cfg.theme.preset);
  const sw = isDark && meta.previewDark ? meta.previewDark : meta.preview;
  const accentHex = parseAnyCssHex(host?.vars?.['--primary'] ?? host?.vars?.['--accent']) ?? sw.primary;
  const surfaceHex = parseAnyCssHex(host?.vars?.['--popover'] ?? host?.vars?.['--card'] ?? host?.vars?.['--background']) ?? sw.s4;
  const fgHex = parseAnyCssHex(host?.vars?.['--popover-foreground'] ?? host?.vars?.['--foreground']) ?? sw.foreground;
  return { accentHex, surfaceHex, fgHex };
}

export function resolveAccentHex(cfg: OasisConfig, host: HostAppearanceReport | null, isDark: boolean): string {
  return resolvePetThemePalette(cfg, host, isDark).accentHex;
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
  if (motif === 'scroll' || motif === 'scrollUp' || motif === 'scrollDown') return 'scroll';
  if (motif === 'squeeze' || zone === 'squeeze') return 'rub';
  if (motif === 'recover') return 'poke';
  if (zone === 'head' || zone === 'noseBoop' || zone === 'earFlick' || zone === 'ahoge') return 'headPat';
  if (zone === 'belly' || zone === 'tailTug' || zone === 'plushSqueeze') return 'bellyTickle';
  return 'poke';
}

export function mapPlayEventToBondKind(kind: string): PetBondEventKind | null {
  const m: Record<string, PetBondEventKind> = {
    poke: 'poke', treat: 'treat', spin: 'spin', stroll: 'stroll', chase: 'chase', trick: 'trick', dance: 'dance', chat: 'poke',
  };
  return m[kind] ?? null;
}

export function formatPetMindExtra(ev: {
  passive?: boolean; urgent?: boolean; taskDurationSec?: number;
  cameo?: string; challenge?: string; hop?: boolean; cadence?: number;
} | null): Record<string, unknown> {
  if (!ev) return {};
  return {
    ...(ev.passive ? { passive: true } : {}), ...(ev.urgent ? { urgent: true } : {}),
    ...(typeof ev.taskDurationSec === 'number' ? { taskDurationSec: ev.taskDurationSec } : {}),
    ...(ev.cameo ? { cameo: ev.cameo } : {}), ...(ev.challenge ? { challenge: ev.challenge } : {}),
    ...(ev.hop ? { hop: true } : {}), ...(typeof ev.cadence === 'number' ? { cadence: ev.cadence } : {}),
  };
}

export function resolvePetLocaleAndVisibility<H extends { lang?: string } | null>(cfg: OasisConfig, mirrored: boolean, host: H) {
  const pet = cfg.desktopPet;
  const visible = pet.enabled && !(pet.autoHideOnMirror && mirrored);
  const locale = resolveEffectiveLocale(cfg.locale.locale, host?.lang || 'en');
  const isZh = locale === 'zh-CN' || locale === 'zh-TW';
  const localizeQuip = (s: string) => (locale === 'zh-TW' ? toZhTw(s) : s);
  return { pet, mirrored, visible, host, locale, isZh, localizeQuip };
}

export function isDoneStopEnvelope(
  envelope: { hookEventName?: string; continuationActive?: unknown; terminationReason?: unknown; reason?: unknown },
  prevMood: DesktopPetMood,
  nextMood: DesktopPetMood,
  alreadyEmitted: boolean,
): boolean {
  if (envelope.hookEventName !== 'Stop' || alreadyEmitted) return false;
  const termReason = String(envelope.terminationReason ?? envelope.reason ?? '');
  if (termReason && CANCEL_STOP_RE.test(termReason)) return false;
  if (Boolean(envelope.continuationActive)) return false;
  return prevMood !== 'idle' && nextMood !== 'error' && nextMood !== 'waiting';
}

export function parsePetConfigActionPatch(d: z.infer<typeof PetActionEventSchema>): Partial<DesktopPetConfig> | null {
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
