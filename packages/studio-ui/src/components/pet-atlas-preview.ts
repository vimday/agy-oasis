import type { OasisPetStateAnim } from '@agy-oasis/protocol/browser';
import type { VectorCompanionMood } from '@agy-oasis/sensory-engine';
import type { StudioPetSpriteSheet } from '../types.js';
import type { ResolvedPetAtlas } from './pet-card-helpers.js';
import type { StagePointer } from './pet-stage-motion.js';

export interface PreviewPointer extends StagePointer { onMove?: () => void }
export interface PreviewSheet extends StudioPetSpriteSheet {
  readonly pointer?: PreviewPointer;
  readonly optionalRows?: boolean;
  readonly reviewFallback?: StudioPetSpriteSheet;
}

// Sector zero points up, then clockwise. Match PetActionMachine's dead zone
// and hysteresis, including the boundary between look2[7] and look1[0].
export function lookSector({ x, y, over }: StagePointer, previous?: number): number | undefined {
  if (!over || !Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < (previous == null ? .18 : .11)) return;
  const angle = Math.atan2(x, -y) * 8 / Math.PI;
  if (previous != null && Math.abs((angle - previous + 40) % 16 - 8) < .68) return previous;
  return (Math.sign(angle) * Math.round(Math.abs(angle)) + 16) % 16;
}

// Validate optional rows once per decoded image. A missing or unreadable
// canvas must leave the normal idle and working strips usable.
export function visibleCells(image: HTMLImageElement, sheet: StudioPetSpriteSheet) {
  const { cols, rows, frameWidth: w, frameHeight: h } = sheet;
  if (!w || !h || image.naturalWidth !== w * cols || image.naturalHeight !== h * rows) return;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = cols * 16;
    canvas.height = rows * 16;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const cells = new Uint8Array(rows * cols);
    for (let p = 0; p < data.length / 4; p++) {
      if (data[p * 4 + 3] >= 64) cells[Math.floor(p / (cols * 256)) * cols + Math.floor(p / 16) % cols] = 1;
    }
    return (row: number, start: number, frames: number) =>
      row >= 0 && row < rows && start >= 0 && start + frames <= cols &&
      cells.subarray(row * cols + start, row * cols + start + frames).every(Boolean);
  } catch { return; }
}

export function resolveStudioSpriteSheet(
  atlas: ResolvedPetAtlas | null, mood: VectorCompanionMood, strolling: boolean, dancing: boolean, pointer?: PreviewPointer,
): PreviewSheet | null {
  if (!atlas) return null;
  const states = Object.fromEntries(Object.entries(atlas.states).map(([k, v]) => [k.toLowerCase(), v]));
  const active = mood === 'reading' ? 'working' : mood;
  const happy = active === 'complete' || (dancing && !['working', 'error', 'waiting'].includes(active));
  const st = (strolling ? states.walkright ?? states.walk ?? states.happy
    : happy ? states.happy ?? states.excited : states[active]) ?? states.idle;
  if (!st) return null;
  const look = atlas.cols === 8 && atlas.rows === 11 && states.idle &&
    [states.look1, states.look2].every((s, i) => s?.row === 9 + i && s.frames === 8 && !s.startCol && !s.flipX);
  const strip = (s: OasisPetStateAnim): StudioPetSpriteSheet => ({
    url: atlas.url, cols: atlas.cols, rows: atlas.rows,
    row: s.row, startCol: s.startCol ?? 0, frames: s.frames, fps: s.fps,
    frameWidth: atlas.frameWidth, frameHeight: atlas.frameHeight,
    flipX: s.flipX ?? (strolling && !states.walkright && s === states.walk && atlas.facing === 'left'),
    loop: s.mode, blendMode: atlas.blendMode,
  });
  const review = !strolling && mood === 'reading' && states.review;
  return {
    ...strip(review || st),
    optionalRows: Boolean(look || states.review),
    reviewFallback: review ? strip(st) : undefined,
    pointer: look && mood === 'idle' && !strolling && !dancing ? pointer : undefined,
  };
}
