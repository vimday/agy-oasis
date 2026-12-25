import { crc32, deflateSync, inflateRawSync, inflateSync } from 'node:zlib';
import {
  CUSTOM_PET_MAX_DIMENSION, CUSTOM_PET_MAX_PIXELS, CUSTOM_PET_MAX_ZIP_BYTES,
  CUSTOM_PET_MAX_ZIP_ENTRIES, isSafeRelativePath,
} from '@agy-oasis/protocol';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface DecodedRgbaImage {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export interface ImageHeaderInfo {
  readonly format: 'png' | 'webp';
  readonly width: number;
  readonly height: number;
  readonly hasAlpha: boolean;
}

export function detectImageHeader(buf: Buffer): ImageHeaderInfo | null {
  if (buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIG)) {
    const type = buf.subarray(12, 16).toString('ascii');
    if (type !== 'IHDR') return null;
    const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20), colorType = buf[25] ?? 0;
    if (!width || !height || width > CUSTOM_PET_MAX_DIMENSION || height > CUSTOM_PET_MAX_DIMENSION) return null;
    return { format: 'png', width, height, hasAlpha: colorType === 4 || colorType === 6 };
  }
  if (buf.length >= 30 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    const chunk = buf.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8X') {
      const width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      const height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
      return width <= CUSTOM_PET_MAX_DIMENSION && height <= CUSTOM_PET_MAX_DIMENSION
        ? { format: 'webp', width, height, hasAlpha: Boolean((buf[20] ?? 0) & 0x10) } : null;
    }
    if (chunk === 'VP8L' && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21), width = (bits & 0x3fff) + 1, height = ((bits >>> 14) & 0x3fff) + 1;
      return width <= CUSTOM_PET_MAX_DIMENSION && height <= CUSTOM_PET_MAX_DIMENSION
        ? { format: 'webp', width, height, hasAlpha: Boolean((bits >>> 28) & 1) } : null;
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff, height = buf.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 && width <= CUSTOM_PET_MAX_DIMENSION && height <= CUSTOM_PET_MAX_DIMENSION
        ? { format: 'webp', width, height, hasAlpha: false } : null;
    }
  }
  return null;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Pure-Node PNG -> RGBA decoder (supports colorTypes 0, 2, 3, 4, 6; bitDepth 8/16; bounded zlib inflate). */
