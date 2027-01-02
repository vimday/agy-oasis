import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { OasisPaths } from '@agy-oasis/protocol';
import {
  isDesktopPetCharacterId, isDesktopPetPoseName, loadCustomDesktopPetFile, loadDesktopPetArtAsset, type PetArtEntry,
} from './pet-assets.js';

const fileMtimeCache = new Map<string, { sig: string; mtimeMs: number; content: string }>();
const studioHtmlCache = new Map<string, { key: string; html: Buffer; gzip: Buffer }>();
const lastGoodStudioByBase = new Map<string, string>();
function cacheLastGoodBundle(baseDir: string, content: string): void {
  if (lastGoodStudioByBase.size >= 16 && !lastGoodStudioByBase.has(baseDir)) {
    const oldest = lastGoodStudioByBase.keys().next().value;
    if (oldest !== undefined) lastGoodStudioByBase.delete(oldest);
  }
  lastGoodStudioByBase.set(baseDir, content);
}

export function readMtimeCachedFile(
  candidates: Array<string | undefined>,
): { path: string; mtimeMs: number; sig: string; content: string } {
  for (const p of candidates) {
    if (!p || !existsSync(p)) continue;
    try {
      const st = statSync(p);
      const sig = `${st.ino}:${st.size}:${st.mtimeMs}`;
      const prev = fileMtimeCache.get(p);
      if (prev && prev.sig === sig) return { path: p, mtimeMs: st.mtimeMs, sig, content: prev.content };
      const content = readFileSync(p, 'utf8');
      fileMtimeCache.set(p, { sig, mtimeMs: st.mtimeMs, content });
      return { path: p, mtimeMs: st.mtimeMs, sig, content };
    } catch {}
  }
  return { path: '', mtimeMs: 0, sig: '', content: '' };
}

