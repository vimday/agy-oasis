import { randomBytes } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { CredentialVault } from '../accounts/types.js';
import { createCodedError, sha256Hex } from '../shared/security.js';

export const WEBDAV_SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;
export const WEBDAV_PASSWORD_VAULT_TARGET = 'agy-oasis-secret:webdav-password';

const SENSITIVE_KEY_RE = /(?:auth|credential|password|secret|proxy|private|webdav|path|token(?!Unit$)|api.?key)/i;
const LEAK_RE = /(?:\bsk-[A-Za-z0-9_-]{8,}|\bAIza[A-Za-z0-9_-]{12,}|\bya29\.[A-Za-z0-9_-]{6,}|\bgh[pousr]_[A-Za-z0-9_]{8,}|\bgithub_pat_[A-Za-z0-9_]{8,}|\bbearer\s+[A-Za-z0-9._~+/=-]+|-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|https?:\/\/[^/\s"'<>]*@|[?&](?:access_token|api_key|token|signature|password|secret)=\S)/i;
const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export interface WebdavSnapshotContent {
  settings?: Record<string, string | number | boolean>;
  themes?: Array<{ id: string; name: string; css: string }>;
  i18n?: Record<string, Record<string, string>>;
  packs?: Array<{ kind: string; id: string; json: string }>;
}

export interface WebdavRemoteConfig {
  baseUrl: string;
  username: string;
  remoteDir?: string;
}

export interface WebdavRestorePreview {
  fingerprint: string;
  sections: Array<keyof WebdavSnapshotContent>;
  changedSettings: string[];
  themeCount: number;
  i18nLocales: string[];
  packCount: number;
  content: WebdavSnapshotContent;
}

export interface WebdavLocalAdapter {
  readCurrent(): Promise<WebdavSnapshotContent>;
  applySnapshot(content: WebdavSnapshotContent): Promise<void>;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function scanWebdavText(text: string): string {
  if (LEAK_RE.test(text)) {
    throw createCodedError('WEBDAV_SECRET_DETECTED', 'Refusing to sync content containing potential credentials or secrets');
  }
  return text;
}

function sanitizeSnapshotContent(raw: WebdavSnapshotContent): WebdavSnapshotContent {
  const out: WebdavSnapshotContent = {};
  if (raw.settings !== undefined) {
    if (!raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid settings section');
    const cleanSettings: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(raw.settings)) {
      if (UNSAFE_KEYS.has(k) || SENSITIVE_KEY_RE.test(k)) continue;
      if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') continue;
      if (typeof v === 'string') scanWebdavText(v);
      cleanSettings[k] = v;
    }
    out.settings = cleanSettings;
  }
  if (raw.themes !== undefined) {
    if (!Array.isArray(raw.themes)) throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid themes section');
    if (raw.themes.length > 50) throw createCodedError('WEBDAV_LIMIT', 'Too many themes in WebDAV snapshot');
    out.themes = raw.themes.map((t) => {
      if (!t || typeof t !== 'object' || typeof t.id !== 'string' || typeof t.name !== 'string' || typeof t.css !== 'string') throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid theme entry');
      return { id: scanWebdavText(t.id), name: scanWebdavText(t.name), css: scanWebdavText(t.css) };
    }).sort((a, b) => a.id.localeCompare(b.id));
  }
  if (raw.i18n !== undefined) {
    if (!raw.i18n || typeof raw.i18n !== 'object' || Array.isArray(raw.i18n)) throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid i18n section');
    const cleanI18n: Record<string, Record<string, string>> = {};
    for (const [locale, dict] of Object.entries(raw.i18n)) {
      if (UNSAFE_KEYS.has(locale)) continue;
      if (!dict || typeof dict !== 'object' || Array.isArray(dict)) throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid i18n locale table');
      const entries: Record<string, string> = {};
      for (const [k, v] of Object.entries(dict)) {
        if (UNSAFE_KEYS.has(k)) continue;
        if (typeof v !== 'string') throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid i18n entry');
        entries[scanWebdavText(k)] = scanWebdavText(v);
      }
      cleanI18n[locale] = entries;
    }
    out.i18n = cleanI18n;
  }
  if (raw.packs !== undefined) {
    if (!Array.isArray(raw.packs)) throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid packs section');
    if (raw.packs.length > 64) throw createCodedError('WEBDAV_LIMIT', 'Too many packs in WebDAV snapshot');
    out.packs = raw.packs.map((p) => {
      if (!p || typeof p !== 'object' || typeof p.kind !== 'string' || typeof p.id !== 'string' || typeof p.json !== 'string') throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Invalid pack entry');
      return { kind: scanWebdavText(p.kind), id: scanWebdavText(p.id), json: scanWebdavText(p.json) };
    }).sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
  }
  if (Object.keys(out).length === 0) {
    throw createCodedError('WEBDAV_EMPTY_SNAPSHOT', 'WebDAV snapshot must include at least one non-secret section');
  }
  return out;
}

export function encodeWebdavSnapshot(raw: WebdavSnapshotContent): { bytes: Buffer; fingerprint: string } {
  const content = sanitizeSnapshotContent(raw);
  const envelope = { schemaVersion: 1, containsSecrets: false, content };
  const json = canonicalJson(envelope);
  if (Buffer.byteLength(json, 'utf8') > WEBDAV_SNAPSHOT_MAX_BYTES) {
    throw createCodedError('WEBDAV_LIMIT', 'WebDAV snapshot exceeds 4 MiB limit');
  }
  const bytes = gzipSync(Buffer.from(json, 'utf8'));
  return { bytes, fingerprint: sha256Hex(canonicalJson(content)) };
}

export function decodeWebdavSnapshot(bytes: Buffer, expectedFingerprint?: string): { content: WebdavSnapshotContent; fingerprint: string } {
  if (bytes.byteLength > WEBDAV_SNAPSHOT_MAX_BYTES) {
    throw createCodedError('WEBDAV_LIMIT', 'Compressed WebDAV snapshot exceeds size cap');
  }
  let parsed: { schemaVersion?: number; containsSecrets?: boolean; content?: WebdavSnapshotContent };
  try {
    const raw = gunzipSync(bytes, { maxOutputLength: WEBDAV_SNAPSHOT_MAX_BYTES }).toString('utf8');
    parsed = JSON.parse(raw) as typeof parsed;
  } catch (err) {
    throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Failed to decode gzipped WebDAV snapshot', { details: { cause: String(err) } });
  }
  if (parsed.schemaVersion !== 1 || parsed.containsSecrets !== false || !parsed.content) {
    throw createCodedError('WEBDAV_INVALID_SNAPSHOT', 'Unexpected WebDAV snapshot envelope');
  }
  const content = sanitizeSnapshotContent(parsed.content);
  const fingerprint = sha256Hex(canonicalJson(content));
  if (expectedFingerprint && fingerprint !== expectedFingerprint) {
    throw createCodedError('WEBDAV_FINGERPRINT_MISMATCH', 'WebDAV snapshot fingerprint mismatch');
  }
  return { content, fingerprint };
}

export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: Uint8Array | string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}>;

export class WebdavSyncService {
  private readonly vault: CredentialVault;
  private readonly fetchFn: FetchLike;
  private pendingPreview: { token: string; preview: WebdavRestorePreview; createdAtMs: number } | null = null;

  constructor(options: { vault: CredentialVault; fetchFn?: FetchLike }) {
    this.vault = options.vault;
    this.fetchFn = options.fetchFn ?? (fetch as unknown as FetchLike);
  }

  async setPassword(password: string): Promise<void> {
    const res = await this.vault.write(WEBDAV_PASSWORD_VAULT_TARGET, password);
    if (!res.ok) throw createCodedError('VAULT_WRITE_FAILED', res.error || 'Failed to save WebDAV password in vault');
  }

  async clearPassword(): Promise<boolean> {
    return this.vault.remove(WEBDAV_PASSWORD_VAULT_TARGET);
  }

  async hasPassword(): Promise<boolean> {
    const meta = await this.vault.inspect(WEBDAV_PASSWORD_VAULT_TARGET);
    return meta.exists;
  }

  private async authHeader(username: string): Promise<string> {
    const pwdBuf = await this.vault.read(WEBDAV_PASSWORD_VAULT_TARGET);
    if (!pwdBuf) throw createCodedError('WEBDAV_NO_PASSWORD', 'WebDAV password is not stored in CredentialVault');
    try {
      const token = Buffer.from(`${username}:${pwdBuf.toString('utf8')}`, 'utf8').toString('base64');
      return `Basic ${token}`;
    } finally {
      pwdBuf.fill(0);
    }
  }

  private resolveDirUrl(cfg: WebdavRemoteConfig): string {
    let parsed: URL;
    try { parsed = new URL(cfg.baseUrl); } catch {
      throw createCodedError('WEBDAV_INVALID_URL', 'WebDAV base URL is invalid');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw createCodedError('WEBDAV_INVALID_URL', 'WebDAV base URL must use http or https');
    }
    const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (parsed.protocol === 'http:' && !isLoopback) {
      throw createCodedError('WEBDAV_INSECURE_URL', 'WebDAV base URL must use https:// for non-loopback hosts');
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw createCodedError('WEBDAV_INVALID_URL', 'WebDAV base URL must not contain credentials, query strings, or fragments');
    }
    const base = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    const rawDir = (cfg.remoteDir ?? 'agy-oasis').replace(/^\/+|\/+$/g, '');
    const segments = rawDir ? rawDir.split('/').filter(Boolean) : [];
    if (segments.some((s) => s === '.' || s === '..' || /[\x00-\x1f\x7f\\]/.test(s))) {
      throw createCodedError('WEBDAV_INVALID_DIR', 'WebDAV remoteDir contains invalid path segments');
    }
    const encodedDir = segments.map(encodeURIComponent).join('/');
    return encodedDir ? `${base}/${encodedDir}` : base;
  }

  private resolveRemoteUrls(cfg: WebdavRemoteConfig, fingerprint: string): { dirUrl: string; snapshotUrl: string; latestUrl: string } {
    if (!/^[0-9a-f]{16,64}$/i.test(fingerprint)) {
      throw createCodedError('WEBDAV_INVALID_FINGERPRINT', 'WebDAV snapshot fingerprint must be hexadecimal');
    }
    const dirUrl = this.resolveDirUrl(cfg);
    return {
      dirUrl,
      snapshotUrl: `${dirUrl}/snapshot-${fingerprint.slice(0, 16).toLowerCase()}.json.gz`,
      latestUrl: `${dirUrl}/latest.json`,
    };
  }

  private async readBoundedBody(res: Awaited<ReturnType<FetchLike>>, maxBytes: number): Promise<Buffer> {
    const reader = (res as { body?: { getReader?: () => ReadableStreamDefaultReader<Uint8Array> } }).body?.getReader?.();
    if (!reader) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > maxBytes) throw createCodedError('WEBDAV_LIMIT', 'WebDAV response exceeds limit');
      return buf;
    }
    const chunks: Buffer[] = []; let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) { await reader.cancel().catch(() => {}); throw createCodedError('WEBDAV_LIMIT', 'WebDAV response exceeds limit'); }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    return Buffer.concat(chunks, total);
  }
  private timedFetch(url: string, init: NonNullable<Parameters<FetchLike>[1]>): ReturnType<FetchLike> { return this.fetchFn(url, { ...init, signal: init.signal ?? AbortSignal.timeout(30_000) }); }
  async discoverLatestFingerprint(cfg: WebdavRemoteConfig): Promise<string | null> {
    const res = await this.timedFetch(`${this.resolveDirUrl(cfg)}/latest.json`, { method: 'GET', headers: { Authorization: await this.authHeader(cfg.username) } }).catch(() => null);
    if (!res || !res.ok) return null;
    try {
      const data = JSON.parse((await this.readBoundedBody(res, 64 * 1024)).toString('utf8')) as { fingerprint?: unknown };
      if (typeof data?.fingerprint === 'string' && /^[0-9a-f]{16,64}$/i.test(data.fingerprint)) return data.fingerprint.toLowerCase();
    } catch {}
    return null;
  }

  async uploadSnapshot(
    cfg: WebdavRemoteConfig,
    content: WebdavSnapshotContent,
  ): Promise<{ fingerprint: string; deduplicated: boolean; url: string }> {
    const { bytes, fingerprint } = encodeWebdavSnapshot(content);
    const { dirUrl, snapshotUrl: url, latestUrl } = this.resolveRemoteUrls(cfg, fingerprint);
    const auth = await this.authHeader(cfg.username);
    const doPut = () => this.timedFetch(url, {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/gzip', 'If-None-Match': '*' },
      body: bytes,
    });
    const drain = (r: unknown) => {
      const b = (r as { body?: { cancel?: () => Promise<unknown> } | null } | null | undefined)?.body;
      void b?.cancel?.().catch(() => {});
    };
    let res = await doPut();
    if (res.status === 404 || res.status === 409) {
      drain(res);
      drain(await this.timedFetch(`${dirUrl}/`, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => {}));
      res = await doPut();
    }
    const deduplicated = res.status === 412;
    drain(res);
    if (!deduplicated && !res.ok) {
      throw createCodedError('WEBDAV_UPLOAD_FAILED', `WebDAV PUT failed with HTTP ${res.status}`, { status: res.status });
    }
    const latestPayload = Buffer.from(JSON.stringify({ version: 1, fingerprint, updatedAtMs: Date.now() }), 'utf8');
    drain(await this.timedFetch(latestUrl, {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: latestPayload,
    }).catch(() => {}));
    return { fingerprint, deduplicated, url };
  }

  async previewRestore(
    cfg: WebdavRemoteConfig,
    fingerprint: string,
    local: WebdavLocalAdapter,
  ): Promise<{ previewToken: string; preview: WebdavRestorePreview }> {
    const { snapshotUrl: url } = this.resolveRemoteUrls(cfg, fingerprint);
    const auth = await this.authHeader(cfg.username);
    const res = await this.timedFetch(url, { method: 'GET', headers: { Authorization: auth } });
    if (!res.ok) {
      throw createCodedError('WEBDAV_DOWNLOAD_FAILED', `WebDAV GET failed with HTTP ${res.status}`, { status: res.status });
    }
    const decoded = decodeWebdavSnapshot(await this.readBoundedBody(res, WEBDAV_SNAPSHOT_MAX_BYTES), fingerprint);
    const current = await local.readCurrent();
    const curSettings = current.settings ?? {};
    const nextSettings = decoded.content.settings ?? {};
    const changedSettings = Object.keys({ ...curSettings, ...nextSettings }).filter(
      (k) => curSettings[k] !== nextSettings[k],
    );
    const preview: WebdavRestorePreview = {
      fingerprint: decoded.fingerprint,
      sections: Object.keys(decoded.content) as Array<keyof WebdavSnapshotContent>,
      changedSettings,
      themeCount: decoded.content.themes?.length ?? 0,
      i18nLocales: Object.keys(decoded.content.i18n ?? {}),
      packCount: decoded.content.packs?.length ?? 0,
      content: decoded.content,
    };
    const token = randomBytes(16).toString('hex');
    this.pendingPreview = { token, preview, createdAtMs: Date.now() };
    return { previewToken: token, preview };
  }

  async applyRestore(
    previewToken: string,
    local: WebdavLocalAdapter,
  ): Promise<{ applied: boolean; rolledBack: boolean; backupFingerprint: string }> {
    if (!this.pendingPreview || this.pendingPreview.token !== previewToken || Date.now() - this.pendingPreview.createdAtMs > 600_000) {
      throw createCodedError('WEBDAV_PREVIEW_REQUIRED', 'Restore requires a valid preview token before apply');
    }
    const target = this.pendingPreview.preview.content;
    const backupContent = await local.readCurrent();
    let backupFingerprint = 'empty';
    try {
      backupFingerprint = encodeWebdavSnapshot(backupContent).fingerprint;
    } catch (err) {
      if ((err as { code?: string })?.code !== 'WEBDAV_EMPTY_SNAPSHOT') throw err;
    }
    try {
      await local.applySnapshot(target);
      this.pendingPreview = null;
      return { applied: true, rolledBack: false, backupFingerprint };
    } catch (err) {
      await local.applySnapshot(backupContent).catch(() => {});
      throw createCodedError('WEBDAV_APPLY_ROLLED_BACK', 'WebDAV restore failed; previous state restored', {
        details: { cause: err instanceof Error ? err.message : String(err), backupFingerprint },
      });
    }
  }
}
