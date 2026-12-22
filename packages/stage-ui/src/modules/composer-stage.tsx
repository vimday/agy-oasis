import { formatCompactTokens, isAudioSuppressed } from '@agy-oasis/protocol';
import {
  LIVING_STAGE_CSS, LivingStageEngine, OasisAudioEngine, PAD_X, PERIMETER_RING_CSS, PIANO_CANVAS_HEIGHT,
  PIANO_KEYBED_TOP, PerimeterRingController, PianoVisualizerEngine, WebGLBorderBeamEngine,
  isExtraStageMode, pianoPaletteFromThemeTokens, resolveCompanionSpeciesId, type VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme, hexToRgb255, hexToRgbUnit, resolveNativeAccentHex } from '../shadow-theme.js';
import { awaitingSound } from '../state-helpers.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';
import { createComposerStageInputController, type MelodyPreviewController } from './composer-stage-input.js';
import { resolveQuotaTone } from './sidebar-row-state.js';

const STAGE_OVERLAY_CSS = `
${SHADOW_POLARITY_CSS}
:host{position:absolute;pointer-events:none;overflow:visible;z-index:30}
.oasis-stage-shell{position:relative;width:100%;height:100%;pointer-events:none;overflow:visible}
.oasis-beam-canvas{position:absolute;pointer-events:none;z-index:1}
.oasis-ring-wrap{position:absolute;inset:-2px;z-index:1;pointer-events:none;overflow:visible;transition:opacity .16s ease}
.oasis-piano-wrap{position:absolute;left:0;top:0;width:100%;height:0;overflow:visible;z-index:2;pointer-events:none;transition:opacity .16s ease,transform .16s ease}
.oasis-piano-canvas{position:absolute;left:0;bottom:0;display:block;pointer-events:none}
.oasis-piano-canvas[data-interactive="1"]{pointer-events:auto;cursor:pointer;touch-action:none;clip-path:inset(${PIANO_KEYBED_TOP}px var(--oasis-piano-pad,${PAD_X}px) 0 var(--oasis-piano-pad,${PAD_X}px))}
.oasis-piano-canvas[data-interactive="runner"]{pointer-events:auto;cursor:pointer;touch-action:none;clip-path:inset(0 var(--oasis-piano-pad,${PAD_X}px) 0 var(--oasis-piano-pad,${PAD_X}px))}
.oasis-piano-canvas[data-borderless="1"]{background:transparent;border:0;box-shadow:none;-webkit-mask-image:linear-gradient(to right,transparent 0%,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0%,#000 10%,#000 100%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to right,transparent 0%,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0%,#000 10%,#000 100%);mask-composite:intersect}
.oasis-living-wrap{position:absolute;left:0;top:0;width:100%;height:0;z-index:4;overflow:visible;pointer-events:none;transition:opacity .16s ease,transform .16s ease}
.oasis-stage-shell[data-yielded="1"] .oasis-piano-wrap,.oasis-stage-shell[data-yielded="1"] .oasis-living-wrap{opacity:0!important;transform:translateY(6px);pointer-events:none!important}
.oasis-stage-shell[data-yielded="1"] .oasis-piano-canvas{pointer-events:none!important}
.oasis-stage-shell[data-yielded="1"] .oasis-ring-wrap{opacity:.2}
${PERIMETER_RING_CSS}
${LIVING_STAGE_CSS}
`;

export const isStageVisualSuppressed = (s: StageState): boolean => Boolean(s.config.sensory.autoMuteOnMirror && s.isScreenMirrored);

function needsAnyStageVisual(s: StageState): boolean {
  const visSuppressed = isStageVisualSuppressed(s);
  return (
    s.config.theme.borderBeamEnabled ||
    s.config.theme.perimeterRingEnabled ||
    s.config.sensory.entityMode !== 'off' ||
    (!visSuppressed && (s.config.sensory.pianoMode !== 'off' || !isAudioSuppressed(s.config.sensory)))
  );
}

