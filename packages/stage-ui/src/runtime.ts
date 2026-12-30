import { createOasisI18n, type CustomI18nOverlay, type LocaleId, type OasisI18n } from '@agy-oasis/i18n';
import type { OasisConfigPatch, PianoMelodyTrack, QuotaSnapshot, ScenePreset } from '@agy-oasis/protocol';
import {
  MELODY_TRACKS, MELODY_TRACK_IDS, OasisMotionClock, importPrismPetEntityPack,
  type MelodyProgress, type VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import { resolveSurfaceStyle } from '@agy-oasis/theme-engine';
import { AnchorRegistry, isOasisInternalNode } from './anchor-registry.js';
import { hasComposerObstructionMutation } from './composer-obstruction.js';
import { FloatingLayerManager } from './floating-layer.js';
import { observeHostLayout } from './host-layout.js';
import { insertCompactToComposer } from './lexical-ops.js';
import { clearFlatShellSeamMarkers, syncFlatShellSeamMarkers, syncScrollFeatherMarker } from './modules/flat-shell-seam.js';
import type { NativePageController } from './modules/native-page.js';
import { openAntigravitySidecarPane } from './modules/sidecar-launcher.js';
import { copyToClipboard, resolveActiveConversationId, triggerExportMarkdown } from './native-session-ops.js';
import { createDebouncedHostObserver, observeHostPolarity, readNativeHostAppearance, resolveStageIsDark, type DebouncedHostObserverHandle } from './shadow-theme.js';
import { applyStageSettings, cancelStageWrites, receiveHostConfig, normalizeI18nOverlay, resolveStageEffectiveLocale, syncHostThemeAndLocale, type HostThemeLocaleHandles } from './state-helpers.js';
import { OasisToastController, type OasisToastAction, type OasisToastTone } from './toast.js';
import type { StageBridge, StageHostModule, StageRuntimeContext, StageState } from './types.js';

export interface StageDiagnostics {
  mountedModules: string[]; moduleErrors: Record<string, string>; parkedSlots: Record<string, string>;
  motionClock: ReturnType<OasisMotionClock['getDiagnostics']>; activeCascadeId: string; scene: ScenePreset;
}

export class StageRuntime {
  readonly doc: Document; readonly win: Window; readonly clock: OasisMotionClock;
  readonly anchors: AnchorRegistry; readonly floating: FloatingLayerManager; readonly bridge: StageBridge;

  private readonly toastCtrl: OasisToastController; private readonly modules: StageHostModule[] = [];
  private readonly mounted = new Set<string>(); private readonly moduleErrors: Record<string, string> = {};
  private readonly hostHandles: HostThemeLocaleHandles = { themeHandle: null, lastThemeHash: '', domTranslator: null };
  private readonly runtimeCtx: StageRuntimeContext; private state: StageState;
  private sharedMO: DebouncedHostObserverHandle | null = null;
  private readonly layout: ReturnType<typeof observeHostLayout>;
  private readonly sidecarAbort = typeof AbortController === 'function' ? new AbortController() : undefined;
  private readonly i18n: OasisI18n; private parsedOverlay: CustomI18nOverlay | null = null;
  private lastCascadeId = '';
  private popoverController: { toggle: (anchor?: HTMLElement | null) => void; isOpen: () => boolean } | null = null;
  private commandPaletteController: { toggle: (initialQuery?: string) => void; isOpen: () => boolean } | null = null;
  private nativePageController: NativePageController | null = null;
  private promptEnhanceHandler: (() => Promise<void>) | null = null;
  private melodyPreviewer: { preview: (trackId?: PianoMelodyTrack) => void; stop: () => void; isPreviewing: () => boolean; getProgress: () => MelodyProgress } | null = null;
  private unsubPolarity: (() => void) | null = null;
  private lastResolvedDark: boolean | null = null; private lastEffectiveLang: LocaleId | '' = '';
  private lastAppearanceSig = ''; private cachedNativeVars: Record<string, string> = {};
  private exportBusy = false; private disposed = false;

  constructor(initialState: StageState, bridge: StageBridge = {}, doc: Document = document, win: Window = window) {
    this.doc = doc; this.win = win; this.bridge = bridge; this.state = initialState;
    this.parsedOverlay = normalizeI18nOverlay(initialState.customI18nOverlay);
    this.i18n = createOasisI18n(resolveStageEffectiveLocale(initialState.config.locale.locale, doc, win), this.parsedOverlay);
    this.clock = new OasisMotionClock({ fpsCap: initialState.config.sensory.fpsCap, doc, win });
    this.anchors = new AnchorRegistry({ doc, win, onParkToSidecar: bridge.onParkToSidecar });
    this.floating = new FloatingLayerManager(doc, win);
    this.toastCtrl = new OasisToastController(this.anchors, doc);
    this.runtimeCtx = this.createBoundContext();
    this.layout = observeHostLayout(doc, () => this.flushCardResize());
    this.doc.addEventListener('keydown', this.onGlobalKeydown, true);
    this.win.addEventListener('resize', this.onWindowResize);
    this.win.addEventListener('popstate', this.onNavigationChange);
    this.win.addEventListener('hashchange', this.onNavigationChange);
    this.unsubPolarity = observeHostPolarity(this.doc, this.win, this.onPolarityChange);
  }
  register(mod: StageHostModule): void { if (!this.modules.some((m) => m.id === mod.id)) this.modules.push(mod); }
  registerPopoverController(ctrl: { toggle: (anchor?: HTMLElement | null) => void; isOpen: () => boolean } | null): void { this.popoverController = ctrl; }
  registerCommandPaletteController(ctrl: { toggle: (initialQuery?: string) => void; isOpen: () => boolean } | null): void { this.commandPaletteController = ctrl; }
  registerNativePageController(ctrl: NativePageController | null): void { this.nativePageController = ctrl; }
  registerPromptEnhanceHandler(handler: (() => Promise<void>) | null): void { this.promptEnhanceHandler = handler; }
  registerMelodyPreviewer(ctrl: { preview: (trackId?: PianoMelodyTrack) => void; stop: () => void; isPreviewing: () => boolean; getProgress: () => MelodyProgress } | null): void { this.melodyPreviewer = ctrl; }
  showToast(message: string, tone: OasisToastTone = 'info', durationMs = 3200, action?: OasisToastAction): void { if (this.disposed) return; this.toastCtrl.setDark(resolveStageIsDark(this.state, this.doc, this.win)); this.toastCtrl.show(message, tone, durationMs, action); }
  openNativePage(section?: string): void { if (this.nativePageController) this.nativePageController.open(section); else this.bridge.openStudio?.(); }
  closeNativePage(syncUrl = true): void { this.nativePageController?.close(syncUrl); }

  triggerCompact(): void {
    const editor = this.anchors.findComposerEditor();
    if (!editor) { this.showToast(this.i18n.t('oasis.telemetry.compactNow'), 'warning'); return; }
    const res = insertCompactToComposer(
      editor, this.anchors.findRawComposerCard(),
      (finalRes) => {
        if (finalRes === 'executed') this.showToast(`${this.i18n.t('oasis.telemetry.compactNow')} · /compact`, 'success');
        else if (finalRes === 'draft_preserved_copied') this.showToast(`${this.i18n.t('Copied')} /compact`, 'info');
      },
      this.doc, this.win,
    );
    if (res === 'draft_preserved_copied' || res === 'copied') this.dispatchHookMood('happy', '/compact');
  }

  async exportActiveMarkdown(): Promise<void> {
    await this.exportConversationMarkdown(this.state.activeConversation?.conversationId || resolveActiveConversationId(this.doc, this.win, this.anchors));
  }

  async exportConversationMarkdown(cid: string): Promise<void> {
    if (this.exportBusy) return;
    if (!cid) { this.showToast(this.i18n.t('oasis.hud.ctxEmpty'), 'warning'); return; }
    this.exportBusy = true;
    try {
      const res = await triggerExportMarkdown({ doc: this.doc, bridge: this.bridge, conversationId: cid });
      if (res.ok && res.markdown) {
        const md = res.markdown;
        this.showToast(`${this.i18n.t('oasis.session.exportMd')} · ${res.filename || 'conversation.md'}`, 'success', 4200, {
          label: this.i18n.t('Copy'),
          onClick: () => { void copyToClipboard(md, this.doc, this.win).then((ok) => this.showToast(ok ? this.i18n.t('Copied') : this.i18n.t('Failed'), ok ? 'success' : 'error')); },
        });
      } else this.showToast(res.error || this.i18n.t('Failed'), 'error');
    } finally { this.exportBusy = false; }
  }

  async refreshQuota(forceRefresh = true): Promise<QuotaSnapshot | null> {
    if (!this.bridge.rpc) return null;
    try {
      const res = await this.bridge.rpc<QuotaSnapshot>('telemetry.getQuota', { forceRefresh });
      if (res && typeof res.fetchedAt === 'number') { this.sync({ quota: res }); return res; }
    } catch {}
    return null;
  }

  async openSidecarPane(): Promise<boolean> {
    if (this.disposed) return false;
    const result = await openAntigravitySidecarPane(this.doc, undefined, this.sidecarAbort?.signal);
    if (this.disposed || result.method === 'cancelled') return false;
    if (result.ok) return true;
    if (!this.nativePageController?.isOpen()) this.openNativePage('overview');
    this.showToast(`${this.i18n.t('oasis.nav.sidekickDock')} · ${this.i18n.t('oasis.studio.unavailable')}`, 'warning');
    return false;
  }

  getContext(): StageRuntimeContext { return this.runtimeCtx; }

  private createBoundContext(): StageRuntimeContext {
    return {
      doc: this.doc, win: this.win, clock: this.clock, anchors: this.anchors, floating: this.floating, bridge: this.bridge,
      getState: () => this.state,
      t: (keyOrText, params) => this.i18n.t(keyOrText, params),
      getLocale: () => this.i18n.locale,
      isDark: () => resolveStageIsDark(this.state, this.doc, this.win),
      toast: (msg, tone, dur, act) => this.showToast(msg, tone, dur, act),
      syncPartial: (patch) => this.sync(patch),
      refreshModule: (id) => this.refreshModule(id),
      patchConfig: (patch) => this.patchConfig(patch),
      setScene: (scene) => this.setScene(scene),
      toggleMute: () => this.toggleMute(),
      togglePopover: (anchor) => this.popoverController?.toggle(anchor),
      isPopoverOpen: () => Boolean(this.popoverController?.isOpen()),
      openNativePage: (section) => this.openNativePage(section),
      closeNativePage: (syncUrl) => this.closeNativePage(syncUrl),
      isNativePageOpen: () => Boolean(this.nativePageController?.isOpen()),
      triggerCompact: () => this.triggerCompact(),
      exportActiveMarkdown: () => this.exportActiveMarkdown(),
      exportConversationMarkdown: (cid) => this.exportConversationMarkdown(cid),
      setRingSpotlight: (active) => { for (const m of this.modules) if (this.mounted.has(m.id)) m.onRingSpotlight?.(active); },
      dispatchPulse: (evt) => this.dispatchPulse(evt),
      previewMelodyTrack: (trackId) => this.melodyPreviewer?.preview(trackId),
      stopMelodyPreview: () => this.melodyPreviewer?.stop(),
      isMelodyPreviewing: () => Boolean(this.melodyPreviewer?.isPreviewing()),
      getMelodyProgress: () => {
        if (this.melodyPreviewer) return this.melodyPreviewer.getProgress();
        const tr = this.state.config.sensory.pianoMelodyTrack ?? 'nocturne';
        const def = MELODY_TRACKS[tr] ?? MELODY_TRACKS.nocturne;
        return { step: 0, total: def.steps.length, trackId: def.id, trackIndex: Math.max(0, MELODY_TRACK_IDS.indexOf(def.id)), trackCount: MELODY_TRACK_IDS.length, loopMode: this.state.config.sensory.pianoMelodyLoop ?? 'repeat' };
      },
      toggleCommandPalette: (q) => this.commandPaletteController?.toggle(q),
      isCommandPaletteOpen: () => Boolean(this.commandPaletteController?.isOpen()),
      refreshQuota: (force) => this.refreshQuota(force),
      openSidecarPane: () => this.openSidecarPane(),
      dispatchTypingColumn: (xRatio) => { for (const m of this.modules) if (this.mounted.has(m.id)) m.onTypingColumn?.(xRatio, this.runtimeCtx); },
      dispatchHookMood: (mood, caption) => this.dispatchHookMood(mood, caption),
      triggerPromptEnhance: async () => {
        if (!this.promptEnhanceHandler) return;
        await this.promptEnhanceHandler().catch((err) => this.showToast(err instanceof Error ? err.message : this.i18n.t('Failed'), 'error'));
      },
      openOfficePreview: async (filePath) => {
        if (!this.bridge.rpc) return;
        try {
          const ws = this.state.git?.repoRoot || this.state.activeConversation?.workspacePath || '';
          const res = await this.bridge.rpc<StageState['officePreview']>('preview.officeOpen', { filePath, workspaceRoot: ws });
          if (res) this.sync({ officePreview: res });
        } catch (err) { this.showToast(err instanceof Error ? err.message : this.i18n.t('Failed'), 'error'); }
      },
      closeOfficePreview: () => { if (this.state.officePreview) this.sync({ officePreview: null }); },
    };
  }

  sync(nextState: Partial<StageState>): void {
    if (this.disposed) return;
    const config = nextState.config ? receiveHostConfig(this.runtimeCtx, nextState.config) : this.state.config;
    const merged: StageState = { ...this.state, ...nextState, config };
    if (nextState.entitySpriteUris !== undefined && nextState.entityPack === undefined) {
      merged.entityPack = nextState.entitySpriteUris
        ? importPrismPetEntityPack(nextState.entitySpriteUris, merged.config.sensory.spriteTier)
        : null;
    }
    if (nextState.customI18nOverlay !== undefined) {
      this.parsedOverlay = normalizeI18nOverlay(nextState.customI18nOverlay);
      this.i18n.setCustomOverlay(this.parsedOverlay);
    }
    this.state = merged;
    this.clock.setFpsCap(merged.config.sensory.fpsCap);
    syncHostThemeAndLocale(this.doc, merged, this.parsedOverlay, this.hostHandles, this.win, this.i18n);
    syncFlatShellSeamMarkers(this.doc, this.win, this.isFlatHostActive());
    syncScrollFeatherMarker(this.doc, this.win, this.isScrollFeatherActive());
    const resolvedDark = resolveStageIsDark(this.state, this.doc, this.win);
    this.lastResolvedDark = resolvedDark;
    this.lastEffectiveLang = this.i18n.locale;
    this.toastCtrl.setDark(resolvedDark);
    this.reportNativeAppearance();
    this.emitCascadeIfChanged();

    const ctx = this.runtimeCtx;
    for (const mod of this.modules) {
      const want = mod.shouldEnable(this.state);
      const isUp = this.mounted.has(mod.id);
      if (want && !isUp) { try { mod.mount(ctx); this.mounted.add(mod.id); delete this.moduleErrors[mod.id]; } catch (err) { this.moduleErrors[mod.id] = err instanceof Error ? err.message : String(err); } }
      else if (!want && isUp) { this.mounted.delete(mod.id); try { mod.dispose(); } catch {} }
      else if (want && isUp) { try { mod.update(ctx); delete this.moduleErrors[mod.id]; } catch (err) { this.moduleErrors[mod.id] = err instanceof Error ? err.message : String(err); } }
    }
    this.syncSharedObservers();
  }

  patchConfig(patch: OasisConfigPatch): void { void applyStageSettings(this.runtimeCtx, patch); }
  setScene(scene: ScenePreset): void { void applyStageSettings(this.runtimeCtx, scene); }
  toggleMute(): void {
    if (this.state.config.sensory.autoMuteOnMirror && this.state.isScreenMirrored) return;
    const { acousticEngine, muted } = this.state.config.sensory;
    this.patchConfig({ sensory: acousticEngine === 'off' ? { acousticEngine: 'felt', muted: false } : { muted: !muted } });
  }
  dispatchPulse(evt: VisualizerPulseEvent): void { for (const m of this.modules) if (this.mounted.has(m.id)) m.onPulse?.(evt, this.runtimeCtx); }
  dispatchHookMood(mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle', caption?: string): void { for (const m of this.modules) if (this.mounted.has(m.id)) m.onHookMood?.(mood, caption, this.runtimeCtx); }

  getDiagnostics(): StageDiagnostics {
    const parked: Record<string, string> = {};
    for (const [k, v] of this.anchors.getParkedSlots()) parked[k] = v;
    return { mountedModules: Array.from(this.mounted), moduleErrors: { ...this.moduleErrors }, parkedSlots: parked, motionClock: this.clock.getDiagnostics(), activeCascadeId: this.lastCascadeId, scene: this.state.config.scene };
  }

  private refreshModule(id: string): void {
    if (this.disposed || !this.mounted.has(id)) return;
    const mod = this.modules.find((m) => m.id === id);
    if (mod) { try { mod.update(this.runtimeCtx); } catch {} }
  }

  teardownAll(): void {
    this.disposed = true;
    this.sidecarAbort?.abort();
    cancelStageWrites(this.runtimeCtx);
    this.doc.removeEventListener('keydown', this.onGlobalKeydown, true);
    this.win.removeEventListener('resize', this.onWindowResize);
    this.win.removeEventListener('popstate', this.onNavigationChange);
    this.win.removeEventListener('hashchange', this.onNavigationChange);
    this.unsubPolarity?.(); this.unsubPolarity = null;
    this.sharedMO?.disconnect(); this.sharedMO = null;
    this.layout.dispose();
    for (const mod of this.modules) { if (this.mounted.has(mod.id)) { try { mod.dispose(); } catch {} } }
    this.mounted.clear(); this.floating.dispose(); this.toastCtrl.dispose();
    this.hostHandles.themeHandle?.dispose(); this.hostHandles.themeHandle = null; this.hostHandles.lastThemeHash = '';
    clearFlatShellSeamMarkers(this.doc);
    this.hostHandles.typographyHandle?.dispose(); this.hostHandles.typographyHandle = null; this.hostHandles.lastTypoHash = '';
    this.hostHandles.domTranslator?.dispose(); this.hostHandles.domTranslator = null;
    this.clock.dispose();
    const g = globalThis as Record<string, unknown>;
    if (g.__OasisStage && (g.__OasisStage as { runtime?: unknown }).runtime === this) delete g.__OasisStage;
  }

  private emitCascadeIfChanged(): void {
    const cid = resolveActiveConversationId(this.doc, this.win, this.anchors);
    if (cid !== this.lastCascadeId) { this.lastCascadeId = cid; this.bridge.emit?.({ event: 'activeCascade', type: 'activeCascade', cid }); }
  }

  private isFlatHostActive(): boolean {
    const t = this.state.config.theme;
    return Boolean(t.applyToHost) && resolveSurfaceStyle(t.params.surfaceStyle, t.params.flatBorderless, t.preset) === 'flat';
  }

  private isScrollFeatherActive(): boolean {
    const t = this.state.config.theme;
    return Boolean(t.applyToHost) && (t.params.glassMaterial ?? 'liquid') !== 'opaque';
  }

  private syncSharedObservers(): void {
    const needRemount = this.isFlatHostActive() || this.isScrollFeatherActive() || this.modules.some((m) => this.mounted.has(m.id) && typeof m.onRemountCheck === 'function');
    if (!needRemount || !this.doc.body || typeof MutationObserver !== 'function') { this.sharedMO?.disconnect(); this.sharedMO = null; }
    else if (!this.sharedMO) {
      this.sharedMO = createDebouncedHostObserver(this.doc.body, {
        isInternal: isOasisInternalNode,
        hasObstruction: hasComposerObstructionMutation,
        onFlush: () => { if (!this.disposed) this.runRemountPass(); },
      });
    }
    this.layout.bind(this.anchors.findComposerCard());
  }

  private runRemountPass(): void {
    this.emitCascadeIfChanged();
    syncFlatShellSeamMarkers(this.doc, this.win, this.isFlatHostActive());
    syncScrollFeatherMarker(this.doc, this.win, this.isScrollFeatherActive());
    this.layout.bind(this.anchors.findComposerCard());
    const obstructionChanged = this.sharedMO?.consumeObstructionFlag() ?? false;
    for (const m of this.modules) if (this.mounted.has(m.id)) { try { m.onRemountCheck?.(this.runtimeCtx, { obstructionChanged }); } catch {} }
  }

  private reportNativeAppearance(): void {
    if (!this.bridge.rpc) return;
    const applyToHost = Boolean(this.state.config.theme.applyToHost);
    const ap = readNativeHostAppearance(this.doc, this.win, applyToHost, Boolean(this.hostHandles.domTranslator));
    if (!applyToHost && Object.keys(ap.vars).length > 0) this.cachedNativeVars = ap.vars;
    const payload = applyToHost && !Object.keys(ap.vars).length ? { ...ap, vars: this.cachedNativeVars } : ap;
    const sig = JSON.stringify(payload);
    if (sig === this.lastAppearanceSig) return;
    this.lastAppearanceSig = sig;
    void this.bridge.rpc('host.reportAppearance', payload).catch(() => {});
  }

  private readonly onPolarityChange = (): void => {
    if (this.disposed) return;
    if (this.state.config.theme.applyToHost && this.state.config.theme.params.mode === 'auto') syncHostThemeAndLocale(this.doc, this.state, this.parsedOverlay, this.hostHandles, this.win, this.i18n);
    const resolvedDark = resolveStageIsDark(this.state, this.doc, this.win);
    const nextLang = resolveStageEffectiveLocale(this.state.config.locale.locale, this.doc, this.win, Boolean(this.hostHandles.domTranslator));
    if (resolvedDark === this.lastResolvedDark && nextLang === this.lastEffectiveLang && this.state.config.theme.applyToHost) return;
    this.reportNativeAppearance();
    if (resolvedDark === this.lastResolvedDark && nextLang === this.lastEffectiveLang) return;
    if (nextLang !== this.lastEffectiveLang) { this.lastEffectiveLang = nextLang; syncHostThemeAndLocale(this.doc, this.state, this.parsedOverlay, this.hostHandles, this.win, this.i18n); }
    this.lastResolvedDark = resolvedDark; this.toastCtrl.setDark(resolvedDark);
    for (const mod of this.modules) if (this.mounted.has(mod.id)) { try { mod.update(this.runtimeCtx); } catch {} }
  };

  private flushCardResize(): void {
    if (this.disposed) return;
    if (this.isFlatHostActive()) syncFlatShellSeamMarkers(this.doc, this.win, true);
    if (this.isScrollFeatherActive()) syncScrollFeatherMarker(this.doc, this.win, true);
    const live = this.anchors.findComposerCard();
    this.layout.check(live);
    for (const m of this.modules) if (this.mounted.has(m.id)) { try { m.onCardResize?.(live, this.runtimeCtx); } catch {} }
  }

  private readonly onWindowResize = (): void => { this.layout.schedule(); };
  private readonly onNavigationChange = (): void => { if (this.disposed) return; this.floating.closeAll(false); this.runRemountPass(); };
  private readonly onGlobalKeydown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') {
      if (this.nativePageController?.isOpen()) { e.preventDefault(); this.commandPaletteController?.toggle(); }
      return;
    }
    if (!e.altKey || !e.shiftKey || e.metaKey || e.ctrlKey) return;
    if (e.code === 'KeyO') { e.preventDefault(); this.popoverController?.toggle(null); }
    else if (e.code === 'KeyK') { e.preventDefault(); this.commandPaletteController?.toggle(); }
    else if (e.code === 'KeyM') { e.preventDefault(); this.toggleMute(); }
    else if (e.code === 'KeyE' && !this.nativePageController?.isOpen() && !this.floating.hasOpenModal()) { e.preventDefault(); void this.runtimeCtx.triggerPromptEnhance(); }
  };
}
