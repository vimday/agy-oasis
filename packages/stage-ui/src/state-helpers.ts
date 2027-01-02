import {
  DomTranslator,
  parseCustomI18nOverlay,
  resolveEffectiveLocale,
  type CustomI18nOverlay,
  type LocaleId,
  type OasisI18n,
} from '@agy-oasis/i18n';
import { awaitingChannel, recordSoundIntent, type SoundIntent } from './stage-audio.js';
import { SCENE_PRESET_PATCHES, type OasisConfig, type OasisConfigPatch, type ScenePreset, type ThemePresetId } from '@agy-oasis/protocol';
import {
  presetThemeParams,
  type AppliedThemeHandle,
  type AppliedTypographyHandle,
  applyThemeToDocument,
  clearThemeFromDocument,
  compileFromThemeConfig,
  compileStandaloneTypographyCss,
  detectNativeHostIsDark,
  syncStandaloneTypography,
  typographyOptionsFromParams,
} from '@agy-oasis/theme-engine';
import { detectNativeHostLang } from './shadow-theme.js';
import type { StageRuntimeContext, StageState } from './types.js';

export const SCENE_DEFAULTS: Record<ScenePreset, OasisConfigPatch> = SCENE_PRESET_PATCHES;

export function buildPresetThemePatch(preset: ThemePresetId): OasisConfigPatch {
  return { theme: { preset, params: presetThemeParams(preset) } };
}

export function normalizeI18nOverlay(raw: StageState['customI18nOverlay']): CustomI18nOverlay | null {
  if (!raw) return null;
  if ('global' in raw && 'locales' in raw && typeof raw.global === 'object' && typeof raw.locales === 'object') {
    return raw as CustomI18nOverlay;
  }
  return parseCustomI18nOverlay(raw);
}

export function applyConfigPatch(prev: OasisConfig, patch: OasisConfigPatch): OasisConfig {
  let nextTheme = prev.theme;
  if (patch.theme) {
    const { resetToNative, params, ...rest } = patch.theme;
    nextTheme = {
      ...prev.theme,
      ...rest,
      params: params ? { ...prev.theme.params, ...params } : prev.theme.params,
    };
    if (resetToNative) {
      nextTheme = {
        ...nextTheme,
        applyToHost: false,
        enabled: false,
        customCssThemeId: null,
        params: { ...nextTheme.params, mode: 'auto', customCssThemeId: null },
      };
    } else if (typeof rest.applyToHost === 'boolean') {
      nextTheme = { ...nextTheme, enabled: rest.enabled ?? rest.applyToHost };
    } else if (rest.enabled === false) {
      nextTheme = { ...nextTheme, applyToHost: false };
    }
  }
  return {
    version: prev.version,
    scene: patch.scene ?? prev.scene,
    locale: patch.locale ? { ...prev.locale, ...patch.locale } : prev.locale,
    theme: nextTheme,
    sensory: patch.sensory ? { ...prev.sensory, ...patch.sensory } : prev.sensory,
    desktopPet: patch.desktopPet ? { ...prev.desktopPet, ...patch.desktopPet } : prev.desktopPet,
    telemetry: patch.telemetry ? { ...prev.telemetry, ...patch.telemetry } : prev.telemetry,
    composer: patch.composer ? { ...prev.composer, ...patch.composer } : prev.composer,
    accounts: patch.accounts ? { ...prev.accounts, ...patch.accounts } : prev.accounts,
    proxy: patch.proxy ? { ...prev.proxy, ...patch.proxy } : prev.proxy,
    sync: patch.sync ? { ...prev.sync, ...patch.sync } : prev.sync,
    ai: patch.ai ? { ...prev.ai, ...patch.ai } : prev.ai,
    externalAgents: patch.externalAgents ? { ...prev.externalAgents, ...patch.externalAgents } : prev.externalAgents,
    packs: patch.packs ? { ...prev.packs, ...patch.packs } : prev.packs,
    updates: patch.updates ? { ...prev.updates, ...patch.updates } : prev.updates,
    enabledPackIds: patch.enabledPackIds ? { ...prev.enabledPackIds, ...patch.enabledPackIds } : prev.enabledPackIds,
  };
}

interface PendingWrite extends SoundIntent { patch: OasisConfigPatch; }

interface SettingsWrites {
  confirmed: OasisConfig;
  visible: OasisConfig;
  pending: PendingWrite[];
  tail?: Promise<unknown>;
}