export function decodePngRgba(buf: Buffer): DecodedRgbaImage {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) throw new Error('Invalid PNG signature');
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let plte: Buffer | null = null, trns: Buffer | null = null;
  const idatParts: Buffer[] = [];
  let off = 8;
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) throw new Error('Truncated PNG chunk');
    const chunk = buf.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (len < 13) throw new Error('Malformed IHDR');
      width = chunk.readUInt32BE(0); height = chunk.readUInt32BE(4);
      bitDepth = chunk[8]!; colorType = chunk[9]!;
      const comp = chunk[10]!, filt = chunk[11]!; interlace = chunk[12]!;
      if (comp !== 0 || filt !== 0 || interlace !== 0) throw new Error('Unsupported PNG compression/interlace');
      if (width <= 0 || height <= 0 || width > CUSTOM_PET_MAX_DIMENSION || height > CUSTOM_PET_MAX_DIMENSION || width * height > CUSTOM_PET_MAX_PIXELS) {
        throw new Error(`PNG dimensions out of bounds (${width}x${height})`);
      }
      if (bitDepth !== 8 && bitDepth !== 16) throw new Error(`Unsupported PNG bitDepth ${bitDepth}`);
    } else if (type === 'PLTE') plte = chunk;
    else if (type === 'tRNS') trns = chunk;
    else if (type === 'IDAT') idatParts.push(chunk);
    else if (type === 'IEND') break;
    off = dataEnd + 4;
  }
  if (!width || !height || !idatParts.length) throw new Error('Missing IHDR or IDAT');
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (!channels) throw new Error(`Unsupported PNG colorType ${colorType}`);
  const bpp = channels * (bitDepth / 8);
  const stride = width * bpp;
  const expectedLen = height * (1 + stride);
  const raw = inflateSync(Buffer.concat(idatParts), { maxOutputLength: expectedLen + 64 });
  if (raw.length < expectedLen) throw new Error('PNG IDAT stream too short');

  const recon = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]!;
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[srcOff + x]!;
      const a = x >= bpp ? recon[dstOff + x - bpp]! : 0;
      const b = y > 0 ? recon[dstOff - stride + x]! : 0;
      const c = x >= bpp && y > 0 ? recon[dstOff - stride + x - bpp]! : 0;
      const val = f === 0 ? v : f === 1 ? (v + a) : f === 2 ? (v + b) : f === 3 ? (v + ((a + b) >> 1)) : f === 4 ? (v + paeth(a, b, c)) : -1;
      if (val < 0) throw new Error(`Invalid PNG filter ${f}`);
      recon[dstOff + x] = val & 0xff;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  const step = bitDepth === 16 ? 2 : 1;
  const keyR = colorType === 2 && trns && trns.length >= 6 ? trns.readUInt16BE(0) >> (bitDepth === 16 ? 8 : 0) : -1;
  const keyG = colorType === 2 && trns && trns.length >= 6 ? trns.readUInt16BE(2) >> (bitDepth === 16 ? 8 : 0) : -1;
  const keyB = colorType === 2 && trns && trns.length >= 6 ? trns.readUInt16BE(4) >> (bitDepth === 16 ? 8 : 0) : -1;
  const keyGray = colorType === 0 && trns && trns.length >= 2 ? trns.readUInt16BE(0) >> (bitDepth === 16 ? 8 : 0) : -1;
  for (let i = 0; i < width * height; i++) {
    const s = i * bpp, d = i * 4;
    if (colorType === 6) {
      rgba[d] = recon[s]!; rgba[d + 1] = recon[s + step]!; rgba[d + 2] = recon[s + 2 * step]!; rgba[d + 3] = recon[s + 3 * step]!;
    } else if (colorType === 2) {
      const r = recon[s]!, g = recon[s + step]!, b = recon[s + 2 * step]!;
      rgba[d] = r; rgba[d + 1] = g; rgba[d + 2] = b;
      rgba[d + 3] = (r === keyR && g === keyG && b === keyB) ? 0 : 255;
    } else if (colorType === 3) {
      const idx = recon[s]!;
      if (!plte || idx * 3 + 2 >= plte.length) throw new Error('Invalid PNG palette index');
      rgba[d] = plte[idx * 3]!; rgba[d + 1] = plte[idx * 3 + 1]!; rgba[d + 2] = plte[idx * 3 + 2]!;
      rgba[d + 3] = trns && idx < trns.length ? trns[idx]! : 255;
    } else if (colorType === 4) {
      const g = recon[s]!;
      rgba[d] = g; rgba[d + 1] = g; rgba[d + 2] = g; rgba[d + 3] = recon[s + step]!;
    } else {
      const g = recon[s]!;
      rgba[d] = g; rgba[d + 1] = g; rgba[d + 2] = g; rgba[d + 3] = g === keyGray ? 0 : 255;
    }
  }
  return { width, height, rgba };
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.allocUnsafe(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 4, 'ascii');
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(data, crc32(head.subarray(4, 8))) >>> 0, 0);
  return Buffer.concat([head, data, crcBuf]);
}

