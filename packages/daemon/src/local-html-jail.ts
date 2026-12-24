import { randomBytes } from 'node:crypto';
import { closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, realpathSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import { homedir } from 'node:os';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const MIME_TYPES = new Map<string, string>([
  ['.html', 'text/html; charset=utf-8'],
  ['.htm', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

interface JailEntry {
  token: string;
  rootDir: string;
  entryFile: string;
  lastAccessAt: number;
}

const isValidSegment = (s: string): boolean =>
  Boolean(s) && s !== '.' && s !== '..' && !/[\0/\\]/.test(s);

const normPath = (p: string): string => (process.platform === 'win32' ? p.toLowerCase() : p);

const resolveCanonicalHome = (): string => {
  const raw = homedir();
  try {
    return realpathSync.native(raw);
  } catch {
    return raw;
  }
};

const isInsideRoot = (root: string, target: string): boolean => {
  const rel = relative(normPath(root), normPath(target));
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

/**
 * Jailed local HTML preview store serving verified static files under `/local-html/<token>/...`
 * with `O_NOFOLLOW`, loopback Host verification, and strict nosniff/same-origin headers.
 */
export class LocalHtmlPreviewJail {
  private readonly entries = new Map<string, JailEntry>();
  private readonly ttlMs: number;
  private readonly maxBytes: number;
  private readonly maxEntries: number;

  constructor(opts: { ttlMs?: number; maxBytes?: number; maxEntries?: number } = {}) {
    this.ttlMs = opts.ttlMs ?? 30 * 60 * 1000;
    this.maxBytes = opts.maxBytes ?? 25 * 1024 * 1024;
    this.maxEntries = opts.maxEntries ?? 32;
  }

  private expire(now: number): void {
    for (const [token, entry] of this.entries) {
      if (now - entry.lastAccessAt >= this.ttlMs) this.entries.delete(token);
    }
  }

  register(rawPath: string, opts: { allowedRoots?: readonly string[] } = {}): { token: string; entryFile: string; urlPath: string } {
    if (!rawPath || rawPath.includes('\0')) throw new Error('Choose a local HTML file');
    const filePath = /^file:\/\//i.test(rawPath) ? fileURLToPath(rawPath) : rawPath;
    if (!isAbsolute(filePath) || !/\.html?$/i.test(extname(filePath))) {
      throw new Error('Choose an absolute path to a local .html or .htm file');
    }
    const rootDir = realpathSync.native(dirname(filePath));
    const homeDir = resolveCanonicalHome();
    const rootNorm = normPath(rootDir);
    const homeNorm = normPath(homeDir);
    if (rootNorm === homeNorm || dirname(rootNorm) === rootNorm || homeNorm.startsWith(rootNorm + sep)) {
      throw new Error('Move the HTML file into a project subfolder — previewing directly from home or filesystem root is blocked');
    }
    const realFile = realpathSync.native(filePath);
    if (opts.allowedRoots !== undefined) {
      const allowedRoots = opts.allowedRoots.filter(Boolean);
      const insideAllowed = allowedRoots.length > 0 && allowedRoots.some((root) => {
        try { return isInsideRoot(realpathSync.native(root), realFile); } catch { return false; }
      });
      if (!insideAllowed) throw new Error('HTML preview target must be inside the active workspace');
    }
    const entryFile = basename(realFile);
    const st = lstatSync(realFile);
    if (!st.isFile() || st.size > this.maxBytes || relative(rootNorm, normPath(dirname(realFile)))) {
      throw new Error('HTML preview target must be a regular file within size limit');
    }
    const token = randomBytes(16).toString('hex');
    const now = Date.now();
    this.expire(now);
    this.entries.set(token, { token, rootDir, entryFile, lastAccessAt: now });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest) this.entries.delete(oldest);
    }
    return { token, entryFile, urlPath: `/local-html/${token}/${encodeURIComponent(entryFile)}` };
  }

  revoke(token: string): boolean {
    return this.entries.delete(token);
  }

  handleRequest(req: IncomingMessage, res: ServerResponse, isEnabled: () => boolean): boolean {
    const pathname = (req.url ?? '').split('?')[0] ?? '';
    if (!pathname.startsWith('/local-html/') && pathname !== '/local-html') return false;

    const baseHeaders = {
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
    };
    const end = (status: number) => {
      res.writeHead(status, baseHeaders);
      res.end();
      return true;
    };

    if (!isEnabled()) {
      this.entries.clear();
      return end(403);
    }
    const localPort = req.socket.localPort;
    if (req.headers.host !== `127.0.0.1:${localPort}` || req.headers['service-worker'] !== undefined) {
      return end(403);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...baseHeaders, Allow: 'GET, HEAD' });
      res.end();
      return true;
    }

    const match = /^\/local-html\/([a-f0-9]{32})\/(.+)$/.exec(pathname);
    if (!match) return end(404);
    const [, token, encodedPath] = match;
    this.expire(Date.now());
    const entry = this.entries.get(token);
    if (!entry) return end(404);

    let filePath: string;
    try {
      const segments = encodedPath.split('/').map((s) => decodeURIComponent(s));
      if (!segments.every(isValidSegment)) return end(404);
      filePath = realpathSync.native(join(entry.rootDir, ...segments));
      if (!isInsideRoot(entry.rootDir, filePath)) return end(404);
    } catch {
      return end(404);
    }

    let fd: number | undefined;
    try {
      const pre = lstatSync(filePath);
      if (!pre.isFile()) return end(404);
      fd = openSync(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
      const st = fstatSync(fd);
      if (!st.isFile() || st.dev !== pre.dev || st.ino !== pre.ino || st.size > this.maxBytes) {
        closeSync(fd);
        return end(404);
      }
      entry.lastAccessAt = Date.now();
      const ext = extname(filePath).toLowerCase();
      const contentType = MIME_TYPES.get(ext) ?? 'application/octet-stream';
      const sandboxHeader = ext === '.html' || ext === '.htm' || ext === '.svg'
        ? { 'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups' }
        : {};
      res.writeHead(200, { ...baseHeaders, ...sandboxHeader, 'Content-Type': contentType, 'Content-Length': st.size });
      if (req.method === 'HEAD' || st.size === 0) {
        closeSync(fd);
        res.end();
      } else {
        pipeline(createReadStream(filePath, { fd, start: 0, end: st.size - 1 }), res, () => {});
      }
      return true;
    } catch {
      if (fd !== undefined) {
        try {
          closeSync(fd);
        } catch {}
      }
      if (res.headersSent) { res.destroy(); return true; }
      return end(404);
    }
  }
}
