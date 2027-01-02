import { formatCompactTokens, isAudioSuppressed } from '@agy-oasis/protocol';
import { resolveSurfaceStyle } from '@agy-oasis/theme-engine';
import { LivingStageEngine, OasisAudioEngine, PIANO_CANVAS_HEIGHT, PerimeterRingController, PianoVisualizerEngine, WebGLBorderBeamEngine, isExtraStageMode, pianoPaletteFromThemeTokens, registerDefaultVisualizers, resolveCompanionSpeciesId, type VisualizerPulseEvent } from '@agy-oasis/sensory-engine';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { applyShadowScheme, hexToRgb255, hexToRgbUnit, resolveNativeAccentHex } from '../shadow-theme.js';
import { awaitingSound, resolveStageBandTelemetry } from '../state-helpers.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { resolveComposerLiveActivity } from './composer-dom-running.js';
import { createComposerStageInputController, type MelodyPreviewController } from './composer-stage-input.js';
import { STAGE_OVERLAY_CSS, isStageVisualSuppressed, needsAnyStageVisual, resolveStageBottomReservePx } from './composer-stage-styles.js';
import { clearStageBottomReserve, hasActiveStageBottomReserve, syncStageBottomReserve } from './flat-shell-seam.js';
import { resolveQuotaTone } from './sidebar-row-state.js';

