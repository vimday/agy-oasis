import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import {
  assertNoSymlinkAncestors,
  atomicWriteFileSync,
  createCodedError,
  readFileNoFollowBounded,
  redactSensitiveText,
  resolveEffectiveHome,
  sha256Hex,
} from '../shared/security.js';
import type { SshRemoteManager } from './ssh-remote.js';

export const USAGE_SYNC_FORMAT = 'agy-oasis-usage-sync';
export const USAGE_SYNC_SCHEMA_VERSION = 1;
export const USAGE_SYNC_RETENTION_MS = 90 * 86_400_000;
export const USAGE_SYNC_MAX_FUTURE_SKEW_MS = 86_400_000;
export const USAGE_SYNC_MAX_REQUESTS = 20_000;
export const USAGE_SYNC_MAX_FILE_BYTES = 32 * 1024 * 1024;
export const USAGE_SYNC_MAX_PEER_FILES = 64;

const DEVICE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{3,127}$/;
const PEER_FILE_RE = /^(?:device|ssh)-[a-zA-Z0-9._-]+\.json$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

export interface DeviceIdentity {
  deviceId: string;
  deviceName: string;
  createdAtMs: number;
}

export interface RedactedUsageRecord {
  id: string;
  timestampMs: number;
  source: 'app' | 'cli' | 'acp';
  model: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  costUsd: number;
  costKnown?: boolean;
  status: 'success' | 'error' | 'recorded';
  accountHash?: string;
}

export interface UsageSyncEnvelope {
  format: typeof USAGE_SYNC_FORMAT;
  schemaVersion: typeof USAGE_SYNC_SCHEMA_VERSION;
  deviceId: string;
  deviceName: string;
  exportedAtMs: number;
  records: RedactedUsageRecord[];
}

export function sanitizeDeviceName(raw: string, fallback = 'local-device'): string {
  const clean = raw.replace(CONTROL_CHARS_RE, '').trim().slice(0, 64);
  return clean || fallback;
}

export function ensureDeviceIdentity(
  dataDir: string,
  options: { deviceName?: string; create?: boolean; hostnameFn?: () => string } = {},
): DeviceIdentity {
  const dir = resolve(dataDir);
  assertNoSymlinkAncestors(dir);
  const filePath = join(dir, 'device.json');
  let deviceId = '';
  let createdAtMs = Date.now();
  try {
    const st = lstatSync(filePath);
    if (st.isFile() && !st.isSymbolicLink()) {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as { deviceId?: string; createdAtMs?: number };
      if (typeof parsed.deviceId === 'string' && DEVICE_ID_RE.test(parsed.deviceId)) {
        deviceId = parsed.deviceId;
        if (typeof parsed.createdAtMs === 'number' && Number.isFinite(parsed.createdAtMs)) {
          createdAtMs = parsed.createdAtMs;
        }
      }
    }
  } catch {
    // Regenerate below if create !== false
  }
  if (!deviceId && options.create !== false) {
    deviceId = randomUUID();
    createdAtMs = Date.now();
    atomicWriteFileSync(filePath, JSON.stringify({ deviceId, createdAtMs }, null, 2), { mode: 0o600, dirMode: 0o700 });
  }
  const hostDefault = sanitizeDeviceName((options.hostnameFn ?? hostname)(), 'local-device');
  return {
    deviceId,
    deviceName: sanitizeDeviceName(options.deviceName || hostDefault, hostDefault),
    createdAtMs,
  };
}

export function resolveSafeSyncDir(
  rawSyncDir: string,
  homeOrOptions?: string | { home?: string; env?: NodeJS.ProcessEnv },
): string {
  const home = typeof homeOrOptions === 'string'
    ? homeOrOptions
    : (homeOrOptions?.home ?? resolveEffectiveHome(homeOrOptions?.env ?? process.env));
  const candidate = rawSyncDir.trim();
  if (!candidate || CONTROL_CHARS_RE.test(candidate)) return '';
  if (candidate.split(/[\\/]+/).includes('..')) {
    throw createCodedError('PATH_TRAVERSAL', 'Sync directory cannot contain parent traversal');
  }
  const expanded = candidate === '~'
    ? home
    : candidate.startsWith('~/') || candidate.startsWith('~\\')
      ? join(home, candidate.slice(2))
      : candidate;
  if (!isAbsolute(expanded)) {
    throw createCodedError('INVALID_SYNC_DIR', 'Sync directory must be an absolute path');
  }
  const resolved = resolve(expanded);
  assertNoSymlinkAncestors(resolved);
  return resolved;
}

export function redactUsageRecord(
  raw: Partial<RedactedUsageRecord> & { accountEmail?: string },
  now = Date.now(),
): RedactedUsageRecord | null {
  const ts = Number(raw.timestampMs);
  if (!Number.isFinite(ts) || ts < now - USAGE_SYNC_RETENTION_MS || ts > now + USAGE_SYNC_MAX_FUTURE_SKEW_MS) {
    return null;
  }
  const model = redactSensitiveText(String(raw.model || 'unknown')).replace(CONTROL_CHARS_RE, '').slice(0, 120);
  const source: RedactedUsageRecord['source'] = raw.source === 'cli' || raw.source === 'acp' ? raw.source : 'app';
  const status: RedactedUsageRecord['status'] = raw.status === 'error' || raw.status === 'recorded' ? raw.status : 'success';
  const nonNeg = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const accountHash = raw.accountHash
    ? String(raw.accountHash).slice(0, 16)
    : raw.accountEmail
      ? sha256Hex(raw.accountEmail.trim().toLowerCase()).slice(0, 16)
      : undefined;
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 128)
    : sha256Hex(`${ts}:${source}:${model}:${nonNeg(raw.inputTokens)}:${nonNeg(raw.outputTokens)}`).slice(0, 24);
  return {
    id,
    timestampMs: Math.floor(ts),
    source,
    model,
    inputTokens: Math.floor(nonNeg(raw.inputTokens)),
    cacheReadTokens: Math.floor(nonNeg(raw.cacheReadTokens)),
    outputTokens: Math.floor(nonNeg(raw.outputTokens)),
    costUsd: Number(nonNeg(raw.costUsd).toFixed(6)),
    costKnown: raw.costKnown !== false && typeof raw.costUsd === 'number' && Number.isFinite(raw.costUsd) && raw.costUsd >= 0,
    status,
    ...(accountHash ? { accountHash } : {}),
  };
}

