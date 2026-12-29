import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CUSTOM_PET_MAX_ATLAS_BYTES, type OasisPetStateAnim } from '@agy-oasis/protocol';
import {
  applyMagentaChromakey, cropCellPng, decodePngRgba, detectRowActiveFrames, encodePngRgba,
} from './pet-image-codec.js';

const MAX_DECODED_PNG_BYTES = CUSTOM_PET_MAX_ATLAS_BYTES * 4;

/**
 * Best-effort zero-dependency WebP -> PNG decoder using native OS / PATH utilities
 * (`sips` on macOS, `dwebp`, or `ffmpeg`). Returns `null` when no decoder is installed.
 */
export function decodeWebpToPngBuffer(webpBuf: Buffer): Buffer | null {
  const dir = mkdtempSync(join(tmpdir(), 'oasis-webp-'));
  const srcPath = join(dir, 'in.webp');
  const dstPath = join(dir, 'out.png');
  try {
    writeFileSync(srcPath, webpBuf, { mode: 0o600 });
    const attempts: ReadonlyArray<[string, readonly string[]]> = process.platform === 'darwin'
      ? [
          ['/usr/bin/sips', ['-s', 'format', 'png', srcPath, '--out', dstPath]],
          ['dwebp', ['-quiet', srcPath, '-o', dstPath]],
          ['ffmpeg', ['-y', '-loglevel', 'error', '-i', srcPath, '-frames:v', '1', dstPath]],
        ]
      : [
          ['dwebp', ['-quiet', srcPath, '-o', dstPath]],
          ['ffmpeg', ['-y', '-loglevel', 'error', '-i', srcPath, '-frames:v', '1', dstPath]],
        ];

    for (const [bin, args] of attempts) {
      try {
        execFileSync(bin, [...args], { timeout: 6000, stdio: 'ignore' });
        if (existsSync(dstPath)) {
          const out = readFileSync(dstPath);
          if (out.length >= 33 && out.length <= MAX_DECODED_PNG_BYTES) return out;
        }
      } catch {
        // Try next available decoder
      }
    }
    return null;
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

export interface ProcessedAtlasOutput {
  readonly atlasBuf: Buffer;
  readonly ext: 'png' | 'webp';
  readonly previewBuf: Buffer | null;
  readonly preview: (idle: Pick<OasisPetStateAnim, 'startCol' | 'row' | 'flipX'>) => Buffer | null;
  readonly chromakeyApplied: 'none' | 'magenta';
  readonly rowFrames: number[];
}

export function processAtlasPixels(
  atlasBuffer: Buffer,
  format: 'png' | 'webp',
  grid: { cols: number; rows: number; frameWidth: number; frameHeight: number },
  chromakey: 'auto' | 'magenta' | 'none',
): ProcessedAtlasOutput {
  const defaultFrames = Array.from({ length: grid.rows }, () => grid.cols);
  const pngBuf = format === 'png' ? atlasBuffer : decodeWebpToPngBuffer(atlasBuffer);
  if (!pngBuf) {
    if (chromakey === 'magenta') {
      throw new Error('WebP magenta chromakey requires PNG input or dwebp/ffmpeg installed');
    }
    return { atlasBuf: atlasBuffer, ext: format, previewBuf: null, preview: () => null, chromakeyApplied: 'none', rowFrames: defaultFrames };
  }
  const decoded = decodePngRgba(pngBuf);
  const chromakeyApplied = applyMagentaChromakey(decoded.width, decoded.height, decoded.rgba, grid.cols, grid.rows, chromakey);
  const rowFrames = detectRowActiveFrames(decoded, grid.cols, grid.rows);
  let outBuf = atlasBuffer;
  let outExt: 'png' | 'webp' = format;
  if (chromakeyApplied === 'magenta') {
    const keyed = encodePngRgba(decoded.width, decoded.height, decoded.rgba);
    if (keyed.length > CUSTOM_PET_MAX_ATLAS_BYTES) throw new Error('Keyed sprite atlas exceeds 8 MiB limit');
    outBuf = keyed;
    outExt = 'png';
  }
  // Keep the cell-zero API lazy: importing a non-default idle cell should only encode that one preview.
  let first: Buffer | undefined;
  const firstCell = () => first ??= cropCellPng(decoded, 0, 0, grid.frameWidth, grid.frameHeight);
  return {
    atlasBuf: outBuf, ext: outExt, chromakeyApplied, rowFrames,
    get previewBuf() { return firstCell(); },
    preview: ({ startCol, row, flipX }) => !startCol && !row && !flipX ? firstCell()
      : cropCellPng(decoded, startCol * grid.frameWidth, row * grid.frameHeight, grid.frameWidth, grid.frameHeight, flipX),
  };
}
