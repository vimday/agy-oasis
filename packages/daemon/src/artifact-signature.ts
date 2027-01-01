import { createHash, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';
import {
  getPinnedSigningKeys,
  isSigningKeyValidAt,
  OASIS_RELEASE_SIGNING_KEYS,
  type ReleaseSignatureEnvelopeV1,
  type ReleaseSigningKeyRecord,
  type SigningArtifactScope,
} from '@agy-oasis/protocol';

const HEX64_RE = /^[0-9a-f]{64}$/;
const B64_RE = /^[A-Za-z0-9+/=]+$/;
const CTRL_RE = /[\r\n\0]/;

export function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function timingSafeHex64Equal(a: string, b: string): boolean {
  const ca = a.trim().toLowerCase();
  const cb = b.trim().toLowerCase();
  if (ca.length !== 64 || cb.length !== 64 || !HEX64_RE.test(ca) || !HEX64_RE.test(cb)) return false;
  return timingSafeEqual(Buffer.from(ca, 'hex'), Buffer.from(cb, 'hex'));
}

/**
 * Canonical domain-separated signing transcript (`agy-oasis-sig-v1`).
 * Binds scope, artifact filename, version, platform, and archive SHA-256 against rollback/confusion attacks.
 */
export function formatSigningTranscript(input: {
  scope: SigningArtifactScope;
  artifact: string;
  version: string;
  platform?: string;
  sha256: string;
}): Buffer {
  const fields = [input.scope, input.artifact, input.version, input.platform || 'universal', input.sha256.trim().toLowerCase()];
  if (fields.some((f) => !f || CTRL_RE.test(f))) {
    throw new Error('Invalid control character or empty field in signing transcript');
  }
  const lines = [
    'agy-oasis-sig-v1',
    `scope=${fields[0]}`,
    `artifact=${fields[1]}`,
    `version=${fields[2]}`,
    `platform=${fields[3]}`,
    `sha256=${fields[4]}`,
  ];
  return Buffer.from(`${lines.join('\n')}\n`, 'utf8');
}

/** Verifies a detached raw Ed25519 signature (base64) against payload bytes using a pinned PEM public key. */
export function verifyDetachedEd25519Signature(
  payload: Buffer,
  signatureBase64: string,
  publicKeyPem: string,
): boolean {
  try {
    const clean = signatureBase64.trim();
    if (!clean || !B64_RE.test(clean)) return false;
    const sig = Buffer.from(clean, 'base64');
    if (sig.byteLength !== 64) return false;
    return cryptoVerify(null, payload, publicKeyPem, sig);
  } catch {
    return false;
  }
}

export interface VerifyArtifactSignatureResult {
  ok: boolean;
  mode: 'envelope-v1' | 'raw-ed25519';
  keyId?: string;
  reason?: string;
}

function parseEnvelopeV1(rawText: string): ReleaseSignatureEnvelopeV1 | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<ReleaseSignatureEnvelopeV1>;
    if (
      parsed?.format !== 1 ||
      parsed.algorithm !== 'ed25519' ||
      typeof parsed.keyId !== 'string' || !parsed.keyId.trim() || CTRL_RE.test(parsed.keyId) ||
      typeof parsed.scope !== 'string' || CTRL_RE.test(parsed.scope) ||
      typeof parsed.artifact !== 'string' || !parsed.artifact.trim() || CTRL_RE.test(parsed.artifact) ||
      typeof parsed.version !== 'string' || !parsed.version.trim() || CTRL_RE.test(parsed.version) ||
      (parsed.platform !== undefined && (typeof parsed.platform !== 'string' || CTRL_RE.test(parsed.platform))) ||
      typeof parsed.sha256 !== 'string' || CTRL_RE.test(parsed.sha256) ||
      typeof parsed.signedAt !== 'string' ||
      typeof parsed.signature !== 'string'
    ) {
      return null;
    }
    return parsed as ReleaseSignatureEnvelopeV1;
  } catch {
    return null;
  }
}

