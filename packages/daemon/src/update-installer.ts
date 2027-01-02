import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  getPinnedSigningKeys, hasConfiguredPinnedSigningKeys, isValidPluginVersion, normalizeVersionTag,
  OASIS_PLUGIN_NAME, type OasisPaths, type ReleaseSigningKeyRecord, type UpdateChannel,
} from '@agy-oasis/protocol';
import {
  sha256Hex, timingSafeHex64Equal as timingSafeHexEqual, verifyDetachedEd25519Signature, verifySignedArtifactEnvelope,
} from './artifact-signature.js';
import { isAllowedGitHubDownloadUrl, type OasisUpdateService, type UpdateFetchFn, type UpdateFetchInit, type UpdateInstallPhase } from './update-checker.js';
import {
  acquireUpdateLock, assertSafePluginDir, formatMarketplaceManageHint, isMarketplaceManagedInstall,
  quoteShellPath, readPluginManifestVersion, resolvePluginDir, swapStagedPlugin,
} from './update-rollback.js';
export { formatMarketplaceManageHint, isMarketplaceManagedInstall, verifyDetachedEd25519Signature, verifySignedArtifactEnvelope };

const MAX_BUNDLE_DOWNLOAD_BYTES = 48 * 1024 * 1024;
const MAX_UPDATER_RESPONSE_BYTES = 64 * 1024 * 1024;
const MAX_BUNDLE_UNZIPPED_BYTES = 72 * 1024 * 1024;
const REQUIRED_RELEASE_FILES = [
  'plugin.json', 'hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json',
  'sidecars/oasis/main.mjs', 'dist/agy-oasis.mjs', 'dist/mcp-server.mjs', 'dist/ssh-remote-worker.mjs',
  'dist/stage-ui.js', 'dist/studio-ui.js', 'dist/studio-visualizers.js',
  'dist/ui/card.html', 'dist/ui/cockpit.html', 'dist/ui/atelier.html', 'hooks/hook-fallback.mjs', 'scripts/plugin-transaction.mjs',
];

export interface DecodedReleaseFile { path: string; sha256: string; executable?: boolean; bytes: Buffer; }
export interface DecodedReleaseBundle { format: 1; id: 'agy-oasis'; version: string; platform: string; files: DecodedReleaseFile[]; }
export interface ApplyUpdateResult { ok: boolean; status: UpdateInstallPhase; targetVersion?: string; message?: string; error?: string; }

export function parseSha256Checksum(rawText: string, expectedFileName?: string): string | null {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = /^([0-9a-fA-F]{64})(?:\s+\*?(.+))?$/.exec(line);
    if (!m) continue;
    const hex = m[1]!.toLowerCase();
    const file = m[2]?.trim();
    if (!expectedFileName || !file || path.basename(file) === expectedFileName) return hex;
  }
  return null;
}

