export const OASIS_REPO_OWNER = 'vimday' as const;
export const OASIS_REPO_NAME = 'agy-oasis' as const;
export const OASIS_REPO_URL = `https://github.com/${OASIS_REPO_OWNER}/${OASIS_REPO_NAME}` as const;

export interface ParsedSemver {
  raw: string;
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

const SEMVER_RE =
  /^[vV]?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** Strictly parses a SemVer 2.0 string (optional leading `v`). Returns `null` if invalid. */
export function parseSemver(input: string | null | undefined): ParsedSemver | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 64) return null;
  const m = SEMVER_RE.exec(trimmed);
  if (!m) return null;
  const pre = m[4] ? m[4].split('.') : [];
  if (pre.some((id) => /^0\d+$/.test(id))) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) return null;
  return {
    raw: `${major}.${minor}.${patch}${pre.length ? `-${pre.join('.')}` : ''}`,
    major,
    minor,
    patch,
    prerelease: pre,
  };
}

export function isValidPluginVersion(input: string | null | undefined): boolean {
  if (typeof input !== 'string' || input.includes('+')) return false;
  return Boolean(parseSemver(input));
}

function compareIdent(a: string, b: string): number {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) {
    if (a.length !== b.length) return a.length > b.length ? 1 : -1;
    return a === b ? 0 : a > b ? 1 : -1;
  }
  if (aNum !== bNum) return aNum ? -1 : 1;
  return a === b ? 0 : a > b ? 1 : -1;
}

/**
 * Compares two SemVer 2.0 strings:
 * returns `1` if `a > b`, `-1` if `a < b`, `0` if equal, or `null` if either is invalid.
 */
export function compareSemver(a: string | null | undefined, b: string | null | undefined): -1 | 0 | 1 | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;
  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const la = pa.prerelease[i];
    const rb = pb.prerelease[i];
    if (la === undefined) return -1;
    if (rb === undefined) return 1;
    const ord = compareIdent(la, rb);
    if (ord !== 0) return ord > 0 ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(candidate: string | null | undefined, current: string | null | undefined): boolean {
  return compareSemver(candidate, current) === 1;
}

export function normalizeVersionTag(raw: string | null | undefined): string {
  return parseSemver(raw)?.raw ?? '';
}
