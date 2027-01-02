import {
  compareSemver, hasConfiguredPinnedSigningKeys, isNewerVersion, normalizeVersionTag,
  OASIS_PLUGIN_NAME, OASIS_PROTOCOL_VERSION, OASIS_REPO_NAME, OASIS_REPO_OWNER,
  type UpdateChannel,
} from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';

export type UpdateInstallPhase =
  | 'idle' | 'checking' | 'downloading' | 'verifying' | 'installing' | 'restarting' | 'completed' | 'failed';

export interface UpdateCheckSnapshot {
  currentVersion: string; channel: UpdateChannel; latestVersion: string | null;
  updateAvailable: boolean; upToDate?: boolean; canAutoUpdate: boolean;
  bundleUrl?: string; sha256Url?: string; sigUrl?: string; releaseUrl: string;
  releaseNotes?: string; publishedAt?: string; checkedAt: number; error?: string;
}

export interface UpdateServiceState extends UpdateCheckSnapshot {
  updateStatus: UpdateInstallPhase; targetVersion?: string; updateError?: string;
}

export type UpdateFetchInit = RequestInit & {
  timeoutMs?: number;
  maxResponseBytes?: number;
};

export type UpdateFetchFn = (
  url: string,
  init?: UpdateFetchInit,
) => Promise<{
  ok: boolean; status: number; url?: string; headers: Headers;
  body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer>;
}>;

const ALLOWED_GITHUB_REDIRECT_HOSTS = new Set([
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

const CACHE_SETTING_KEY = 'update_check_cache_v1';
const CHECK_CACHE_TTL_MS = 6 * 60 * 60_000;
const CHECK_TIMEOUT_MS = 12_000;
const ACTIVE_INSTALL_PHASES = new Set<UpdateInstallPhase>(['downloading', 'verifying', 'installing', 'restarting']);
const PLATFORM_BUNDLE_OS = new Set<NodeJS.Platform>(['darwin', 'linux', 'win32']);

export function parseGitHubRepoSlug(raw?: string): { owner: string; repo: string } {
  const m = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec((raw || '').trim());
  return m ? { owner: m[1]!, repo: m[2]! } : { owner: OASIS_REPO_OWNER, repo: OASIS_REPO_NAME };
}

export function isAllowedGitHubDownloadUrl(
  rawUrl: string,
  repo: { owner: string; repo: string },
  opts: { allowRedirectHosts?: boolean } = {},
): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    const prefix = `/${repo.owner}/${repo.repo}/releases/download/`.toLowerCase();
    if (host === 'github.com') {
      return u.pathname.toLowerCase().startsWith(prefix) && u.pathname.length > prefix.length;
    }
    if (opts.allowRedirectHosts !== false && ALLOWED_GITHUB_REDIRECT_HOSTS.has(host)) {
      return u.pathname.length > 1;
    }
    return false;
  } catch {
    return false;
  }
}

interface GitHubReleaseAsset { name?: string; browser_download_url?: string; }
interface GitHubReleaseRecord {
  tag_name?: string; html_url?: string; body?: string; draft?: boolean; prerelease?: boolean;
  published_at?: string; assets?: GitHubReleaseAsset[];
}

function selectBundleAssets(
  assets: GitHubReleaseAsset[] | undefined,
  version: string,
  platform: NodeJS.Platform,
  repo: { owner: string; repo: string },
): { bundleUrl?: string; sha256Url?: string; sigUrl?: string } {
  const list = Array.isArray(assets) ? assets : [];
  const preferredNames = [
    `${OASIS_PLUGIN_NAME}-v${version}-${platform}.bundle.gz`,
    `${OASIS_PLUGIN_NAME}-v${version}.bundle.gz`,
  ];
  for (const name of preferredNames) {
    const bundle = list.find((a) => a.name === name && typeof a.browser_download_url === 'string');
    const sha = list.find((a) => a.name === `${name}.sha256` && typeof a.browser_download_url === 'string');
    const sig = list.find((a) => a.name === `${name}.sig` && typeof a.browser_download_url === 'string');
    if (
      bundle?.browser_download_url && sha?.browser_download_url &&
      isAllowedGitHubDownloadUrl(bundle.browser_download_url, repo, { allowRedirectHosts: false }) &&
      isAllowedGitHubDownloadUrl(sha.browser_download_url, repo, { allowRedirectHosts: false })
    ) {
      const sigUrl = sig?.browser_download_url && isAllowedGitHubDownloadUrl(sig.browser_download_url, repo, { allowRedirectHosts: false })
        ? sig.browser_download_url
        : undefined;
      return { bundleUrl: bundle.browser_download_url, sha256Url: sha.browser_download_url, ...(sigUrl ? { sigUrl } : {}) };
    }
  }
  return {};
}