export { isStageVisualSuppressed };
export function createComposerStageModule(
  registerPreviewer?: (ctrl: MelodyPreviewController | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null, shellEl: HTMLDivElement | null = null, observedCard: HTMLElement | null = null;
  let positionedHost: HTMLElement | null = null, beamCanvas: HTMLCanvasElement | null = null, beamAttached = false, lastWantBeam = false, lastIsWorking = false, lastDomRunning = false, lastDomTaskCount = 0;
  let pianoCanvas: HTMLCanvasElement | null = null, pianoEngine: PianoVisualizerEngine | null = null, unbindPianoPointer: (() => void) | null = null;
  let audioEngine: OasisAudioEngine | null = null, beamEngine: WebGLBorderBeamEngine | null = null;
  let ringCtrl: PerimeterRingController | null = null, livingStage: LivingStageEngine | null = null, lastCtx: StageRuntimeContext | null = null;
  let leftMarginPx = 0, rightMarginPx = 0, lastPosKey = '', lastSizeKey = '', lastLiftPx = 0, lastReservePx = -1;
  let lastCardW = 0, lastCardH = 0, lastCardR = 16, lastUserKeyAt = 0, composerFocused = false;
  let canvasResizeTimer: ReturnType<typeof setTimeout> | null = null;
  const clearCanvasResizeTimer = () => { if (canvasResizeTimer !== null) { clearTimeout(canvasResizeTimer); canvasResizeTimer = null; } };

  const computeReservePx = (ctx: StageRuntimeContext) => {
    const s = ctx.getState(), parked = !mountHandle?.host.isConnected || mountHandle.host.style.display === 'none';
    return resolveStageBottomReservePx(s, parked || isStageVisualSuppressed(s), shellEl?.getAttribute('data-yielded') === '1');
  };
  const syncStageReserve = (ctx: StageRuntimeContext, topAnchor?: HTMLElement | null) => {
    const px = computeReservePx(ctx);
    if (px <= 0) { lastReservePx = 0; clearStageBottomReserve(ctx.doc); return; }
    const anchor = topAnchor ?? (observedCard && ctx.anchors.findComposerTopStackCard?.(observedCard)) ?? observedCard;
    const rect = anchor?.getBoundingClientRect?.() ?? null;
    if (!rect || rect.width <= 0 || rect.height <= 0) { lastReservePx = -1; return; }
    lastReservePx = syncStageBottomReserve(ctx.doc, ctx.win, px, rect, anchor) ? px : -1;
  };
  const syncYieldState = (card: HTMLElement | null, ctx: StageRuntimeContext) => {
    if (!shellEl) return;
    const yielded = card && ctx.anchors.detectComposerTopObstruction(card) ? '1' : '0';
    if (shellEl.getAttribute('data-yielded') !== yielded) { shellEl.setAttribute('data-yielded', yielded); ctx.bridge.emit?.({ event: 'stageYield', yielded: yielded === '1' }); syncStageReserve(ctx, card); if (yielded === '0' && lastIsWorking) syncEngines(ctx); }
  };

  const inputCtrl = createComposerStageInputController({
    onUnlockAudio: () => audioEngine?.unlock(),
    onYieldCheck: () => { if (lastCtx) { const base = observedCard ?? lastCtx.anchors.findComposerCard(); syncYieldState((base && lastCtx.anchors.findComposerTopStackCard?.(base)) ?? base, lastCtx); } },
    onPreviewStateChange: () => { if (lastCtx?.refreshModule) lastCtx.refreshModule('scenePopover'); else lastCtx?.syncPartial({}); },
    onComposerFocusChange: (focused) => { composerFocused = focused; ringCtrl?.setFocused(focused); },
  });

  const releasePosHost = (el: HTMLElement | null) => {
    const prev = el?.getAttribute?.('data-oasis-pos-prev');
    if (!el || prev == null || el.querySelector?.(':scope > [data-oasis-root="footer-hud"]')) return;
    if (el.style.position === 'relative') el.style.position = prev;
    el.removeAttribute?.('data-oasis-pos-prev');
  };

  const teardownStageDom = () => {
    if (shellEl?.getAttribute('data-yielded') === '1') lastCtx?.bridge.emit?.({ event: 'stageYield', yielded: false });
    clearCanvasResizeTimer(); inputCtrl.dispose();
    unbindPianoPointer?.(); unbindPianoPointer = null; pianoEngine?.detach(); pianoEngine = null;
    audioEngine?.dispose(); audioEngine = null; beamEngine?.detach(); beamEngine = null; beamAttached = false;
    livingStage?.dispose(); livingStage = null; ringCtrl?.dispose(); ringCtrl = null;
    lastCtx?.doc?.documentElement?.removeAttribute?.('data-oasis-ring'); composerFocused = false;
    if (lastCtx) clearStageBottomReserve(lastCtx.doc);
    releasePosHost(positionedHost); positionedHost = null;
    beamCanvas = null; pianoCanvas = null; shellEl = null; observedCard = null;
    lastPosKey = ''; lastSizeKey = ''; lastCardW = 0; lastCardH = 0; lastLiftPx = 0; lastReservePx = -1; mountHandle?.dispose(); mountHandle = null;
  };

  const syncBeamCanvasGeometry = () => {
    if (!beamEngine || !beamCanvas || !lastCardW || !lastCardH) return;
    const pad = beamEngine.getPadPx(), st = beamCanvas.style;
    st.top = st.left = `${-pad}px`; st.width = `${lastCardW + pad * 2}px`; st.height = `${lastCardH + pad * 2}px`;
    beamEngine.update({ width: lastCardW, height: lastCardH, radius: lastCardR });
  };

  const alignOverlayToCard = (card: HTMLElement, ctx: StageRuntimeContext, checkYield = false) => {
    if (!mountHandle) return;
    const parent = ctx.anchors.findUnclippedOverlayHost(card);
    if (positionedHost !== parent) {
      releasePosHost(positionedHost); positionedHost = parent;
      if (parent !== ctx.doc.body && ctx.win.getComputedStyle(parent).position === 'static') {
        if (!parent.hasAttribute?.('data-oasis-pos-prev')) parent.setAttribute?.('data-oasis-pos-prev', parent.style.position || '');
        parent.style.position = 'relative';
      }
    }
    if (mountHandle.host.parentElement !== parent) { parent.appendChild(mountHandle.host); lastPosKey = ''; lastSizeKey = ''; }
    const cr = card.getBoundingClientRect();
    if (cr.width <= 0 || cr.height <= 0) return;
    const cb = (mountHandle.host.offsetParent as HTMLElement | null) ?? parent;
    const cbr = cb.getBoundingClientRect(), cbcs = ctx.win.getComputedStyle(cb);
    const top = Math.round(cr.top - cbr.top - (parseFloat(cbcs.borderTopWidth) || 0) + (cb.scrollTop || 0));
    const left = Math.round(cr.left - cbr.left - (parseFloat(cbcs.borderLeftWidth) || 0) + (cb.scrollLeft || 0));
    const w = Math.max(160, Math.round(cr.width || card.offsetWidth || 600));
    const h = Math.max(40, Math.round(cr.height || card.offsetHeight || 96));
    const radEl = card.matches?.('.surface-composer-card,[data-composer-card]') ? card : (card.querySelector?.('.surface-composer-card,[data-composer-card]') as HTMLElement | null) ?? card;
    const cardCs = ctx.win.getComputedStyle(radEl), tl = parseFloat(cardCs.borderTopLeftRadius), tr = parseFloat(cardCs.borderTopRightRadius);
    const rawR = Math.max(Number.isFinite(tl) ? tl : 0, Number.isFinite(tr) ? tr : 0), r = rawR >= 1 ? Math.max(8, rawR) : 14;
    const topStack = ctx.anchors.findComposerTopStackCard?.(card) ?? null;
    const liftPx = topStack ? Math.max(0, Math.round(cr.top - topStack.getBoundingClientRect().top)) : 0;
    const liftToggled = (liftPx > 0) !== (lastLiftPx > 0); lastLiftPx = liftPx;
    leftMarginPx = Math.max(0, Math.round(cr.left)); rightMarginPx = Math.max(0, Math.round((ctx.win.innerWidth || 1280) - cr.right));
    const initial = !lastCardW; lastCardW = w; lastCardH = h; lastCardR = r;
    const dpr = Math.min(3, ctx.win.devicePixelRatio || 1);
    const posKey = `${top}|${left}|${liftPx}`, sizeKey = `${w}|${h}|${r}|${dpr}`;
    const posMoved = posKey !== lastPosKey, sizeChanged = sizeKey !== lastSizeKey;
    if (checkYield || initial || (posMoved && !sizeChanged)) syncYieldState(topStack ?? card, ctx);
    if (posMoved) { lastPosKey = posKey; mountHandle.host.style.top = `${top}px`; mountHandle.host.style.left = `${left}px`; mountHandle.host.style.setProperty('--oasis-deck-lift', `${liftPx}px`); if (!initial && liftToggled) syncEngines(ctx); }
    if (initial || posMoved || sizeChanged) syncStageReserve(ctx, topStack ?? card);
    if (sizeChanged) {
      lastSizeKey = sizeKey;
      const padX = Math.max(18, Math.round(r + 4));
      mountHandle.host.style.width = `${w}px`; mountHandle.host.style.height = `${h}px`;
      mountHandle.host.style.setProperty('--oasis-piano-pad', `${padX}px`);
      ringCtrl?.resize(w + 4, h + 4, r + 1, true); livingStage?.resize(w, h);
      const commitCanvases = () => {
        canvasResizeTimer = null;
        if (!mountHandle?.host.isConnected || !card.isConnected) return;
        if (!initial && !checkYield) syncYieldState(topStack?.isConnected ? topStack : card, ctx);
        // syncSize checks the backing store itself. A height-only event can follow an uncommitted width change.
        pianoEngine?.syncSize(w, padX); pianoEngine?.drawIfDirty();
        syncBeamCanvasGeometry();
      };
      clearCanvasResizeTimer();
      if (initial || typeof setTimeout !== 'function') commitCanvases();
      else {
        if (pianoCanvas) pianoCanvas.style.width = `${w}px`;
        if (beamCanvas && beamEngine) { const p = beamEngine.getPadPx(); beamCanvas.style.width = `${w + p * 2}px`; beamCanvas.style.height = `${h + p * 2}px`; }
        canvasResizeTimer = setTimeout(commitCanvases, 96);
      }
    }
  };

  const syncEngines = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const parked = ctx.doc.hidden || mountHandle?.host.style.display === 'none';
    const visSuppressed = parked || isStageVisualSuppressed(s);
    const audioMuted = parked || isAudioSuppressed(s.config.sensory, s.isScreenMirrored) || awaitingSound(ctx);
    const isDark = ctx.isDark();
    applyShadowScheme(mountHandle?.host, isDark);
    const tokens = s.config.theme.applyToHost ? (s.compiledTheme?.tokens ?? null) : null;
    const pct = s.activeConversation?.context.usagePct ?? 0;
    const focusCard = ctx.anchors.findOuterComposerCard?.() ?? observedCard;
    const { domRunning, domTaskCount, isWorking, orbMode } = resolveComposerLiveActivity(ctx, s, focusCard);
    lastDomRunning = domRunning; lastDomTaskCount = domTaskCount; lastIsWorking = isWorking;
    const accentHex = tokens?.accent.primary ?? resolveNativeAccentHex(ctx.doc, ctx.win, isDark);
    const orbCoreHex = tokens?.beamOrb.orbCore ?? accentHex;
    const pianoInteractive = !visSuppressed && s.config.sensory.pianoMode === 'piano';
    const runnerInteractive = !visSuppressed && (s.config.sensory.pianoMode === 'melodyhop' || s.config.sensory.pianoMode === 'band' || s.config.sensory.pianoMode === 'duel' || s.config.sensory.pianoMode === 'cyberrun' || isExtraStageMode(s.config.sensory.pianoMode));
    const borderless = !visSuppressed && s.config.sensory.pianoMode !== 'off' && s.config.sensory.pianoMode !== 'piano';
    const effectiveThemeSlug = s.config.theme.applyToHost ? s.config.theme.preset : 'atelier';
    pianoCanvas?.setAttribute('data-interactive', pianoInteractive ? '1' : runnerInteractive ? 'runner' : '0');
    pianoCanvas?.setAttribute('data-borderless', borderless ? '1' : '0');

    audioEngine?.updateConfig({
      timbre: s.config.sensory.acousticEngine, scale: s.config.sensory.harmonicScale, volume: s.config.sensory.volume, muted: audioMuted,
      ambientMode: s.config.sensory.ambientSoundscape ?? 'off', ambientVolume: s.config.sensory.ambientVolume ?? 0.28,
      ambientMuted: visSuppressed || s.config.sensory.muted || awaitingSound(ctx, 'ambient'),
      nativeRelay: s.config.sensory.nativeAudioBridge ? ctx.bridge.nativeAudioRelay ?? null : null,
    });

    const cf = s.config.theme.params.composerFocusStyle ?? 'auto', showRing = Boolean(ringCtrl && !visSuppressed && mountHandle?.host.style.display !== 'none' && (cf === 'ring' || (cf === 'auto' && s.config.theme.perimeterRingEnabled)));
    const bandTel = resolveStageBandTelemetry(s, domRunning || isWorking, domTaskCount);
    pianoEngine?.updateConfig({
      mode: visSuppressed ? 'off' : s.config.sensory.pianoMode, themeSlug: effectiveThemeSlug, isDark, accentHex,
      paletteOverride: tokens ? pianoPaletteFromThemeTokens(tokens.piano, isDark, effectiveThemeSlug) : undefined,
      contextPct: pct, muted: visSuppressed, aiWorking: isWorking, orbMode,
      locale: ctx.getLocale?.() ?? s.config.locale.locale, activeWorkers: bandTel.activeWorkers, tokensPerSec: bandTel.tokensPerSec,
      ringActive: showRing && lastLiftPx === 0,
    });

    const wantBeam = (lastWantBeam = s.config.theme.borderBeamEnabled && !visSuppressed);
    const beamThemeStops = tokens ? tokens.beamOrb.stops.map((hx) => [...hexToRgbUnit(hx), 1] as const) : undefined;
    if (wantBeam && shellEl && observedCard) {
      if (!beamEngine) {
        if (!beamCanvas) {
          beamCanvas = ctx.doc.createElement('canvas'); beamCanvas.className = 'oasis-beam-canvas';
          typeof shellEl.prepend === 'function' ? shellEl.prepend(beamCanvas) : shellEl.appendChild(beamCanvas);
        }
        beamEngine = new WebGLBorderBeamEngine(ctx.clock, 'stage-border-beam', (fb) => {
          beamAttached = !fb;
          shellEl?.setAttribute('data-beam-active', lastWantBeam && lastIsWorking && beamAttached ? '1' : '0');
        });
        beamAttached = beamEngine.attach(beamCanvas, observedCard);
        syncBeamCanvasGeometry();
      } else beamEngine.resume();
      beamEngine.update({
        active: isWorking, paletteKey: s.config.theme.borderBeamPalette, quotaTone: resolveQuotaTone(s.quota ?? s.telemetry?.quota),
        speedScale: s.config.theme.borderBeamSpeed, isDark, accentRgb: hexToRgbUnit(orbCoreHex), themeStops: beamThemeStops,
      });
    } else beamEngine?.suspend();
    shellEl?.setAttribute('data-beam-active', wantBeam && isWorking && beamAttached ? '1' : '0');

    if (s.config.theme.applyToHost && ((showRing && observedCard === focusCard) || cf === 'none')) ctx.doc.documentElement?.setAttribute?.('data-oasis-ring', showRing ? '1' : 'none'); else ctx.doc.documentElement?.removeAttribute?.('data-oasis-ring');
    if (ringCtrl) {
      ringCtrl.element.style.display = showRing ? '' : 'none';
      if (showRing) {
        const used = s.activeConversation ? formatCompactTokens(s.activeConversation.context.totalTokens) : '0', max = s.activeConversation ? formatCompactTokens(s.activeConversation.context.maxTokens) : '512K';
        const ringMood = !domRunning && s.activeConversation?.isWaitingUser ? 'waiting' : isWorking ? 'working' : 'idle', contextLabel = typeof ctx.t === 'function' ? ctx.t('oasis.telemetry.context') : 'Context';
        const flat = cf !== 'ring' && Boolean(s.config.theme.applyToHost && resolveSurfaceStyle(s.config.theme.params.surfaceStyle, s.config.theme.params.flatBorderless, s.config.theme.preset) === 'flat');
        composerFocused = Boolean(focusCard && ctx.doc.activeElement && focusCard.contains?.(ctx.doc.activeElement) && (typeof ctx.doc.hasFocus !== 'function' || ctx.doc.hasFocus()));
        const ringStops = tokens ? (ringMood === 'waiting' ? ([tokens.status.warning, tokens.syntax.number, tokens.status.warning, tokens.beamOrb.stops[1]] as const) : ([tokens.beamOrb.stops[2], tokens.beamOrb.stops[0], tokens.beamOrb.stops[1], tokens.beamOrb.stops[3]] as const)) : undefined;
        ringCtrl.update({ pct, usedLabel: used, limitLabel: max, contextLabel, themeSlug: effectiveThemeSlug, isDark, accentHex, beamStops: ringStops, pianoActive: pianoInteractive, hideComet: !visSuppressed && (s.config.sensory.pianoMode !== 'off' || ringMood === 'working' || ringMood === 'waiting'), flat, focused: composerFocused, mood: ringMood, tokensPerSec: ringMood === 'working' ? bandTel.tokensPerSec : 0 });
      }
    }

    livingStage?.update({
      entityMode: visSuppressed ? 'off' : s.config.sensory.entityMode, instrumentArchetype: s.config.sensory.instrumentArchetype,
      origamiForm: s.config.sensory.origamiForm, species: resolveCompanionSpeciesId(s.config.sensory.activeEntityPackId, s.species ?? 'nyx'),
      companions: s.companions ?? [], spriteTier: s.config.sensory.spriteTier, petScale: s.petScale ?? 2,
      formation: s.formation ?? 'topPlayground', visualizerMode: visSuppressed ? 'off' : s.config.sensory.pianoMode,
      contextPct: pct, orbMode, muted: visSuppressed, isDark, accentHex, accentRgb: hexToRgb255(orbCoreHex),
      status: (!domRunning && s.activeConversation?.isWaitingUser) || orbMode === 'breathing' ? 'waiting'
        : orbMode === 'error' ? 'error' : orbMode === 'done' ? 'complete'
        : orbMode === 'searching' ? 'reading' : isWorking ? 'working' : 'idle',
      socialTheater: s.config.sensory.socialTheater, terrariumProps: s.config.sensory.terrariumProps,
      crowns: s.config.sensory.crowns, milestoneTheme: 'terrarium', dailyPrompts: s.focus?.turnsCompleted ?? 0,
      locale: ctx.getLocale?.() ?? s.config.locale.locale, leftMarginPx, rightMarginPx,
      entityPack: s.entityPack ?? null, desktopPetArt: s.desktopPetArt ?? null,
      desktopPetPoses: s.desktopPetPoses ?? null, desktopPetStyle: s.config.desktopPet.style, subagents: [],
    });

    inputCtrl.sync(ctx, s, visSuppressed, audioMuted, isWorking);
    const nextReservePx = computeReservePx(ctx);
    if (nextReservePx !== lastReservePx || (nextReservePx > 0 && !hasActiveStageBottomReserve(ctx.doc))) syncStageReserve(ctx);
  };

  const mountDom = (ctx: StageRuntimeContext, card = ctx.anchors.findComposerCard()) => {
    if (!card) return;
    observedCard = card;
    const parent = ctx.anchors.findUnclippedOverlayHost(card);
    mountHandle = ctx.anchors.mountShadowHost('composer-stage', parent, { css: STAGE_OVERLAY_CSS });

    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => { const n = ctx.doc.createElement(tag); n.className = cls; return n; };
    shellEl = el('div', 'oasis-stage-shell'); beamCanvas = null;
    const pianoWrap = el('div', 'oasis-piano-wrap'), ringWrap = el('div', 'oasis-ring-wrap'), livingWrap = el('div', 'oasis-living-wrap');
    pianoCanvas = el('canvas', 'oasis-piano-canvas'); pianoCanvas.style.height = `${PIANO_CANVAS_HEIGHT}px`; pianoWrap.appendChild(pianoCanvas);
    ringCtrl = new PerimeterRingController(ctx.doc, 'composer'); ringWrap.appendChild(ringCtrl.element);
    livingStage = new LivingStageEngine(ctx.doc, { onPulse: (evt) => ctx.dispatchPulse(evt) }, ctx.clock); livingWrap.appendChild(livingStage.element);
    shellEl.append(ringWrap, pianoWrap, livingWrap); mountHandle.container.appendChild(shellEl);

    audioEngine = new OasisAudioEngine();
    registerDefaultVisualizers(); pianoEngine = new PianoVisualizerEngine(ctx.clock, 'stage-piano');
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
        const pulse = isMusicalAction
          ? { kind: 'key' as const, xRatio, midi: noteMidi, intensity: action === 'catch' || action === 'clash' || action === 'solo' || action === 'encore' ? 0.84 : action === 'chime' || action === 'strike' ? 0.72 : action === 'glide' ? 0.52 : 0.62, bypassQuantize: true, notes: hopNotes }
          : { kind: 'key' as const, xRatio, midi: noteMidi, intensity: action === 'dash' ? 0.56 : 0.44 };
        audioEngine?.triggerPulse(pulse, st.config.sensory.pianoMode, (st.activeConversation?.context.usagePct ?? 10) / 100);
        livingStage?.setTypingGaze(xRatio);
      },
      onBandBeat: (beat) => {
        if (!lastCtx) return;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastUserKeyAt < 560) return;
        const st = lastCtx.getState();
        if (st.config.sensory.pianoMode !== 'band' || isStageVisualSuppressed(st) || isAudioSuppressed(st.config.sensory, st.isScreenMirrored) || awaitingSound(lastCtx)) return;
        if (typeof lastCtx.doc.hasFocus === 'function' && lastCtx.doc.hasFocus() === false) return;
        const notes = beat.bonusMidi !== undefined
          ? [{ midi: beat.midi, durationMs: beat.durationMs, vel: beat.intensity }, { midi: beat.bonusMidi, durationMs: beat.durationMs + 60, vel: beat.intensity * 0.78 }]
          : [{ midi: beat.midi, durationMs: beat.durationMs, vel: beat.intensity }];
        audioEngine?.triggerPulse({ kind: 'key', xRatio: beat.xRatio, midi: beat.midi, intensity: beat.intensity, bypassQuantize: true, notes }, 'band', (st.activeConversation?.context.usagePct ?? 10) / 100, now);
      },
    });
    alignOverlayToCard(card, ctx, true);
    syncEngines(ctx);
  };

  const previewer: MelodyPreviewController = {
    preview: (id) => inputCtrl.preview(id), stop: () => inputCtrl.stopPreview(),
    isPreviewing: () => inputCtrl.isPreviewing(), getProgress: () => inputCtrl.getProgress(),
  };
  const syncCardMount = (card: HTMLElement | null, ctx: StageRuntimeContext, syncAll: boolean, checkYield = false) => {
    lastCtx = ctx;
    if (!card) {
      if (!observedCard?.isConnected || !mountHandle?.host.isConnected) teardownStageDom();
      else if (mountHandle.host.style.display !== 'none') {
        clearCanvasResizeTimer(); lastCardW = 0; lastSizeKey = '';
        if (shellEl?.getAttribute('data-yielded') === '1') { shellEl.setAttribute('data-yielded', '0'); ctx.bridge.emit?.({ event: 'stageYield', yielded: false }); }
        mountHandle.host.style.display = 'none'; syncEngines(ctx);
      }
      return;
    }
    if (!mountHandle?.host.isConnected) { teardownStageDom(); mountDom(ctx, card); return; }
    if (mountHandle.host.style.display === 'none') { mountHandle.host.style.display = ''; syncAll = true; }
    if (card !== observedCard || !observedCard?.isConnected) {
      observedCard = card; pianoEngine?.setObserveTarget(card); beamEngine?.setObserveTarget(card);
      lastPosKey = ''; lastSizeKey = ''; alignOverlayToCard(card, ctx, true); syncEngines(ctx);
      return;
    }
    alignOverlayToCard(card, ctx, checkYield);
    if (syncAll) syncEngines(ctx);
  };
  const onVisibility = () => { if (lastCtx && mountHandle) syncEngines(lastCtx); };
  return {
    id: 'composerStage',
    shouldEnable: needsAnyStageVisual,
    mount(ctx) { lastCtx = ctx; registerPreviewer?.(previewer); mountDom(ctx); ctx.doc.addEventListener?.('visibilitychange', onVisibility); },
    update(ctx) { syncCardMount(ctx.anchors.findComposerCard(), ctx, true); },
    onCardResize(card, ctx) { syncCardMount(card, ctx, false, false); },
    onRemountCheck(ctx, meta) {
      lastCtx = ctx;
      const card = ctx.anchors.findComposerCard();
      if (card && card === observedCard && mountHandle?.host.isConnected && mountHandle.host.style.display !== 'none') {
        alignOverlayToCard(card, ctx, Boolean(meta?.obstructionChanged));
        const st = ctx.getState(), pm = st.config.sensory.pianoMode, act = resolveComposerLiveActivity(ctx, st, ctx.anchors.findOuterComposerCard?.() ?? card);
        const reduced = Boolean(ctx.win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches), hasFocus = typeof ctx.doc.hasFocus !== 'function' || ctx.doc.hasFocus();
        const cr = card.getBoundingClientRect?.(), inView = !cr || (cr.bottom > 0 && cr.top < (ctx.win.innerHeight || 9999));
        const loopVis = pm === 'band' || pm === 'melodyhop' || pm === 'duel' || pm === 'cyberrun' || isExtraStageMode(pm);
        const needsClock = loopVis || (st.config.theme.borderBeamEnabled && beamAttached) || (hasFocus && st.config.sensory.entityMode === 'instrument' && st.config.sensory.instrumentArchetype === 'progress-orb');
        const wake = act.isWorking && !reduced && inView && needsClock && !ctx.clock.hidden && !isStageVisualSuppressed(st) && shellEl?.getAttribute('data-yielded') !== '1' && (!ctx.clock.isRunning() || (loopVis && pianoEngine && !pianoEngine.isAnimating()));
        if (act.domRunning !== lastDomRunning || act.domTaskCount !== lastDomTaskCount || wake) syncEngines(ctx);
        else if (computeReservePx(ctx) > 0 && (lastReservePx <= 0 || !hasActiveStageBottomReserve(ctx.doc))) syncStageReserve(ctx);
        return;
      }
      syncCardMount(card, ctx, false, Boolean(meta?.obstructionChanged));
    },
    onPulse(evt: VisualizerPulseEvent, ctx) {
      if (evt.kind === 'key' || evt.kind === 'melodyStep' || evt.kind === 'send') lastUserKeyAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const s = ctx.getState();
      audioEngine?.triggerPulse(evt, s.config.sensory.pianoMode, (s.activeConversation?.context.usagePct ?? 10) / 100);
      pianoEngine?.pulse(evt);
      if (evt.kind === 'key' || evt.kind === 'melodyStep' || evt.kind === 'send') ringCtrl?.pulse(typeof evt.xRatio === 'number' ? evt.xRatio : 0.5);
    },
    onTypingColumn(xRatio) { livingStage?.setTypingGaze(xRatio); },
    onHookMood(mood, caption) { livingStage?.triggerHookMood(mood, caption); pianoEngine?.triggerHookEvent(mood, caption); },
    onRingSpotlight(active) { ringCtrl?.setSpotlight(active); },
    dispose() { lastCtx?.doc.removeEventListener?.('visibilitychange', onVisibility); registerPreviewer?.(null); teardownStageDom(); lastCtx = null; },
  };
}