/**
 * Verifies a versioned JSON `.sig` envelope (`format: 1`, canonical transcript)
 * or — when `allowLegacyRaw` is not explicitly disabled — a legacy raw base64 Ed25519 signature.
 */
export function verifySignedArtifactEnvelope(opts: {
  payload: Buffer;
  rawSignature: string;
  scope: SigningArtifactScope;
  artifactName?: string;
  expectedVersion?: string;
  expectedPlatform?: string;
  publicKeyPem?: string;
  pinnedKeys?: Readonly<Record<string, ReleaseSigningKeyRecord>>;
  allowLegacyRaw?: boolean;
  nowMs?: number;
}): VerifyArtifactSignatureResult {
  const raw = opts.rawSignature.trim();
  if (!raw) return { ok: false, mode: 'raw-ed25519', reason: 'Empty signature' };
  const keys = opts.pinnedKeys ?? OASIS_RELEASE_SIGNING_KEYS;
  const nowMs = opts.nowMs ?? Date.now();

  if (raw.startsWith('{')) {
    const env = parseEnvelopeV1(raw);
    if (!env) return { ok: false, mode: 'envelope-v1', reason: 'Malformed JSON signature envelope' };
    if (env.scope !== opts.scope) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Signature scope mismatch' };
    }
    if (opts.artifactName && env.artifact !== opts.artifactName) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Signature artifact filename mismatch' };
    }
    if (opts.expectedVersion && env.version !== opts.expectedVersion) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Signature version mismatch' };
    }
    const envPlatform = (env.platform || 'universal').trim();
    if (opts.expectedPlatform && envPlatform !== opts.expectedPlatform) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Signature platform mismatch' };
    }
    const actualSha = sha256Hex(opts.payload);
    if (!timingSafeHex64Equal(env.sha256, actualSha)) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Signature SHA-256 digest mismatch' };
    }
    const transcript = formatSigningTranscript({
      scope: env.scope,
      artifact: env.artifact,
      version: env.version,
      platform: envPlatform,
      sha256: env.sha256,
    });
    if (opts.publicKeyPem) {
      const ok = verifyDetachedEd25519Signature(transcript, env.signature, opts.publicKeyPem);
      return ok
        ? { ok: true, mode: 'envelope-v1', keyId: env.keyId }
        : { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Ed25519 verification failed' };
    }
    const rec = Object.hasOwn(keys, env.keyId) ? keys[env.keyId] : undefined;
    if (
      !rec ||
      rec.algorithm !== 'ed25519' ||
      (rec.status !== 'active' && rec.status !== 'verify-only') ||
      !rec.scopes.includes(opts.scope) ||
      !isSigningKeyValidAt(rec, nowMs)
    ) {
      return { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Unknown, revoked, expired, or out-of-scope signing key' };
    }
    const ok = verifyDetachedEd25519Signature(transcript, env.signature, rec.publicKeyPem);
    return ok
      ? { ok: true, mode: 'envelope-v1', keyId: env.keyId }
      : { ok: false, mode: 'envelope-v1', keyId: env.keyId, reason: 'Ed25519 verification failed' };
  }

  // Legacy raw base64 Ed25519 fallback (disabled when allowLegacyRaw === false)
  if (opts.allowLegacyRaw === false) {
    return { ok: false, mode: 'raw-ed25519', reason: 'Legacy raw signature disallowed; v1 JSON envelope required' };
  }
  if (opts.publicKeyPem) {
    const ok = verifyDetachedEd25519Signature(opts.payload, raw, opts.publicKeyPem);
    return ok ? { ok: true, mode: 'raw-ed25519' } : { ok: false, mode: 'raw-ed25519', reason: 'Ed25519 verification failed' };
  }
  const candidates = getPinnedSigningKeys(opts.scope, keys, true, nowMs);
  for (const rec of candidates) {
    if (verifyDetachedEd25519Signature(opts.payload, raw, rec.publicKeyPem)) {
      return { ok: true, mode: 'raw-ed25519', keyId: rec.keyId };
    }
  }
  return { ok: false, mode: 'raw-ed25519', reason: 'No matching pinned signing key verified the artifact' };
}
