import {
  compareSemver,
  isNewerVersion,
  normalizeVersionTag,
  OASIS_PLUGIN_NAME,
  OASIS_PROTOCOL_VERSION,
  OASIS_REPO_NAME,
  OASIS_REPO_OWNER,
  type UpdateChannel,
} from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';

export type UpdateInstallPhase =
  | 'idle' | 'checking' | 'downloading' | 'verifying' | 'installing' | 'restarting' | 'completed' | 'failed';

export interface UpdateCheckSnapshot {
  currentVersion: string; channel: UpdateChannel; latestVersion: string | null;
  updateAvailable: boolean; upToDate?: boolean; canAutoUpdate: boolean;
  bundleUrl?: string; sha256Url?: string; releaseUrl: string;
  releaseNotes?: string; publishedAt?: string; checkedAt: number; error?: string;
}

export interface UpdateServiceState extends UpdateCheckSnapshot {
  updateStatus: UpdateInstallPhase; targetVersion?: string; updateError?: string;
}

export type UpdateFetchFn = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal; timeoutMs?: number },
) => Promise<{ ok: boolean; status: number; headers: Headers; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;

const CACHE_SETTING_KEY = 'update_check_cache_v1';
const CHECK_CACHE_TTL_MS = 6 * 60 * 60_000;
const CHECK_TIMEOUT_MS = 12_000;

export function parseGitHubRepoSlug(raw?: string): { owner: string; repo: string } {
  const clean = (raw || '').trim();
  const m = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(clean);
  if (m) return { owner: m[1]!, repo: m[2]! };
  return { owner: OASIS_REPO_OWNER, repo: OASIS_REPO_NAME };
}

export function isAllowedGitHubDownloadUrl(rawUrl: string, repo: { owner: string; repo: string }): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    if (u.hostname.endsWith('.githubusercontent.com') && u.hostname.length > '.githubusercontent.com'.length) return true;
    const prefix = `/${repo.owner}/${repo.repo}/releases/download/`.toLowerCase();
    return u.hostname === 'github.com' && u.pathname.toLowerCase().startsWith(prefix);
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
): { bundleUrl?: string; sha256Url?: string } {
  const list = Array.isArray(assets) ? assets : [];
  const preferredNames = [
    `${OASIS_PLUGIN_NAME}-v${version}-${platform}.bundle.gz`,
    `${OASIS_PLUGIN_NAME}-v${version}.bundle.gz`,
  ];
  for (const name of preferredNames) {
    const bundle = list.find((a) => a.name === name && typeof a.browser_download_url === 'string');
    const sha = list.find((a) => a.name === `${name}.sha256` && typeof a.browser_download_url === 'string');
    if (
      bundle?.browser_download_url &&
      sha?.browser_download_url &&
      isAllowedGitHubDownloadUrl(bundle.browser_download_url, repo) &&
      isAllowedGitHubDownloadUrl(sha.browser_download_url, repo)
    ) {
      return { bundleUrl: bundle.browser_download_url, sha256Url: sha.browser_download_url };
    }
  }
  return {};
}

