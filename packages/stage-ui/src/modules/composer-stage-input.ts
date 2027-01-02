import type { PianoMelodyTrack } from '@agy-oasis/protocol';
import {
  MELODY_TRACKS,
  MelodySequencer,
  StreamVelocitySensor,
  VerifiedSendDetector,
  composerHasDraftContent,
  hasOpenAutocompletePopup,
  isComposingEvent,
  isMelodyTypingKey,
  mapKeyToSpatialPulse,
  matchesHostSendShortcut,
  type MelodyProgress,
  type VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import type { StageRuntimeContext, StageState } from '../types.js';
import { wantsAmbient } from '../stage-audio.js';

const COMPOSER_TARGET_SELECTOR =
  '[data-testid="agent-input-box"], .surface-composer-card, [data-composer-card], [role="textbox"][contenteditable="true"]';

export interface MelodyPreviewController {
  preview: (trackId?: PianoMelodyTrack) => void;
  stop: () => void;
  isPreviewing: () => boolean;
  getProgress: () => MelodyProgress;
}

export interface ComposerStageInputController {
  readonly melody: MelodySequencer;
  sync: (ctx: StageRuntimeContext, state: StageState, visSuppressed: boolean, audioMuted: boolean, activeOverride?: boolean) => void;
  preview: (trackId?: PianoMelodyTrack) => void;
  stopPreview: () => void;
  isPreviewing: () => boolean;
  getProgress: () => MelodyProgress;
  dispose: () => void;
}

function findComposerTarget(target: EventTarget | null): Element | null {
  if (!target || typeof (target as Element).closest !== 'function') return null;
  const el = target as Element;
  if (typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement && el.type === 'password') return null;
  return el.closest(COMPOSER_TARGET_SELECTOR);
}

/**
 * Coordinates composer typing acoustics & visuals across English and CJK IME composition:
 * - Dual typing mode (`melody`: key-independent Masterpiece Melody Sequencer; `keymap`: chromatic QWERTY)
 * - Triggers during active IME (`isComposing` / `key === 'Process'` / `keyCode === 229`) via physical `e.code`
 * - `compositionend` fallback with 45ms keydown dedupe (handles mouse-clicked candidates / dictation with 0% double-fire)
 * - 50ms post-`compositionend` send guard preventing IME Enter commit from firing send arpeggio
 * - Passive `pointerdown` WebAudio AudioContext unlock + `StreamVelocitySensor` AI token pulse.
 */
export function createComposerStageInputController(opts: {
  onUnlockAudio: () => void;
  onYieldCheck: () => void;
  onPreviewStateChange?: () => void;
  onComposerFocusChange?: (focused: boolean) => void;
}): ComposerStageInputController {
  const melody = new MelodySequencer('clair-de-lune');
  const sendDetector = new VerifiedSendDetector(24);
  const streamSensor = new StreamVelocitySensor();

  let lastCtx: StageRuntimeContext | null = null;
  melody.setOnTrackAdvance((nextTrack) => {
    const ctx = lastCtx;
    if (!ctx) return;
    ctx.patchConfig({ sensory: { pianoMelodyTrack: nextTrack } });
    const title = ctx.t(MELODY_TRACKS[nextTrack]?.i18nKey ?? 'oasis.piano.melodyTrack');
    ctx.toast(`${ctx.t('oasis.piano.nowPlaying')}: ${title}`, 'info', 2800);
  });
  let boundDoc: Document | null = null;
  let boundWin: Window | null = null;
  let keyListener: ((e: KeyboardEvent) => void) | null = null;
  let unlockOnly = false;
  let yieldOnly = false;
  let compStartListener: ((e: CompositionEvent) => void) | null = null;
  let compEndListener: ((e: CompositionEvent) => void) | null = null;
  let pointerListener: ((e: PointerEvent) => void) | null = null;
  let focusListener: ((e: FocusEvent) => void) | null = null;
  let winBlurListener: (() => void) | null = null;
  let winFocusListener: (() => void) | null = null;
  let streamMO: MutationObserver | null = null;
  let streamTarget: Element | null = null;
  let yieldRaf: number | null = null;
  let lastKeyAt = 0;
  let lastGazeAt = 0;
  let lastTriggeredKeydownAt = 0;
  let lastCompositionEndAt = 0;

  const stopPreview = () => {
    const was = melody.isPreviewing();
    melody.stopPreview();
    if (was) opts.onPreviewStateChange?.();
  };

  const emitPulse = (ctx: StageRuntimeContext, pulse: VisualizerPulseEvent, now: number, isRepeat = false) => {
    if (isRepeat && now - lastKeyAt < 55) return;
    lastKeyAt = now;
    opts.onUnlockAudio();
    ctx.dispatchPulse(pulse);
    if (typeof pulse.xRatio === 'number' && now - lastGazeAt >= 900) {
      lastGazeAt = now;
      ctx.dispatchTypingColumn(pulse.xRatio);
    }
  };

  const scheduleYieldCheck = () => {
    if (yieldRaf === null && typeof requestAnimationFrame === 'function') {
      yieldRaf = requestAnimationFrame(() => {
        yieldRaf = null;
        opts.onYieldCheck();
      });
    }
  };

  const unbindInputListeners = () => {
    sendDetector.cancel();
    if (yieldRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(yieldRaf);
    yieldRaf = null;
    if (boundDoc) {
      if (keyListener) boundDoc.removeEventListener('keydown', keyListener, { capture: true });
      if (compStartListener) boundDoc.removeEventListener('compositionstart', compStartListener, { capture: true });
      if (compEndListener) boundDoc.removeEventListener('compositionend', compEndListener, { capture: true });
      if (pointerListener) boundDoc.removeEventListener('pointerdown', pointerListener, { capture: true });
      if (focusListener) {
        boundDoc.removeEventListener('focusin', focusListener, { capture: true });
        boundDoc.removeEventListener('focusout', focusListener, { capture: true });
      }
    }
    if (boundWin && typeof boundWin.removeEventListener === 'function') {
      if (winBlurListener) boundWin.removeEventListener('blur', winBlurListener);
      if (winFocusListener) boundWin.removeEventListener('focus', winFocusListener);
    }
    keyListener = null;
    compStartListener = null;
    compEndListener = null;
    pointerListener = null;
    focusListener = null;
    winBlurListener = null;
    winFocusListener = null;
    const wasBound = Boolean(boundDoc || boundWin);
    boundDoc = null;
    boundWin = null;
    if (wasBound) opts.onComposerFocusChange?.(false);
  };

  const bindInputListeners = (doc: Document, win?: Window | null) => {
    if (keyListener && boundDoc === doc) return;
    unbindInputListeners();
    boundDoc = doc;
    boundWin = win ?? doc.defaultView ?? null;

    keyListener = (e: KeyboardEvent) => {
      const ctx = lastCtx;
      if (!ctx) return;
      const composer = findComposerTarget(e.target);
      if (unlockOnly || yieldOnly) {
        if (unlockOnly) opts.onUnlockAudio();
        if (composer) {
          const k = e.key;
          if (k === '/' || k === '@' || k === 'Escape' || k === 'Enter' || k === 'Tab' || k === 'Backspace' || k === ' ' || k === 'Delete' || k === 'ArrowLeft' || k === 'ArrowRight') {
            scheduleYieldCheck();
          }
        }
        return;
      }
      if (!composer) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const s = ctx.getState();
      const typingMode = s.config.sensory.pianoTypingMode ?? 'melody';
      melody.setTrack(s.config.sensory.pianoMelodyTrack ?? 'clair-de-lune');
      melody.setLoopMode(s.config.sensory.pianoMelodyLoop ?? 'repeat');

      const composing = isComposingEvent(e);
      const isSendShortcut =
        !composing &&
        now - lastCompositionEndAt > 50 &&
        matchesHostSendShortcut(e, s.sendShortcut ?? 'enter') &&
        !hasOpenAutocompletePopup(ctx.doc);

      const throttledRepeat = Boolean(e.repeat) && now - lastKeyAt < 55;
      let pulse: VisualizerPulseEvent | null = null;
      if (!throttledRepeat) {
        if (typingMode === 'melody') {
          if (e.code === 'Backspace') {
            stopPreview();
            pulse = melody.backspacePulse();
          } else if (!isSendShortcut && isMelodyTypingKey(e)) {
            stopPreview();
            pulse = melody.nextStep(now);
          }
        } else if (!isSendShortcut) {
          pulse = mapKeyToSpatialPulse(e, { allowComposing: true });
          if (pulse) stopPreview();
        }
      }

      if (pulse) {
        lastTriggeredKeydownAt = now;
        emitPulse(ctx, pulse, now, Boolean(e.repeat));
      }

      if (isSendShortcut) {
        stopPreview();
        const editor = ctx.anchors.findComposerEditor(composer);
        const preDraft = composerHasDraftContent(composer, editor);
        sendDetector.scheduleCheck(
          preDraft,
          () => !composerHasDraftContent(composer, lastCtx?.anchors.findComposerEditor(composer) ?? null),
          () => lastCtx?.dispatchPulse({ kind: 'send', intensity: 1.0 }),
        );
      }

      const k = e.key;
      if (k === '/' || k === '@' || k === 'Escape' || k === 'Enter' || k === 'Tab' || k === 'Backspace' || k === ' ' || k === 'Delete' || k === 'ArrowLeft' || k === 'ArrowRight') {
        scheduleYieldCheck();
      }
    };

    compStartListener = (e: CompositionEvent) => {
      if (findComposerTarget(e.target)) stopPreview();
    };

    compEndListener = (e: CompositionEvent) => {
      const ctx = lastCtx;
      if (!ctx || unlockOnly || yieldOnly) return;
      const composer = findComposerTarget(e.target);
      if (!composer) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      lastCompositionEndAt = now;
      scheduleYieldCheck();
      if (!(e.data || '').trim() || now - lastTriggeredKeydownAt <= 45) return;

      const s = ctx.getState();
      const typingMode = s.config.sensory.pianoTypingMode ?? 'melody';
      melody.setTrack(s.config.sensory.pianoMelodyTrack ?? 'clair-de-lune');
      melody.setLoopMode(s.config.sensory.pianoMelodyLoop ?? 'repeat');
      stopPreview();
      const pulse: VisualizerPulseEvent =
        typingMode === 'melody'
          ? melody.nextStep(now)
          : { kind: 'key', xRatio: 0.5, isBlack: false, midi: 64, special: null, intensity: 0.9 };
      lastTriggeredKeydownAt = now;
      emitPulse(ctx, pulse, now, false);
    };

    pointerListener = (e: PointerEvent) => {
      if (!yieldOnly && (unlockOnly || findComposerTarget(e.target))) opts.onUnlockAudio();
    };

    focusListener = (e: FocusEvent) => {
      if (e.type === 'focusin') {
        const hit = Boolean(findComposerTarget(e.target));
        opts.onComposerFocusChange?.(hit);
        if (hit) scheduleYieldCheck();
      } else if (findComposerTarget(e.target)) {
        if (!findComposerTarget(e.relatedTarget)) opts.onComposerFocusChange?.(false);
        scheduleYieldCheck();
      }
    };

    doc.addEventListener('keydown', keyListener, { passive: true, capture: true });
    doc.addEventListener('compositionstart', compStartListener, { passive: true, capture: true });
    doc.addEventListener('compositionend', compEndListener, { passive: true, capture: true });
    doc.addEventListener('pointerdown', pointerListener, { passive: true, capture: true });
    doc.addEventListener('focusin', focusListener, { passive: true, capture: true });
    doc.addEventListener('focusout', focusListener, { passive: true, capture: true });
    if (boundWin && typeof boundWin.addEventListener === 'function') {
      winBlurListener = () => { opts.onComposerFocusChange?.(false); };
      winFocusListener = () => {
        const outer = lastCtx?.anchors.findOuterComposerCard?.() ?? lastCtx?.anchors.findComposerCard?.();
        const hit = Boolean(doc.activeElement && (findComposerTarget(doc.activeElement) || outer?.contains?.(doc.activeElement)));
        opts.onComposerFocusChange?.(hit);
      };
      boundWin.addEventListener('blur', winBlurListener);
      boundWin.addEventListener('focus', winFocusListener);
    }
  };

  let lastPreviewScene = '';
  let lastPreviewPianoMode = '';

  return {
    melody,
    sync(ctx, s, visSuppressed, audioMuted, activeOverride) {
      lastCtx = ctx;
      const curScene = s.config.scene;
      const curPianoMode = s.config.sensory.pianoMode;
      if (
        melody.isPreviewing() &&
        (audioMuted || visSuppressed || (lastPreviewScene && curScene !== lastPreviewScene) || (lastPreviewPianoMode && curPianoMode !== lastPreviewPianoMode))
      ) {
        stopPreview();
      }
      lastPreviewScene = curScene;
      lastPreviewPianoMode = curPianoMode;
      melody.setTrack(s.config.sensory.pianoMelodyTrack ?? 'clair-de-lune');
      melody.setLoopMode(s.config.sensory.pianoMelodyLoop ?? 'repeat');
      const cf = s.config.theme.params.composerFocusStyle ?? 'auto';
      const ringOn = cf === 'ring' || (cf === 'auto' && s.config.theme.perimeterRingEnabled);
      const wantKeys =
        (!visSuppressed && (s.config.sensory.pianoMode !== 'off' || ringOn)) ||
        (!audioMuted && s.config.sensory.acousticEngine !== 'off');
      unlockOnly = !wantKeys && !visSuppressed && wantsAmbient(s.config.sensory);
      yieldOnly = !wantKeys && !unlockOnly && !visSuppressed && s.config.sensory.entityMode !== 'off';
      if (wantKeys || unlockOnly || yieldOnly) bindInputListeners(ctx.doc, ctx.win);
      else unbindInputListeners();

      const wantStream = !visSuppressed && s.config.sensory.pianoMode !== 'off' && Boolean(activeOverride ?? s.activeConversation?.isActive);
      const view = wantStream ? (ctx.anchors.findConversationView?.() ?? null) : null;
      if (wantStream && view && typeof MutationObserver === 'function') {
        if (!streamMO || streamTarget !== view) {
          streamMO?.disconnect();
          streamTarget = view;
          streamMO = new MutationObserver((records) => {
            if (!lastCtx) return;
            const pulse = streamSensor.processRecords(records, lastCtx.getState().activeConversation?.conversationId ?? '', performance.now());
            if (pulse) lastCtx.dispatchPulse(pulse);
          });
          streamMO.observe(view, { childList: true, characterData: true, subtree: true });
        }
      } else if (streamMO) { streamMO.disconnect(); streamMO = null; streamTarget = null; }
    },
    preview(trackId) {
      const ctx = lastCtx;
      if (!ctx) return;
      const targetTrack = trackId ?? ctx.getState().config.sensory.pianoMelodyTrack ?? 'clair-de-lune';
      melody.setTrack(targetTrack);
      opts.onUnlockAudio();
      melody.previewTrack(targetTrack, (evt) => { lastCtx?.dispatchPulse(evt); }, () => { opts.onPreviewStateChange?.(); });
      opts.onPreviewStateChange?.();
    },
    stopPreview,
    isPreviewing: () => melody.isPreviewing(),
    getProgress: () => melody.getProgress(),
    dispose() { stopPreview(); unbindInputListeners(); streamMO?.disconnect(); streamMO = null; streamTarget = null; streamSensor.reset(); lastCtx = null; },
  };
}
