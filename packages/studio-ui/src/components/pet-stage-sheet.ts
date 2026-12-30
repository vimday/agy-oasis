import { useEffect, useState } from 'preact/hooks';
import { companionTake, isAiCompanionId, type VectorCompanionId } from '@agy-oasis/sensory-engine';

export function walkLayout(id: VectorCompanionId) {
  if (id === 'pup') return { cols: 4, rows: 3, fps: 12 };
  if (id === 'golden' || id === 'whale' || isAiCompanionId(id)) return { cols: 9, rows: 8, fps: 24 };
  if (id === 'joi' || id === 'rocky') return { cols: 6, rows: 6, fps: 24 };
}

export function walkSheet(id: VectorCompanionId, image: HTMLImageElement, pose?: string) {
  if (image.naturalWidth * image.naturalHeight * 4 > 36 * 1024 * 1024) return;
  const fit = companionTake(id, image.naturalWidth, image.naturalHeight, pose);
  if (!fit && isAiCompanionId(id)) return;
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

const SHEET_CACHE = new Map<string, WalkSheet>();
// Two full runway takes fit at once. Bound the decoded RGBA footprint
// as well as the entry count, including during fast wardrobe changes.
const decodedBytes = (sheet: WalkSheet) => sheet.cell ** 2 * sheet.frames * 4;
function remember(key: string, sheet: WalkSheet) {
  SHEET_CACHE.delete(key);
  SHEET_CACHE.set(key, sheet);
  let bytes = 0;
  for (const entry of SHEET_CACHE.values()) bytes += decodedBytes(entry);
  for (const [old, entry] of SHEET_CACHE) {
    if (bytes <= 72 * 1024 * 1024 && SHEET_CACHE.size <= 16) break;
    SHEET_CACHE.delete(old);
    bytes -= decodedBytes(entry);
  }
}

const isAllowedWalkUri = (id: VectorCompanionId, uri: string) =>
  uri.startsWith('data:image/webp;base64,') || uri.startsWith('data:image/png;base64,')
  || uri.startsWith('/pet-art/' + id + '/walk')
  || new RegExp(`^https?://127\\.0\\.0\\.1:\\d+/pet-art/${id}/walk`).test(uri);

// Decode only the selected character and reuse verified sheets across mood
// changes so the Walk button never flickers or disappears mid-session.
export function useWalkSheet(id: VectorCompanionId, uri?: string, pose?: string) {
  const variant = pose === 'cyber' || pose === 'billboard' || pose === 'chibi' ? pose : '';
  const key = uri ? id + '|' + variant + '|' + uri : '';
  const cached = key ? SHEET_CACHE.get(key) : undefined;
  const [loaded, setLoaded] = useState<{ key: string; sheet: WalkSheet } | undefined>(() =>
    cached ? { key, sheet: cached } : undefined);
  useEffect(() => {
    if (!uri || !walkLayout(id) || typeof Image === 'undefined' || !isAllowedWalkUri(id, uri)) {
      setLoaded(undefined);
      return;
    }
    const hit = SHEET_CACHE.get(key);
    if (hit) {
      remember(key, hit);
      setLoaded((prev) => (prev?.key === key ? prev : { key, sheet: hit }));
      return;
    }
    setLoaded(undefined);
    let alive = true;
    const image = new Image();
    image.onload = () => {
      const sheet = walkSheet(id, image, variant);
      if (alive && sheet && verifySheet(sheet)) {
        remember(key, sheet);
        setLoaded({ key, sheet });
      }
    };
    image.src = uri;
    return () => { alive = false; image.onload = null; };
  }, [id, uri, key, variant]);
  return cached ?? (loaded?.key === key ? loaded.sheet : undefined);
}

// Integer source crops avoid adjacent frames bleeding into a scaled sprite.
// Draw only on frame boundaries. The stage animation owns the single clock.
export function sheetPainter(canvas: HTMLCanvasElement, sheet: WalkSheet) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { image, cell, cols, frames, fps } = sheet;
  canvas.width = canvas.height = cell;
  let last = -1;
  let lastImage = image;
  return (time: number, source = image) => {
    const frame = Math.floor(time * fps + 1e-7) % frames;
    if (last === frame && lastImage === source) return;
    lastImage = source;
    context.clearRect(0, 0, cell, cell);
    context.drawImage(source, (frame % cols) * cell, Math.floor(frame / cols) * cell, cell, cell, 0, 0, cell, cell);
    canvas.dataset.frame = String(frame);
    last = frame;
  };
}
