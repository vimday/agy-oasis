import { z } from 'zod';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import {
  DesktopPetCharacterSchema, DesktopPetSizeSchema, type OasisConfig, type ProgressOrbMode,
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
  env?: NodeJS.ProcessEnv;
  onDiagnostics?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

export interface DesktopPetSync {
  sync: (reason?: DesktopPetSyncReason) => void;
  onHookEvent: (record: HookIngestEvent | null | undefined) => void;
  handleAction: (msg: Record<string, unknown>) => void;
  close: () => void;
}

const TELEMETRY_COALESCE_MS = 120;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const PetActionEventSchema = z.object({
  event: z.literal('pet.action'),
  action: z.enum(['setCharacter', 'setSize', 'setAlwaysOnTop', 'moved', 'hide', 'poke', 'focusHost']),
  character: DesktopPetCharacterSchema.optional(),
  size: DesktopPetSizeSchema.optional(),
  alwaysOnTop: z.boolean().optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
  value: z.unknown().optional(),
});

const MovedCoordsSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

const STATUS_LABELS: Record<'en' | 'zh', Record<DesktopPetMood, string>> = {
  en: { idle: 'Idle', working: 'Working', reading: 'Reading', waiting: 'Waiting', happy: 'Done', error: 'Error' },
  zh: { idle: '待机', working: '运行中', reading: '查阅中', waiting: '等待确认', happy: '已完成', error: '出错' },
};

export function resolveDesktopPetMood(mode: ProgressOrbMode | null | undefined): DesktopPetMood {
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

export function createDesktopPetSync(deps: DesktopPetSyncDeps): DesktopPetSync {
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSentKey: string | null = null;
  let lastMood: DesktopPetMood = 'idle';
  let lastToolName = '';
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
    const mood = resolveDesktopPetMood(activeSession?.orbMode);
    const toolName = activeSession?.lastToolName?.trim() ? activeSession.lastToolName.trim().slice(0, 48) : null;
    const { tps, ctxPct } = readRoundedMetrics(cfg, activeSession, deps.aggregator);
    return {
      visible: true,
      payload: {
        visible: true, mirrored, autoHideOnMirror: pet.autoHideOnMirror,
        character: pet.character, size: pet.size, alwaysOnTop: pet.alwaysOnTop,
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
    const { visible, payload } = buildPayload(overrideSession);
    const key = JSON.stringify(payload);
    if (key === lastSentKey) {
      if (!petEnabled) deps.audioBridge.setPetEnabled?.(false);
      return;
    }
    lastSentKey = key;
    void deps.audioBridge.sendPetUpdate(payload)
      .catch((err) => {
        if (lastSentKey === key && visible) lastSentKey = null;
        deps.onDiagnostics?.('warn', 'DESKTOP_PET_SYNC_ERROR', err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!petEnabled) deps.audioBridge.setPetEnabled?.(false);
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
      schedule(reason === 'telemetry' ? 'coalesced' : 'immediate');
    },

    onHookEvent(record): void {
      if (closed || !record) return;
      const { envelope, session } = record;
      schedule('immediate', session);
      const nextMood = resolveDesktopPetMood(session.orbMode);
      const prevMood = lastMood;
      lastMood = nextMood;

      const cfg = deps.settings.getConfig();
      const visible = cfg.desktopPet.enabled && !(cfg.desktopPet.autoHideOnMirror && deps.audioBridge.isScreenMirrored());
      if (envelope.hookEventName !== 'Stop') doneEmittedForConv.delete(session.conversationId);
      const sendEvent = (eventPayload: Record<string, unknown>): void => {
        if (visible && deps.audioBridge.isAvailable()) void deps.audioBridge.sendPetEvent(eventPayload).catch(() => {});
      };

      if (envelope.hookEventName === 'PreToolUse') {
        const tool = (envelope.toolCall?.name ?? envelope.toolName ?? session.lastToolName ?? '').trim();
        if (tool && tool !== lastToolName) {
          lastToolName = tool;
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
      const isDoneStop = envelope.hookEventName === 'Stop' && nextMood !== 'error' && nextMood !== 'waiting';
      if ((nextMood === 'happy' && prevMood !== 'happy') || (isDoneStop && !doneEmittedForConv.has(session.conversationId))) {
        doneEmittedForConv.add(session.conversationId);
        lastToolName = '';
        sendEvent({ kind: 'done', durationMs: 2500 });
      }
    },

    handleAction(msg): void {
      if (closed) return;
      const parsed = PetActionEventSchema.safeParse(msg);
      if (!parsed.success) return;
      const d = parsed.data;
      if (d.action === 'setCharacter') {
        const ch = DesktopPetCharacterSchema.safeParse(d.character ?? d.value);
        if (ch.success) deps.settings.updateConfig({ desktopPet: { character: ch.data } });
      } else if (d.action === 'setSize') {
        const sz = DesktopPetSizeSchema.safeParse(d.size ?? d.value);
        if (sz.success) deps.settings.updateConfig({ desktopPet: { size: sz.data } });
      } else if (d.action === 'setAlwaysOnTop') {
        const top = z.boolean().safeParse(d.alwaysOnTop ?? d.value);
        if (top.success) deps.settings.updateConfig({ desktopPet: { alwaysOnTop: top.data } });
      } else if (d.action === 'moved') {
        const coords = MovedCoordsSchema.safeParse({ x: d.x, y: d.y });
        if (coords.success) {
          deps.settings.updateConfig({ desktopPet: { anchor: 'custom', x: Math.round(coords.data.x), y: Math.round(coords.data.y) } });
        }
      } else if (d.action === 'hide') {
        deps.settings.updateConfig({ desktopPet: { enabled: false } });
      } else if (d.action === 'poke') {
        const cfg = deps.settings.getConfig();
        if (cfg.desktopPet.clickSound && !cfg.sensory.muted && cfg.sensory.nativeAudioBridge && cfg.sensory.volume > 0 && !deps.audioBridge.isScreenMirrored()) {
          const vel = Math.max(24, Math.min(72, Math.round(58 * cfg.sensory.volume)));
          deps.audioBridge.playNotes([[74, vel, 0, 260], [81, Math.max(20, vel - 8), 65, 340]], Math.min(0.45, cfg.sensory.volume));
        }
      }
    },

    close(): void {
      closed = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      lastSentKey = null;
      doneEmittedForConv.clear();
      deps.audioBridge.hidePet();
    },
  };
}