// Quick Controls and a mounted native page can both write to the same host.
// Publish each intent now, persist in order, and remove only the failing intent.
const writes = new WeakMap<StageRuntimeContext, SettingsWrites>();

export function cancelStageWrites(ctx: StageRuntimeContext): void {
  writes.delete(ctx);
}

function project(prev: OasisConfig, edit: PendingWrite): OasisConfig {
  const next = applyConfigPatch(prev, edit.patch);
  // An echo can arrive before the response. Only acknowledgement releases this gate.
  recordSoundIntent(edit, prev.sensory, next.sensory);
  return next;
}

function replay(queue: SettingsWrites) {
  queue.visible = queue.pending.reduce(project, queue.confirmed);
  return queue.visible;
}

// A broadcast may contain an optimistic value before its write settles. Retain
// the rollback value for that field but accept independent changes immediately.
function withoutEcho<T extends object>(incoming: T, confirmed: T, fields?: object): T {
  if (!fields) return incoming;
  const next = { ...incoming };
  for (const [field, value] of Object.entries(fields)) {
    const key = field as keyof T;
    if (incoming[key] === value) next[key] = confirmed[key];
  }
  return next;
}

const settledSceneGuard = new WeakMap<StageRuntimeContext, { scene: ScenePreset; expiresAt: number }>();

export function receiveHostConfig(ctx: StageRuntimeContext, config: OasisConfig): OasisConfig {
  const queue = writes.get(ctx);
  if (!queue) {
    const g = settledSceneGuard.get(ctx);
    if (g && (config.scene === g.scene || Date.now() > g.expiresAt)) settledSceneGuard.delete(ctx);
    else if (g) return ctx.getState().config;
    return config;
  }
  if (config === queue.visible) return config;
  const { confirmed } = queue;
  const next = { ...config };
  for (const { patch } of queue.pending) {
    // A different preset is a real host edit, even where its individual flags coincide.
    if (patch.scene && config.scene !== patch.scene) continue;
    if (patch.scene) next.scene = confirmed.scene;
    next.sensory = withoutEcho(next.sensory, confirmed.sensory, patch.sensory);
    next.theme = withoutEcho(next.theme, confirmed.theme, patch.theme);
    if (patch.theme?.params) {
      next.theme = { ...next.theme, params: withoutEcho(next.theme.params, confirmed.theme.params, patch.theme.params) };
    }
    next.telemetry = withoutEcho(next.telemetry, confirmed.telemetry, patch.telemetry);
    next.locale = withoutEcho(next.locale, confirmed.locale, patch.locale);
    next.composer = withoutEcho(next.composer, confirmed.composer, patch.composer);
    next.desktopPet = withoutEcho(next.desktopPet, confirmed.desktopPet, patch.desktopPet);
  }
  queue.confirmed = next;
  return replay(queue);
}

// The switch moves immediately. The composer waits for acknowledgement before
// starting a newly selected engine or turning sound on.
export function awaitingSound(ctx: StageRuntimeContext, channel: keyof SoundIntent = 'piano'): boolean {
  const queue = writes.get(ctx);
  return Boolean(queue && awaitingChannel(queue.visible.sensory, queue.pending, channel));
}

export function writeStageSettings(ctx: StageRuntimeContext, patch: OasisConfigPatch, send: () => Promise<unknown>) {
  const current = ctx.getState().config;
  const queue: SettingsWrites = writes.get(ctx) ?? { confirmed: current, visible: current, pending: [] };
  if (queue.tail && patch.scene && queue.pending.at(-1)?.patch === patch) return queue.tail;
  writes.set(ctx, queue);
  const edit = { patch };
  queue.pending.push(edit);
  queue.visible = project(current, edit);
  ctx.syncPartial({ config: queue.visible });

  const commit = async () => {
    if (writes.get(ctx) !== queue) throw new Error(ctx.t('oasis.health.settingUpdateFailed'));
    let saved = false;
    try {
      const reply = await send();
      if (reply && typeof reply === 'object' && 'ok' in reply && reply.ok === false) {
        throw new Error(ctx.t('oasis.health.settingUpdateFailed'));
      }
      saved = true;
      return reply;
    } finally {
      const piano = awaitingSound(ctx), ambient = awaitingSound(ctx, 'ambient');
      if (saved) {
        queue.confirmed = applyConfigPatch(queue.confirmed, patch);
        if (patch.scene) settledSceneGuard.set(ctx, { scene: patch.scene, expiresAt: Date.now() + 450 });
      }
      queue.pending.shift();
      const active = writes.get(ctx) === queue;
      if (active && !queue.pending.length) writes.delete(ctx);
      if (active && ctx.getState().config === queue.visible) {
        if (!saved) ctx.syncPartial({ config: replay(queue) });
        else if ((piano && !awaitingSound(ctx)) || (ambient && !awaitingSound(ctx, 'ambient'))) ctx.syncPartial({});
      }
    }
  };
  queue.tail = queue.tail ? queue.tail.then(commit, commit) : commit();
  return queue.tail;
}