export function formatReleaseNotesForLocale(raw: string | undefined, locale = 'en'): string {
  const text = String(raw ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';
  const hasZh = /^##\s+(?:中文|简体中文)/im.test(text);
  const hasEn = /^##\s+English/im.test(text);
  if (hasZh && hasEn) {
    const wantZh = locale.toLowerCase().startsWith('zh');
    const lines = text.split('\n');
    const out: string[] = [];
    let capture = false;
    for (const line of lines) {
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
  private inflight: Promise<UpdateServiceState> | null = null;

  constructor(opts: OasisUpdateServiceOptions = {}) {
    this.currentVersion = opts.currentVersion ?? OASIS_PROTOCOL_VERSION;
    this.db = opts.db;
    this.repo = parseGitHubRepoSlug(opts.env?.AGY_OASIS_UPDATE_REPO);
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
      currentVersion: this.currentVersion,
      channel: 'stable',
      latestVersion: null,
      updateAvailable: false,
      canAutoUpdate: false,
      releaseUrl: this.defaultReleaseUrl(),
      checkedAt: 0,
      updateStatus: 'idle',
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
        canAutoUpdate: avail && Boolean(parsed.bundleUrl && parsed.sha256Url),
        bundleUrl: avail ? parsed.bundleUrl : undefined,
        sha256Url: avail ? parsed.sha256Url : undefined,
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
      !opts.force &&
      this.state.checkedAt > 0 &&
      this.state.channel === channel &&
      !this.state.error &&
      ts - this.state.checkedAt < CHECK_CACHE_TTL_MS
    ) {
      return this.getState();
    }
    if (this.inflight) return this.inflight;
    const prevPhase = this.state.updateStatus;
    if (prevPhase === 'idle' || prevPhase === 'failed') this.setInstallPhase('checking');

    this.inflight = this.fetchLatest(channel, opts.language ?? 'en')
      .then((snap) => {
        this.persistCache(snap);
        this.state = {
          ...snap,
          updateStatus: prevPhase === 'downloading' || prevPhase === 'verifying' || prevPhase === 'installing' || prevPhase === 'restarting'
            ? prevPhase
            : 'idle',
          targetVersion: this.state.targetVersion,
        };
        this.onChange?.(this.getState());
        return this.getState();
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.state = {
          ...this.state,
          channel,
          upToDate: undefined,
          checkedAt: this.now(),
          error: msg,
          updateStatus: prevPhase === 'checking' ? 'idle' : prevPhase,
        };
        this.onChange?.(this.getState());
        return this.getState();
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  private async fetchLatest(channel: UpdateChannel, language: string): Promise<UpdateCheckSnapshot> {
    const apiBase = `https://api.github.com/repos/${this.repo.owner}/${this.repo.repo}`;
    const apiUrl = channel === 'beta' ? `${apiBase}/releases?per_page=10` : `${apiBase}/releases/latest`;
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': `${OASIS_PLUGIN_NAME}/${this.currentVersion}`,
    };
    const res = await this.fetchFn(apiUrl, { method: 'GET', headers, timeoutMs: CHECK_TIMEOUT_MS, signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });

    if (res.status === 404) {
      return {
        currentVersion: this.currentVersion, channel, latestVersion: null,
        updateAvailable: false, canAutoUpdate: false,
        releaseUrl: this.defaultReleaseUrl(), checkedAt: this.now(),
      };
    }
    if (res.status === 403 || res.status === 429) {
      const web = await this.fallbackLatestTag(channel);
      if (web) return web;
    }
    if (!res.ok) throw new Error(`GitHub Releases returned HTTP ${res.status}`);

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
        updateAvailable: false, canAutoUpdate: false,
        releaseUrl: this.defaultReleaseUrl(), checkedAt: this.now(),
      };
    }

    const updateAvailable = isNewerVersion(best.ver, this.currentVersion);
    const { bundleUrl, sha256Url } = selectBundleAssets(best.rel.assets, best.ver, this.platform, this.repo);
    return {
      currentVersion: this.currentVersion,
      channel,
      latestVersion: best.ver,
      updateAvailable,
      upToDate: !updateAvailable,
      canAutoUpdate: updateAvailable && Boolean(bundleUrl && sha256Url),
      bundleUrl,
      sha256Url,
      releaseUrl: best.rel.html_url || `${this.defaultReleaseUrl()}/tag/v${best.ver}`,
      releaseNotes: formatReleaseNotesForLocale(best.rel.body, language),
      publishedAt: best.rel.published_at,
      checkedAt: this.now(),
    };
  }

  private async fallbackLatestTag(channel: UpdateChannel): Promise<UpdateCheckSnapshot | null> {
    if (channel !== 'stable') return null;
    try {
      const latestUrl = `https://github.com/${this.repo.owner}/${this.repo.repo}/releases/latest`;
      const res = await this.fetchFn(latestUrl, {
        method: 'GET',
        headers: { 'User-Agent': `${OASIS_PLUGIN_NAME}/${this.currentVersion}` },
        timeoutMs: 8000,
        signal: AbortSignal.timeout(8000),
      });
      const loc = res.headers.get('location') || ((res as { url?: string }).url ?? '');
      const m = /\/releases\/tag\/v?([^/?#]+)/i.exec(loc);
      const ver = normalizeVersionTag(m?.[1]);
      if (!ver) return null;
      const updateAvailable = isNewerVersion(ver, this.currentVersion);
      const base = `https://github.com/${this.repo.owner}/${this.repo.repo}/releases/download/v${ver}`;
      const name = `${OASIS_PLUGIN_NAME}-v${ver}.bundle.gz`;
      return {
        currentVersion: this.currentVersion,
        channel,
        latestVersion: ver,
        updateAvailable,
        upToDate: !updateAvailable,
        canAutoUpdate: updateAvailable,
        bundleUrl: `${base}/${name}`,
        sha256Url: `${base}/${name}.sha256`,
        releaseUrl: `https://github.com/${this.repo.owner}/${this.repo.repo}/releases/tag/v${ver}`,
        checkedAt: this.now(),
      };
    } catch {
      return null;
    }
  }
}
