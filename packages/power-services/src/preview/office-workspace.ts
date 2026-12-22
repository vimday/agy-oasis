import { readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, extname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCodedError, isInsideRoot, resolveEffectiveHome } from '../shared/security.js';
import { MAX_OFFICE_FILE_BYTES } from './zip-reader.js';

export const SPREADSHEET_EXTENSIONS = ['.xlsx', '.csv', '.tsv'] as const;
export const DOCUMENT_EXTENSIONS = ['.docx'] as const;
export const OFFICE_EXTENSIONS = [...SPREADSHEET_EXTENSIONS, ...DOCUMENT_EXTENSIONS] as const;
export const DEFAULT_OFFICE_SCAN_MAX_DEPTH = 2;
export const DEFAULT_OFFICE_SCAN_MAX_DIRS = 120;

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'target', 'dist', 'build', 'out',
  '.venv', 'venv', '__pycache__', '.next', '.nuxt', '.cache', '.turbo',
  'Library', 'Applications', 'Desktop', 'Documents', 'Downloads',
  'Pictures', 'Movies', 'Music', 'Trash', '.Trash',
]);

function isUnsafeWalkRoot(realRoot: string): boolean {
  if (parse(realRoot).root === realRoot) return true;
  for (const candidateHome of [resolveEffectiveHome(process.env), homedir()]) {
    if (!candidateHome) continue;
    try {
      const realHome = realpathSync(candidateHome);
      if (process.platform === 'win32' ? realRoot.toLowerCase() === realHome.toLowerCase() : realRoot === realHome) {
        return true;
      }
    } catch {
      // ignore unavailable candidate
    }
  }
  return false;
}

export interface OfficeClassification {
  supported: boolean;
  ext: string;
  kind: 'spreadsheet' | 'document' | '';
  format: string;
}

export function classifyOfficeFile(target: string): OfficeClassification {
  const clean = target.trim().split('#')[0]!.split('?')[0]!;
  const ext = extname(clean).toLowerCase();
  if (!(OFFICE_EXTENSIONS as readonly string[]).includes(ext)) {
    return { supported: false, ext, kind: '', format: '' };
  }
  return {
    supported: true,
    ext,
    kind: (SPREADSHEET_EXTENSIONS as readonly string[]).includes(ext) ? 'spreadsheet' : 'document',
    format: ext.slice(1),
  };
}

function canonicalRoots(allowedWorkspaceRoots: ReadonlyArray<string>): string[] {
  const roots: string[] = [];
  for (const raw of allowedWorkspaceRoots) {
    try {
      const local = /^file:\/\//i.test(raw) ? fileURLToPath(raw) : raw;
      if (!isAbsolute(local)) continue;
      const real = realpathSync(local);
      if (statSync(real).isDirectory()) roots.push(real);
    } catch {
      // ignore missing workspace roots
    }
  }
  return [...new Set(roots)];
}

export function resolveWorkspaceScopedOfficePath(uriOrPath: string, allowedWorkspaceRoots: ReadonlyArray<string>): string {
  const raw = uriOrPath.trim();
  const local = /^file:\/\//i.test(raw) ? fileURLToPath(raw) : raw;
  if (!isAbsolute(local)) throw createCodedError('INVALID_OFFICE_PATH', 'Office file path must be absolute');
  const roots = canonicalRoots(allowedWorkspaceRoots);
  const real = realpathSync(resolve(local));
  if (!roots.some((r) => isInsideRoot(r, real))) {
    throw createCodedError('OFFICE_WORKSPACE_JAIL', 'Office preview is restricted to files inside allowed workspace roots');
  }
  if (!classifyOfficeFile(real).supported) {
    throw createCodedError('UNSUPPORTED_OFFICE_FORMAT', `Unsupported Office format: ${extname(real)}`);
  }
  if (!statSync(real).isFile()) throw createCodedError('NOT_A_FILE', 'Target is not a regular file');
  return real;
}

export function listWorkspaceOfficeFiles(
  allowedWorkspaceRoots: ReadonlyArray<string>,
  options: { maxDepth?: number; maxFiles?: number; maxDirsVisited?: number } = {},
): Array<{ path: string; name: string; kind: string; format: string; sizeBytes: number }> {
  const maxDepth = Math.max(0, Math.floor(options.maxDepth ?? DEFAULT_OFFICE_SCAN_MAX_DEPTH));
  const maxFiles = Math.max(1, Math.floor(options.maxFiles ?? 300));
  const maxDirsVisited = Math.max(1, Math.floor(options.maxDirsVisited ?? DEFAULT_OFFICE_SCAN_MAX_DIRS));
  const results: Array<{ path: string; name: string; kind: string; format: string; sizeBytes: number }> = [];
  let dirsVisited = 0;

  for (const root of canonicalRoots(allowedWorkspaceRoots)) {
    if (results.length >= maxFiles || dirsVisited >= maxDirsVisited) break;
    if (isUnsafeWalkRoot(root)) continue;
    const walk = (dir: string, depth: number) => {
      if (depth > maxDepth || results.length >= maxFiles || dirsVisited >= maxDirsVisited) return;
      dirsVisited++;
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (results.length >= maxFiles || dirsVisited >= maxDirsVisited) break;
        if (entry.name.startsWith('~$') || entry.isSymbolicLink()) continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth < maxDepth && !SKIP_DIRS.has(entry.name)) walk(full, depth + 1);
          continue;
        }
        if (!entry.isFile()) continue;
        const cls = classifyOfficeFile(entry.name);
        if (!cls.supported) continue;
        try {
          const real = realpathSync(full);
          if (!isInsideRoot(root, real)) continue;
          const st = statSync(real);
          if (st.size <= MAX_OFFICE_FILE_BYTES) {
            results.push({ path: real, name: basename(real), kind: cls.kind, format: cls.format, sizeBytes: st.size });
          }
        } catch {
          // skip unreadable
        }
      }
    };
    walk(root, 0);
  }
  return results;
}

export function columnIndexToLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
  return idx - 1;
}

export function decodeXmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (full, ent: string) => {
    if (ent === 'amp') return '&';
    if (ent === 'lt') return '<';
    if (ent === 'gt') return '>';
    if (ent === 'quot') return '"';
    if (ent === 'apos') return "'";
    if (ent.startsWith('#x') || ent.startsWith('#X')) {
      const cp = Number.parseInt(ent.slice(2), 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (ent.startsWith('#')) {
      const cp = Number.parseInt(ent.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    return full;
  });
}

const XML_ATTR_RE_CACHE = new Map<string, RegExp>();

export function getXmlAttr(tag: string, name: string): string {
  let re = XML_ATTR_RE_CACHE.get(name);
  if (!re) {
    re = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`);
    XML_ATTR_RE_CACHE.set(name, re);
  }
  const m = tag.match(re);
  return m ? decodeXmlEntities(m[1] ?? m[2] ?? '') : '';
}
