export type SigningArtifactScope = 'release-bundle' | 'macos-offline-zip' | 'pack-manifest';

export interface ReleaseSigningKeyRecord {
  readonly keyId: string;
  readonly algorithm: 'ed25519';
  readonly publicKeyPem: string;
  readonly status: 'active' | 'verify-only' | 'revoked';
  readonly scopes: readonly SigningArtifactScope[];
  readonly validFrom: string;
  readonly validUntil?: string;
  readonly comment?: string;
}

export interface ReleaseSignatureEnvelopeV1 {
  readonly format: 1;
  readonly algorithm: 'ed25519';
  readonly keyId: string;
  readonly scope: SigningArtifactScope;
  readonly artifact: string;
  readonly version: string;
  readonly platform?: string;
  readonly sha256: string;
  readonly signedAt: string;
  readonly signature: string;
}

/**
 * Pinned release signing public keys (data-only).
 * Stage 1: empty map (non-blocking while offline release keypair is provisioned).
 * Stage 2: pin the Ed25519 public key here to enforce mandatory fail-closed verification.
 */
export const OASIS_RELEASE_SIGNING_KEYS: Readonly<Record<string, ReleaseSigningKeyRecord>> = Object.freeze({});

export function isSigningKeyValidAt(rec: ReleaseSigningKeyRecord, nowMs = Date.now()): boolean {
  const fromMs = Date.parse(rec.validFrom);
  if (!Number.isFinite(fromMs) || nowMs < fromMs) return false;
  if (rec.validUntil !== undefined) {
    const untilMs = Date.parse(rec.validUntil);
    if (!Number.isFinite(untilMs) || nowMs > untilMs) return false;
  }
  return true;
}

export function getPinnedSigningKeys(
  scope: SigningArtifactScope,
  keys: Readonly<Record<string, ReleaseSigningKeyRecord>> = OASIS_RELEASE_SIGNING_KEYS,
  includeVerifyOnly = true,
  nowMs = Date.now(),
): ReleaseSigningKeyRecord[] {
  return Object.values(keys).filter(
    (k) =>
      k.algorithm === 'ed25519' &&
      k.scopes.includes(scope) &&
      (k.status === 'active' || (includeVerifyOnly && k.status === 'verify-only')) &&
      isSigningKeyValidAt(k, nowMs),
  );
}

export function hasConfiguredPinnedSigningKeys(
  scope: SigningArtifactScope,
  keys: Readonly<Record<string, ReleaseSigningKeyRecord>> = OASIS_RELEASE_SIGNING_KEYS,
): boolean {
  return Object.values(keys).some(
    (k) => k.algorithm === 'ed25519' && k.scopes.includes(scope),
  );
}

export function hasActivePinnedSigningKeys(
  scope: SigningArtifactScope,
  keys: Readonly<Record<string, ReleaseSigningKeyRecord>> = OASIS_RELEASE_SIGNING_KEYS,
  nowMs = Date.now(),
): boolean {
  return getPinnedSigningKeys(scope, keys, false, nowMs).length > 0;
}