export function formatReleaseNotesForLocale(raw: string | undefined, locale = 'en'): string {
  const text = String(raw ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';
  if (/^##\s+(?:中文|简体中文)/im.test(text) && /^##\s+English/im.test(text)) {
    const wantZh = locale.toLowerCase().startsWith('zh');
    const out: string[] = [];
    let capture = false;
    for (const line of text.split('\n')) {
      if (/^##\s+/.test(line.trim())) {
        capture = wantZh ? /^##\s+(?:中文|简体中文)/i.test(line.trim()) : /^##\s+English/i.test(line.trim());
        continue;
      }
      if (capture) out.push(line);
    }
    const picked = out.join('\n').trim();
    if (picked) return picked.slice(0, 8000);
  }
  return text.slice(0, 8000);
}

export interface OasisUpdateServiceOptions {
  currentVersion?: string; db?: OasisDb; env?: NodeJS.ProcessEnv;
  allowRepoOverride?: boolean;
  fetchFn?: UpdateFetchFn; platform?: NodeJS.Platform; now?: () => number;
  onChange?: (state: UpdateServiceState) => void;
}

export class OasisUpdateService {
  readonly repo: { owner: string; repo: string };
  private readonly currentVersion: string;
  private readonly db?: OasisDb;
  private readonly fetchFn: UpdateFetchFn;
  private readonly platform: NodeJS.Platform;
  private readonly now: () => number;
  private readonly onChange?: (state: UpdateServiceState) => void;
  private state: UpdateServiceState;
  private readonly inflight = new Map<UpdateChannel, Promise<UpdateServiceState>>();

  constructor(opts: OasisUpdateServiceOptions = {}) {
    this.currentVersion = opts.currentVersion ?? OASIS_PROTOCOL_VERSION;
    this.db = opts.db;
    this.repo = opts.allowRepoOverride ? parseGitHubRepoSlug(opts.env?.AGY_OASIS_UPDATE_REPO) : { owner: OASIS_REPO_OWNER, repo: OASIS_REPO_NAME };
    this.fetchFn = opts.fetchFn ?? ((url, init) => fetch(url, init));
    this.platform = opts.platform ?? process.platform;
    this.now = opts.now ?? (() => Date.now());
    this.onChange = opts.onChange;
    this.state = this.loadCachedState();
  }

  private defaultReleaseUrl(): string {
    return `https://github.com/${this.repo.owner}/${this.repo.repo}/releases`;
  }

  private loadCachedState(): UpdateServiceState {
    const base: UpdateServiceState = {
      currentVersion: this.currentVersion, channel: 'stable', latestVersion: null,
      updateAvailable: false, canAutoUpdate: false, releaseUrl: this.defaultReleaseUrl(),
      checkedAt: 0, updateStatus: 'idle',
    };
    try {
      const raw = this.db?.getSettingJson(CACHE_SETTING_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<UpdateCheckSnapshot>;
      const latest = normalizeVersionTag(parsed.latestVersion);
      const avail = Boolean(latest && isNewerVersion(latest, this.currentVersion));
      return {
        ...base,
        channel: parsed.channel === 'beta' ? 'beta' : 'stable',
        latestVersion: latest || null,
        updateAvailable: avail,
        ...(latest ? { upToDate: !avail } : {}),
        canAutoUpdate: avail && Boolean(parsed.bundleUrl && parsed.sha256Url) && (!hasConfiguredPinnedSigningKeys('release-bundle') || Boolean(parsed.sigUrl)),
        bundleUrl: avail ? parsed.bundleUrl : undefined,
        sha256Url: avail ? parsed.sha256Url : undefined,
        sigUrl: avail ? parsed.sigUrl : undefined,
        releaseUrl: parsed.releaseUrl || base.releaseUrl,
        releaseNotes: parsed.releaseNotes,
        publishedAt: parsed.publishedAt,
        checkedAt: typeof parsed.checkedAt === 'number' ? parsed.checkedAt : 0,
      };
    } catch {
      return base;
    }
  }

  private persistCache(snap: UpdateCheckSnapshot): void {
    try { this.db?.setSetting(CACHE_SETTING_KEY, snap); } catch {}
  }

  getState(): UpdateServiceState {
    return { ...this.state };
  }

  setInstallPhase(status: UpdateInstallPhase, targetVersion?: string, updateError?: string): void {
    this.state = {
      ...this.state,
      updateStatus: status,
      ...(targetVersion !== undefined ? { targetVersion } : {}),
      updateError,
    };
    this.onChange?.(this.getState());
  }

  async check(opts: { force?: boolean; channel?: UpdateChannel; language?: string } = {}): Promise<UpdateServiceState> {
    const channel: UpdateChannel = opts.channel === 'beta' ? 'beta' : 'stable';
    const ts = this.now();
    if (
      !opts.force && this.state.checkedAt > 0 && this.state.channel === channel &&
      !this.state.error && ts - this.state.checkedAt < CHECK_CACHE_TTL_MS
    ) {
      return this.getState();
    }
    const existing = this.inflight.get(channel);
    if (existing) return existing;
    const prevPhase = this.state.updateStatus;
    if (prevPhase === 'idle' || prevPhase === 'failed') this.setInstallPhase('checking');

    const pending = this.fetchLatest(channel, opts.language ?? 'en')
      .then((snap) => {
        this.persistCache(snap);
        const livePhase = this.state.updateStatus;
        const keepActive = ACTIVE_INSTALL_PHASES.has(livePhase);
        this.state = {
          ...snap,
          updateStatus: keepActive ? livePhase : 'idle',
          targetVersion: this.state.targetVersion,
          ...(keepActive && this.state.updateError !== undefined ? { updateError: this.state.updateError } : {}),
        };
        this.onChange?.(this.getState());
        return this.getState();
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        const livePhase = this.state.updateStatus;
        const nextStatus: UpdateInstallPhase = ACTIVE_INSTALL_PHASES.has(livePhase)
          ? livePhase
          : livePhase === 'checking' ? (prevPhase === 'checking' ? 'idle' : prevPhase) : livePhase;
        this.state = { ...this.state, channel, upToDate: undefined, checkedAt: this.now(), error: msg, updateStatus: nextStatus };
        this.onChange?.(this.getState());
        return this.getState();
      })
      .finally(() => {
        if (this.inflight.get(channel) === pending) this.inflight.delete(channel);
      });
    this.inflight.set(channel, pending);
    return pending;
  }

  private async fetchLatest(channel: UpdateChannel, language: string): Promise<UpdateCheckSnapshot> {
    const apiBase = `https://api.github.com/repos/${this.repo.owner}/${this.repo.repo}`;
    const apiUrl = channel === 'beta' ? `${apiBase}/releases?per_page=10` : `${apiBase}/releases/latest`;
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': `${OASIS_PLUGIN_NAME}/${this.currentVersion}` };
    const res = await this.fetchFn(apiUrl, { method: 'GET', headers, timeoutMs: CHECK_TIMEOUT_MS, maxResponseBytes: 1024 * 1024, signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });

    if (res.status === 404) {
      void res.body?.cancel?.().catch(() => {});
      return { currentVersion: this.currentVersion, channel, latestVersion: null, updateAvailable: false, canAutoUpdate: false, releaseUrl: this.defaultReleaseUrl(), checkedAt: this.now() };
    }
    if (res.status === 403 || res.status === 429) {
      void res.body?.cancel?.().catch(() => {});
      const web = await this.fallbackLatestTag(channel);
      if (web) return web;
    }
    if (!res.ok) { void res.body?.cancel?.().catch(() => {}); throw new Error(`GitHub Releases returned HTTP ${res.status}`); }

    const payload = JSON.parse(await res.text()) as GitHubReleaseRecord | GitHubReleaseRecord[];
    const candidates = Array.isArray(payload)
      ? payload.filter((r) => !r.draft && (channel === 'beta' || !r.prerelease))
      : (!payload.draft ? [payload] : []);

    let best: { ver: string; rel: GitHubReleaseRecord } | null = null;
    for (const rel of candidates) {
      const ver = normalizeVersionTag(rel.tag_name);
      if (!ver) continue;
      if (!best || compareSemver(ver, best.ver) === 1) best = { ver, rel };
    }
    if (!best) {
      return {
        currentVersion: this.currentVersion, channel, latestVersion: null,
        updateAvailable: false, canAutoUpdate: false, releaseUrl: this.defaultReleaseUrl(), checkedAt: this.now(),
      };
    }

    const updateAvailable = isNewerVersion(best.ver, this.currentVersion);
    const { bundleUrl, sha256Url, sigUrl } = selectBundleAssets(best.rel.assets, best.ver, this.platform, this.repo);
    return {
      currentVersion: this.currentVersion, channel, latestVersion: best.ver,
      updateAvailable, upToDate: !updateAvailable,
      canAutoUpdate: updateAvailable && Boolean(bundleUrl && sha256Url) && (!hasConfiguredPinnedSigningKeys('release-bundle') || Boolean(sigUrl)),
      bundleUrl, sha256Url, ...(sigUrl ? { sigUrl } : {}),
      releaseUrl: best.rel.html_url || `${this.defaultReleaseUrl()}/tag/v${best.ver}`,
      releaseNotes: formatReleaseNotesForLocale(best.rel.body, language),
      publishedAt: best.rel.published_at,
      checkedAt: this.now(),
    };
  }

  private async fallbackLatestTag(channel: UpdateChannel): Promise<UpdateCheckSnapshot | null> {
    if (channel !== 'stable') return null;
    try {
      const ua = { 'User-Agent': `${OASIS_PLUGIN_NAME}/${this.currentVersion}` };
      const res = await this.fetchFn(`https://github.com/${this.repo.owner}/${this.repo.repo}/releases/latest`, {
        method: 'HEAD', headers: ua, timeoutMs: 8000, signal: AbortSignal.timeout(8000),
      });
      void res.body?.cancel?.().catch(() => {});
      const ver = normalizeVersionTag(/\/releases\/tag\/v?([^/?#]+)/i.exec(res.headers.get('location') || (res.url ?? ''))?.[1]);
      if (!ver) return null;
      const updateAvailable = isNewerVersion(ver, this.currentVersion);
      const base = `https://github.com/${this.repo.owner}/${this.repo.repo}/releases/download/v${ver}`;
      const headOk = async (url: string): Promise<boolean> => {
        try {
          const p = await this.fetchFn(url, { method: 'HEAD', headers: ua, timeoutMs: 5000, signal: AbortSignal.timeout(5000) });
          void p.body?.cancel?.().catch(() => {});
          return (p.ok || (p.status >= 300 && p.status < 400)) && (!p.url || isAllowedGitHubDownloadUrl(p.url, this.repo));
        } catch { return false; }
      };
      let name = `${OASIS_PLUGIN_NAME}-v${ver}.bundle.gz`, matchedPlat = false;
      if (PLATFORM_BUNDLE_OS.has(this.platform)) {
        const platName = `${OASIS_PLUGIN_NAME}-v${ver}-${this.platform}.bundle.gz`;
        if (await headOk(`${base}/${platName}`)) { name = platName; matchedPlat = true; }
      }
      const hasBundle = matchedPlat || await headOk(`${base}/${name}`);
      const hasSha = hasBundle && await headOk(`${base}/${name}.sha256`);
      const sigUrl = hasSha && (await headOk(`${base}/${name}.sig`)) ? `${base}/${name}.sig` : undefined;
      return {
        currentVersion: this.currentVersion, channel, latestVersion: ver,
        updateAvailable, upToDate: !updateAvailable,
        canAutoUpdate: updateAvailable && hasSha && (!hasConfiguredPinnedSigningKeys('release-bundle') || Boolean(sigUrl)),
        ...(hasSha ? { bundleUrl: `${base}/${name}`, sha256Url: `${base}/${name}.sha256` } : {}),
        ...(sigUrl ? { sigUrl } : {}),
        releaseUrl: `https://github.com/${this.repo.owner}/${this.repo.repo}/releases/tag/v${ver}`,
        checkedAt: this.now(),
      };
    } catch {
      return null;
    }
  }
}
