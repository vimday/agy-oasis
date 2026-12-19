import { GRAND_WHITE_MIDI, NUM_WHITE_KEYS, hasBlackAfter } from './piano-palettes.js';

export const PIANO_CANVAS_HEIGHT = 30;
export const BASELINE_BOTTOM_PAD = 1.5;
export const KEY_HEIGHT = 14.5;
export const PAD_X = 18;
export const PIANO_KEYBED_TOP = PIANO_CANVAS_HEIGHT - BASELINE_BOTTOM_PAD - KEY_HEIGHT;
export const PIANO_KEYBED_HEIGHT = KEY_HEIGHT + 2.0;

export interface PianoKeyHit {
  isBlack: boolean;
  whiteIdx: number;
  midi: number;
  xRatio: number;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#6C58C9').replace('#', '');
  const expanded = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = Number.parseInt(expanded, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Exact pointer hit-test against the 35-key architectural Grand Piano geometry (CSS pixels).
 * Tests elevated black keys FIRST, then ivory white keys; returns `null` on outer margins/above keybed.
 */
export function hitTestPianoKey(
  xCss: number,
  yCss: number,
  canvasWidthCss: number,
  padX = PAD_X,
): PianoKeyHit | null {
  const insetX = Math.max(12, Math.round(padX));
  const usableW = Math.max(120, canvasWidthCss - insetX * 2);
  if (xCss < insetX || xCss > insetX + usableW) return null;
  const restBottomY = PIANO_CANVAS_HEIGHT - BASELINE_BOTTOM_PAD;
  const topY = restBottomY - KEY_HEIGHT;
  if (yCss < topY - 1 || yCss > restBottomY + 2.0) return null;

  const keyW = usableW / NUM_WHITE_KEYS;
  const blackW = Math.max(3.0, keyW * 0.60);
  const blackH = 9.0;

  if (yCss <= topY + blackH + 0.8) {
    for (let k = 0; k < NUM_WHITE_KEYS - 1; k++) {
      if (!hasBlackAfter(k)) continue;
      const bx = insetX + (k + 1) * keyW - blackW * 0.5;
      if (xCss >= bx - 0.6 && xCss <= bx + blackW + 0.6) {
        return {
          isBlack: true,
          whiteIdx: k,
          midi: GRAND_WHITE_MIDI[k] + 1,
          xRatio: (k + 1) / NUM_WHITE_KEYS,
        };
      }
    }
  }

  const wIdx = Math.max(0, Math.min(NUM_WHITE_KEYS - 1, Math.floor((xCss - insetX) / keyW)));
  return {
    isBlack: false,
    whiteIdx: wIdx,
    midi: GRAND_WHITE_MIDI[wIdx],
    xRatio: (wIdx + 0.5) / NUM_WHITE_KEYS,
  };
}