function isSafeRelPath(rel: string): boolean {
  if (typeof rel !== 'string' || !rel || rel.length >= 240 || rel.includes('\\') || rel.includes(':') || rel.startsWith('/')) return false;
  const parts = rel.split('/');
  if (!parts[0] || parts[0].startsWith('.')) return false;
  return parts.every((p) => p && p !== '.' && p !== '..' && !/[ .]$/.test(p) && !/[\x00-\x1f<>"|?*]/.test(p) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p));
}

export function validateAndDecodeReleaseBundle(
  gzBytes: Buffer, expectedArchiveSha256: string, expectedVersion?: string,
): DecodedReleaseBundle {
  if (gzBytes.byteLength === 0 || gzBytes.byteLength > MAX_BUNDLE_DOWNLOAD_BYTES) throw new Error('Release archive size out of bounds');
  if (!timingSafeHexEqual(sha256Hex(gzBytes), expectedArchiveSha256)) throw new Error('Release archive SHA-256 checksum mismatch');
  const raw = JSON.parse(gunzipSync(gzBytes, { maxOutputLength: MAX_BUNDLE_UNZIPPED_BYTES }).toString('utf8')) as {
    format?: number; id?: string; version?: string; platform?: string;
    files?: Array<{ path?: string; sha256?: string; executable?: boolean; data?: string }>;
  };
  if (raw?.format !== 1 || raw.id !== OASIS_PLUGIN_NAME || !isValidPluginVersion(raw.version) || !Array.isArray(raw.files) || raw.files.length > 2000) {
    throw new Error('Invalid release bundle envelope');
  }
  if (expectedVersion && raw.version !== expectedVersion) throw new Error(`Release version mismatch: expected ${expectedVersion}, got ${raw.version}`);
  const files: DecodedReleaseFile[] = [];
  const seen = new Set<string>();
  const dirs = new Set<string>();
  let totalRaw = 0;
  for (const item of raw.files) {
    if (!item.path || !isSafeRelPath(item.path) || typeof item.data !== 'string' || typeof item.sha256 !== 'string') {
      throw new Error(`Invalid entry in release bundle: ${item.path ?? '<unknown>'}`);
    }
    const lower = item.path.normalize('NFC').toLowerCase();
    if (seen.has(lower) || dirs.has(lower)) throw new Error(`Duplicate or conflicting bundle path: ${item.path}`);
    for (let idx = lower.indexOf('/'); idx !== -1; idx = lower.indexOf('/', idx + 1)) {
      const prefix = lower.slice(0, idx);
      if (seen.has(prefix)) throw new Error(`File/directory collision in bundle: ${item.path}`);
      dirs.add(prefix);
    }
    seen.add(lower);
    const bytes = Buffer.from(item.data, 'base64');
    totalRaw += bytes.byteLength;
    if (totalRaw > MAX_BUNDLE_DOWNLOAD_BYTES) throw new Error('Extracted release bundle exceeds 48 MiB limit');
    if (!timingSafeHexEqual(sha256Hex(bytes), item.sha256)) throw new Error(`File SHA-256 mismatch: ${item.path}`);
    files.push({ path: item.path, sha256: item.sha256, executable: Boolean(item.executable), bytes });
  }
  for (const req of REQUIRED_RELEASE_FILES) {
    if (!files.some((f) => f.path === req)) throw new Error(`Release bundle missing required file: ${req}`);
  }
  const readJsonEntry = (p: string) => JSON.parse(files.find((f) => f.path === p)!.bytes.toString('utf8')) as Record<string, unknown>;
  const manifest = readJsonEntry('plugin.json');
  const sidecar = readJsonEntry('sidecars/oasis/sidecar.json') as { env?: Record<string, string> };
  if (manifest.name !== OASIS_PLUGIN_NAME || manifest.version !== raw.version) throw new Error('plugin.json identity/version mismatch');
  if (sidecar.env?.AGY_OASIS_VERSION !== raw.version) throw new Error('sidecar.json version mismatch');
  return { format: 1, id: OASIS_PLUGIN_NAME, version: raw.version!, platform: String(raw.platform || 'universal'), files };
}

function isNode2214(bin: string): boolean {
  try {
    fs.accessSync(bin, fs.constants.X_OK);
    const [maj = 0, min = 0] = execFileSync(bin, ['-p', 'process.versions.node'], { timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('.').map(Number);
    return maj > 22 || (maj === 22 && min >= 14);
  } catch { return false; }
}
function resolveStableNodeRuntime(): string {
  const raw = process.execPath;
  if (process.platform === 'win32' || !/(?:fnm_multishells|Antigravity Helper)/i.test(raw)) return raw;
  if (/fnm_multishells/i.test(raw)) { try { const real = fs.realpathSync(raw); if (real && !/fnm_multishells/i.test(real)) return real; } catch {} }
  for (const c of ['/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node', '/Applications/Antigravity.app/Contents/Resources/bin/agy-node', '/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node']) {
    if (isNode2214(c)) return c;
  }
  return raw;
}

function prepareStagedPlugin(stageDir: string, bundle: DecodedReleaseBundle): void {
  const win = process.platform === 'win32';
  const runtime = resolveStableNodeRuntime();
  fs.mkdirSync(stageDir, { recursive: true });
  for (const f of bundle.files) {
    const dest = path.resolve(stageDir, ...f.path.split('/'));
    if (path.relative(stageDir, dest).startsWith('..')) throw new Error(`Path escape blocked: ${f.path}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.bytes, { mode: !win && f.executable ? 0o755 : 0o644 });
  }
  if (!win) {
    for (const rel of ['bin/OasisAudioCompanion', 'dist/agy-oasis.mjs', 'hooks/hook-fallback.mjs']) {
      const p = path.join(stageDir, rel);
      if (fs.existsSync(p)) fs.chmodSync(p, 0o755);
    }
  }
  const hookRel = `./bin/agy-oasis-hook${win ? '.exe' : ''}`;
  let nativeOk = false;
  const hookAbs = path.join(stageDir, hookRel);
  if (fs.existsSync(hookAbs) && fs.lstatSync(hookAbs).isFile()) {
    try {
      if (!win) fs.chmodSync(hookAbs, 0o755);
      const probeEnv: NodeJS.ProcessEnv = win && process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};
      nativeOk = (JSON.parse(execFileSync(hookAbs, ['--probe'], { timeout: 3000, encoding: 'utf8', env: probeEnv, stdio: ['ignore', 'pipe', 'ignore'] })) as { ok?: boolean }).ok === true;
    } catch {}
  }
  for (const rel of ['hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json']) {
    const full = path.join(stageDir, rel);
    const rewritten = JSON.stringify(JSON.parse(fs.readFileSync(full, 'utf8')), (key, val) => {
      if (key !== 'command' || typeof val !== 'string') return val;
      if (val === 'node') return runtime;
      if (nativeOk && val === 'node ./hooks/hook-fallback.mjs') return hookRel;
      return val.replace(/^node(?=\s)/, () => (/[^\w./:@+\\-]/.test(runtime) ? quoteShellPath(runtime, win) : runtime));
    }, 2);
    fs.writeFileSync(full, `${rewritten}\n`, 'utf8');
  }
}

async function fetchAllowedGitHub(
  fetchFn: UpdateFetchFn,
  initialUrl: string,
  repo: { owner: string; repo: string },
  init: UpdateFetchInit,
  errLabel: string,
): Promise<Awaited<ReturnType<UpdateFetchFn>>> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 5; hop += 1) {
    const res = await fetchFn(currentUrl, { ...init, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers?.get?.('location')?.trim();
      await res.body?.cancel?.().catch(() => {});
      if (!loc) throw new Error(`Redirect missing Location header for ${errLabel}`);
      if (hop >= 5) throw new Error(`Too many redirects for ${errLabel}`);
      const nextUrl = new URL(loc, currentUrl).toString();
      if (!isAllowedGitHubDownloadUrl(nextUrl, repo, { allowRedirectHosts: true })) {
        throw new Error(`Blocked untrusted redirected ${errLabel}`);
      }
      currentUrl = nextUrl;
      continue;
    }
    if (res.url && !isAllowedGitHubDownloadUrl(res.url, repo, { allowRedirectHosts: true })) {
      throw new Error(`Blocked untrusted redirected ${errLabel}`);
    }
    return res;
  }
  throw new Error(`Too many redirects for ${errLabel}`);
}

async function readBoundedBytes(res: Awaited<ReturnType<UpdateFetchFn>>, maxBytes: number): Promise<Buffer> {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('Release archive size out of bounds');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) throw new Error('Release archive size out of bounds');
  return buf;
}

export async function applyPluginUpdate(opts: {
  paths: OasisPaths; env?: NodeJS.ProcessEnv; updateService: OasisUpdateService; fetchFn?: UpdateFetchFn;
  channel?: UpdateChannel; expectedVersion?: string; bundleUrl?: string; sha256?: string; sha256Url?: string;
  sigUrl?: string; signatureBase64?: string; publicKeyPem?: string;
  pinnedKeys?: Readonly<Record<string, ReleaseSigningKeyRecord>>;
  swapSleepMs?: number; scheduleRestart?: () => void;
}): Promise<ApplyUpdateResult> {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetchFn ?? ((url, init) => fetch(url, init));
  const pluginDir = resolvePluginDir(env);
  const lockPath = path.join(opts.paths.oasisHome, 'update.lock');

  let releaseLock: (() => void) | null = null;
  const pinnedVersion = opts.expectedVersion ? (normalizeVersionTag(opts.expectedVersion) || opts.expectedVersion.trim()) : undefined;
  let targetVersion = pinnedVersion;
  try {
    releaseLock = acquireUpdateLock(lockPath);
    assertSafePluginDir(pluginDir);
    if (isMarketplaceManagedInstall(pluginDir)) {
      throw new Error(`Oasis is managed by Antigravity Marketplace; update it from ${formatMarketplaceManageHint(pluginDir)} in the Plugins Manager.`);
    }

    let bundleUrl = opts.bundleUrl;
    let expectedSha = opts.sha256;
    let sha256Url = opts.sha256Url;
    let sigUrl = opts.sigUrl;
    if (!bundleUrl || (!expectedSha && !sha256Url)) {
      const checked = await opts.updateService.check({ force: true, channel: opts.channel ?? opts.updateService.getState().channel });
      if (checked.error) throw new Error(checked.error);
      if (!checked.updateAvailable || !checked.canAutoUpdate || !checked.bundleUrl || !checked.sha256Url) {
        return { ok: false, status: 'idle', error: checked.updateAvailable ? 'Release has no auto-update bundle; please update manually.' : 'Already up to date.' };
      }
      if (pinnedVersion && checked.latestVersion && checked.latestVersion !== pinnedVersion) {
        throw new Error(`Release version mismatch: expected ${pinnedVersion}, got ${checked.latestVersion}`);
      }
      targetVersion = targetVersion || checked.latestVersion || undefined;
      bundleUrl = bundleUrl || checked.bundleUrl;
      sha256Url = sha256Url || checked.sha256Url;
      sigUrl = sigUrl || checked.sigUrl;
    }
    if (!isAllowedGitHubDownloadUrl(bundleUrl, opts.updateService.repo, { allowRedirectHosts: false })) {
      throw new Error('Blocked untrusted update download URL');
    }

    opts.updateService.setInstallPhase('downloading', targetVersion);
    if (!expectedSha && sha256Url) {
      if (!isAllowedGitHubDownloadUrl(sha256Url, opts.updateService.repo, { allowRedirectHosts: false })) {
        throw new Error('Blocked untrusted checksum URL');
      }
      const shaInit: UpdateFetchInit = { method: 'GET', timeoutMs: 20_000, maxResponseBytes: 64 * 1024, signal: AbortSignal.timeout(20_000) };
      const shaRes = await fetchAllowedGitHub(fetchFn, sha256Url, opts.updateService.repo, shaInit, 'checksum URL');
      if (!shaRes.ok) {
        await shaRes.body?.cancel?.().catch(() => {});
        throw new Error(`Failed to fetch release checksum (HTTP ${shaRes.status})`);
      }
      const shaText = (await readBoundedBytes(shaRes, 64 * 1024)).toString('utf8');
      expectedSha = parseSha256Checksum(shaText, path.basename(new URL(bundleUrl).pathname)) ?? undefined;
      if (!expectedSha) throw new Error('Invalid SHA-256 checksum file');
    }

    const binInit: UpdateFetchInit = {
      method: 'GET',
      timeoutMs: 90_000,
      maxResponseBytes: MAX_UPDATER_RESPONSE_BYTES,
      signal: AbortSignal.timeout(90_000),
    };
    const binRes = await fetchAllowedGitHub(fetchFn, bundleUrl, opts.updateService.repo, binInit, 'download URL');
    if (!binRes.ok) {
      await binRes.body?.cancel?.().catch(() => {});
      throw new Error(`Failed to download update bundle (HTTP ${binRes.status})`);
    }
    const rawLen = binRes.headers?.get?.('content-length')?.trim();
    if (rawLen && Number.isFinite(Number(rawLen)) && Number(rawLen) > MAX_BUNDLE_DOWNLOAD_BYTES) {
      await binRes.body?.cancel?.().catch(() => {});
      throw new Error('Release archive size out of bounds');
    }
    const gzBytes = await readBoundedBytes(binRes, MAX_BUNDLE_DOWNLOAD_BYTES);

    opts.updateService.setInstallPhase('verifying', targetVersion);
    let sigRaw = opts.signatureBase64?.trim();
    const requireSig = Boolean(opts.publicKeyPem) || hasConfiguredPinnedSigningKeys('release-bundle', opts.pinnedKeys);
    const hasVerifyKeys = requireSig || getPinnedSigningKeys('release-bundle', opts.pinnedKeys, true).length > 0;
    if (requireSig || (hasVerifyKeys && (sigRaw || sigUrl))) {
      let sigMissingOptional = false;
      if (!sigRaw && sigUrl) {
        if (!isAllowedGitHubDownloadUrl(sigUrl, opts.updateService.repo, { allowRedirectHosts: false })) {
          throw new Error('Blocked untrusted signature URL');
        }
        const sigInit: UpdateFetchInit = { method: 'GET', timeoutMs: 20_000, maxResponseBytes: 8192, signal: AbortSignal.timeout(20_000) };
        const sigRes = await fetchAllowedGitHub(fetchFn, sigUrl, opts.updateService.repo, sigInit, 'signature URL');
        if (!sigRes.ok) {
          await sigRes.body?.cancel?.().catch(() => {});
          if (!requireSig && sigRes.status === 404) sigMissingOptional = true;
          else throw new Error(`Failed to fetch release signature (HTTP ${sigRes.status})`);
        } else {
          sigRaw = (await readBoundedBytes(sigRes, 8192)).toString('utf8').trim();
        }
      }
      if (!sigMissingOptional) {
        const artifactName = path.basename(new URL(bundleUrl).pathname);
        const platMatch = /-(darwin|linux|win32)\.bundle\.gz$/.exec(artifactName);
        const expectedPlatform = platMatch ? platMatch[1]! : 'universal';
        const sigResult = sigRaw
          ? verifySignedArtifactEnvelope({
              payload: gzBytes,
              rawSignature: sigRaw,
              scope: 'release-bundle',
              artifactName,
              expectedVersion: targetVersion,
              expectedPlatform,
              publicKeyPem: opts.publicKeyPem,
              pinnedKeys: opts.pinnedKeys,
              allowLegacyRaw: Boolean(opts.publicKeyPem),
            })
          : { ok: false, reason: 'Missing release signature' };
        if (!sigResult.ok) {
          throw new Error(`Release archive Ed25519 signature verification failed${sigResult.reason ? `: ${sigResult.reason}` : ''}`);
        }
      }
    }
    const decoded = validateAndDecodeReleaseBundle(gzBytes, expectedSha!, targetVersion);
    targetVersion = decoded.version;

    opts.updateService.setInstallPhase('installing', targetVersion);
    const result = await swapStagedPlugin({
      ...opts, env, pluginDir, version: targetVersion, status: 'completed',
      prepare: (dir) => prepareStagedPlugin(dir, decoded),
    });
    const status = result.restarting ? 'restarting' : 'completed';
    try { opts.updateService.setInstallPhase(status, targetVersion); }
    catch { result.message += '. Could not notify the update service'; }
    return { ok: true, status, targetVersion, message: result.message };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    opts.updateService.setInstallPhase('failed', targetVersion, msg);
    return { ok: false, status: 'failed', targetVersion, error: msg };
  } finally {
    releaseLock?.();
  }
}

/** Reads the installed `plugin.json` version on disk to detect external upgrades. */
export function readInstalledPluginVersion(env: NodeJS.ProcessEnv = process.env): string | null {
  return readPluginManifestVersion(resolvePluginDir(env));
}
