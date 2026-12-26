import { useEffect, useState } from 'preact/hooks';
import { companionTake, type VectorCompanionId } from '@agy-oasis/sensory-engine';

export function walkLayout(id: VectorCompanionId) {
  if (id === 'pup') return { cols: 4, rows: 3, fps: 12 };
  if (id === 'golden' || id === 'whale') return { cols: 9, rows: 8, fps: 24 };
  if (id === 'joi' || id === 'rocky') return { cols: 6, rows: 6, fps: 24 };
}

export function walkSheet(id: VectorCompanionId, image: HTMLImageElement, pose?: string) {
  const fit = companionTake(id, image.naturalWidth, image.naturalHeight, pose);
  const layout = fit ? { ...fit, fps: 24 } : walkLayout(id);
  if (!layout) return;
  const { cols, rows, fps } = layout;
  const cell = image.naturalWidth / cols;
  if (!Number.isInteger(cell) || cell < 16 || cell > 512 || image.naturalHeight !== rows * cell) return;
  return { id, image, cell, cols, frames: cols * rows, fps, fit };
}

export type WalkSheet = NonNullable<ReturnType<typeof walkSheet>>;

// Match the desktop renderer's per-frame silhouette check. Sampling once at
// decode checks a small 24 × 24 alpha thumbnail of every cell.
const SIDE = 24;
export function validCells(sheet: WalkSheet, pixels: Uint8ClampedArray) {
  const width = SIDE * sheet.cols;
  for (let i = 0; i < sheet.frames; i++) {
    const origin = SIDE * (i % sheet.cols + Math.floor(i / sheet.cols) * width);
    let visible = 0, clear = 0;
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const alpha = pixels[(origin + y * width + x) * 4 + 3]!;
        if (alpha > 127) visible++;
        if (alpha < 16) clear++;
      }
    }
    if (visible < 4 || clear < Math.floor(SIDE * SIDE / 10)) return false;
  }
  return true;
}

function verifySheet(sheet: WalkSheet) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = SIDE * sheet.cols;
  const h = canvas.height = SIDE * sheet.frames / sheet.cols;
  try {
    const context = canvas.getContext('2d');
    if (!context) return false;
    context.imageSmoothingQuality = 'high';
    context.drawImage(sheet.image, 0, 0, w, h);
    return validCells(sheet, context.getImageData(0, 0, w, h).data);
  } catch { return false; }
}

// Decode only the selected character. An unavailable or corrupt sheet leaves
// its normal interactive portrait in place and never exposes a broken control.
export function useWalkSheet(id: VectorCompanionId, uri?: string, pose?: string) {
  const [loaded, setLoaded] = useState<{ uri: string; sheet: WalkSheet }>();
  useEffect(() => {
    setLoaded(undefined);
    if (!uri || !walkLayout(id) || typeof Image === 'undefined') return;
    if (!uri.startsWith('data:image/webp;base64,') && !uri.startsWith('data:image/png;base64,')
      && !uri.startsWith('/pet-art/' + id + '/walk')) return;
    let alive = true;
    const image = new Image();
    image.onload = () => {
      const sheet = walkSheet(id, image, pose);
      if (alive && sheet && verifySheet(sheet)) setLoaded({ uri, sheet });
    };
    image.src = uri;
    return () => { alive = false; image.onload = null; };
  }, [id, uri, pose]);
  return loaded?.sheet.id === id && loaded.uri === uri ? loaded.sheet : undefined;
}

// Integer source crops avoid adjacent frames bleeding into a scaled sprite.
// Draw only on frame boundaries. The stage animation owns the single clock.
export function sheetPainter(canvas: HTMLCanvasElement, sheet: WalkSheet) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { image, cell, cols, frames, fps } = sheet;
  canvas.width = canvas.height = cell;
  let last = -1;
  return (time: number) => {
    const frame = Math.floor(time * fps + 1e-7) % frames;
    if (last === frame) return;
    context.clearRect(0, 0, cell, cell);
    context.drawImage(image, (frame % cols) * cell, Math.floor(frame / cols) * cell, cell, cell, 0, 0, cell, cell);
    canvas.dataset.frame = String(frame);
    last = frame;
  };
}
