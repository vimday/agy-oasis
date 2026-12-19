import { execFile } from 'node:child_process';
import * as fsp from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { GitWorkspaceState, GitWorktreeInfo } from '@agy-oasis/protocol';

export const DEFAULT_GIT_CACHE_TTL_MS = 12_000;
export const MAX_GIT_FILE_BYTES = 4096;
export const MAX_PARENT_DEPTH = 12;
const GIT_CMD_TIMEOUT_MS = 6000;
const GIT_CMD_MAX_BUFFER = 2 * 1024 * 1024;
const UNSAFE_BRANCH_RE = /[\u0000-\u001f\u007f\s~^:?*\[\\]|\.\.|@\{|\/\//;
const GIT_CACHE_LIMIT = 128;

const OPERATION_MARKERS: readonly [string, string][] = [
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['MERGE_HEAD', 'merge'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert'],
  ['BISECT_LOG', 'bisect'],
];

export interface GitContextInfo {
  available: boolean; missing: boolean; isWorktree: boolean; worktreeName: string;
  repoName: string; folderName: string; branch: string; recordedBranch: string;
  detached: boolean; headSha: string; operation: string; path: string; gitRootPath: string;
}

const worktreeCache = new Map<string, { atMs: number; value: GitContextInfo | null }>();

const normSlash = (v = ''): string => String(v || '').replace(/\\/g, '/');
const normPathKey = (v = ''): string => {
  const c = normSlash(v).replace(/\/+$/, '');
  return process.platform === 'win32' ? c.toLowerCase() : c;
};
const inferName = (p = ''): string => {
  const c = normSlash(p).replace(/\/+$/, '');
  return c ? basename(c) : '';
};

async function pathExists(p: string): Promise<boolean> {
  try { await fsp.lstat(p); return true; } catch { return false; }
}

export async function readBoundedText(filePath: string, maxBytes = MAX_GIT_FILE_BYTES): Promise<string> {
  const cap = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.min(Math.floor(maxBytes), MAX_GIT_FILE_BYTES) : MAX_GIT_FILE_BYTES;
  let fh;
  try {
    fh = await fsp.open(filePath, 'r');
    const buf = Buffer.allocUnsafe(cap);
    const { bytesRead } = await fh.read(buf, 0, cap, 0);
    return bytesRead > 0 ? buf.toString('utf8', 0, bytesRead) : '';
  } catch { return ''; }
  finally { if (fh) { try { await fh.close(); } catch { /* ignore */ } } }
}

async function findNearestGitEntry(startPath: string): Promise<{ dotGit: string; gitRootPath: string; isFile: boolean } | null> {
  let current = resolve(startPath);
  for (let depth = 0; depth < MAX_PARENT_DEPTH; depth++) {
    const candidate = join(current, '.git');
    try {
      const st = await fsp.lstat(candidate);
      if (st.isDirectory() || st.isFile()) return { dotGit: candidate, gitRootPath: current, isFile: st.isFile() };
    } catch { /* climb parent */ }
    const parent = dirname(current);
    if (!parent || parent === current) break;
    current = parent;
  }
  return null;
}

async function detectOperation(gitDir: string): Promise<string> {
  for (const [marker, op] of OPERATION_MARKERS) {
    if (await pathExists(join(gitDir, marker))) return op;
  }
  return '';
}

async function resolveBranchHeadSha(gitDir: string, commonDir: string, branch: string): Promise<string> {
  if (!branch) return '';
  const refRel = `refs/heads/${branch}`;
  const loose = (await readBoundedText(join(commonDir, refRel), 128)).trim();
  if (/^[0-9a-f]{7,64}$/i.test(loose)) return loose.slice(0, 7);
  const packed = await readBoundedText(join(commonDir, 'packed-refs'), MAX_GIT_FILE_BYTES);
  for (const line of packed.split(/\r?\n/)) {
    if (!line || line.startsWith('#') || line.startsWith('^')) continue;
    const parts = line.trim().split(/\s+/);
    if (parts.length >= 2 && parts[1] === refRel && /^[0-9a-f]{7,64}$/i.test(parts[0])) return parts[0].slice(0, 7);
  }
  const localLoose = gitDir !== commonDir ? (await readBoundedText(join(gitDir, refRel), 128)).trim() : '';
  return /^[0-9a-f]{7,64}$/i.test(localLoose) ? localLoose.slice(0, 7) : '';
}

function parseHeadContent(rawHead = ''): { branch: string; detached: boolean; headSha: string } {
  const line = String(rawHead || '').split(/\r?\n/)[0]?.trim() || '';
  if (!line) return { branch: '', detached: false, headSha: '' };
  const refMatch = line.match(/^ref:\s*(.+)$/i);
  if (refMatch) {
    const ref = refMatch[1].trim();
    const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref.replace(/^refs\//, '');
    return { branch, detached: false, headSha: '' };
  }
  if (/^[0-9a-f]{7,64}$/i.test(line)) return { branch: '', detached: true, headSha: line.slice(0, 7) };
  return { branch: line, detached: false, headSha: '' };
}

export function clearGitContextCache(): void { worktreeCache.clear(); }
export function gitContextSignature(git: GitContextInfo | null | undefined): string {
  if (!git) return '';
  return [git.available ? 1 : 0, git.missing ? 1 : 0, git.isWorktree ? 1 : 0, git.worktreeName, git.repoName, git.folderName, git.branch, git.recordedBranch, git.detached ? 1 : 0, git.headSha, git.operation, git.path].join(':');
}

/**
 * Zero-subprocess `.git`/worktree/`HEAD`/`commondir` inspector with 12s LRU caching.
 */
export async function inspectWorkspaceGit(
  workspacePath = '',
  options: { enabled?: boolean; gitRootPath?: string; recordedBranch?: string; worktreeId?: string; force?: boolean; ttlMs?: number; now?: number } = {},
): Promise<GitContextInfo | null> {
  if (options.enabled === false) return null;
  const primaryPath = String(workspacePath || options.gitRootPath || '').trim();
  const startPath = String(options.gitRootPath || workspacePath || '').trim();
  if (!startPath) return null;

  const recorded = String(options.recordedBranch || '').trim();
  const wtId = String(options.worktreeId || '').trim();
  const ttlMs = options.ttlMs ?? DEFAULT_GIT_CACHE_TTL_MS;
  const ts = options.now ?? Date.now();
  const cacheKey = `${normPathKey(primaryPath)}|${normPathKey(startPath)}|${recorded}|${wtId}`;

  if (!options.force && ttlMs > 0) {
    const cached = worktreeCache.get(cacheKey);
    if (cached && ts - cached.atMs < ttlMs) {
      worktreeCache.delete(cacheKey);
      worktreeCache.set(cacheKey, cached);
      return cached.value ? { ...cached.value } : null;
    }
  }

  const store = (val: GitContextInfo | null): GitContextInfo | null => {
    if (ttlMs > 0) {
      worktreeCache.delete(cacheKey);
      if (worktreeCache.size >= GIT_CACHE_LIMIT) {
        const oldest = worktreeCache.keys().next().value;
        if (oldest !== undefined) worktreeCache.delete(oldest);
      }
      worktreeCache.set(cacheKey, { atMs: ts, value: val });
    }
    return val ? { ...val } : null;
  };

  if (!(await pathExists(startPath))) {
    if (!recorded && !wtId) return store(null);
    const isWt = Boolean(wtId || /\/worktrees\/[^/]+\/[^/]+\/?$/i.test(normSlash(primaryPath || startPath)));
    const folderName = inferName(primaryPath || startPath);
    return store({
      available: false, missing: true, isWorktree: isWt, worktreeName: isWt ? folderName : '',
      repoName: folderName, folderName, branch: recorded, recordedBranch: recorded,
      detached: false, headSha: '', operation: '', path: primaryPath || startPath, gitRootPath: '',
    });
  }

  const found = await findNearestGitEntry(startPath);
  if (!found) return store(null);

  let gitDir = found.dotGit;
  let commonDir = found.dotGit;
  let isWorktree = false;
  let repoName = basename(found.gitRootPath);

  if (found.isFile) {
    const rawDotGit = await readBoundedText(found.dotGit, 2048);
    const match = rawDotGit.match(/^gitdir:\s*(.+)$/im);
    if (!match) return store(null);
    gitDir = resolve(dirname(found.dotGit), match[1].trim());
    commonDir = gitDir;
    const nGitDir = normSlash(gitDir);
    const isSubmodule = /\/\.git\/modules(?:\/|$)/i.test(nGitDir);
    const isWorktreeDir = /\/\.git\/worktrees\/([^/]+)\/?$/i.test(nGitDir);
    const hasCommondir = await pathExists(join(gitDir, 'commondir'));
    isWorktree = !isSubmodule && (isWorktreeDir || hasCommondir || Boolean(wtId));
    if (isWorktree && hasCommondir) {
      const commonRel = (await readBoundedText(join(gitDir, 'commondir'), 1024)).split(/\r?\n/)[0]?.trim() || '';
      if (commonRel) {
        commonDir = resolve(gitDir, commonRel);
        const parent = basename(commonDir) === '.git' ? dirname(commonDir) : commonDir;
        if (basename(parent)) repoName = basename(parent);
      }
    }
  } else if (wtId) {
    isWorktree = true;
  }

  const [rawHead, operation] = await Promise.all([
    readBoundedText(join(gitDir, 'HEAD'), 1024),
    detectOperation(gitDir),
  ]);
  const head = parseHeadContent(rawHead);
  const headSha = head.headSha || (await resolveBranchHeadSha(gitDir, commonDir, head.branch));
  const folderName = inferName(primaryPath || found.gitRootPath);
  const worktreeName = isWorktree ? (inferName(found.gitRootPath) || folderName || basename(gitDir)) : '';

  return store({
    available: Boolean(head.branch || headSha), missing: false, isWorktree, worktreeName,
    repoName, folderName, branch: head.branch, recordedBranch: recorded,
    detached: head.detached, headSha, operation,
    path: primaryPath || found.gitRootPath, gitRootPath: found.gitRootPath,
  });
}

export function isSafeBranchName(branchName: string): boolean {
  if (typeof branchName !== 'string' || !branchName || branchName.length > 255) return false;
  if (branchName.startsWith('-') || branchName.startsWith('/') || branchName.startsWith('.')) return false;
  if (branchName.endsWith('/') || branchName.endsWith('.') || branchName.endsWith('.lock')) return false;
  if (branchName === '@') return false;
  return !UNSAFE_BRANCH_RE.test(branchName);
}

export type ExecGitFn = (cwd: string, args: string[]) => Promise<{ ok: boolean; stdout: string; stderr: string; code: number | string }>;

export function defaultExecGit(cwd: string, args: string[]): Promise<{ ok: boolean; stdout: string; stderr: string; code: number | string }> {
  return new Promise((res) => {
    execFile('git', args, { cwd, windowsHide: true, timeout: GIT_CMD_TIMEOUT_MS, maxBuffer: GIT_CMD_MAX_BUFFER, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' } }, (error, stdout = '', stderr = '') => {
      res(error ? { ok: false, stdout: String(stdout), stderr: String(stderr || error.message || ''), code: error.code ?? 1 } : { ok: true, stdout: String(stdout), stderr: String(stderr), code: 0 });
    });
  });
}

function parseWorktreePorcelain(stdout = ''): GitWorktreeInfo[] {
  const entries: GitWorktreeInfo[] = [];
  let cur: GitWorktreeInfo | null = null;
  const push = (): void => { if (cur?.path) entries.push(cur); cur = null; };
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) { push(); continue; }
    if (line.startsWith('worktree ')) {
      push();
      cur = { path: normSlash(line.slice('worktree '.length).trim()), branch: null, head: '', isMain: entries.length === 0 };
    } else if (cur) {
      if (line.startsWith('branch refs/heads/')) cur.branch = line.slice('branch refs/heads/'.length).trim();
      else if (line.startsWith('HEAD ')) cur.head = line.slice('HEAD '.length).trim().slice(0, 12);
    }
  }
  push();
  return entries;
}

export async function listWorkspaceBranches(
  workspacePath = '',
  options: { gitRootPath?: string; execGit?: ExecGitFn } = {},
): Promise<{
  ok: boolean;
  code?: string;
  error?: string;
  git: GitContextInfo | null;
  branches: { name: string; current: boolean; checkedOutPath: string }[];
  worktrees: GitWorktreeInfo[];
}> {
  const execGit = options.execGit ?? defaultExecGit;
  const git = await inspectWorkspaceGit(workspacePath, { gitRootPath: options.gitRootPath, force: true });
  if (!git?.available || !git.gitRootPath) {
    return { ok: false, code: git?.missing ? 'WORKSPACE_MISSING' : 'NOT_A_GIT_REPO', git, branches: [], worktrees: [] };
  }
  const [refsRes, wtRes] = await Promise.all([
    execGit(git.gitRootPath, ['-c', 'core.quotepath=false', 'for-each-ref', '--sort=refname', '--format=%(refname:short)\t%(HEAD)', 'refs/heads']),
    execGit(git.gitRootPath, ['-c', 'core.quotepath=false', 'worktree', 'list', '--porcelain']),
  ]);
  if (!refsRes.ok) {
    return { ok: false, code: 'GIT_LIST_FAILED', error: refsRes.stderr.trim().slice(0, 220), git, branches: [], worktrees: [] };
  }
  const worktrees = wtRes.ok ? parseWorktreePorcelain(wtRes.stdout) : [];
  const currentKey = normPathKey(git.gitRootPath);
  const occupiedByBranch = new Map<string, string>();
  for (const wt of worktrees) {
    if (wt.branch && normPathKey(wt.path) !== currentKey && !occupiedByBranch.has(wt.branch)) {
      occupiedByBranch.set(wt.branch, wt.path);
    }
  }
  const branches: { name: string; current: boolean; checkedOutPath: string }[] = [];
  for (const line of refsRes.stdout.split(/\r?\n/)) {
    if (!line) continue;
    const tab = line.lastIndexOf('\t');
    const name = (tab >= 0 ? line.slice(0, tab) : line).trim();
    const mark = tab >= 0 ? line.slice(tab + 1).trim() : '';
    if (!name) continue;
    const current = mark === '*' || (!git.detached && name === git.branch);
    branches.push({ name, current, checkedOutPath: current ? '' : (occupiedByBranch.get(name) ?? '') });
  }
  return { ok: true, git, branches, worktrees };
}

export async function switchWorkspaceBranch(
  workspacePath = '',
  branchName = '',
  options: { gitRootPath?: string; execGit?: ExecGitFn } = {},
): Promise<{ ok: boolean; code?: string; error?: string; unchanged?: boolean; branch?: string; git?: GitContextInfo | null }> {
  const execGit = options.execGit ?? defaultExecGit;
  const target = branchName.trim();
  if (!isSafeBranchName(target)) return { ok: false, code: 'INVALID_BRANCH', error: 'Invalid branch name' };
  const listed = await listWorkspaceBranches(workspacePath, options);
  if (!listed.ok || !listed.git) return { ok: false, code: listed.code, error: listed.error || 'Repository unavailable' };
  if (listed.git.operation) {
    return { ok: false, code: 'OPERATION_IN_PROGRESS', error: `Cannot switch branch during ${listed.git.operation}` };
  }
  const entry = listed.branches.find((b) => b.name === target);
  if (!entry) return { ok: false, code: 'BRANCH_NOT_FOUND', error: `Branch not found: ${target}` };
  if (entry.current) return { ok: true, unchanged: true, branch: target, git: listed.git };
  if (entry.checkedOutPath) {
    return { ok: false, code: 'CHECKED_OUT_IN_WORKTREE', error: `Checked out in ${entry.checkedOutPath}` };
  }
  let res = await execGit(listed.git.gitRootPath, ['-c', 'core.quotepath=false', 'switch', '--', target]);
  if (!res.ok && /not a git command|unknown subcommand/i.test(res.stderr)) {
    res = await execGit(listed.git.gitRootPath, ['-c', 'core.quotepath=false', 'checkout', target]);
  }
  if (!res.ok) return { ok: false, code: 'CHECKOUT_FAILED', error: res.stderr.trim().slice(0, 220) };
  clearGitContextCache();
  const nextGit = await inspectWorkspaceGit(workspacePath, { gitRootPath: listed.git.gitRootPath, force: true });
  return { ok: true, unchanged: false, branch: nextGit?.branch || target, git: nextGit ?? listed.git };
}

/** Projects zero-subprocess inspection + optional branch listing into canonical protocol `GitWorkspaceState`. */
export async function readGitWorkspaceState(
  workspacePath: string,
  options: { includeBranches?: boolean; execGit?: ExecGitFn } = {},
): Promise<GitWorkspaceState> {
  const git = await inspectWorkspaceGit(workspacePath);
  if (!git || !git.available) {
    return { repoRoot: null, branch: null, commitShort: null, detached: false, dirty: false, ahead: 0, behind: 0, branches: [], worktrees: [] };
  }
  let branches: string[] = git.branch ? [git.branch] : [];
  let worktrees: GitWorktreeInfo[] = [];
  if (options.includeBranches) {
    const listed = await listWorkspaceBranches(workspacePath, { gitRootPath: git.gitRootPath, execGit: options.execGit });
    if (listed.ok) {
      branches = listed.branches.map((b) => b.name);
      worktrees = listed.worktrees;
    }
  }
  return {
    repoRoot: git.gitRootPath || null, branch: git.branch || null, commitShort: git.headSha || null,
    detached: git.detached, dirty: false, ahead: 0, behind: 0, branches, worktrees,
  };
}
