import { z } from 'zod';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import {
  DesktopPetAnchorSchema, DesktopPetCharacterSchema, DesktopPetSizeSchema, DesktopPetStyleSchema,
  type DesktopPetCharacter, type OasisConfig,
} from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import type { FocusChronometer, TelemetryAggregator } from '@agy-oasis/telemetry';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import {
  CANCEL_STOP_RE, MovedCoordsSchema, POKE_MOTIFS, PetActionEventSchema, STATUS_LABELS,
  pickLiveSession, readRoundedMetrics, resolveAccentHex, resolveDesktopPetMood, touchMap, touchSet,
  type DesktopPetMood,
} from './desktop-pet-helpers.js';
import type { HookIngestEvent, HookReceiver, LiveSessionTrack } from './hook-receiver.js';
import { PetMind, type PetMindEventOut } from './pet-mind.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export type { DesktopPetMood };
export { resolveDesktopPetMood };
export type DesktopPetSyncReason = 'settings' | 'appearance' | 'mirror' | 'telemetry' | 'hook';

export interface DesktopPetSyncDeps {
  settings: SettingsStore;
  audioBridge: NativeAudioCompanionBridge;
  hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator;
  focusChronometer?: FocusChronometer;
  getQuotaRemaining5h?: () => number | null;
  getHostAppearance?: () => HostAppearanceReport | null;
  onFocusHost?: () => void;
  env?: NodeJS.ProcessEnv;
  onDiagnostics?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

export interface DesktopPetSync {
  sync: (reason?: DesktopPetSyncReason) => void;
  tickAmbient: () => void;
  resetAndResync: () => void;
  onHookEvent: (record: HookIngestEvent | null | undefined) => void;
  handleAction: (msg: Record<string, unknown>) => void;
  close: () => void;
}

const TELEMETRY_COALESCE_MS = 120;
const MAX_RESPAWN_RETRIES = 3;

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
  const mind = new PetMind();

  const resolveLocaleAndVisible = (cfg: OasisConfig) => {
    const pet = cfg.desktopPet;
    const mirrored = deps.audioBridge.isScreenMirrored();
    const visible = pet.enabled && !(pet.autoHideOnMirror && mirrored);
    const host = deps.getHostAppearance?.() ?? null;
    const locale = resolveEffectiveLocale(cfg.locale.locale, host?.lang || deps.env?.LC_ALL || deps.env?.LANG || 'en');
    return { pet, mirrored, visible, host, locale, isZh: locale.toLowerCase().startsWith('zh') };
  };

  const sendMindEvent = (visible: boolean, ev: PetMindEventOut | null, extra?: Record<string, unknown>): void => {
    if (!ev || !visible || !deps.audioBridge.isAvailable()) return;
    void deps.audioBridge.sendPetEvent({ kind: ev.kind, quip: ev.quip, durationMs: ev.durationMs, ...extra }).catch(() => {});
  };

