import { crc32, inflateRawSync } from 'node:zlib';
import { createCodedError } from '../shared/security.js';

export const MAX_OFFICE_FILE_BYTES = 32 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 4000;
export const MAX_ZIP_ENTRY_UNCOMPRESSED = 32 * 1024 * 1024;
export const MAX_ZIP_TOTAL_UNCOMPRESSED = 64 * 1024 * 1024;

const ZIP_DESCRIPTOR_FLAG = 0x0008;
const ZIP_SUPPORTED_FLAGS = 0x0808 | 0x0006; // UTF-8 + data descriptor + deflate tuning bits
const zipNameDecoder = new TextDecoder('utf-8', { fatal: true });

export interface ZipEntryRecord {
  name: string;
  compression: number;
  checksum: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  dataStart: number;
  dataEnd: number;
  hasDescriptor: boolean;
}

function findEocdOffset(buf: Buffer): number {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buf.length) return i;
    }
  }
  throw createCodedError('ZIP_INVALID', 'ZIP End-of-Central-Directory record not found');
}

export function isSafeZipEntryName(name: string): boolean {
  if (!name || name.length > 512 || name.includes('\0') || name.includes('\\') || name.startsWith('/')) {
    return false;
  }
  const parts = name.split('/');
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    if (seg === '..' || seg === '.') return false;
    if (!seg && i < parts.length - 1) return false;
  }
  return true;
}

function validateZipExtraFields(buf: Buffer, start: number, end: number, rawName: Buffer): void {
  let cursor = start;
  while (cursor < end) {
    if (cursor + 4 > end) throw createCodedError('ZIP_INVALID', 'Truncated ZIP extra field');
    const id = buf.readUInt16LE(cursor);
    const dataStart = cursor + 4;
    cursor = dataStart + buf.readUInt16LE(cursor + 2);
    if (cursor > end || id === 0x0001) {
      throw createCodedError('ZIP_UNSUPPORTED', 'ZIP64 or malformed extra field is not permitted');
    }
    if (id === 0x7075) {
      if (
        cursor - dataStart < 5
        || buf[dataStart] !== 1
        || buf.readUInt32LE(dataStart + 1) !== crc32(rawName)
        || !buf.subarray(dataStart + 5, cursor).equals(rawName)
      ) {
        throw createCodedError('ZIP_PATH_MISMATCH', 'ZIP Info-ZIP Unicode path disagrees with entry name');
      }
    }
  }
}