export function servePublicStudioAsset(
  method: string | undefined,
  pathname: string,
  res: ServerResponse,
  opts: {
    baseDir: string;
    paths?: Pick<OasisPaths, 'oasisHome'>;
    req?: IncomingMessage;
    searchParams?: URLSearchParams;
    studioBundlePath?: string;
    preloadJs: string;
    preloadJsPaths?: Array<string | undefined>;
    language: string;
    initialTheme?: { scheme?: 'dark' | 'light'; bg?: string; fg?: string };
    getInitialTheme?: () => { scheme?: 'dark' | 'light'; bg?: string; fg?: string } | undefined;
    renderShellHtml: (cfg: {
      language: string; scriptSrc?: string; inlineScript?: string;
      initialScheme?: 'dark' | 'light'; initialBg?: string; initialFg?: string;
    }) => string;
  },
): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  const sendArt = (asset: PetArtEntry | null): boolean => {
    if (!asset) {
      res.writeHead(404, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end();
      return true;
    }
    const etag = `"${asset.hash}"`;
    const versioned = opts.searchParams?.get('v') === asset.hash;
    const headers: Record<string, string> = {
      'Content-Type': asset.mime, ETag: etag,
      'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Referrer-Policy': 'no-referrer',
    };
    const inm = opts.req?.headers['if-none-match'];
    if (typeof inm === 'string' && inm.split(',').some((tag) => tag.trim() === etag)) {
      res.writeHead(304, headers); res.end(); return true;
    }
    res.writeHead(200, { ...headers, 'Content-Length': String(asset.buffer.length) });
    res.end(method === 'HEAD' ? undefined : asset.buffer);
    return true;
  };
  const customMatch = /^\/pet-art\/custom\/([a-z0-9][a-z0-9_-]{0,47})\/(atlas|preview)\.(webp|png)$/.exec(pathname);
  if (customMatch) {
    return sendArt(loadCustomDesktopPetFile(customMatch[1]!, customMatch[2] as 'atlas' | 'preview', opts.paths));
  }
  const poseMatch = /^\/pet-art\/([a-z]+)\/([a-z][a-z0-9_]{1,19})\.(webp|png)$/.exec(pathname);
  const flatMatch = poseMatch ? null : /^\/pet-art\/([a-z]+)\.(webp|png)$/.exec(pathname);
  const charId = poseMatch?.[1] ?? flatMatch?.[1];
  const poseId = poseMatch?.[2];
  if (charId && isDesktopPetCharacterId(charId) && (!poseId || isDesktopPetPoseName(poseId))) {
    return sendArt(loadDesktopPetArtAsset(charId, opts.baseDir, opts.paths, poseId));
  }
  if (method !== 'GET' && method !== 'HEAD') return false;
  const isHead = method === 'HEAD';
  const assetHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  if (pathname === '/preload.js') {
    const livePreload = opts.preloadJsPaths?.length ? readMtimeCachedFile(opts.preloadJsPaths).content : '';
    const body = Buffer.from(livePreload || opts.preloadJs, 'utf8');
    res.writeHead(200, { ...assetHeaders, 'Content-Type': 'application/javascript; charset=utf-8', 'Content-Length': String(body.length) });
    res.end(isHead ? undefined : body);
    return true;
  }
  const bundleCandidates = [
    opts.studioBundlePath,
    join(opts.baseDir, '../../dist/studio-ui.js'),
    join(opts.baseDir, '../dist/studio-ui.js'),
    join(opts.baseDir, '../../../dist/plugin/dist/studio-ui.js'),
  ];
  if (pathname === '/studio-visualizers.js') {
    const vizCandidates = [
      opts.studioBundlePath ? join(opts.studioBundlePath, '../studio-visualizers.js') : undefined,
      join(opts.baseDir, '../../dist/studio-visualizers.js'),
      join(opts.baseDir, '../dist/studio-visualizers.js'),
      join(opts.baseDir, '../../../dist/plugin/dist/studio-visualizers.js'),
    ];
    const viz = Buffer.from(readMtimeCachedFile(vizCandidates).content || '', 'utf8');
    res.writeHead(viz.length ? 200 : 404, { ...assetHeaders, 'Content-Type': 'application/javascript; charset=utf-8', 'Content-Length': String(viz.length) });
    res.end(isHead ? undefined : viz);
    return true;
  }
  if (pathname === '/studio-ui.js') {
    const fresh = readMtimeCachedFile(bundleCandidates).content;
    if (fresh) cacheLastGoodBundle(opts.baseDir, fresh);
    const text = fresh || lastGoodStudioByBase.get(opts.baseDir) || '';
    if (!text) {
      res.writeHead(503, { ...assetHeaders, 'Retry-After': '1', 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end();
      return true;
    }
    const bundle = Buffer.from(text, 'utf8');
    res.writeHead(200, { ...assetHeaders, 'Content-Type': 'application/javascript; charset=utf-8', 'Content-Length': String(bundle.length) });
    res.end(isHead ? undefined : bundle);
    return true;
  }
  if (pathname === '/' || pathname === '/index.html') {
    const resolved = readMtimeCachedFile(bundleCandidates);
    if (resolved.content) cacheLastGoodBundle(opts.baseDir, resolved.content);
    const scriptContent = resolved.content || lastGoodStudioByBase.get(opts.baseDir) || '';
    const theme = opts.getInitialTheme ? opts.getInitialTheme() : opts.initialTheme;
    const themeKey = `${theme?.scheme ?? ''}|${theme?.bg ?? ''}|${theme?.fg ?? ''}`;
    const cacheKey = `${resolved.path}:${resolved.sig || scriptContent.length}:${opts.language}:${themeKey}`;
    let entry = studioHtmlCache.get(opts.language);
    if (!entry || entry.key !== cacheKey) {
      const rendered = opts.renderShellHtml({
        language: opts.language,
        initialScheme: theme?.scheme,
        initialBg: theme?.bg,
        initialFg: theme?.fg,
        ...(scriptContent ? { inlineScript: scriptContent } : { scriptSrc: '/studio-ui.js' }),
      });
      const html = Buffer.from(rendered, 'utf8');
      entry = { key: cacheKey, html, gzip: gzipSync(html, { level: 6 }) };
      studioHtmlCache.set(opts.language, entry);
    }
    const acceptEnc = String(opts.req?.headers['accept-encoding'] ?? '');
    const useGzip = /\bgzip\b/i.test(acceptEnc);
    const body = useGzip ? entry.gzip : entry.html;
    // Intentionally omit blocking CSP header so Antigravity SafeContentFrame inline sandbox bridge
    // and inlined OasisStudio IIFE execute cleanly on plugin:// and blob: origins without 401 CORS.
    res.writeHead(200, {
      ...assetHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': String(body.length),
      Vary: 'Accept-Encoding',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    res.end(isHead ? undefined : body);
    return true;
  }
  return false;
}