  const buildPayload = (overrideSession?: LiveSessionTrack | null) => {
    const cfg = deps.settings.getConfig();
    const { pet, mirrored, visible, host, locale, isZh } = resolveLocaleAndVisible(cfg);
    if (!visible) {
      return { visible: false, payload: { visible: false, mirrored, autoHideOnMirror: pet.autoHideOnMirror } as Record<string, unknown> };
    }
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
        mood, statusLabel: STATUS_LABELS[isZh ? 'zh' : 'en'][mood],
        toolName, tps, ctxPct, locale, isDark, accentHex: resolveAccentHex(cfg, host, isDark),
      } as Record<string, unknown>,
    };
  };

  const isChildRunning = (): boolean => deps.audioBridge.getState ? deps.audioBridge.getState().running : true;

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
    const { visible, payload } = buildPayload(overrideSession);
    if (visible && !isChildRunning()) lastSentKey = null;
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

  let lastRespawnResetAt = 0;

  return {
    sync(reason = 'telemetry'): void {
      if (reason === 'settings' || reason === 'mirror') {
        respawnRetries = 0;
        lastSentKey = null;
      } else if (reason === 'telemetry' && respawnRetries >= MAX_RESPAWN_RETRIES && !isChildRunning()) {
        // Periodic 15s daemon heartbeat self-heals after transient sleep/wake without hot-looping on crashes
        const now = Date.now();
        if (now - lastRespawnResetAt >= 15_000) {
          lastRespawnResetAt = now;
          respawnRetries = 0;
          lastSentKey = null;
        }
      }
      schedule(reason === 'telemetry' ? 'coalesced' : 'immediate');
    },

    tickAmbient(): void {
      if (closed || !deps.audioBridge.isAvailable()) return;
      const cfg = deps.settings.getConfig();
      const { pet, visible, isZh } = resolveLocaleAndVisible(cfg);
      if (!visible) return;
      const liveSessions = cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
      const activeSession = pickLiveSession(liveSessions, deps.aggregator);
      const mood = resolveDesktopPetMood(activeSession?.orbMode, activeSession?.updatedAt);
      const { tps, ctxPct } = readRoundedMetrics(cfg, activeSession, deps.aggregator);
      const activeSubagents = liveSessions.filter((s) => Boolean(deps.aggregator?.isSubagent(s.conversationId)) && isSessionActive(s.orbMode)).length;
      const todayFocusMinutes = cfg.telemetry.enabled && cfg.telemetry.focusChronometer
        ? Math.round(deps.focusChronometer?.getJournalStats()?.activeMinutes ?? 0) : 0;
      const ev = mind.onTelemetryTick({
        character: pet.character, isZh, scene: cfg.scene, visible,
        conversationId: activeSession?.conversationId ?? null,
        mood, tps, ctxPct,
        quota5hRemaining: deps.getQuotaRemaining5h?.() ?? null,
        activeSubagents, todayFocusMinutes, dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
      });
      sendMindEvent(visible, ev);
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

      const { pet, visible, isZh } = resolveLocaleAndVisible(cfg);
      if (envelope.hookEventName !== 'Stop') doneEmittedForConv.delete(convId);
      const rawTool = (envelope.toolCall?.name ?? envelope.toolName ?? session.lastToolName ?? '').trim();
      const termReason = String((envelope as { terminationReason?: unknown; reason?: unknown }).terminationReason ?? (envelope as { reason?: unknown }).reason ?? '');
      const canceledStop = Boolean(termReason && CANCEL_STOP_RE.test(termReason));
      const isDoneStop = envelope.hookEventName === 'Stop' && !canceledStop && nextMood !== 'error' && nextMood !== 'waiting' && nextMood !== 'idle' && !doneEmittedForConv.has(convId);
      const { tps } = readRoundedMetrics(cfg, session, deps.aggregator);

      const mindEv = mind.onHook({
        character: pet.character, isZh, scene: cfg.scene, conversationId: convId,
        hookEventName: envelope.hookEventName, prevMood, nextMood, toolName: rawTool, isDoneStop, tps,
      });

      const sendEvent = (eventPayload: Record<string, unknown>): void => {
        if (visible && deps.audioBridge.isAvailable()) void deps.audioBridge.sendPetEvent(eventPayload).catch(() => {});
      };

      if (envelope.hookEventName === 'PreToolUse') {
        if (rawTool && rawTool !== (lastToolByConv.get(convId) ?? '')) {
          touchMap(lastToolByConv, convId, rawTool);
          sendEvent({
            kind: 'tool', label: rawTool.slice(0, 48), durationMs: mindEv?.durationMs ?? 2200,
            ...(mindEv?.quip ? { quip: mindEv.quip } : {}),
          });
        } else if (mindEv) {
          sendMindEvent(visible, mindEv);
        }
        return;
      }
      if (nextMood === 'error' && prevMood !== 'error') {
        sendEvent({
          kind: 'error', label: (session.lastError || 'Error').slice(0, 64), durationMs: mindEv?.durationMs ?? 2800,
          ...(mindEv?.quip ? { quip: mindEv.quip } : {}),
        });
        return;
      }
      if (nextMood === 'waiting' && prevMood !== 'waiting') {
        sendEvent({ kind: 'waiting', durationMs: mindEv?.durationMs ?? 2800, ...(mindEv?.quip ? { quip: mindEv.quip } : {}) });
        return;
      }
      if ((nextMood === 'happy' && prevMood !== 'happy') || isDoneStop) {
        touchSet(doneEmittedForConv, convId);
        lastToolByConv.delete(convId);
        sendEvent({ kind: 'done', durationMs: mindEv?.durationMs ?? 2600, ...(mindEv?.quip ? { quip: mindEv.quip } : {}) });
        return;
      }
      if (mindEv) sendMindEvent(visible, mindEv);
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
        const { pet, visible, isZh } = resolveLocaleAndVisible(cfg);
        const mirrorBlocked = cfg.sensory.autoMuteOnMirror && deps.audioBridge.isScreenMirrored();
        if (pet.clickSound && !cfg.sensory.muted && cfg.sensory.volume > 0 && !mirrorBlocked) {
          const vel = Math.max(24, Math.min(72, Math.round(58 * cfg.sensory.volume)));
          const motif = POKE_MOTIFS[pet.character] ?? POKE_MOTIFS.pup;
          const notes: Array<[number, number, number, number]> = motif.map((midi, i) => [midi, Math.max(20, vel - i * 4), i * 52, 260 + i * 35]);
          if (d.combo) notes.push([motif[0]! + 12, Math.min(78, vel + 6), 165, 380]);
          deps.audioBridge.playNotes(notes, Math.min(0.45, cfg.sensory.volume), { allowWhenAudioDisabled: true });
        }
        sendMindEvent(visible, mind.onPoke(pet.character, isZh, d.streak));
      }
    },

    close(): void {
      closed = true; flushDirty = false; pendingOverride = undefined;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (resyncTimer !== null) { clearTimeout(resyncTimer); resyncTimer = null; }
      lastSentKey = null; lastMoodByConv.clear(); lastToolByConv.clear(); doneEmittedForConv.clear(); mind.reset();
      deps.audioBridge.hidePet();
    },
  };
}
