import { isDesktopPetStyleValidForCharacter, parseCustomPetSlug, type DesktopPetCharacter, type MarketSnapshot, type OasisConfig, type OasisPaths, type OasisPetQuips } from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import type { FocusChronometer, TelemetryAggregator } from '@agy-oasis/telemetry';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import {
  PetActionEventSchema, STATUS_LABELS, buildPetChimeNotes, buildPetFoleyNotes, buildPetSatellites,
  canPlayPetAudio, formatPetMindExtra, formatTopMarketDelta, isDoneStopEnvelope, mapActionToBondKind, mapPlayEventToBondKind,
  parsePetConfigActionPatch, pickLiveSession, readRoundedMetrics, resolveDesktopPetMood,
  resolvePetLocaleAndVisibility, resolvePetThemePalette, touchMap, touchSet, type DesktopPetMood, type ExternalWorkerLike, type PetFoleyKind,
} from './desktop-pet-helpers.js';
import type { HookIngestEvent, HookReceiver, LiveSessionTrack } from './hook-receiver.js';
import { loadCustomPetQuips } from './pet-assets.js';
import { loadBundledCompanionQuips } from './pet-catalog.js';
import { formatPetActionSummary } from './pet-action-summary.js';
import { PetBondLedger, type PetBondEventKind, type PetBondStorage, type PetBondSummary } from './pet-bond.js';
import { GitBranchCache, PetMind, type PetMindEventOut, type PetQuipContext } from './pet-mind.js';
import { classifyPetMarketRegime, formatPetMarketItems } from './pet-quip-spontaneous.js';
import type { HostAppearanceReport } from './rpc/types.js';
import { isSessionActive } from './session-state.js';

export type { DesktopPetMood };
export { resolveDesktopPetMood };
export type DesktopPetSyncReason = 'settings' | 'appearance' | 'mirror' | 'telemetry' | 'hook';

export interface DesktopPetSyncDeps {
  settings: SettingsStore;
  db?: PetBondStorage;
  paths?: Pick<OasisPaths, 'oasisHome'>;
  audioBridge: NativeAudioCompanionBridge;
  hookReceiver: HookReceiver;
  aggregator?: TelemetryAggregator;
  focusChronometer?: FocusChronometer;
  getQuotaRemaining5h?: () => number | null;
  getMarketSnapshot?: () => MarketSnapshot | null;
  getHostAppearance?: () => HostAppearanceReport | null;
  getWorkspaceRoots?: () => string[];
  getExternalWorkers?: () => readonly ExternalWorkerLike[];
  onFocusHost?: (conversationId?: string) => void;
  onBondChanged?: () => void;
  env?: NodeJS.ProcessEnv;
  onDiagnostics?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
}

export interface DesktopPetSync {
  sync: (reason?: DesktopPetSyncReason) => void;
  tickAmbient: () => void;
  resetAndResync: () => void;
  onHookEvent: (record: HookIngestEvent | null | undefined) => void;
  recordTypingCadence: (keystrokes: number) => void;
  pruneBondCharacter: (character: string) => void;
  handleAction: (msg: Record<string, unknown>) => void;
  recordPlayEvent: (kind: string, humorPct?: number) => PetBondSummary;
  pickChatQuip: () => string;
  getBondSummary: (character?: DesktopPetCharacter) => PetBondSummary;
  close: () => void;
}

const TELEMETRY_COALESCE_MS = 120;
const MAX_RESPAWN_RETRIES = 3;