export function createComposerStageModule(
  registerPreviewer?: (ctrl: MelodyPreviewController | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let shellEl: HTMLDivElement | null = null;
  let observedCard: HTMLElement | null = null;
  let beamCanvas: HTMLCanvasElement | null = null;
  let pianoCanvas: HTMLCanvasElement | null = null;
  let pianoEngine: PianoVisualizerEngine | null = null;
  let unbindPianoPointer: (() => void) | null = null;
  let audioEngine: OasisAudioEngine | null = null;
  let beamEngine: WebGLBorderBeamEngine | null = null;
  let ringCtrl: PerimeterRingController | null = null;
  let livingStage: LivingStageEngine | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let leftMarginPx = 0;
  let rightMarginPx = 0;
  let lastAlignKey = '';
  let lastCardW = 0, lastCardH = 0, lastCardR = 16;

  const syncYieldState = (card: HTMLElement | null, ctx: StageRuntimeContext) => {
    if (!shellEl) return;
    const yielded = Boolean(card && ctx.anchors.detectComposerTopObstruction(card));
    shellEl.setAttribute('data-yielded', yielded ? '1' : '0');
  };

  const inputCtrl = createComposerStageInputController({
    onUnlockAudio: () => audioEngine?.unlock(),
    onYieldCheck: () => {
      if (lastCtx) syncYieldState(observedCard ?? lastCtx.anchors.findComposerCard(), lastCtx);
    },
    onPreviewStateChange: () => {
      if (lastCtx) lastCtx.syncPartial({});
    },
  });

  const teardownStageDom = () => {
    inputCtrl.dispose();
    unbindPianoPointer?.(); unbindPianoPointer = null;
    pianoEngine?.detach(); pianoEngine = null;
    audioEngine?.dispose(); audioEngine = null;
    beamEngine?.detach(); beamEngine = null;
    livingStage?.dispose(); livingStage = null;
    ringCtrl?.dispose(); ringCtrl = null;
    beamCanvas = null; pianoCanvas = null; shellEl = null; observedCard = null;
    lastAlignKey = ''; lastCardW = 0; lastCardH = 0;
    mountHandle?.dispose(); mountHandle = null;
  };

  const syncBeamCanvasGeometry = () => {
    if (!beamEngine || !beamCanvas || !lastCardW || !lastCardH) return;
    const pad = beamEngine.getPadPx();
    beamCanvas.style.top = `${-pad}px`;
    beamCanvas.style.left = `${-pad}px`;
    beamCanvas.style.width = `${lastCardW + pad * 2}px`;
    beamCanvas.style.height = `${lastCardH + pad * 2}px`;
    beamEngine.update({ width: lastCardW, height: lastCardH, radius: lastCardR });
  };

  const alignOverlayToCard = (card: HTMLElement, ctx: StageRuntimeContext) => {
    if (!mountHandle) return;
    const parent = ctx.anchors.findUnclippedOverlayHost(card);
    if (ctx.win.getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    if (mountHandle.host.parentElement !== parent) { parent.appendChild(mountHandle.host); lastAlignKey = ''; }

    const cr = card.getBoundingClientRect();
    const cb = (mountHandle.host.offsetParent as HTMLElement | null) ?? parent;
    const cbr = cb.getBoundingClientRect();
    const cbcs = ctx.win.getComputedStyle(cb);
    const top = Math.round(cr.top - cbr.top - (parseFloat(cbcs.borderTopWidth) || 0) + (cb.scrollTop || 0));
    const left = Math.round(cr.left - cbr.left - (parseFloat(cbcs.borderLeftWidth) || 0) + (cb.scrollLeft || 0));
    const w = Math.max(160, Math.round(cr.width || card.offsetWidth || 600));
    const h = Math.max(40, Math.round(cr.height || card.offsetHeight || 96));
    const r = Math.max(8, parseFloat(ctx.win.getComputedStyle(card).borderTopLeftRadius) || 16);

    leftMarginPx = Math.max(0, Math.round(cr.left));
    rightMarginPx = Math.max(0, Math.round((ctx.win.innerWidth || 1280) - cr.right));
    lastCardW = w; lastCardH = h; lastCardR = r;

    const dpr = Math.min(2, ctx.win.devicePixelRatio || 1);
    const alignKey = `${top}|${left}|${w}|${h}|${r}|${dpr}`;
    if (alignKey !== lastAlignKey) {
      lastAlignKey = alignKey;
      const padX = Math.max(18, Math.round(r + 4));
      mountHandle.host.style.top = `${top}px`;
      mountHandle.host.style.left = `${left}px`;
      mountHandle.host.style.width = `${w}px`;
      mountHandle.host.style.height = `${h}px`;
      mountHandle.host.style.setProperty('--oasis-piano-pad', `${padX}px`);

      pianoEngine?.syncSize(w, padX);
      if (pianoEngine && !pianoEngine.isAnimating()) pianoEngine.drawIfDirty(false);
      ringCtrl?.resize(w + 4, h + 4, r + 1, true);
      livingStage?.resize(w, h);
      syncBeamCanvasGeometry();
    }
    syncYieldState(card, ctx);
  };

  const syncEngines = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const visSuppressed = isStageVisualSuppressed(s);
    const audioMuted = isAudioSuppressed(s.config.sensory, s.isScreenMirrored) || awaitingSound(ctx);
    const isDark = ctx.isDark();
    applyShadowScheme(mountHandle?.host, isDark);
    const tokens = s.config.theme.applyToHost ? (s.compiledTheme?.tokens ?? null) : null;
    const pct = s.activeConversation?.context.usagePct ?? 0;
    const isWorking = Boolean(s.activeConversation?.isActive);
    const accentHex = tokens?.accent.primary ?? resolveNativeAccentHex(ctx.doc, ctx.win, isDark);
    const orbCoreHex = tokens?.beamOrb.orbCore ?? accentHex;
    const pianoInteractive = !visSuppressed && s.config.sensory.pianoMode === 'piano';
    const runnerInteractive = !visSuppressed && (s.config.sensory.pianoMode === 'melodyhop' || s.config.sensory.pianoMode === 'band' || s.config.sensory.pianoMode === 'duel' || s.config.sensory.pianoMode === 'cyberrun' || isExtraStageMode(s.config.sensory.pianoMode));
    const borderless = !visSuppressed && s.config.sensory.pianoMode !== 'off' && s.config.sensory.pianoMode !== 'piano';
    const orbMode = s.overview?.orbMode ?? s.activeConversation?.orbMode ?? (isWorking ? 'working' : 'idle');
    const effectiveThemeSlug = s.config.theme.applyToHost ? s.config.theme.preset : (isDark ? 'obsidian' : 'alabaster');
    pianoCanvas?.setAttribute('data-interactive', pianoInteractive ? '1' : runnerInteractive ? 'runner' : '0');
    pianoCanvas?.setAttribute('data-borderless', borderless ? '1' : '0');

    audioEngine?.updateConfig({
      timbre: s.config.sensory.acousticEngine,
      scale: s.config.sensory.harmonicScale,
      volume: s.config.sensory.volume,
      muted: audioMuted,
      nativeRelay: s.config.sensory.nativeAudioBridge ? ctx.bridge.nativeAudioRelay ?? null : null,
    });

    pianoEngine?.updateConfig({
      mode: visSuppressed ? 'off' : s.config.sensory.pianoMode,
      themeSlug: effectiveThemeSlug,
      isDark,
      accentHex,
      paletteOverride: tokens ? pianoPaletteFromThemeTokens(tokens.piano, isDark) : undefined,
      contextPct: pct,
      muted: visSuppressed,
      aiWorking: isWorking,
      orbMode,
      locale: ctx.getLocale?.() ?? s.config.locale.locale,
    });

    const wantBeam = s.config.theme.borderBeamEnabled && !visSuppressed;
    if (wantBeam && beamCanvas && observedCard) {
      if (!beamEngine) {
        beamEngine = new WebGLBorderBeamEngine(ctx.clock, 'stage-border-beam');
        beamEngine.attach(beamCanvas, observedCard);
        syncBeamCanvasGeometry();
      }
      beamEngine.update({
        active: isWorking,
        paletteKey: s.config.theme.borderBeamPalette,
        quotaTone: resolveQuotaTone(s.quota ?? s.telemetry?.quota),
        speedScale: s.config.theme.borderBeamSpeed,
        isDark,
        accentRgb: hexToRgbUnit(orbCoreHex),
      });
    } else if (beamEngine) {
      beamEngine.detach();
      beamEngine = null;
    }

    if (ringCtrl) {
      ringCtrl.element.style.display = s.config.theme.perimeterRingEnabled && !visSuppressed ? '' : 'none';
      if (s.config.theme.perimeterRingEnabled && !visSuppressed) {
        const used = s.activeConversation ? formatCompactTokens(s.activeConversation.context.totalTokens) : '0';
        const max = s.activeConversation ? formatCompactTokens(s.activeConversation.context.maxTokens) : '512K';
        const ringMood = s.activeConversation?.isWaitingUser ? 'waiting' : isWorking ? 'working' : 'idle';
        ringCtrl.update({ pct, usedLabel: used, limitLabel: max, themeSlug: effectiveThemeSlug, isDark, accentHex, pianoActive: pianoInteractive, mood: ringMood });
      }
    }

    livingStage?.update({
      entityMode: s.config.sensory.entityMode,
      instrumentArchetype: s.config.sensory.instrumentArchetype,
      origamiForm: s.config.sensory.origamiForm,
      species: resolveCompanionSpeciesId(s.config.sensory.activeEntityPackId, s.species ?? 'nyx'),
      companions: s.companions ?? [],
      spriteTier: s.config.sensory.spriteTier,
      petScale: s.petScale ?? 2,
      formation: s.formation ?? 'topPlayground',
      visualizerMode: visSuppressed ? 'off' : s.config.sensory.pianoMode,
      contextPct: pct,
      status: s.activeConversation?.isWaitingUser || orbMode === 'breathing' ? 'waiting'
        : orbMode === 'error' ? 'error' : orbMode === 'done' ? 'complete'
        : orbMode === 'searching' ? 'reading' : isWorking ? 'working' : 'idle',
      orbMode,
      muted: visSuppressed,
      isDark,
      accentHex,
      accentRgb: hexToRgb255(orbCoreHex),
      socialTheater: s.config.sensory.socialTheater,
      terrariumProps: s.config.sensory.terrariumProps,
      crowns: s.config.sensory.crowns,
      milestoneTheme: 'terrarium',
      dailyPrompts: s.focus?.turnsCompleted ?? 0,
      leftMarginPx,
      rightMarginPx,
      entityPack: s.entityPack ?? null,
      subagents: [],
    });

    inputCtrl.sync(ctx, s, visSuppressed, audioMuted);
  };

  const mountDom = (ctx: StageRuntimeContext) => {
    const card = ctx.anchors.findComposerCard();
    if (!card) return;
    observedCard = card;
    const parent = ctx.anchors.findUnclippedOverlayHost(card);
    mountHandle = ctx.anchors.mountShadowHost('composer-stage', parent, { css: STAGE_OVERLAY_CSS });

    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => { const n = ctx.doc.createElement(tag); n.className = cls; return n; };
    shellEl = el('div', 'oasis-stage-shell');
    beamCanvas = el('canvas', 'oasis-beam-canvas');
    const pianoWrap = el('div', 'oasis-piano-wrap');
    pianoCanvas = el('canvas', 'oasis-piano-canvas');
    pianoCanvas.style.height = `${PIANO_CANVAS_HEIGHT}px`;
    pianoWrap.appendChild(pianoCanvas);
    const ringWrap = el('div', 'oasis-ring-wrap');
    ringCtrl = new PerimeterRingController(ctx.doc, 'composer');
    ringWrap.appendChild(ringCtrl.element);
    const livingWrap = el('div', 'oasis-living-wrap');
    livingStage = new LivingStageEngine(ctx.doc, { onPulse: (evt) => ctx.dispatchPulse(evt) }, ctx.clock);
    livingWrap.appendChild(livingStage.element);
    shellEl.append(beamCanvas, ringWrap, pianoWrap, livingWrap);
    mountHandle.container.appendChild(shellEl);

    audioEngine = new OasisAudioEngine();
    pianoEngine = new PianoVisualizerEngine(ctx.clock, 'stage-piano');
    pianoEngine.attach(pianoCanvas, card);
    unbindPianoPointer = pianoEngine.bindInteractivePointer({
      onKeyStrike: (_hit, pulse) => {
        if (!lastCtx) return;
        inputCtrl.stopPreview();
        const st = lastCtx.getState();
        audioEngine?.triggerPulse(pulse, st.config.sensory.pianoMode, (st.activeConversation?.context.usagePct ?? 10) / 100);
        if (typeof pulse.xRatio === 'number') livingStage?.setTypingGaze(pulse.xRatio);
      },
      onRunnerAction: (action, xRatio, midi, bonusMidi) => {
        if (!lastCtx) return;
        const st = lastCtx.getState();
        audioEngine?.unlock();
        const noteMidi = typeof midi === 'number' ? midi : action === 'dash' ? 76 : 69;
        const isMusicalAction = st.config.sensory.pianoMode === 'melodyhop' || st.config.sensory.pianoMode === 'band' || st.config.sensory.pianoMode === 'duel' || isExtraStageMode(st.config.sensory.pianoMode);
        const hopNotes = typeof bonusMidi === 'number'
          ? [{ midi: noteMidi, durationMs: 680, vel: 0.72 }, { midi: bonusMidi, durationMs: 740, vel: 0.62 }]
          : [{ midi: noteMidi, durationMs: action === 'glide' ? 460 : 620, vel: action === 'glide' ? 0.56 : 0.7 }];
        audioEngine?.triggerPulse(
          isMusicalAction
            ? { kind: 'key', xRatio, midi: noteMidi, intensity: action === 'catch' || action === 'clash' || action === 'solo' || action === 'encore' ? 0.84 : action === 'chime' || action === 'strike' ? 0.72 : action === 'glide' ? 0.52 : 0.62, bypassQuantize: true, notes: hopNotes }
            : { kind: 'key', xRatio, midi: noteMidi, intensity: action === 'dash' ? 0.56 : 0.44 },
          st.config.sensory.pianoMode,
          (st.activeConversation?.context.usagePct ?? 10) / 100,
        );
        livingStage?.setTypingGaze(xRatio);
      },
    });
    alignOverlayToCard(card, ctx);
    syncEngines(ctx);
  };

  const previewer: MelodyPreviewController = {
    preview: (trackId) => inputCtrl.preview(trackId),
    stop: () => inputCtrl.stopPreview(),
    isPreviewing: () => inputCtrl.isPreviewing(),
    getProgress: () => inputCtrl.getProgress(),
  };

  const syncCardMount = (card: HTMLElement | null, ctx: StageRuntimeContext, syncAll: boolean) => {
    lastCtx = ctx;
    if (!card) { teardownStageDom(); return; }
    if (!mountHandle || !mountHandle.host.isConnected) { teardownStageDom(); lastCtx = ctx; mountDom(ctx); return; }
    if (card !== observedCard || !observedCard?.isConnected) {
      observedCard = card;
      pianoEngine?.setObserveTarget(card);
      beamEngine?.setObserveTarget(card);
      lastAlignKey = '';
      alignOverlayToCard(card, ctx);
      syncEngines(ctx);
      return;
    }
    alignOverlayToCard(card, ctx);
    if (syncAll) syncEngines(ctx);
  };

  return {
    id: 'composerStage',
    shouldEnable: needsAnyStageVisual,
    mount(ctx) { lastCtx = ctx; registerPreviewer?.(previewer); mountDom(ctx); },
    update(ctx) { syncCardMount(ctx.anchors.findComposerCard(), ctx, true); },
    onCardResize(card, ctx) { syncCardMount(card, ctx, true); },
    onRemountCheck(ctx) { syncCardMount(ctx.anchors.findComposerCard(), ctx, false); },
    onPulse(evt: VisualizerPulseEvent, ctx) {
      const s = ctx.getState();
      audioEngine?.triggerPulse(evt, s.config.sensory.pianoMode, (s.activeConversation?.context.usagePct ?? 10) / 100);
      pianoEngine?.pulse(evt);
      if (evt.kind === 'key' || evt.kind === 'melodyStep' || evt.kind === 'send') {
        ringCtrl?.pulse(typeof evt.xRatio === 'number' ? evt.xRatio : 0.5);
      }
    },
    onTypingColumn(xRatio) { livingStage?.setTypingGaze(xRatio); },
    onHookMood(mood, caption) { livingStage?.triggerHookMood(mood, caption); pianoEngine?.triggerHookEvent(mood, caption); },
    onRingSpotlight(active) { ringCtrl?.setSpotlight(active); },
    dispose() { registerPreviewer?.(null); teardownStageDom(); lastCtx = null; },
  };
}