export async function applyStageSettings(ctx: StageRuntimeContext, change: ScenePreset | OasisConfigPatch): Promise<void> {
  const patch = typeof change === 'string' ? SCENE_DEFAULTS[change] : change;
  if (!ctx.bridge.rpc) {
    ctx.syncPartial({ config: applyConfigPatch(ctx.getState().config, patch) });
    return;
  }
  const prior = writes.get(ctx);
  if (typeof change === 'string' && prior?.pending.at(-1)?.patch === patch) {
    await prior.tail?.catch(() => {});
    return;
  }
  try {
    await writeStageSettings(ctx, patch, () => typeof change === 'string'
      ? ctx.bridge.rpc!('settings.setScene', { scene: change })
      : ctx.bridge.rpc!('settings.patch', patch));
  } catch {
    ctx.toast(ctx.t('oasis.health.settingUpdateFailed'), 'error');
  }
}

export interface HostThemeLocaleHandles {
  themeHandle: AppliedThemeHandle | null;
  lastThemeHash: string;
  typographyHandle?: AppliedTypographyHandle | null;
  lastTypoHash?: string;
  domTranslator: DomTranslator | null;
  themeKey?: string;
  customCss?: string | null;
  compiled?: StageState['compiledTheme'];
  overlay?: CustomI18nOverlay | null;
}

export function resolveStageEffectiveLocale(configured: string | undefined, doc?: Document | null, _win?: Window | null, translateHostActive = false): LocaleId {
  if (configured && configured !== 'auto') return resolveEffectiveLocale(configured);
  return resolveEffectiveLocale(configured, detectNativeHostLang(doc, { ignoreDomText: translateHostActive }));
}

export function resolveStageBandTelemetry(s: StageState, domRunning = false, domTaskCount = 0): { activeWorkers: number; tokensPerSec: number } {
  const ids = new Set<string>();
  const extraIds = new Set<string>();
  let totalTps = 0;
  const finPos = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  for (const conv of s.telemetry?.conversations ?? []) {
    if (!conv.isActive) continue;
    ids.add(conv.conversationId);
    totalTps += finPos(conv.avgDecodeTps);
  }
  for (const [cid, st] of Object.entries(s.sidebarStates ?? {})) {
    if (st.state === 'running') ids.add(cid);
  }
  if (s.activeConversation?.isActive && s.activeConversation.conversationId) ids.add(s.activeConversation.conversationId);
  for (const sa of s.overview?.subagents ?? []) {
    if (sa.status !== 'running') continue;
    const key = sa.id ? String(sa.id) : '';
    if (key && !ids.has(key)) extraIds.add(key);
  }
  for (const w of s.externalWorkers ?? []) {
    if (w.status !== 'running') continue;
    const key = w.id ? `ext:${w.id}` : '';
    if (key && !ids.has(w.id) && !extraIds.has(w.id) && !extraIds.has(key)) extraIds.add(key);
  }
  const telSubs = Math.round(finPos(s.telemetry?.activeSubagentCount));
  const liveSubs = Math.round(finPos(s.liveSpeed?.runningSubagents));
  const rawWorkers = ids.size + Math.max(telSubs, extraIds.size, liveSubs);
  const domWorkers = Math.max(Math.round(finPos(domTaskCount)), domRunning ? 1 : 0);
  const activeWorkers = Math.min(10, Math.max(rawWorkers, domWorkers));
  if (activeWorkers <= 0) return { activeWorkers: 0, tokensPerSec: 0 };
  const latestTps = s.speedHistory?.length ? finPos(s.speedHistory[s.speedHistory.length - 1]) : 0;
  const activeConvTps = (s.activeConversation?.isActive || domRunning) ? finPos(s.activeConversation?.avgDecodeTps) : 0;
  const activeTabLive = Boolean(s.liveSpeed?.mainRunning || (s.liveSpeed?.activeSubagentStreams ?? 0) > 0 || s.activeConversation?.isActive || domRunning);
  const sessionLiveTps = activeTabLive || totalTps <= 0 ? finPos(s.liveSpeed?.totalTps) : 0;
  const tabTps = activeTabLive || totalTps <= 0 ? (sessionLiveTps || latestTps || activeConvTps) : 0;
  return { activeWorkers, tokensPerSec: Math.max(tabTps, totalTps) };
}