/** Pure-Node RGBA -> PNG encoder using built-in zlib.crc32 and Sub filtering. */
export function encodePngRgba(width: number, height: number, rgba: Uint8Array): Buffer {
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.allocUnsafe(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const outRow = y * (1 + stride);
    const inRow = y * stride;
    raw[outRow] = 1; // Sub filter
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[inRow + x - 4]! : 0;
      raw[outRow + 1 + x] = (rgba[inRow + x]! - left) & 0xff;
    }
  }
  const idat = deflateSync(raw, { level: 6 });
  return Buffer.concat([PNG_SIG, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

/** Cell-aware `#FF00FF` magenta chromakey + 2px frontier edge de-spill. Preserves pre-keyed alpha under `auto`. */
export function applyMagentaChromakey(
  width: number, height: number, rgba: Uint8Array, cols: number, rows: number, mode: 'auto' | 'magenta' | 'none',
): 'none' | 'magenta' {
  if (mode === 'none') return 'none';
  const totalPx = width * height;
  if (mode === 'auto') {
    let transparent = 0, borderTotal = 0, borderAlpha0 = 0, borderMagenta = 0;
    for (let i = 0; i < totalPx; i++) if (rgba[i * 4 + 3]! < 250) transparent++;
    if (transparent / Math.max(1, totalPx) > 0.01) return 'none';
    const samplePx = (x: number, y: number) => {
      const o = (y * width + x) * 4;
      borderTotal++;
      if (rgba[o + 3]! === 0) { borderAlpha0++; return; }
      if (rgba[o]! >= 210 && rgba[o + 1]! <= 55 && rgba[o + 2]! >= 210) borderMagenta++;
    };
    for (let x = 0; x < width; x++) { samplePx(x, 0); samplePx(x, height - 1); }
    for (let y = 1; y < height - 1; y++) { samplePx(0, y); samplePx(width - 1, y); }
    if (borderAlpha0 / Math.max(1, borderTotal) >= 0.5) return 'none';
    if (borderMagenta / Math.max(1, borderTotal) < 0.35) return 'none';
  }

  const keyed = new Uint8Array(totalPx);
  const cw = Math.max(1, Math.floor(width / Math.max(1, cols)));
  const ch = Math.max(1, Math.floor(height / Math.max(1, rows)));
  const magDist = (o: number) => Math.hypot(255 - rgba[o]!, rgba[o + 1]!, 255 - rgba[o + 2]!);
  const rbDiff = (o: number) => Math.abs(rgba[o]! - rgba[o + 2]!);

  // Stage 1: Per-cell 4-edge BFS flood-fill + strict interior magenta pocket removal
  for (let r = 0; r < rows; r++) {
    const y0 = r * ch, y1 = r === rows - 1 ? height : (r + 1) * ch;
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw, x1 = c === cols - 1 ? width : (c + 1) * cw;
      const queue: number[] = [];
      const trySeed = (x: number, y: number) => {
        const idx = y * width + x, o = idx * 4;
        if (keyed[idx] || rgba[o + 3]! === 0) return;
        if (magDist(o) <= 56 && rbDiff(o) <= 48) { keyed[idx] = 1; queue.push(idx); }
      };
      for (let x = x0; x < x1; x++) { trySeed(x, y0); trySeed(x, y1 - 1); }
      for (let y = y0; y < y1; y++) { trySeed(x0, y); trySeed(x1 - 1, y); }
      for (let head = 0; head < queue.length; head++) {
        const cur = queue[head]!, cy = Math.floor(cur / width), cx = cur - cy * width;
        if (cx > x0) trySeed(cx - 1, cy);
        if (cx + 1 < x1) trySeed(cx + 1, cy);
        if (cy > y0) trySeed(cx, cy - 1);
        if (cy + 1 < y1) trySeed(cx, cy + 1);
      }
      const isPureMag = (x: number, y: number) => {
        const o = (y * width + x) * 4;
        return rgba[o + 3]! > 0 && magDist(o) <= 22 && rgba[o + 1]! <= 18 && rbDiff(o) <= 18;
      };
      for (let y = y0 + 1; y < y1 - 1; y++) {
        for (let x = x0 + 1; x < x1 - 1; x++) {
          const idx = y * width + x;
          if (!keyed[idx] && isPureMag(x, y) && isPureMag(x - 1, y) && isPureMag(x + 1, y) && isPureMag(x, y - 1) && isPureMag(x, y + 1)) {
            keyed[idx] = 1;
          }
        }
      }
    }
  }
  for (let i = 0; i < totalPx; i++) if (keyed[i]) { const o = i * 4; rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 0; }

  // Stage 2: 2px frontier soft-alpha & magenta de-spill
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x, o = idx * 4;
      if (rgba[o + 3]! === 0) continue;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) {
        const ny = y + dy; if (ny < 0 || ny >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx; if (nx < 0 || nx >= width) continue;
          if (keyed[ny * width + nx]) { near = true; break; }
        }
      }
      if (!near) continue;
      const rVal = rgba[o]!, gVal = rgba[o + 1]!, bVal = rgba[o + 2]!;
      const spill = Math.min(rVal, bVal) - gVal;
      if (spill <= 18 || Math.abs(rVal - bVal) >= 88) continue;
      const t = Math.max(0, Math.min(1, (magDist(o) - 56) / 64));
      const nextA = Math.round(rgba[o + 3]! * t);
      if (nextA <= 4) { rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 0; continue; }
      const cap = Math.min(255, gVal + Math.round((Math.max(rVal, bVal) - gVal) * 0.2));
      rgba[o] = Math.min(rVal, Math.round(cap + (rVal - cap) * t * 0.6));
      rgba[o + 2] = Math.min(bVal, Math.round(cap + (bVal - cap) * t * 0.6));
      rgba[o + 3] = nextA;
    }
  }
  return 'magenta';
}

export function cropCellPng(img: DecodedRgbaImage, x0: number, y0: number, w: number, h: number): Buffer {
  const cw = Math.max(1, Math.min(w, img.width - x0));
  const ch = Math.max(1, Math.min(h, img.height - y0));
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcStart = ((y0 + y) * img.width + x0) * 4;
    out.set(img.rgba.subarray(srcStart, srcStart + cw * 4), y * cw * 4);
  }
  return encodePngRgba(cw, ch, out);
}