export function readZipEntries(input: Buffer | Uint8Array): Map<string, ZipEntryRecord> {
  if (input.byteLength > MAX_OFFICE_FILE_BYTES) {
    throw createCodedError('OFFICE_TOO_LARGE', 'Archive exceeds 32 MiB file size cap');
  }
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.length < 22) throw createCodedError('ZIP_INVALID', 'Archive is too small to be a valid ZIP');
  const eocd = findEocdOffset(buf);
  const total = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (total > MAX_ZIP_ENTRIES) {
    throw createCodedError('ZIP_BOMB', `Archive exceeds maximum ${MAX_ZIP_ENTRIES} entries`);
  }
  if (buf.readUInt32LE(eocd + 4) !== 0 || buf.readUInt16LE(eocd + 8) !== total || cdOffset + cdSize !== eocd) {
    throw createCodedError('ZIP_UNSUPPORTED', 'Multi-disk, ZIP64, or misaligned central directory rejected');
  }

  const entries = new Map<string, ZipEntryRecord>();
  let cursor = cdOffset;
  let declaredTotal = 0;

  for (let i = 0; i < total; i++) {
    if (cursor + 46 > eocd || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw createCodedError('ZIP_INVALID', 'Corrupted ZIP central directory header');
    }
    const flags = buf.readUInt16LE(cursor + 8);
    const compression = buf.readUInt16LE(cursor + 10);
    const checksum = buf.readUInt32LE(cursor + 16);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const rawNameEnd = cursor + 46 + buf.readUInt16LE(cursor + 28);
    const extraEnd = rawNameEnd + buf.readUInt16LE(cursor + 30);
    const recordEnd = extraEnd + buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    if (recordEnd > eocd || buf.readUInt16LE(cursor + 34) !== 0) {
      throw createCodedError('ZIP_INVALID', 'Invalid ZIP entry bounds or disk number');
    }
    if ((flags & ~ZIP_SUPPORTED_FLAGS) !== 0 || (compression !== 0 && compression !== 8)) {
      throw createCodedError('ZIP_UNSUPPORTED', 'Unsupported ZIP compression method or flags');
    }
    const rawName = buf.subarray(cursor + 46, rawNameEnd);
    let name: string;
    try {
      name = zipNameDecoder.decode(rawName);
    } catch {
      throw createCodedError('ZIP_INVALID', 'Invalid UTF-8 ZIP entry filename');
    }
    if (!isSafeZipEntryName(name) || entries.has(name)) {
      throw createCodedError('ZIP_UNSAFE_PATH', `Unsafe or duplicate ZIP entry path: ${name}`);
    }
    validateZipExtraFields(buf, rawNameEnd, extraEnd, rawName);
    if (uncompressedSize > MAX_ZIP_ENTRY_UNCOMPRESSED) {
      throw createCodedError('ZIP_BOMB', 'ZIP entry exceeds 32 MiB uncompressed cap');
    }
    declaredTotal += uncompressedSize;
    if (declaredTotal > MAX_ZIP_TOTAL_UNCOMPRESSED) {
      throw createCodedError('ZIP_BOMB', 'ZIP total declared uncompressed size exceeds 64 MiB cap');
    }

    const off = localHeaderOffset;
    if (
      off + 30 > cdOffset
      || buf.readUInt32LE(off) !== 0x04034b50
      || buf.readUInt16LE(off + 6) !== flags
      || buf.readUInt16LE(off + 8) !== compression
    ) {
      throw createCodedError('ZIP_MISMATCH', 'ZIP local header does not match central directory');
    }
    const localNameEnd = off + 30 + buf.readUInt16LE(off + 26);
    const dataStart = localNameEnd + buf.readUInt16LE(off + 28);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > cdOffset || !buf.subarray(off + 30, localNameEnd).equals(rawName)) {
      throw createCodedError('ZIP_MISMATCH', 'ZIP local filename or data range mismatch');
    }
    validateZipExtraFields(buf, localNameEnd, dataStart, rawName);
    const hasDescriptor = Boolean(flags & ZIP_DESCRIPTOR_FLAG);
    const localCrc = buf.readUInt32LE(off + 14);
    const localComp = buf.readUInt32LE(off + 18);
    const localUncomp = buf.readUInt32LE(off + 22);
    if (
      (localCrc !== checksum && !(hasDescriptor && localCrc === 0))
      || (localComp !== compressedSize && !(hasDescriptor && localComp === 0))
      || (localUncomp !== uncompressedSize && !(hasDescriptor && localUncomp === 0))
    ) {
      throw createCodedError('ZIP_MISMATCH', 'ZIP local sizes/CRC disagree with central directory');
    }

    entries.set(name, {
      name,
      compression,
      checksum,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      dataStart,
      dataEnd,
      hasDescriptor,
    });
    cursor = recordEnd;
  }

  if (cursor !== eocd) throw createCodedError('ZIP_INVALID', 'Central directory trailing bytes');
  const ordered = [...entries.values()].sort((a, b) => a.localHeaderOffset - b.localHeaderOffset);
  if ((ordered[0]?.localHeaderOffset ?? 0) !== 0 || (!ordered.length && cdOffset !== 0)) {
    throw createCodedError('ZIP_INVALID', 'ZIP local entries must start at byte 0');
  }
  for (let i = 0; i < ordered.length; i++) {
    const entry = ordered[i]!;
    const nextStart = ordered[i + 1]?.localHeaderOffset ?? cdOffset;
    if (entry.hasDescriptor) {
      const len = nextStart - entry.dataEnd;
      const desc = entry.dataEnd + (len === 16 ? 4 : 0);
      if (
        (len !== 12 && len !== 16)
        || (len === 16 && buf.readUInt32LE(entry.dataEnd) !== 0x08074b50)
        || buf.readUInt32LE(desc) !== entry.checksum
        || buf.readUInt32LE(desc + 4) !== entry.compressedSize
        || buf.readUInt32LE(desc + 8) !== entry.uncompressedSize
      ) {
        throw createCodedError('ZIP_MISMATCH', 'ZIP data descriptor mismatch');
      }
    } else if (entry.dataEnd !== nextStart) {
      throw createCodedError('ZIP_OVERLAP', 'ZIP entries overlap or contain unindexed gaps');
    }
  }
  return entries;
}

export function extractZipEntry(
  buf: Buffer,
  entry: ZipEntryRecord,
  remainingBytes = MAX_ZIP_TOTAL_UNCOMPRESSED,
): Buffer {
  const compressed = buf.subarray(entry.dataStart, entry.dataEnd);
  const limit = Math.min(entry.uncompressedSize, MAX_ZIP_ENTRY_UNCOMPRESSED, remainingBytes);
  let bytes: Buffer = compressed;
  if (entry.compression === 8) {
    try {
      const inflated = inflateRawSync(compressed, { maxOutputLength: Math.max(1, limit), info: true }) as unknown as {
        buffer: Buffer;
        engine: { bytesWritten: number };
      };
      if (inflated.engine.bytesWritten !== compressed.length) {
        throw createCodedError('ZIP_BOMB', 'ZIP compressed stream has trailing payload');
      }
      bytes = Buffer.from(inflated.buffer);
    } catch (cause) {
      throw createCodedError('ZIP_BOMB', 'ZIP entry exceeds uncompressed cap or has invalid deflate stream', {
        details: { cause: String(cause) },
      });
    }
  }
  if (bytes.length > limit || bytes.length !== entry.uncompressedSize || crc32(bytes) !== entry.checksum) {
    throw createCodedError('ZIP_CHECKSUM', `ZIP entry ${entry.name} failed length or CRC32 check`);
  }
  return bytes;
}

export function validateEntireZip(buf: Buffer, entries: Map<string, ZipEntryRecord>): Map<string, Buffer> {
  const extracted = new Map<string, Buffer>();
  let remaining = MAX_ZIP_TOTAL_UNCOMPRESSED;
  for (const entry of entries.values()) {
    const out = extractZipEntry(buf, entry, remaining);
    remaining -= out.length;
    if (remaining < 0) throw createCodedError('ZIP_BOMB', 'ZIP actual inflated total exceeds 64 MiB cap');
    extracted.set(entry.name, out);
  }
  return extracted;
}
