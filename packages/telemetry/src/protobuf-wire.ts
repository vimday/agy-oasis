// Wire-level protobuf reader & workspace URI/metadata decoders. Unknown fields are skipped cleanly.

export type ProtobufValue = number | Buffer;
export type ProtobufFieldMap = Map<number, ProtobufValue[]>;

export function decodeFields(bytes: Uint8Array | Buffer | null | undefined): ProtobufFieldMap {
  const data = bytes ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) : Buffer.alloc(0);
  const result: ProtobufFieldMap = new Map();
  let offset = 0;

  const readVarint = (): bigint => {
    let value = 0n;
    for (let shift = 0n; shift < 70n && offset < data.length; shift += 7n) {
      const byte = data[offset++];
      value |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error('Invalid protobuf varint');
  };

  while (offset < data.length) {
    const key = Number(readVarint());
    const fieldNumber = key >>> 3;
    const wireType = key & 7;
    if (!fieldNumber) throw new Error('Invalid protobuf field number');
    let value: ProtobufValue;
    if (wireType === 0) {
      value = Number(BigInt.asIntN(64, readVarint()));
    } else if (wireType === 1 || wireType === 2 || wireType === 5) {
      const length = wireType === 2 ? Number(readVarint()) : wireType === 1 ? 8 : 4;
      if (length < 0 || offset + length > data.length) throw new Error('Truncated protobuf field');
      value = data.subarray(offset, offset + length);
      offset += length;
    } else {
      throw new Error(`Unsupported protobuf wire type: ${wireType}`);
    }
    let list = result.get(fieldNumber);
    if (!list) {
      list = [];
      result.set(fieldNumber, list);
    }
    list.push(value);
  }
  return result;
}

export function firstValue(map: ProtobufFieldMap, fieldNumber: number): ProtobufValue | null {
  return map.get(fieldNumber)?.[0] ?? null;
}