export function detectRowActiveFrames(img: DecodedRgbaImage, cols: number, rows: number): number[] {
  const cw = Math.floor(img.width / cols), ch = Math.floor(img.height / rows);
  const out: number[] = [];
  for (let r = 0; r < rows; r++) {
    let lastActive = 0;
    for (let c = 0; c < cols; c++) {
      let opaque = 0;
      for (let y = r * ch; y < (r + 1) * ch && opaque < 4; y += 2) {
        for (let x = c * cw; x < (c + 1) * cw && opaque < 4; x += 2) {
          if (img.rgba[(y * img.width + x) * 4 + 3]! >= 24) opaque++;
        }
      }
      if (opaque >= 4) lastActive = c;
    }
    out.push(lastActive + 1);
  }
  return out;
}

/** Pure-Node safe ZIP extractor (Store/Deflate only, symlink & traversal rejection, entry/byte caps). */
export function extractSafeZipFiles(zipBuf: Buffer): Map<string, Buffer> {
  if (zipBuf.length < 22 || zipBuf.length > CUSTOM_PET_MAX_ZIP_BYTES) throw new Error('ZIP size out of bounds');
  let eocd = -1;
  const minPos = Math.max(0, zipBuf.length - 65_557);
  for (let p = zipBuf.length - 22; p >= minPos; p--) {
    if (zipBuf.readUInt32LE(p) === 0x06054b50) { eocd = p; break; }
  }
  if (eocd < 0) throw new Error('Invalid ZIP archive (missing EOCD)');
  const totalEntries = zipBuf.readUInt16LE(eocd + 10);
  const cdOffset = zipBuf.readUInt32LE(eocd + 16);
  if (totalEntries > CUSTOM_PET_MAX_ZIP_ENTRIES) throw new Error(`ZIP has too many entries (${totalEntries})`);

  const rawFiles = new Map<string, Buffer>();
  let totalUncompressed = 0, cur = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cur + 46 > zipBuf.length || zipBuf.readUInt32LE(cur) !== 0x02014b50) throw new Error('Malformed ZIP central directory');
    const method = zipBuf.readUInt16LE(cur + 10), compSize = zipBuf.readUInt32LE(cur + 20), uncompSize = zipBuf.readUInt32LE(cur + 24);
    const nameLen = zipBuf.readUInt16LE(cur + 28), extraLen = zipBuf.readUInt16LE(cur + 30), commentLen = zipBuf.readUInt16LE(cur + 32);
    const extAttr = zipBuf.readUInt32LE(cur + 38), localOff = zipBuf.readUInt32LE(cur + 42);
    const name = zipBuf.subarray(cur + 46, cur + 46 + nameLen).toString('utf8').replaceAll('\\', '/');
    cur += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/') || name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store') continue;
    if (((extAttr >>> 16) & 0o170000) === 0o120000) throw new Error(`ZIP symlink rejected: ${name}`);
    if (!isSafeRelativePath(name)) throw new Error(`Unsafe ZIP path: ${name}`);
    totalUncompressed += uncompSize;
    if (totalUncompressed > CUSTOM_PET_MAX_ZIP_BYTES) throw new Error('ZIP uncompressed size exceeds limit');
    if (localOff + 30 > zipBuf.length || zipBuf.readUInt32LE(localOff) !== 0x04034b50) throw new Error('Malformed ZIP local header');
    const dataStart = localOff + 30 + zipBuf.readUInt16LE(localOff + 26) + zipBuf.readUInt16LE(localOff + 28);
    if (dataStart + compSize > zipBuf.length) throw new Error('Truncated ZIP entry');
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);
    const out = method === 0 ? Buffer.from(compData) : method === 8 ? inflateRawSync(compData, { maxOutputLength: uncompSize + 64 }) : null;
    if (!out) throw new Error(`Unsupported ZIP method ${method}`);
    rawFiles.set(name, out);
  }
  // Flatten single top-level wrapper folder when all entries share one prefix
  const names = [...rawFiles.keys()];
  const firstSlash = names[0]?.indexOf('/') ?? -1;
  if (firstSlash > 0) {
    const prefix = names[0]!.slice(0, firstSlash + 1);
    if (names.every((n) => n.startsWith(prefix) && n.length > prefix.length)) {
      const flat = new Map<string, Buffer>();
      for (const [k, v] of rawFiles) flat.set(k.slice(prefix.length), v);
      return flat;
    }
  }
  return rawFiles;
}
