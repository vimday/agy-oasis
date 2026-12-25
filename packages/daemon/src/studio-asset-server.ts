import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { OasisPaths } from '@agy-oasis/protocol';
import {
  isDesktopPetCharacterId, isDesktopPetPoseName, loadCustomDesktopPetFile, loadDesktopPetArtAsset, type PetArtEntry,
} from './pet-assets.js';

const fileMtimeCache = new Map<string, { mtimeMs: number; content: string }>();
const studioHtmlCache = new Map<string, { key: string; html: string }>();

export function readMtimeCachedFile(
  candidates: Array<string | undefined>,
): { path: string; mtimeMs: number; content: string } {
  for (const p of candidates) {
    if (!p || !existsSync(p)) continue;
    try {
      const mtimeMs = statSync(p).mtimeMs;
      const prev = fileMtimeCache.get(p);
      if (prev && prev.mtimeMs === mtimeMs) return { path: p, mtimeMs, content: prev.content };
      const content = readFileSync(p, 'utf8');
      fileMtimeCache.set(p, { mtimeMs, content });
      return { path: p, mtimeMs, content };
    } catch {}
  }
  return { path: '', mtimeMs: 0, content: '' };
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
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'no-referrer',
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
  if (method !== 'GET') return false;
  const assetHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  if (pathname === '/preload.js') {
    res.writeHead(200, { ...assetHeaders, 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(opts.preloadJs);
    return true;
  }
  const bundleCandidates = [
    opts.studioBundlePath,
    join(opts.baseDir, '../../dist/studio-ui.js'),
    join(opts.baseDir, '../dist/studio-ui.js'),
    join(opts.baseDir, '../../../dist/plugin/dist/studio-ui.js'),
  ];
  if (pathname === '/studio-ui.js') {
    const bundle =
      readMtimeCachedFile(bundleCandidates).content || 'console.info("Oasis Studio bundle not built yet.");';
    res.writeHead(200, { ...assetHeaders, 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(bundle);
    return true;
  }
  if (pathname === '/' || pathname === '/index.html') {
    const resolved = readMtimeCachedFile(bundleCandidates);
    const theme = opts.getInitialTheme ? opts.getInitialTheme() : opts.initialTheme;
    const themeKey = `${theme?.scheme ?? ''}|${theme?.bg ?? ''}|${theme?.fg ?? ''}`;
    const cacheKey = `${resolved.path}:${resolved.mtimeMs}:${opts.language}:${themeKey}`;
    const cached = studioHtmlCache.get(opts.language);
    let html: string;
    if (cached && cached.key === cacheKey) {
      html = cached.html;
    } else {
      html = opts.renderShellHtml({
        language: opts.language,
        initialScheme: theme?.scheme,
        initialBg: theme?.bg,
        initialFg: theme?.fg,
        ...(resolved.content ? { inlineScript: resolved.content } : { scriptSrc: '/studio-ui.js' }),
      });
      studioHtmlCache.set(opts.language, { key: cacheKey, html });
    }
    // Intentionally omit blocking CSP header so Antigravity SafeContentFrame inline sandbox bridge
    // and inlined OasisStudio IIFE execute cleanly on plugin:// and blob: origins without 401 CORS.
    res.writeHead(200, { ...assetHeaders, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return true;
  }
  return false;
}