export function firstNumber(map: ProtobufFieldMap, fieldNumber: number, fallback = 0): number {
  const v = firstValue(map, fieldNumber);
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function firstBuffer(map: ProtobufFieldMap, fieldNumber: number): Buffer | null {
  const v = firstValue(map, fieldNumber);
  return Buffer.isBuffer(v) ? v : null;
}

export function nestedFields(map: ProtobufFieldMap, fieldNumber: number): ProtobufFieldMap {
  const buf = firstBuffer(map, fieldNumber);
  return buf ? decodeFields(buf) : new Map();
}

export function stringField(map: ProtobufFieldMap, fieldNumber: number): string {
  const buf = firstBuffer(map, fieldNumber);
  return buf ? buf.toString('utf8') : '';
}

export function decodeTimestampMs(bytes: ProtobufValue | null | undefined): number | null {
  if (!bytes || !Buffer.isBuffer(bytes) || bytes.length === 0) return null;
  const map = decodeFields(bytes);
  return firstNumber(map, 1, 0) * 1000 + firstNumber(map, 2, 0) / 1e6;
}

export function decodePackedVarints(values: readonly ProtobufValue[] | undefined): number[] {
  if (!values || values.length === 0) return [];
  const out: number[] = [];
  for (const v of values) {
    if (typeof v === 'number') {
      out.push(v);
      continue;
    }
    let acc = 0;
    let shift = 0;
    for (const byte of v) {
      acc |= (byte & 0x7f) << shift;
      if ((byte & 0x80) !== 0) shift += 7;
      else { out.push(acc); acc = 0; shift = 0; }
    }
  }
  return out;
}

export interface ParsedWorkspacePath {
  name: string;
  path: string;
}

export interface WorkspaceDetailEntry extends ParsedWorkspacePath {
  gitRootPath?: string;
  repoName?: string;
  recordedBranch?: string;
}

export interface DecodedWorkspaceDetails extends WorkspaceDetailEntry {
  projectId?: string;
  worktreeId?: string;
  workspaces: WorkspaceDetailEntry[];
}

export function parseWorkspaceUri(uri = ''): ParsedWorkspacePath | null {
  const raw = String(uri || '').trim();
  if (!raw) return null;
  let path = raw;
  if (/^file:\/\//i.test(path)) {
    path = path.replace(/^file:\/\//i, '');
    if (/^localhost\//i.test(path)) path = path.slice('localhost'.length);
  } else if (/^vscode-remote:\/\//i.test(path)) {
    path = path.replace(/^vscode-remote:\/\/[^/]*/i, '');
  }
  try { path = decodeURIComponent(path); } catch { /* keep raw */ }
  path = path.replace(/\\/g, '/');
  if (/^\/[a-zA-Z]:(?:\/|$)/.test(path)) path = path.slice(1);
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (!path) return null;
  const segments = path.split('/').filter(Boolean);
  return { name: segments[segments.length - 1] ?? path, path };
}

export function decodeWorkspaceMetadata(bytes: Uint8Array | Buffer | null | undefined): ParsedWorkspacePath | null {
  if (!bytes || bytes.length === 0) return null;
  try {
    const root = decodeFields(bytes);
    for (const buf of root.get(1) ?? []) {
      if (!Buffer.isBuffer(buf) || buf.length === 0) continue;
      try {
        const w = decodeFields(buf);
        const parsed = parseWorkspaceUri(stringField(w, 1) || stringField(w, 2));
        if (parsed) return parsed;
      } catch { /* ignore malformed entry */ }
    }
    for (const buf of root.get(7) ?? []) {
      if (!Buffer.isBuffer(buf) || buf.length === 0) continue;
      const raw = buf.toString('utf8').trim();
      if (!/^(?:file:\/\/|vscode-remote:\/\/|[a-zA-Z]:[\\/]|\/)/i.test(raw)) continue;
      const parsed = parseWorkspaceUri(raw);
      if (parsed) return parsed;
    }
  } catch { /* ignore malformed blob */ }
  return null;
}

export function decodeWorkspaceDetails(bytes: Uint8Array | Buffer | null | undefined): DecodedWorkspaceDetails | null {
  if (!bytes || bytes.length === 0) return null;
  try {
    const root = decodeFields(bytes);
    const projectId = stringField(root, 18);
    const worktreeId = stringField(root, 19);
    const workspaces: WorkspaceDetailEntry[] = [];
    for (const buf of root.get(1) ?? []) {
      if (!Buffer.isBuffer(buf) || buf.length === 0) continue;
      try {
        const w = decodeFields(buf);
        const folder = parseWorkspaceUri(stringField(w, 1) || stringField(w, 2));
        if (!folder) continue;
        const gitRoot = parseWorkspaceUri(stringField(w, 2));
        const repoMeta = nestedFields(w, 3);
        const repoName = repoMeta.size > 0 ? stringField(repoMeta, 1) : '';
        const recordedBranch = stringField(w, 4);
        workspaces.push({
          name: folder.name,
          path: folder.path,
          ...(gitRoot ? { gitRootPath: gitRoot.path } : {}),
          ...(repoName ? { repoName } : {}),
          ...(recordedBranch ? { recordedBranch } : {}),
        });
      } catch { /* ignore malformed */ }
    }
    if (workspaces.length === 0) {
      for (const buf of root.get(7) ?? []) {
        if (!Buffer.isBuffer(buf) || buf.length === 0) continue;
        const raw = buf.toString('utf8').trim();
        if (!/^(?:file:\/\/|vscode-remote:\/\/|[a-zA-Z]:[\\/]|\/)/i.test(raw)) continue;
        const parsed = parseWorkspaceUri(raw);
        if (parsed) workspaces.push({ name: parsed.name, path: parsed.path });
      }
    }
    if (workspaces.length === 0) return null;
    return {
      ...workspaces[0],
      ...(projectId ? { projectId } : {}),
      ...(worktreeId ? { worktreeId } : {}),
      workspaces,
    };
  } catch {
    return null;
  }
}