export function exportUsageToSharedFolder(options: {
  syncDir: string;
  identity: DeviceIdentity;
  records: ReadonlyArray<Partial<RedactedUsageRecord> & { accountEmail?: string }>;
  now?: number;
  home?: string;
  env?: NodeJS.ProcessEnv;
}): { filePath: string; exportedCount: number } {
  const now = options.now ?? Date.now();
  const safeDir = resolveSafeSyncDir(options.syncDir, { home: options.home, env: options.env });
  mkdirSync(safeDir, { recursive: true, mode: 0o700 });
  assertNoSymlinkAncestors(safeDir);
  if (!DEVICE_ID_RE.test(options.identity.deviceId)) {
    throw createCodedError('INVALID_DEVICE_ID', 'Invalid sync device ID');
  }
  const cleanRecords: RedactedUsageRecord[] = [];
  for (const r of options.records) {
    if (cleanRecords.length >= USAGE_SYNC_MAX_REQUESTS) break;
    const redacted = redactUsageRecord(r, now);
    if (redacted) cleanRecords.push(redacted);
  }
  const envelope: UsageSyncEnvelope = {
    format: USAGE_SYNC_FORMAT,
    schemaVersion: USAGE_SYNC_SCHEMA_VERSION,
    deviceId: options.identity.deviceId,
    deviceName: sanitizeDeviceName(options.identity.deviceName),
    exportedAtMs: now,
    records: cleanRecords,
  };
  const filePath = join(safeDir, `device-${options.identity.deviceId}.json`);
  assertNoSymlinkAncestors(filePath);
  const serialized = JSON.stringify(envelope);
  if (Buffer.byteLength(serialized, 'utf8') > USAGE_SYNC_MAX_FILE_BYTES) {
    throw createCodedError('SYNC_FILE_TOO_LARGE', 'Usage export exceeds 32 MiB cap');
  }
  atomicWriteFileSync(filePath, serialized, { mode: 0o600, dirMode: 0o700 });
  return { filePath, exportedCount: cleanRecords.length };
}

export function importUsageFromSharedFolder(options: {
  syncDir: string;
  excludeDeviceId?: string;
  /** Local storage can have a shorter lifetime than an existing shared envelope. */
  startMs?: number;
  now?: number;
  home?: string;
  env?: NodeJS.ProcessEnv;
}): { peers: Array<{ deviceId: string; deviceName: string; recordCount: number }>; records: RedactedUsageRecord[] } {
  const now = options.now ?? Date.now();
  const safeDir = resolveSafeSyncDir(options.syncDir, { home: options.home, env: options.env });
  assertNoSymlinkAncestors(safeDir);
  const entries = readdirSync(safeDir, { withFileTypes: true });
  const peers: Array<{ deviceId: string; deviceName: string; recordCount: number }> = [];
  const merged = new Map<string, RedactedUsageRecord>();
  let peerFilesRead = 0;

  for (const entry of entries) {
    if (peerFilesRead >= USAGE_SYNC_MAX_PEER_FILES) break;
    if (entry.isSymbolicLink() || !entry.isFile() || !PEER_FILE_RE.test(entry.name)) continue;
    const fullPath = join(safeDir, entry.name);
    assertNoSymlinkAncestors(fullPath);
    try {
      const raw = readFileNoFollowBounded(fullPath, USAGE_SYNC_MAX_FILE_BYTES).toString('utf8');
      const parsed = JSON.parse(raw) as Partial<UsageSyncEnvelope>;
      if (parsed.format !== USAGE_SYNC_FORMAT || parsed.schemaVersion !== USAGE_SYNC_SCHEMA_VERSION) continue;
      if (!parsed.deviceId || !DEVICE_ID_RE.test(parsed.deviceId)) continue;
      if (options.excludeDeviceId && parsed.deviceId === options.excludeDeviceId) continue;
      peerFilesRead++;
      let count = 0;
      for (const item of Array.isArray(parsed.records) ? parsed.records.slice(0, USAGE_SYNC_MAX_REQUESTS) : []) {
        const clean = redactUsageRecord(item, now);
        if (!clean || clean.timestampMs < (options.startMs ?? 0) || clean.id.startsWith('sync:')) continue;
        const dedupeKey = `${parsed.deviceId}:${clean.id}`;
        if (!merged.has(dedupeKey)) {
          merged.set(dedupeKey, clean);
          count++;
        }
      }
      peers.push({
        deviceId: parsed.deviceId,
        deviceName: sanitizeDeviceName(String(parsed.deviceName || parsed.deviceId)),
        recordCount: count,
      });
    } catch {
      // Skip malformed or untrusted peer files
    }
  }
  return { peers, records: [...merged.values()] };
}

export async function pullUsageFromSshHost(
  sshManager: SshRemoteManager,
  host: string,
): Promise<Record<string, unknown>> {
  return sshManager.call(host, 'usageExport');
}