export function syncHostThemeAndLocale(
  doc: Document,
  s: StageState,
  parsedOverlay: CustomI18nOverlay | null,
  handles: HostThemeLocaleHandles,
  win?: Window,
  i18n?: OasisI18n | null,
): void {
  const { theme } = s.config;
  if (theme.applyToHost) {
    if (doc.documentElement?.getAttribute?.('data-oasis-preview') === '1') {
      if (handles.compiled) s.compiledTheme = handles.compiled;
    } else {
      const systemMode = theme.params.mode === 'auto' ? (detectNativeHostIsDark(doc, win) ? 'dark' : 'light') : theme.params.mode;
      // Only the preset, color parameters, host polarity and optional minute-based
      // warmth enter compilation. Beam, ring and telemetry changes share the result.
      const minute = theme.params.circadianWarmth ? Math.floor(Date.now() / 60_000) : 0;
      const key = JSON.stringify([theme.preset, theme.params, systemMode, minute]);
      const alive = !handles.themeHandle?.isAlive || handles.themeHandle.isAlive();
      if (alive && handles.themeHandle && handles.compiled && handles.themeKey === key && handles.customCss === s.customCss) {
        s.compiledTheme = handles.compiled;
      } else {
        const compiled = compileFromThemeConfig(theme, { systemMode, customCss: s.customCss ?? undefined });
        if (!alive || compiled.hash !== handles.lastThemeHash || !handles.themeHandle) {
          const opts = { themeId: theme.preset, scheme: compiled.tokens.mode, compactLayout: theme.params.compactLayout };
          if (handles.themeHandle) handles.themeHandle.update(compiled.css, opts);
          else handles.themeHandle = applyThemeToDocument(doc, compiled.css, opts);
          handles.lastThemeHash = compiled.hash;
        }
        handles.themeKey = key;
        handles.customCss = s.customCss;
        s.compiledTheme = handles.compiled = { tokens: compiled.tokens, hash: compiled.hash };
      }
    }
  } else {
    s.compiledTheme = null;
    if (handles.themeHandle) handles.themeHandle.dispose();
    else if (handles.themeKey !== '') clearThemeFromDocument(doc);
    handles.themeHandle = null;
    handles.lastThemeHash = handles.themeKey = '';
    handles.customCss = handles.compiled = null;
  }
  const typoActive = !theme.applyToHost && Boolean(theme.applyTypographyToHost);
  const typoRes = syncStandaloneTypography(doc, typoActive, typoActive ? compileStandaloneTypographyCss(typographyOptionsFromParams(theme.params)) : '', { handle: handles.typographyHandle ?? null, hash: handles.lastTypoHash ?? '' });
  handles.typographyHandle = typoRes.handle; handles.lastTypoHash = typoRes.hash;

  const effectiveLocale = resolveStageEffectiveLocale(s.config.locale.locale, doc, win, Boolean(handles.domTranslator));
  i18n?.setLocale(effectiveLocale);

  const wantHostTranslate = Boolean(s.config.locale.translateHostUi) && effectiveLocale !== 'en';
  if (wantHostTranslate) {
    if (!handles.domTranslator) handles.domTranslator = new DomTranslator({ document: doc, root: doc.body ?? doc.documentElement, locale: effectiveLocale, customOverlay: parsedOverlay });
    else {
      if (handles.domTranslator.locale !== effectiveLocale) handles.domTranslator.apply(effectiveLocale);
      if ((handles.overlay ?? null) !== parsedOverlay) handles.domTranslator.setCustomOverlay(parsedOverlay);
    }
    handles.overlay = parsedOverlay;
  } else if (handles.domTranslator) { handles.domTranslator.dispose(); handles.domTranslator = null; handles.overlay = null; }
}
