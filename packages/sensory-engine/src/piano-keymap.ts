import type { VisualizerPulseEvent } from './types.js';

export interface SpatialKeyEntry {
  x: number;
  b: 0 | 1;
  m: number;
  sp?: 'space' | 'backspace' | 'enter';
}

/**
 * Authentic GarageBand-style Chromatic QWERTY -> 5-Octave Grand Piano Map (C2=36 .. B6=95):
 * - Home Row (`A..Quote`) -> Middle Concert Ivory White Keys (`C4=60 .. F5=77`)
 * - Staggered Upper Row (`Q, W E, T Y U, O P, [ ] \`) -> Matte Ebony Black Keys
 * - Lower Row (`Z..Slash`) -> Bass/Tenor White Keys (`G2=43 .. B3=59`)
 * - Top Number Row (`1..=`) -> Upper-Treble Mixed Keys (`G5=79 .. G#6=92`)
 */
export const KEY_SPATIAL_MAP: Readonly<Record<string, SpatialKeyEntry>> = Object.freeze({
  Backquote: { x: 0.06, b: 1, m: 39 },
  Digit1: { x: 0.73, b: 0, m: 79 },
  Digit2: { x: 0.74, b: 1, m: 80 },
  Digit3: { x: 0.76, b: 0, m: 81 },
  Digit4: { x: 0.77, b: 1, m: 82 },
  Digit5: { x: 0.79, b: 0, m: 83 },
  Digit6: { x: 0.81, b: 0, m: 84 },
  Digit7: { x: 0.83, b: 1, m: 85 },
  Digit8: { x: 0.84, b: 0, m: 86 },
  Digit9: { x: 0.86, b: 1, m: 87 },
  Digit0: { x: 0.87, b: 0, m: 88 },
  Minus: { x: 0.91, b: 1, m: 90 },
  Equal: { x: 0.94, b: 1, m: 92 },
  Backspace: { x: 0.96, b: 0, m: 76, sp: 'backspace' },

  Tab: { x: 0.36, b: 0, m: 57 },
  KeyQ: { x: 0.37, b: 1, m: 58 },
  KeyW: { x: 0.43, b: 1, m: 61 },
  KeyE: { x: 0.46, b: 1, m: 63 },
  KeyR: { x: 0.50, b: 0, m: 65 },
  KeyT: { x: 0.51, b: 1, m: 66 },
  KeyY: { x: 0.54, b: 1, m: 68 },
  KeyU: { x: 0.57, b: 1, m: 70 },
  KeyI: { x: 0.61, b: 0, m: 72 },
  KeyO: { x: 0.63, b: 1, m: 73 },
  KeyP: { x: 0.66, b: 1, m: 75 },
  BracketLeft: { x: 0.71, b: 1, m: 78 },
  BracketRight: { x: 0.74, b: 1, m: 80 },
  Backslash: { x: 0.77, b: 1, m: 82 },

  CapsLock: { x: 0.39, b: 0, m: 59 },
  KeyA: { x: 0.41, b: 0, m: 60 },
  KeyS: { x: 0.44, b: 0, m: 62 },
  KeyD: { x: 0.47, b: 0, m: 64 },
  KeyF: { x: 0.50, b: 0, m: 65 },
  KeyG: { x: 0.53, b: 0, m: 67 },
  KeyH: { x: 0.56, b: 0, m: 69 },
  KeyJ: { x: 0.59, b: 0, m: 71 },
  KeyK: { x: 0.61, b: 0, m: 72 },
  KeyL: { x: 0.64, b: 0, m: 74 },
  Semicolon: { x: 0.67, b: 0, m: 76 },
  Quote: { x: 0.70, b: 0, m: 77 },
  Enter: { x: 0.95, b: 0, m: 88, sp: 'enter' },
  NumpadEnter: { x: 0.96, b: 0, m: 91, sp: 'enter' },

  KeyZ: { x: 0.13, b: 0, m: 43 },
  KeyX: { x: 0.16, b: 0, m: 45 },
  KeyC: { x: 0.19, b: 0, m: 47 },
  KeyV: { x: 0.21, b: 0, m: 48 },
  KeyB: { x: 0.24, b: 0, m: 50 },
  KeyN: { x: 0.27, b: 0, m: 52 },
  KeyM: { x: 0.30, b: 0, m: 53 },
  Comma: { x: 0.33, b: 0, m: 55 },
  Period: { x: 0.36, b: 0, m: 57 },
  Slash: { x: 0.39, b: 0, m: 59 },

  Space: { x: 0.50, b: 0, m: 60, sp: 'space' },
  ArrowLeft: { x: 0.84, b: 0, m: 86 },
  ArrowUp: { x: 0.91, b: 1, m: 90 },
  ArrowDown: { x: 0.87, b: 0, m: 88 },
  ArrowRight: { x: 0.93, b: 0, m: 91 },
});

