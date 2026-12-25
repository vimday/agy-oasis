import { inflateRawSync } from 'node:zlib';
import {
  CUSTOM_PET_MAX_ZIP_BYTES, CUSTOM_PET_MAX_ZIP_ENTRIES, isSafeRelativePath,
} from '@agy-oasis/protocol';

/** Pure-Node safe ZIP extractor (Store/Deflate only, symlink/traversal rejection, strict byte/entry caps). */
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
  if (totalEntries > CUSTOM_PET_MAX_ZIP_ENTRIES * 4) throw new Error(`ZIP has too many entries (${totalEntries})`);

  const rawFiles = new Map<string, Buffer>();
  let totalUncompressed = 0, fileEntries = 0, cur = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cur + 46 > zipBuf.length || zipBuf.readUInt32LE(cur) !== 0x02014b50) throw new Error('Malformed ZIP central directory');
    const method = zipBuf.readUInt16LE(cur + 10), compSize = zipBuf.readUInt32LE(cur + 20), uncompSize = zipBuf.readUInt32LE(cur + 24);
    const nameLen = zipBuf.readUInt16LE(cur + 28), extraLen = zipBuf.readUInt16LE(cur + 30), commentLen = zipBuf.readUInt16LE(cur + 32);
    const extAttr = zipBuf.readUInt32LE(cur + 38), localOff = zipBuf.readUInt32LE(cur + 42);
    const name = zipBuf.subarray(cur + 46, cur + 46 + nameLen).toString('utf8').replaceAll('\\', '/');
    cur += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/') || name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store') continue;
    if (++fileEntries > CUSTOM_PET_MAX_ZIP_ENTRIES) throw new Error(`ZIP has too many file entries (>${CUSTOM_PET_MAX_ZIP_ENTRIES})`);
    if (((extAttr >>> 16) & 0o170000) === 0o120000) throw new Error(`ZIP symlink rejected: ${name}`);
    if (!isSafeRelativePath(name)) throw new Error(`Unsafe ZIP path: ${name}`);
    if (method === 0 && compSize !== uncompSize) throw new Error(`ZIP store size mismatch: ${name}`);
    const remaining = CUSTOM_PET_MAX_ZIP_BYTES - totalUncompressed;
    if (uncompSize > remaining || (method === 0 && compSize > remaining)) throw new Error('ZIP uncompressed size exceeds limit');
    if (localOff + 30 > zipBuf.length || zipBuf.readUInt32LE(localOff) !== 0x04034b50) throw new Error('Malformed ZIP local header');
    const dataStart = localOff + 30 + zipBuf.readUInt16LE(localOff + 26) + zipBuf.readUInt16LE(localOff + 28);
    if (dataStart + compSize > zipBuf.length) throw new Error('Truncated ZIP entry');
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);
    const out = method === 0 ? Buffer.from(compData) : method === 8 ? inflateRawSync(compData, { maxOutputLength: Math.min(uncompSize + 64, remaining) }) : null;
    if (!out) throw new Error(`Unsupported ZIP method ${method}`);
    totalUncompressed += out.length;
    if (totalUncompressed > CUSTOM_PET_MAX_ZIP_BYTES) throw new Error('ZIP uncompressed size exceeds limit');
    rawFiles.set(name, out);
  }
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
