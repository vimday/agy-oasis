import { z } from 'zod';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import {
  DesktopPetAnchorSchema, DesktopPetCharacterSchema, DesktopPetSizeSchema, DesktopPetStyleSchema,
  type DesktopPetCharacter, type OasisConfig, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import type { TelemetryAggregator } from '@agy-oasis/telemetry';
import { getPresetMeta, oklchToHex } from '@agy-oasis/theme-engine';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { HookIngestEvent, HookReceiver, LiveSessionTrack } from './hook-receiver.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export type DesktopPetMood = 'idle' | 'working' | 'reading' | 'waiting' | 'happy' | 'error';
export type DesktopPetSyncReason = 'settings' | 'appearance' | 'mirror' | 'telemetry' | 'hook';

export interface DesktopPetSyncDeps {
  settings: SettingsStore;
  audioBridge: NativeAudioCompanionBridge;
  hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator;
  getHostAppearance?: () => HostAppearanceReport | null;
  onFocusHost?: () => void;
  env?: NodeJS.ProcessEnv;
  onDiagnostics?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

export interface DesktopPetSync {
  sync: (reason?: DesktopPetSyncReason) => void;
  resetAndResync: () => void;
  onHookEvent: (record: HookIngestEvent | null | undefined) => void;
  handleAction: (msg: Record<string, unknown>) => void;
  close: () => void;
}

const TELEMETRY_COALESCE_MS = 120;
const TERMINAL_STALE_MS = 15_000;
const MAX_TRACKED_CONVS = 256;
const MAX_RESPAWN_RETRIES = 3;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const CANCEL_STOP_RE = /cancel|abort|interrupt|stop/i;

const PetActionEventSchema = z.object({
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
  x: z.number().finite().min(-32768).max(32768).optional(),
  y: z.number().finite().min(-32768).max(32768).optional(),
  value: z.unknown().optional(),
});

const MovedCoordsSchema = z.object({
  x: z.number().finite().min(-32768).max(32768),
  y: z.number().finite().min(-32768).max(32768),
});

const STATUS_LABELS: Record<'en' | 'zh', Record<DesktopPetMood, string>> = {
  en: { idle: 'Idle', working: 'Working', reading: 'Reading', waiting: 'Waiting', happy: 'Done', error: 'Error' },
  zh: { idle: '待机', working: '运行中', reading: '查阅中', waiting: '等待确认', happy: '已完成', error: '出错' },
};

const POKE_MOTIFS: Readonly<Record<DesktopPetCharacter, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5 cheerful Maltese bounce
  golden: [72, 76, 79],  // C5-E5-G5 warm gentle Retriever triad
  rocky: [76, 83, 90],   // E5-B5-F#6 crystalline Eridian fifth+ninth
  joi: [81, 88, 95],     // A5-E6-B6 airy celesta shimmer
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

function resolveAccentHex(cfg: OasisConfig, host: HostAppearanceReport | null, isDark: boolean): string {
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

function pickLiveSession(sessions: readonly LiveSessionTrack[], aggregator?: TelemetryAggregator): LiveSessionTrack | null {
  if (!sessions.length) return null;
  const primary = sessions.filter((s) => !aggregator?.isSubagent(s.conversationId));
  const pool = primary.length ? primary : sessions;
  return pool.find((s) => isSessionActive(s.orbMode)) ?? pool[0] ?? null;
}

function readRoundedMetrics(cfg: OasisConfig, session: LiveSessionTrack | null, aggregator?: TelemetryAggregator) {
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

function touchSet(set: Set<string>, val: string): void {
  set.delete(val); set.add(val);
  if (set.size > MAX_TRACKED_CONVS) { const k = set.values().next().value; if (k !== undefined) set.delete(k); }
}
function touchMap<V>(map: Map<string, V>, key: string, val: V): void {
  map.delete(key); map.set(key, val);
  if (map.size > MAX_TRACKED_CONVS) { const k = map.keys().next().value; if (k !== undefined) map.delete(k); }
}

export function createDesktopPetSync(deps: DesktopPetSyncDeps): DesktopPetSync {
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let resyncTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSentKey: string | null = null;
  let flushInFlight = false;
  let flushDirty = false;
  let pendingOverride: LiveSessionTrack | null | undefined;
  let flushSeq = 0;
  let respawnRetries = 0;
  const lastMoodByConv = new Map<string, DesktopPetMood>();
  const lastToolByConv = new Map<string, string>();
  const doneEmittedForConv = new Set<string>();

  const buildPayload = (overrideSession?: LiveSessionTrack | null) => {
    const cfg = deps.settings.getConfig();
    const pet = cfg.desktopPet;
    const mirrored = deps.audioBridge.isScreenMirrored();
    const visible = pet.enabled && !(pet.autoHideOnMirror && mirrored);
    if (!visible) {
      return { visible: false, payload: { visible: false, mirrored, autoHideOnMirror: pet.autoHideOnMirror } as Record<string, unknown> };
    }
    const host = deps.getHostAppearance?.() ?? null;
    const locale = resolveEffectiveLocale(cfg.locale.locale, host?.lang || deps.env?.LC_ALL || deps.env?.LANG || 'en');
    const isDark = cfg.theme.enabled && cfg.theme.params.mode !== 'auto'
      ? cfg.theme.params.mode === 'dark'
      : host ? host.isDark : cfg.theme.params.baseL < 0.5;
    const liveSessions = cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
    const activeSession = overrideSession ?? pickLiveSession(liveSessions, deps.aggregator);
    const mood = resolveDesktopPetMood(activeSession?.orbMode, activeSession?.updatedAt);
    const toolName = activeSession?.lastToolName?.trim() ? activeSession.lastToolName.trim().slice(0, 48) : null;
    const { tps, ctxPct } = readRoundedMetrics(cfg, activeSession, deps.aggregator);
    return {
      visible: true,
      payload: {
        visible: true, mirrored, autoHideOnMirror: pet.autoHideOnMirror,
        character: pet.character, style: pet.style, size: pet.size, alwaysOnTop: pet.alwaysOnTop,
        showSpeechBubble: pet.showSpeechBubble, anchor: pet.anchor,
        x: pet.x !== null && Number.isFinite(pet.x) ? Math.round(pet.x) : null,
        y: pet.y !== null && Number.isFinite(pet.y) ? Math.round(pet.y) : null,
        mood, statusLabel: STATUS_LABELS[locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'][mood],
        toolName, tps, ctxPct, locale, isDark, accentHex: resolveAccentHex(cfg, host, isDark),
      } as Record<string, unknown>,
    };
  };

  const flush = (overrideSession?: LiveSessionTrack | null): void => {
    if (closed || !deps.audioBridge.isAvailable()) return;
    const petEnabled = deps.settings.getConfig().desktopPet.enabled;
    if (petEnabled) deps.audioBridge.setPetEnabled?.(true);
    if (flushInFlight) {
      flushDirty = true;
      if (overrideSession !== undefined) pendingOverride = overrideSession;
      return;
    }
    const seq = ++flushSeq;
    const { payload } = buildPayload(overrideSession);
    const key = JSON.stringify(payload);
    if (key === lastSentKey) {
      if (!petEnabled && !deps.settings.getConfig().desktopPet.enabled) deps.audioBridge.setPetEnabled?.(false);
      return;
    }
    lastSentKey = key;
    flushInFlight = true;
    void deps.audioBridge.sendPetUpdate(payload)
      .then((ok) => {
        if (ok) { respawnRetries = 0; return; }
        if (lastSentKey === key) lastSentKey = null;
      })
      .catch((err) => {
        if (lastSentKey === key) lastSentKey = null;
        deps.onDiagnostics?.('warn', 'DESKTOP_PET_SYNC_ERROR', err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        flushInFlight = false;
        if (flushDirty && !closed) {
          const nextOverride = pendingOverride;
          flushDirty = false; pendingOverride = undefined;
          flush(nextOverride);
          return;
        }
        if (seq === flushSeq && !deps.settings.getConfig().desktopPet.enabled) {
          deps.audioBridge.setPetEnabled?.(false);
        }
      });
  };

  const schedule = (mode: 'immediate' | 'coalesced', overrideSession?: LiveSessionTrack | null): void => {
    if (closed || !deps.audioBridge.isAvailable()) return;
    if (mode === 'immediate') {
      if (timer !== null) { clearTimeout(timer); timer = null; }
      flush(overrideSession);
      return;
    }
    if (timer !== null) return;
    timer = setTimeout(() => { timer = null; flush(); }, TELEMETRY_COALESCE_MS);
    timer.unref?.();
  };

  return {
    sync(reason = 'telemetry'): void {
      if (reason === 'settings') respawnRetries = 0;
      schedule(reason === 'telemetry' ? 'coalesced' : 'immediate');
    },

    resetAndResync(): void {
      if (closed) return;
      lastSentKey = null;
      if (!deps.settings.getConfig().desktopPet.enabled || !deps.audioBridge.isAvailable()) return;
      if (respawnRetries >= MAX_RESPAWN_RETRIES) return;
      const delayMs = 500 * (2 ** respawnRetries);
      respawnRetries += 1;
      if (resyncTimer !== null) clearTimeout(resyncTimer);
      resyncTimer = setTimeout(() => {
        resyncTimer = null;
        if (!closed && deps.settings.getConfig().desktopPet.enabled) flush();
      }, delayMs);
      resyncTimer.unref?.();
    },

    onHookEvent(record): void {
      if (closed || !record) return;
      const { envelope, session } = record;
      const cfg = deps.settings.getConfig();
      const isSub = Boolean(deps.aggregator?.isSubagent(session.conversationId));
      if (isSub) {
        const live = cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
        const hasActivePrimary = live.some((s) => !deps.aggregator?.isSubagent(s.conversationId) && isSessionActive(s.orbMode));
        if (hasActivePrimary) return;
      }

      schedule('immediate', isSub ? undefined : session);
      const convId = session.conversationId;
      const nextMood = resolveDesktopPetMood(session.orbMode, session.updatedAt);
      const prevMood = lastMoodByConv.get(convId) ?? 'idle';
      touchMap(lastMoodByConv, convId, nextMood);

      const visible = cfg.desktopPet.enabled && !(cfg.desktopPet.autoHideOnMirror && deps.audioBridge.isScreenMirrored());
      if (envelope.hookEventName !== 'Stop') doneEmittedForConv.delete(convId);
      const sendEvent = (eventPayload: Record<string, unknown>): void => {
        if (visible && deps.audioBridge.isAvailable()) void deps.audioBridge.sendPetEvent(eventPayload).catch(() => {});
      };

      if (envelope.hookEventName === 'PreToolUse') {
        const tool = (envelope.toolCall?.name ?? envelope.toolName ?? session.lastToolName ?? '').trim();
        if (tool && tool !== (lastToolByConv.get(convId) ?? '')) {
          touchMap(lastToolByConv, convId, tool);
          sendEvent({ kind: 'tool', label: tool.slice(0, 48), durationMs: 2200 });
        }
        return;
      }
      if (nextMood === 'error' && prevMood !== 'error') {
        sendEvent({ kind: 'error', label: (session.lastError || 'Error').slice(0, 64), durationMs: 2500 });
        return;
      }
      if (nextMood === 'waiting' && prevMood !== 'waiting') {
        sendEvent({ kind: 'waiting', durationMs: 2500 });
        return;
      }
      const termReason = String((envelope as { terminationReason?: unknown; reason?: unknown }).terminationReason ?? (envelope as { reason?: unknown }).reason ?? '');
      const canceledStop = Boolean(termReason && CANCEL_STOP_RE.test(termReason));
      const isDoneStop = envelope.hookEventName === 'Stop' && !canceledStop && nextMood !== 'error' && nextMood !== 'waiting' && nextMood !== 'idle';
      if ((nextMood === 'happy' && prevMood !== 'happy') || (isDoneStop && !doneEmittedForConv.has(convId))) {
        touchSet(doneEmittedForConv, convId);
        lastToolByConv.delete(convId);
        sendEvent({ kind: 'done', durationMs: 2500 });
      }
    },

    handleAction(msg): void {
      if (closed) return;
      const parsed = PetActionEventSchema.safeParse(msg);
      if (!parsed.success) return;
      const d = parsed.data;
      if (d.action === 'setCharacter') {
        const r = DesktopPetCharacterSchema.safeParse(d.character ?? d.value);
        if (r.success) deps.settings.updateConfig({ desktopPet: { character: r.data } });
      } else if (d.action === 'setStyle') {
        const r = DesktopPetStyleSchema.safeParse(d.style ?? d.value);
        if (r.success) deps.settings.updateConfig({ desktopPet: { style: r.data } });
      } else if (d.action === 'setSize') {
        const r = DesktopPetSizeSchema.safeParse(d.size ?? d.value);
        if (r.success) deps.settings.updateConfig({ desktopPet: { size: r.data } });
      } else if (d.action === 'setAnchor') {
        const r = DesktopPetAnchorSchema.safeParse(d.anchor ?? d.value);
        if (r.success && r.data !== 'custom') deps.settings.updateConfig({ desktopPet: { anchor: r.data, x: null, y: null } });
      } else if (d.action === 'setAlwaysOnTop' || d.action === 'setShowSpeechBubble') {
        const r = z.boolean().safeParse(d.action === 'setAlwaysOnTop' ? (d.alwaysOnTop ?? d.value) : (d.showSpeechBubble ?? d.value));
        if (r.success) deps.settings.updateConfig({ desktopPet: d.action === 'setAlwaysOnTop' ? { alwaysOnTop: r.data } : { showSpeechBubble: r.data } });
      } else if (d.action === 'moved') {
        const r = MovedCoordsSchema.safeParse({ x: d.x, y: d.y });
        if (r.success) deps.settings.updateConfig({ desktopPet: { anchor: 'custom', x: Math.round(r.data.x), y: Math.round(r.data.y) } });
      } else if (d.action === 'hide') {
        deps.settings.updateConfig({ desktopPet: { enabled: false } });
      } else if (d.action === 'focusHost') {
        deps.onFocusHost?.();
      } else if (d.action === 'poke') {
        const cfg = deps.settings.getConfig();
        const mirrorBlocked = cfg.sensory.autoMuteOnMirror && deps.audioBridge.isScreenMirrored();
        if (cfg.desktopPet.clickSound && !cfg.sensory.muted && cfg.sensory.volume > 0 && !mirrorBlocked) {
          const vel = Math.max(24, Math.min(72, Math.round(58 * cfg.sensory.volume)));
          const motif = POKE_MOTIFS[cfg.desktopPet.character] ?? POKE_MOTIFS.pup;
          const notes: Array<[number, number, number, number]> = motif.map((midi, i) => [midi, Math.max(20, vel - i * 4), i * 52, 260 + i * 35]);
          if (d.combo) notes.push([motif[0]! + 12, Math.min(78, vel + 6), 165, 380]);
          deps.audioBridge.playNotes(notes, Math.min(0.45, cfg.sensory.volume), { allowWhenAudioDisabled: true });
        }
      }
    },

    close(): void {
      closed = true; flushDirty = false; pendingOverride = undefined;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (resyncTimer !== null) { clearTimeout(resyncTimer); resyncTimer = null; }
      lastSentKey = null; lastMoodByConv.clear(); lastToolByConv.clear(); doneEmittedForConv.clear();
      deps.audioBridge.hidePet();
    },
  };
}