export function createDesktopPetSync(deps: DesktopPetSyncDeps): DesktopPetSync {
  let closed = false, flushInFlight = false, flushDirty = false, flushSeq = 0, respawnRetries = 0;
  let timer: ReturnType<typeof setTimeout> | null = null, resyncTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSentKey: string | null = null, pendingOverride: LiveSessionTrack | null | undefined, lastFoleyAt = 0;
  let suppressDanceActionUntil = 0, lastTypingCadenceAt = 0, lastToolBurstAt = 0;
  const lastMoodByConv = new Map<string, DesktopPetMood>(), lastToolByConv = new Map<string, string>();
  const doneEmittedForConv = new Set<string>(), mind = new PetMind(), bond = new PetBondLedger({ storage: deps.db }), gitBranch = new GitBranchCache();

  const customQuipsFor = (ch: DesktopPetCharacter): OasisPetQuips | undefined => {
    const slug = parseCustomPetSlug(ch);
    return slug ? loadCustomPetQuips(slug, deps.paths) : loadBundledCompanionQuips(ch);
  };
  const buildQuipContext = (cfg: OasisConfig, locale: string, tps: number | null): PetQuipContext => {
    const q5 = deps.getQuotaRemaining5h?.() ?? null;
    const focusMinutes = cfg.telemetry.enabled && cfg.telemetry.focusChronometer ? Math.round(deps.focusChronometer?.getJournalStats()?.activeMinutes ?? 0) : null;
    return {
      branch: gitBranch.get(deps.getWorkspaceRoots?.() ?? []), focusMinutes, tps,
      quota5hPct: q5 !== null && Number.isFinite(q5) ? Math.round(q5 * 100) : null,
      marketDelta: cfg.desktopPet.showMarketTicker ? formatTopMarketDelta(deps.getMarketSnapshot?.()?.items, locale) : null,
    };
  };

  const awardBond = (char: DesktopPetCharacter, kind: PetBondEventKind, visible: boolean, isZh: boolean, emitLevelUp = true): boolean => {
    const res = bond.record(char, kind);
    deps.onBondChanged?.();
    if (!res.leveledUp) return false;
    if (emitLevelUp) { suppressDanceActionUntil = Date.now() + 1800; sendMindEvent(visible, mind.onBondUp(char, isZh, res.level, bond.getHumorPct(), customQuipsFor(char))); }
    schedule('coalesced');
    return true;
  };

  const resolveLocaleAndVisible = (cfg: OasisConfig) =>
    resolvePetLocaleAndVisibility(cfg, deps.audioBridge.isScreenMirrored(), deps.getHostAppearance?.() ?? null);

  const playMicroFoley = (cfg: OasisConfig, mirrored: boolean, foley?: PetFoleyKind): void => {
    if (!foley || !canPlayPetAudio(cfg, mirrored, true)) return;
    const now = Date.now();
    if (now - lastFoleyAt < 1800) return;
    lastFoleyAt = now;
    deps.audioBridge.playNotes(buildPetFoleyNotes(cfg.desktopPet.character, foley, cfg.sensory.volume), Math.min(0.42, cfg.sensory.volume * 0.6), { allowWhenAudioDisabled: true });
  };

  const sendMindEvent = (visible: boolean, ev: PetMindEventOut | null, extra?: Record<string, unknown>): void => {
    if (!ev || !visible || !deps.audioBridge.isAvailable()) return;
    const cfg = deps.settings.getConfig(), { localizeQuip } = resolveLocaleAndVisible(cfg);
    playMicroFoley(cfg, deps.audioBridge.isScreenMirrored(), ev.foley);
    void deps.audioBridge.sendPetEvent({ kind: ev.kind, quip: localizeQuip(ev.quip), durationMs: ev.durationMs, ...formatPetMindExtra(ev), ...extra }).catch(() => {});
  };

  const buildPayload = (overrideSession?: LiveSessionTrack | null) => {
    const cfg = deps.settings.getConfig(), { pet, mirrored, visible, host, locale, isZh, localizeQuip } = resolveLocaleAndVisible(cfg);
    if (!visible) return { visible: false, payload: { visible: false, mirrored, autoHideOnMirror: pet.autoHideOnMirror } as Record<string, unknown> };
    const isDark = cfg.theme.applyToHost && cfg.theme.params.mode !== 'auto'
      ? cfg.theme.params.mode === 'dark' : host ? host.isDark : cfg.theme.params.baseL < 0.5;
    const petTheme = resolvePetThemePalette(cfg, host, isDark);
    const liveSessions = cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
    const activeSession = overrideSession ?? pickLiveSession(liveSessions, deps.aggregator);
    const mood = resolveDesktopPetMood(activeSession?.orbMode, activeSession?.updatedAt);
    const toolName = activeSession?.lastToolName?.trim() ? activeSession.lastToolName.trim().slice(0, 48) : null;
    const { tps, ctxPct } = readRoundedMetrics(cfg, activeSession, deps.aggregator), bondEntry = bond.getEntry(pet.character);
    const marketItems = pet.showMarketTicker ? formatPetMarketItems(deps.getMarketSnapshot?.()?.items, locale, 3) : [];
    return {
      visible: true,
      payload: {
        visible: true, mirrored, autoHideOnMirror: pet.autoHideOnMirror,
        character: pet.character, style: isDesktopPetStyleValidForCharacter(pet.character, pet.style) ? pet.style : 'auto',
        clipVolume: canPlayPetAudio(cfg, mirrored, false) ? Math.max(0, Math.min(1, cfg.sensory.volume)) : 0,
        size: pet.size, alwaysOnTop: pet.alwaysOnTop,
        showSpeechBubble: pet.showSpeechBubble, showMarketTicker: pet.showMarketTicker,
        marketPriceOnly: pet.marketPriceOnly, autonomousRoam: pet.autonomousRoam, smartPresence: pet.smartPresence, temperament: pet.temperament,
        zenMode: cfg.scene === 'zen', marketItems, anchor: pet.anchor,
        satellites: buildPetSatellites({ liveSessions, externalWorkers: deps.getExternalWorkers?.() ?? [], primaryConversationId: activeSession?.conversationId ?? null, isSubagent: (id) => Boolean(deps.aggregator?.isSubagent(id)) }),
        x: pet.x !== null && Number.isFinite(pet.x) ? Math.round(pet.x) : null,
        y: pet.y !== null && Number.isFinite(pet.y) ? Math.round(pet.y) : null,
        mood, statusLabel: localizeQuip(STATUS_LABELS[isZh ? 'zh' : 'en'][mood]),
        conversationId: activeSession?.conversationId ?? null,
        toolName, tps, ctxPct, locale, isDark, accentHex: petTheme.accentHex, surfaceHex: petTheme.surfaceHex, fgHex: petTheme.fgHex,
        bondLevel: bondEntry.level, humorPct: bond.getHumorPct(),
      } as Record<string, unknown>,
    };
  };

  const isChildRunning = (): boolean => deps.audioBridge.getState ? deps.audioBridge.getState().running : true;
  const flush = (overrideSession?: LiveSessionTrack | null, allowRespawn = false): void => {
    if (closed || !deps.audioBridge.isAvailable()) return;
    const petEnabled = deps.settings.getConfig().desktopPet.enabled;
    if (petEnabled) deps.audioBridge.setPetEnabled?.(true);
    if (flushInFlight) { flushDirty = true; if (overrideSession !== undefined) pendingOverride = overrideSession; return; }
    const seq = ++flushSeq;
    const { visible, payload } = buildPayload(overrideSession);
    if (visible && !isChildRunning()) { if (!allowRespawn && respawnRetries >= MAX_RESPAWN_RETRIES) return; lastSentKey = null; }
    const key = JSON.stringify(payload);
    if (key === lastSentKey) { if (!petEnabled && !deps.settings.getConfig().desktopPet.enabled) deps.audioBridge.setPetEnabled?.(false); return; }
    lastSentKey = key; flushInFlight = true;
    void deps.audioBridge.sendPetUpdate(payload)
      .then((ok) => { if (ok) { respawnRetries = 0; return; } if (lastSentKey === key) lastSentKey = null; })
      .catch((err) => {
        if (lastSentKey === key) lastSentKey = null;
        deps.onDiagnostics?.('warn', 'DESKTOP_PET_SYNC_ERROR', err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        flushInFlight = false;
        if (flushDirty && !closed) { const nextOverride = pendingOverride; flushDirty = false; pendingOverride = undefined; flush(nextOverride); return; }
        if (seq === flushSeq && !deps.settings.getConfig().desktopPet.enabled) deps.audioBridge.setPetEnabled?.(false);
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
      if (reason === 'settings' || reason === 'mirror') { respawnRetries = 0; lastSentKey = null; }
      else if (reason === 'telemetry' && respawnRetries >= MAX_RESPAWN_RETRIES && !isChildRunning()) {
        const now = Date.now();
        if (now - lastRespawnResetAt >= 300_000) { lastRespawnResetAt = now; respawnRetries = 0; lastSentKey = null; }
      }
      schedule(reason === 'telemetry' ? 'coalesced' : 'immediate');
    },

    tickAmbient(): void {
      if (closed || !deps.audioBridge.isAvailable() || !isChildRunning()) return;
      const cfg = deps.settings.getConfig();
      const { pet, visible, isZh, locale } = resolveLocaleAndVisible(cfg);
      if (!visible) return;
      const liveSessions = cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : [];
      const activeSession = pickLiveSession(liveSessions, deps.aggregator);
      const mood = resolveDesktopPetMood(activeSession?.orbMode, activeSession?.updatedAt);
      const { tps, ctxPct } = readRoundedMetrics(cfg, activeSession, deps.aggregator);
      const activeSubagents = liveSessions.filter((s) => Boolean(deps.aggregator?.isSubagent(s.conversationId)) && isSessionActive(s.orbMode)).length;
      const todayFocusMinutes = cfg.telemetry.enabled && cfg.telemetry.focusChronometer
        ? Math.round(deps.focusChronometer?.getJournalStats()?.activeMinutes ?? 0) : 0;
      const mktInfo = pet.showMarketTicker ? classifyPetMarketRegime(deps.getMarketSnapshot?.()?.items) : null;
      const ev = mind.onTelemetryTick({
        character: pet.character, temperament: pet.temperament, isZh, scene: cfg.scene, visible,
        conversationId: activeSession?.conversationId ?? null,
        mood, tps, ctxPct, quota5hRemaining: deps.getQuotaRemaining5h?.() ?? null,
        activeSubagents, todayFocusMinutes, dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
        humorPct: bond.getHumorPct(), marketRegime: mktInfo?.regime ?? null, marketBigMoveKey: mktInfo?.bigMoveKey ?? null,
        context: buildQuipContext(cfg, locale, tps), customQuips: customQuipsFor(pet.character),
      });
      if (ev?.category === 'focusMilestone') awardBond(pet.character, 'focusMilestone', visible, isZh, pet.showSpeechBubble);
      if (pet.showSpeechBubble) sendMindEvent(visible, ev);
    },

    resetAndResync(): void {
      if (closed) return;
      lastSentKey = null;
      if (!deps.settings.getConfig().desktopPet.enabled || !deps.audioBridge.isAvailable()) return;
      if (respawnRetries >= MAX_RESPAWN_RETRIES) return;
      const delayMs = 500 * (2 ** respawnRetries);
      respawnRetries += 1;
      if (respawnRetries >= MAX_RESPAWN_RETRIES) lastRespawnResetAt = Date.now();
      if (resyncTimer !== null) clearTimeout(resyncTimer);
      resyncTimer = setTimeout(() => { resyncTimer = null; if (!closed && deps.settings.getConfig().desktopPet.enabled) flush(undefined, true); }, delayMs);
      resyncTimer.unref?.();
    },

    recordTypingCadence(keystrokes: number): void {
      if (closed || !deps.audioBridge.isAvailable() || !isChildRunning()) return;
      const now = Date.now(), cfg = deps.settings.getConfig(), { pet, visible } = resolveLocaleAndVisible(cfg);
      if (now - lastTypingCadenceAt < 280 || !visible || cfg.scene === 'zen' || pet.temperament === 'quiet') return;
      lastTypingCadenceAt = now;
      void deps.audioBridge.sendPetEvent({ kind: 'cadence', cadence: Math.max(1, Math.min(12, Math.round(keystrokes))), durationMs: 650 }).catch(() => {});
    },
    pruneBondCharacter(character: string): void { bond.pruneCharacter(character); },

    onHookEvent(record): void {
      if (closed || !record) return;
      const { envelope, session } = record, cfg = deps.settings.getConfig(), convId = session.conversationId;
      const isSub = Boolean(deps.aggregator?.isSubagent(convId));
      if (isSub && (cfg.telemetry.enabled ? deps.hookReceiver.getLiveSessions(cfg.telemetry) : []).some((s) => !deps.aggregator?.isSubagent(s.conversationId) && isSessionActive(s.orbMode))) return;
      schedule('immediate', isSub ? undefined : session);
      const nextMood = resolveDesktopPetMood(session.orbMode, session.updatedAt), prevMood = lastMoodByConv.get(convId) ?? 'idle';
      touchMap(lastMoodByConv, convId, nextMood);
      const { pet, visible, isZh, locale, localizeQuip } = resolveLocaleAndVisible(cfg);
      if (envelope.hookEventName !== 'Stop') doneEmittedForConv.delete(convId);
      const rawTool = (envelope.toolCall?.name ?? envelope.toolName ?? session.lastToolName ?? '').trim();
      const isDoneStop = isDoneStopEnvelope(envelope as Record<string, unknown>, prevMood, nextMood, doneEmittedForConv.has(convId));
      const { tps } = readRoundedMetrics(cfg, session, deps.aggregator);
      const mindEv = mind.onHook({
        character: pet.character, temperament: pet.temperament, isZh, scene: cfg.scene, conversationId: convId,
        hookEventName: envelope.hookEventName, prevMood, nextMood, toolName: rawTool, isDoneStop, tps,
        humorPct: bond.getHumorPct(), context: buildQuipContext(cfg, locale, tps), customQuips: customQuipsFor(pet.character),
      });
      const sessionTitle = deps.aggregator?.toConversationMetricsList().find((m) => m.conversationId === convId)?.title;
      const sendEvent = (eventPayload: Record<string, unknown>, foley?: PetFoleyKind): void => {
        if (!visible || !deps.audioBridge.isAvailable()) return;
        playMicroFoley(cfg, deps.audioBridge.isScreenMirrored(), foley);
        const out = typeof eventPayload.quip === 'string' ? { ...eventPayload, quip: localizeQuip(eventPayload.quip) } : eventPayload;
        void deps.audioBridge.sendPetEvent(out).catch(() => {});
      };
      if (envelope.hookEventName === 'PreToolUse') {
        if (rawTool && rawTool !== (lastToolByConv.get(convId) ?? '')) {
          touchMap(lastToolByConv, convId, rawTool);
          sendEvent({ kind: 'tool', label: rawTool.slice(0, 48), durationMs: mindEv?.durationMs ?? 2200, ...formatPetMindExtra(mindEv), ...(mindEv?.quip ? { quip: mindEv.quip } : {}) });
        } else if (mindEv) sendMindEvent(visible, mindEv);
        else if (Date.now() - lastToolBurstAt >= 350 && cfg.scene !== 'zen' && pet.temperament !== 'quiet') { lastToolBurstAt = Date.now(); sendEvent({ kind: 'cadence', cadence: 3, durationMs: 650 }); }
        return;
      }
      if (nextMood === 'error' && prevMood !== 'error') {
        const quip = formatPetActionSummary({ kind: 'error', isZh, toolName: rawTool, errorText: session.lastError, sessionTitle });
        sendEvent({ kind: 'error', label: (session.lastError || 'Error').slice(0, 64), durationMs: Math.max(3600, mindEv?.durationMs ?? 3600), urgent: true, conversationId: convId, ...formatPetMindExtra(mindEv), quip }, mindEv?.foley ?? 'error');
        return;
      }
      if (nextMood === 'waiting' && prevMood !== 'waiting') {
        const quip = formatPetActionSummary({ kind: 'waiting', isZh, toolName: rawTool, sessionTitle });
        sendEvent({ kind: 'waiting', durationMs: Math.max(4200, mindEv?.durationMs ?? 4200), urgent: true, conversationId: convId, ...formatPetMindExtra(mindEv), quip }, mindEv?.foley ?? 'waiting');
        return;
      }
      if ((nextMood === 'happy' && prevMood !== 'happy') || isDoneStop) {
        touchSet(doneEmittedForConv, convId); lastToolByConv.delete(convId);
        if (awardBond(pet.character, mindEv?.category === 'streak' ? 'streak' : mindEv?.category === 'errorRecovery' ? 'errorRecovery' : 'taskDone', visible, isZh, true)) return;
        const durSec = mindEv?.taskDurationSec ?? 0, longDone = durSec >= 20;
        const preserveSpecial = mindEv?.category === 'streak' || mindEv?.category === 'errorRecovery' || Boolean(mindEv?.cameo);
        const quip = longDone && !preserveSpecial ? formatPetActionSummary({ kind: 'done', isZh, toolName: rawTool, sessionTitle, taskDurationSec: durSec }) : mindEv?.quip;
        const evKind = (mindEv?.kind === 'dance' || (durSec >= 120 && cfg.scene !== 'zen')) ? 'dance' : 'done';
        sendEvent({ kind: evKind, durationMs: longDone ? 4200 : (mindEv?.durationMs ?? 2600), conversationId: convId, ...(longDone ? { urgent: true } : {}), ...formatPetMindExtra(mindEv), ...(quip ? { quip } : {}) }, mindEv?.foley);
        return;
      }
      if (mindEv?.category === 'errorRecovery') awardBond(pet.character, 'errorRecovery', visible, isZh, true);
      if (mindEv) sendMindEvent(visible, mindEv);
    },

    handleAction(msg): void {
      if (closed) return;
      const parsed = PetActionEventSchema.safeParse(msg);
      if (!parsed.success) return;
      const d = parsed.data;
      const cfgPatch = parsePetConfigActionPatch(d);
      // A menu can still be open on the previous companion when Studio switches characters.
      if (cfgPatch?.style && !isDesktopPetStyleValidForCharacter(deps.settings.getConfig().desktopPet.character, cfgPatch.style)) return;
      if (cfgPatch) { deps.settings.updateConfig({ desktopPet: cfgPatch }); return; }
      if (d.action === 'focusHost') { deps.onFocusHost?.(d.conversationId); return; }
      if (d.action === 'poke') {
        const cfg = deps.settings.getConfig();
        const { pet, mirrored, visible, isZh } = resolveLocaleAndVisible(cfg);
        if (typeof d.humorPct === 'number') bond.setHumorPct(d.humorPct);
        if (canPlayPetAudio(cfg, mirrored, false)) {
          deps.audioBridge.playNotes(buildPetChimeNotes(pet.character, d.motif ?? 'poke', Boolean(d.combo), cfg.sensory.volume, { streak: d.streak, zone: d.zone }), Math.min(0.45, cfg.sensory.volume), { allowWhenAudioDisabled: true });
        }
        if (d.chimeOnly && d.motif === 'dance' && Date.now() < suppressDanceActionUntil) return;
        const leveledUp = awardBond(pet.character, mapActionToBondKind(d.motif, d.zone), visible, isZh, true);
        // Native has already started the hit-zone gesture. A second generic poke would replace it.
        if (!d.chimeOnly && !leveledUp) sendMindEvent(visible, mind.onPoke(pet.character, isZh, d.streak, d.zone, bond.getHumorPct(), customQuipsFor(pet.character)), { kind: 'speech' });
      }
    },

    recordPlayEvent(kind: string, humorPct?: number): PetBondSummary {
      const cfg = deps.settings.getConfig();
      if (closed) return bond.getSummary(cfg.desktopPet.character);
      const { pet, visible, isZh } = resolveLocaleAndVisible(cfg);
      if (typeof humorPct === 'number') bond.setHumorPct(humorPct);
      else if (kind === 'trick' && pet.character === 'tars') bond.stepHumorPct(1);
      const bk = mapPlayEventToBondKind(kind);
      if (bk) awardBond(pet.character, bk, visible, isZh, true);
      return bond.getSummary(pet.character);
    },

    pickChatQuip(): string {
      const cfg = deps.settings.getConfig(), { pet, isZh, locale, localizeQuip } = resolveLocaleAndVisible(cfg);
      const mkt = pet.showMarketTicker ? classifyPetMarketRegime(deps.getMarketSnapshot?.()?.items) : null;
      return localizeQuip(mind.onChat(pet.character, isZh, mkt?.regime ?? null, bond.getHumorPct(), buildQuipContext(cfg, locale, null), customQuipsFor(pet.character)).quip);
    },

    getBondSummary(character?: DesktopPetCharacter): PetBondSummary {
      return bond.getSummary(character ?? deps.settings.getConfig().desktopPet.character);
    },

    close(): void {
      closed = true; flushDirty = false; pendingOverride = undefined;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (resyncTimer !== null) { clearTimeout(resyncTimer); resyncTimer = null; }
      bond.close(); gitBranch.reset();
      lastSentKey = null; lastMoodByConv.clear(); lastToolByConv.clear(); doneEmittedForConv.clear(); mind.reset();
      deps.audioBridge.hidePet();
    },
  };
}
