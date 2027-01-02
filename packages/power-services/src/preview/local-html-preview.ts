import { randomBytes } from 'node:crypto';
import { closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createCodedError, isInsideRoot, sameFileIdentity } from '../shared/security.js';

const MIME_TYPES = new Map<string, string>(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.xhtml': 'application/xhtml+xml; charset=utf-8',
  '.wasm': 'application/wasm',
}));

const IS_WINDOWS = process.platform === 'win32';
const isLocalAbsolute = (p: string): boolean => (IS_WINDOWS ? /^[a-z]:[\\/]/i.test(p) : p.startsWith('/') && !p.startsWith('//'));
const isHtml = (p: string): boolean => /\.html?$/i.test(extname(p));

const normPath = (p: string): string => (IS_WINDOWS ? p.toLowerCase() : p);
const resolveCanonicalHome = (): string => {
  const raw = homedir();
  try { return realpathSync.native(raw); } catch { return raw; }
};

function isValidSegment(segment: string): boolean {
  if (!segment || segment.startsWith('.') || /[\0/\\]/.test(segment)) return false;
  if (/[:<>"|?*]|[. ]$/.test(segment) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment)) {
    return false;
  }
  return true;
}

interface PreviewEntry {
  token: string;
  rootDir: string;
  rootStats: { dev: bigint; ino: bigint };
  entryFile: string;
  realFilePath: string;
  createdAt: number;
  lastAccessAt: number;
}

export interface LocalHtmlPreviewStore {
  register(filePath: string, opts?: { allowedRoots?: readonly string[] }): { token: string; entryFile: string; urlPath: string };
  revoke(token: string): boolean;
  resolveRequest(pathname: string): { filePath: string; contentType: string } | null;
  handleRequest(req: IncomingMessage, res: ServerResponse, isEnabled?: () => boolean): boolean;
  clear(): void;
}

export function createLocalHtmlPreviewStore(options: {
  ttlMs?: number;
  maxEntries?: number;
  maxFileBytes?: number;
  now?: () => number;
} = {}): LocalHtmlPreviewStore {
  const ttlMs = options.ttlMs ?? 30 * 60 * 1000;
  const maxEntries = options.maxEntries ?? 32;
  const maxFileBytes = options.maxFileBytes ?? 25 * 1024 * 1024;
  const nowFn = options.now ?? (() => Date.now());
  const entries = new Map<string, PreviewEntry>();

  const expire = (now: number) => {
    for (const [token, entry] of entries) {
      if (now - entry.lastAccessAt >= ttlMs) entries.delete(token);
    }
  };

  function register(inputPath: string, opts: { allowedRoots?: readonly string[] } = {}): { token: string; entryFile: string; urlPath: string } {
    if (typeof inputPath !== 'string' || !inputPath || inputPath.includes('\0')) {
      throw createCodedError('INVALID_HTML_PATH', 'Choose a valid local HTML file path');
    }
    const filePath = /^file:\/\//i.test(inputPath) ? fileURLToPath(inputPath) : inputPath;
    if (!isLocalAbsolute(filePath) || !isHtml(filePath) || !isValidSegment(basename(filePath))) {
      throw createCodedError('INVALID_HTML_PATH', 'Choose an absolute path to a local .html or .htm file');
    }
    const rootDir = realpathSync.native(dirname(filePath));
    const homeNorm = normPath(resolveCanonicalHome());
    const rootNorm = normPath(rootDir);
    if (rootNorm === homeNorm || dirname(rootNorm) === rootNorm || homeNorm.startsWith(rootNorm + sep)) {
      throw createCodedError('INVALID_HTML_DIR', 'Move the HTML file into a project subfolder — previewing directly from home or filesystem root is blocked');
    }
    const realFilePath = realpathSync.native(filePath);
    if (opts.allowedRoots !== undefined) {
      const allowedRoots = opts.allowedRoots.filter(Boolean);
      const insideAllowed = allowedRoots.length > 0 && allowedRoots.some((root) => {
        try { return isInsideRoot(realpathSync.native(root), realFilePath); } catch { return false; }
      });
      if (!insideAllowed) {
        throw createCodedError('INVALID_HTML_WORKSPACE', 'HTML preview target must be inside the active workspace');
      }
    }
    const entryFile = basename(realFilePath);
    const stats = lstatSync(realFilePath, { bigint: true });
    if (
      !isLocalAbsolute(rootDir)
      || relative(rootDir, dirname(realFilePath)) !== ''
      || !isHtml(realFilePath)
      || !isValidSegment(entryFile)
      || !stats.isFile()
      || stats.size > BigInt(maxFileBytes)
    ) {
      throw createCodedError('INVALID_HTML_FILE', 'HTML entry must be a regular file inside its directory within size limit');
    }
    const rootStats = lstatSync(rootDir, { bigint: true });
    if (!rootStats.isDirectory()) throw createCodedError('INVALID_HTML_DIR', 'HTML directory is unavailable');

    const token = randomBytes(16).toString('hex');
    const now = nowFn();
    expire(now);
    entries.set(token, {
      token,
      rootDir,
      rootStats: { dev: rootStats.dev, ino: rootStats.ino },
      entryFile,
      realFilePath,
      createdAt: now,
      lastAccessAt: now,
    });
    while (entries.size > Math.max(0, maxEntries)) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    return { token, entryFile, urlPath: `/local-html/${token}/${encodeURIComponent(entryFile)}` };
  }

  function resolveFile(pathname: string): { entry: PreviewEntry; filePath: string; stats: { dev: bigint; ino: bigint; size: bigint }; contentType: string } | null {
    const match = /^\/local-html\/([a-f0-9]{32})\/(.+)$/.exec(pathname);
    if (!match) return null;
    const [, token, encodedPath] = match;
    expire(nowFn());
    const entry = entries.get(token!);
    if (!entry) return null;
    try {
      const segments = encodedPath!.split('/').map((s) => decodeURIComponent(s));
      if (!segments.every(isValidSegment)) return null;
      const root = lstatSync(entry.rootDir, { bigint: true });
      if (!root.isDirectory() || !sameFileIdentity(root, entry.rootStats)) return null;
      const filePath = realpathSync.native(join(entry.rootDir, ...segments));
      if (!isInsideRoot(entry.rootDir, filePath)) return null;
      const relParts = relative(entry.rootDir, filePath).split(sep);
      if (!relParts.length || !relParts.every(isValidSegment)) return null;
      const stats = lstatSync(filePath, { bigint: true });
      if (!stats.isFile() || stats.size > BigInt(maxFileBytes)) return null;
      return {
        entry,
        filePath,
        stats: { dev: stats.dev, ino: stats.ino, size: stats.size },
        contentType: MIME_TYPES.get(extname(filePath).toLowerCase()) ?? 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }

  function touch(entry: PreviewEntry): void {
    entry.lastAccessAt = nowFn();
    entries.delete(entry.token);
    entries.set(entry.token, entry);
  }

  return {
    register,
    revoke(token: string) {
      return entries.delete(token);
    },
    resolveRequest(pathname: string) {
      const file = resolveFile(pathname);
      if (!file) return null;
      touch(file.entry);
      return { filePath: file.filePath, contentType: file.contentType };
    },
    handleRequest(req: IncomingMessage, res: ServerResponse, isEnabled = () => true): boolean {
      const pathname = (req.url || '').split('?')[0]!;
      if (!pathname.startsWith('/local-html/') && pathname !== '/local-html') return false;
      const secHeaders: Record<string, string> = {
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'same-origin',
      };
      const end = (status: number, extra: Record<string, string> = {}): boolean => {
        res.writeHead(status, { ...secHeaders, ...extra });
        res.end();
        return true;
      };
      if (!isEnabled()) {
        entries.clear();
        return end(403);
      }
      if (
        req.headers.host !== `127.0.0.1:${req.socket.localPort}`
        || req.headers['service-worker'] !== undefined
      ) {
        return end(403);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return end(405, { Allow: 'GET, HEAD' });
      }
      const file = resolveFile(pathname);
      if (!file) return end(404);
      let fd: number | undefined;
      let size = 0;
      try {
        fd = openSync(file.filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
        const opened = fstatSync(fd, { bigint: true });
        const current = resolveFile(pathname);
        if (
          !opened.isFile()
          || opened.size > BigInt(maxFileBytes)
          || !sameFileIdentity(opened, file.stats)
          || !current
          || current.filePath !== file.filePath
          || !sameFileIdentity(opened, current.stats)
        ) {
          throw new Error('Preview file changed during open');
        }
        size = Number(opened.size);
      } catch {
        if (fd !== undefined) closeSync(fd);
        return end(404);
      }
      touch(file.entry);
      const isActiveDoc = file.contentType.startsWith('text/html') || file.contentType.startsWith('image/svg') || file.contentType.includes('xml');
      res.writeHead(200, {
        ...secHeaders,
        'Cross-Origin-Resource-Policy': 'cross-origin',
        ...(isActiveDoc ? { 'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups' } : {}),
        'Content-Type': file.contentType,
        'Content-Length': String(size),
      });
      if (req.method === 'HEAD' || size === 0) {
        closeSync(fd);
        res.end();
      } else {
        pipeline(createReadStream(file.filePath, { fd, start: 0, end: size - 1 }), res, () => {});
      }
      return true;
    },
    clear() {
      entries.clear();
    },
  };
}
