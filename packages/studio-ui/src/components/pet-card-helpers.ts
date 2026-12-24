import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { DesktopPetAnchor, DesktopPetConfig, DesktopPetSize } from '@agy-oasis/protocol/browser';
import { getVectorCompanionChime, type VectorCompanionId, type VectorCompanionMood } from '@agy-oasis/sensory-engine';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { postApi, studioApi, studioFetch } from '../api-client.js';

export const PET_DEFAULT_CFG: DesktopPetConfig = {
  enabled: false, character: 'pup', style: 'auto', size: 'md', anchor: 'bottomRight',
  x: null, y: null, alwaysOnTop: true, autoHideOnMirror: true,
  showSpeechBubble: true, clickSound: true,
};
export const PET_CHAR_KEYS: Readonly<Record<VectorCompanionId, OasisMessageKey>> = {
  pup: 'oasis.pet.pup', golden: 'oasis.pet.golden', whale: 'oasis.pet.whale', rocky: 'oasis.pet.rocky', joi: 'oasis.pet.joi', tars: 'oasis.pet.tars',
};
export const PET_MOODS: readonly VectorCompanionMood[] = ['idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep'];
export const PET_SIZES: ReadonlyArray<{ id: DesktopPetSize; key: OasisMessageKey }> = [
  { id: 'sm', key: 'oasis.pet.sizeSm' }, { id: 'md', key: 'oasis.pet.sizeMd' }, { id: 'lg', key: 'oasis.pet.sizeLg' },
];
export const PET_ANCHORS: ReadonlyArray<{ id: Exclude<DesktopPetAnchor, 'custom'>; key: OasisMessageKey }> = [
  { id: 'bottomRight', key: 'oasis.pet.anchorBR' }, { id: 'bottomLeft', key: 'oasis.pet.anchorBL' }, { id: 'topRight', key: 'oasis.pet.anchorTR' },
];
export const PET_SWITCHES: ReadonlyArray<readonly ['alwaysOnTop' | 'showSpeechBubble' | 'clickSound', OasisMessageKey]> = [
  ['alwaysOnTop', 'oasis.pet.alwaysOnTop'], ['showSpeechBubble', 'oasis.pet.speechBubble'], ['clickSound', 'oasis.pet.clickSound'],
];

export function sendNativePetPlay(enabled: boolean, kind: 'stroll' | 'chase' | 'trick' | 'spin' | 'treat'): void {
  if (!enabled) return;
  void postApi('/api/pet/event', { kind }).catch(() => {});
}

let previewAudioCtx: AudioContext | null = null;
let previewSuspendTimer: ReturnType<typeof setTimeout> | null = null;
let cachedArtKey = '';
let cachedArtUris: Readonly<Record<string, string>> | null = null;
const cachedPosesByChar = new Map<string, { stamp: string; poses: Readonly<Record<string, string>> }>();

export function suspendPreviewAudio(): void {
  if (previewSuspendTimer) { clearTimeout(previewSuspendTimer); previewSuspendTimer = null; }
  if (previewAudioCtx?.state === 'running') void previewAudioCtx.suspend().catch(() => {});
}

export function playPreviewChime(id: VectorCompanionId, combo: boolean, volume: number): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    previewAudioCtx ??= new Ctx();
    const ctx = previewAudioCtx;
    const schedule = () => {
      const notes = getVectorCompanionChime(id, combo);
      const t0 = ctx.currentTime + 0.01;
      const vol = Math.max(0.03, Math.min(0.14, volume * 0.16));
      let maxEndMs = 260;
      for (const n of notes) {
        const delayMs = n.delayMs ?? 0, durMs = n.durationMs ?? 240;
        if (delayMs + durMs > maxEndMs) maxEndMs = delayMs + durMs;
        const osc = ctx.createOscillator(), g = ctx.createGain();
        const start = t0 + delayMs / 1000, dur = durMs / 1000;
        osc.type = id === 'joi' || id === 'whale' ? 'sine' : 'triangle';
        osc.frequency.value = 440 * Math.pow(2, (n.midi - 69) / 12);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(vol * (n.vel ?? 0.5), start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch {} };
        osc.start(start); osc.stop(start + dur + 0.02);
      }
      if (previewSuspendTimer) clearTimeout(previewSuspendTimer);
      previewSuspendTimer = setTimeout(suspendPreviewAudio, maxEndMs + 180);
    };
    if (ctx.state === 'suspended') void ctx.resume().then(schedule).catch(() => {});
    else schedule();
  } catch {}
}

function isDirectSidecarHttp(): boolean {
  if (studioApi.hostManagedStageWrites === true) return false;
  if (typeof window === 'undefined') return true;
  return /^https?:$/i.test(window.location.protocol);
}