export const PURE_MODIFIER_CODES: ReadonlySet<string> = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'Escape',
]);

export const NAVIGATION_KEY_CODES: ReadonlySet<string> = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Home', 'End', 'PageUp', 'PageDown', 'CapsLock', 'Tab', 'Insert', 'Delete',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
]);

export interface KeyEventLike {
  code?: string;
  key?: string;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export function isComposingEvent(e: KeyEventLike): boolean {
  return Boolean(e.isComposing || e.keyCode === 229 || e.key === 'Process');
}

export function isEnterKeyCode(code: string | undefined): boolean {
  return code === 'Enter' || code === 'NumpadEnter';
}

export function isMelodyTypingKey(e: KeyEventLike): boolean {
  const code = e.code || '';
  if (!code || PURE_MODIFIER_CODES.has(code) || NAVIGATION_KEY_CODES.has(code)) return false;
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  if (code === 'Backspace') return false;
  if (isEnterKeyCode(code) && !isComposingEvent(e)) return false;
  return true;
}

export function sharpenToBlackMidi(midi: number): number {
  const pc = ((midi % 12) + 12) % 12;
  if (pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10) return midi;
  if (pc === 4 || pc === 11) return midi - 1;
  return midi + 1;
}

export function mapKeyToSpatialPulse(
  e: KeyEventLike,
  opts?: { allowComposing?: boolean },
): VisualizerPulseEvent | null {
  const composing = isComposingEvent(e);
  if (composing && opts?.allowComposing === false) return null;
  const code = e.code || '';
  if (!code || PURE_MODIFIER_CODES.has(code)) return null;
  const isModEnter = isEnterKeyCode(code) && Boolean(e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
  if ((e.metaKey || e.ctrlKey || e.altKey) && !isModEnter) return null;

  const hit = KEY_SPATIAL_MAP[code];
  if (hit) {
    // Composing Enter confirms IME candidates as a soft key note (special: null);
    // non-composing Enter taps its key on frame 0 and full 6-note arpeggio fires strictly on verified send.
    const special = composing && isEnterKeyCode(code)
      ? null
      : hit.sp === 'space' ? 'space' : hit.sp === 'backspace' ? 'backspace' : null;
    const isBlack = Boolean(hit.b || (e.shiftKey && !hit.sp));
    const midi = e.shiftKey && !hit.sp && !hit.b ? sharpenToBlackMidi(hit.m) : hit.m;
    return {
      kind: 'key',
      xRatio: hit.x,
      isBlack,
      midi,
      special,
      intensity: hit.sp === 'space' ? 0.98 : 0.95,
    };
  }

  let h = 0;
  for (let i = 0; i < code.length; i++) {
    h = (h * 31 + code.charCodeAt(i)) & 0xffff;
  }
  return {
    kind: 'key',
    xRatio: 0.1 + (h % 80) / 100,
    isBlack: Boolean(e.shiftKey),
    special: null,
    intensity: 0.9,
  };
}

export function matchesHostSendShortcut(
  e: KeyEventLike,
  sendShortcut: 'enter' | 'modEnter' = 'enter',
): boolean {
  if (!isEnterKeyCode(e.code)) return false;
  if (e.isComposing || e.keyCode === 229 || e.repeat || e.shiftKey || e.altKey) return false;
  const hasMod = Boolean(e.metaKey || e.ctrlKey);
  return sendShortcut === 'modEnter' ? hasMod : !hasMod;
}

export function composerHasDraftContent(card: Element | null, editor: Element | null): boolean {
  if (editor) {
    const raw =
      editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement
        ? editor.value
        : editor.textContent || '';
    if (raw.trim().length > 0) return true;
  }
  if (card?.querySelector('[data-testid="input-attachment"], [data-testid="attached-context-pill"]')) {
    return true;
  }
  return false;
}

export function hasOpenAutocompletePopup(doc: Document): boolean {
  const menus = doc.querySelectorAll(
    '[data-testid="slash-command-menu"], [data-testid="fastpick"], [data-lexical-typeahead-menu], [role="listbox"], [role="menu"], [data-radix-popper-content-wrapper], .agy-overlay, .agy-fastpick, [data-testid="command-palette"]',
  );
  for (let i = 0; i < menus.length; i++) {
    const m = menus[i] as HTMLElement;
    if (m.offsetParent !== null || (typeof m.getClientRects === 'function' && m.getClientRects().length > 0)) {
      return true;
    }
  }
  return false;
}

/**
 * Verified Send Detector: waits `24ms` after a candidate Enter/Submit click, confirms pre-draft
 * was non-empty and post-editor is cleared, then emits a verified `send` celebration.
 */
export class VerifiedSendDetector {
  private timer: ReturnType<typeof setTimeout> | null = null;
  readonly verifyDelayMs: number;

  constructor(verifyDelayMs = 24) {
    this.verifyDelayMs = verifyDelayMs;
  }

  scheduleCheck(
    hasPreDraft: boolean,
    isPostCleared: () => boolean,
    onVerifiedSend: () => void,
  ): void {
    if (!hasPreDraft) return;
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (isPostCleared()) onVerifiedSend();
    }, this.verifyDelayMs);
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

/**
 * O(1) incremental MutationRecord stream velocity sensor (zero full-page text scans).
 */
export class StreamVelocitySensor {
  private lastCid = '';
  private accumChars = 0;
  private lastProbeAt = 0;

  reset(cid = ''): void {
    this.lastCid = cid;
    this.accumChars = 0;
    this.lastProbeAt = 0;
  }

  processRecords(
    records: readonly MutationRecord[],
    activeCid: string,
    nowMs: number,
  ): VisualizerPulseEvent | null {
    if (activeCid && activeCid !== this.lastCid) {
      this.lastCid = activeCid;
      this.accumChars = 0;
      this.lastProbeAt = nowMs;
      return null;
    }

    let batchChars = 0;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const node = r.target;
      const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
      if (!el?.closest?.('[data-testid="agent-response"], [data-testid="planner-response-text"]')) {
        continue;
      }
      if (r.type === 'characterData') {
        batchChars += 8;
      } else if (r.addedNodes.length > 0 && r.addedNodes.length <= 12) {
        for (let j = 0; j < r.addedNodes.length; j++) {
          const an = r.addedNodes[j];
          const txt = an.nodeType === 3 ? an.nodeValue || '' : an.textContent || '';
          if (txt.length > 0 && txt.length <= 360) batchChars += txt.length;
        }
      }
      if (batchChars >= 260) break;
    }

    if (batchChars <= 0) return null;
    this.accumChars += Math.min(260, batchChars);

    if (nowMs - this.lastProbeAt < 65) return null;
    const dt = Math.max(16, Math.min(500, nowMs - this.lastProbeAt));
    this.lastProbeAt = nowMs;
    const charsPerSec = (this.accumChars * 1000) / dt;
    this.accumChars = 0;
    const intensity = Math.max(0.34, Math.min(1.0, charsPerSec / 260));
    return { kind: 'token', intensity };
  }
}