function buildHttpPoseUrl(char: VectorCompanionId, pose: string, token: string): string {
  if (token.startsWith('data:') || token.startsWith('/pet-art/')) return token;
  const dot = token.lastIndexOf('.');
  const hash = dot > 0 ? token.slice(0, dot) : token;
  const ext = dot > 0 && token.slice(dot + 1) === 'p' ? 'png' : 'webp';
  return `/pet-art/${char}/${pose}.${ext}?v=${hash}`;
}

/**
 * Resolves lightweight versioned `/pet-art/<id>/<pose>.<ext>?v=<hash>` URLs from Studio snapshots.
 * Uses HTTP cache directly on Sidecar `http:`/`https:`, inline `data:` URIs in offline preview/tests,
 * and falls back to a one-time cached RPC (`studio.getPetArt`) or `/api/pet-art` bridge fetch on Hub/blob frames.
 */
export function useResolvedPetArt(raw?: Readonly<Record<string, string>>): Readonly<Record<string, string>> | undefined {
  const rawKey = raw ? Object.entries(raw).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('|') : '';
  const needsBridgeFetch = Boolean(
    raw && Object.values(raw).some((v) => typeof v === 'string' && v.startsWith('/pet-art/')) && !isDirectSidecarHttp(),
  );
  const [bridged, setBridged] = useState<Readonly<Record<string, string>> | null>(() => (rawKey && cachedArtKey === rawKey ? cachedArtUris : null));
  useEffect(() => {
    if (!needsBridgeFetch || !rawKey) return;
    if (cachedArtKey === rawKey && cachedArtUris) { setBridged(cachedArtUris); return; }
    let cancelled = false;
    const req = studioApi.hostManagedStageWrites === true
      ? studioApi.callRpc<{ uris?: Record<string, string> }>('studio.getPetArt', {}).then((r) => (r.ok ? r.data ?? null : null))
      : studioFetch('/api/pet-art').then((r) => (r.ok ? r.json() as Promise<{ uris?: Record<string, string> }> : null));
    void req
      .then((d) => {
        if (cancelled || !d?.uris) return;
        cachedArtKey = rawKey;
        cachedArtUris = d.uris;
        setBridged(d.uris);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [needsBridgeFetch, rawKey]);
  return needsBridgeFetch ? (bridged ?? undefined) : raw;
}

/**
 * Resolves all dynamic poses for the currently selected companion character.
 */
export function useResolvedPetPoses(
  character: VectorCompanionId,
  manifest?: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Readonly<Record<string, string>> | undefined {
  const rawChar = manifest?.[character];
  const entries = useMemo(() => (rawChar ? Object.entries(rawChar).sort(([a], [b]) => a.localeCompare(b)) : []), [rawChar]);
  const stamp = entries.map(([k, v]) => `${k}:${v.startsWith('data:') ? v.length : v}`).join('|');
  const inlineData = entries.length > 0 && entries.every(([, v]) => v.startsWith('data:'));
  const directHttp = !inlineData && entries.length > 0 && isDirectSidecarHttp();
  const needsFetch = !inlineData && !directHttp && entries.length > 0;

  const httpUrls = useMemo(() => {
    if (!directHttp) return undefined;
    const out: Record<string, string> = {};
    for (const [pose, tok] of entries) out[pose] = buildHttpPoseUrl(character, pose, tok);
    return out;
  }, [character, directHttp, entries]);

  const [fetched, setFetched] = useState<Readonly<Record<string, string>> | null>(() => {
    const hit = cachedPosesByChar.get(character);
    return hit && hit.stamp === stamp ? hit.poses : null;
  });

  useEffect(() => {
    if (!needsFetch || !stamp) return;
    const hit = cachedPosesByChar.get(character);
    if (hit && hit.stamp === stamp) { setFetched(hit.poses); return; }
    let cancelled = false;
    const req = studioApi.hostManagedStageWrites === true
      ? studioApi.callRpc<{ poses?: Record<string, string> }>('studio.getPetArt', { char: character }).then((r) => (r.ok ? r.data ?? null : null))
      : studioFetch(`/api/pet-art?char=${encodeURIComponent(character)}`).then((r) => (r.ok ? r.json() as Promise<{ poses?: Record<string, string> }> : null));
    void req
      .then((d) => {
        if (cancelled || !d?.poses) return;
        cachedPosesByChar.set(character, { stamp, poses: d.poses });
        setFetched(d.poses);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [character, needsFetch, stamp]);

  if (inlineData) return rawChar;
  if (directHttp) return httpUrls;
  return fetched ?? undefined;
}
