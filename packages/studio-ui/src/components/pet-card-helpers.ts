import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatMarketDeltaPct, formatMarketPrice, marketDisplayLabel, quoteDirection,
  type DesktopPetAnchor, type DesktopPetConfig, type DesktopPetSize, type MarketQuote, type OasisPetManifest,
} from '@agy-oasis/protocol/browser';
import { getVectorCompanionChime, type VectorCompanionId, type VectorCompanionMood } from '@agy-oasis/sensory-engine';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { resolveSidecarUrl, studioFetch } from '../sidecar-url.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioTransport } from '../transport.js';
import type { StudioCustomPetEntry, StudioPetAtlasInfo } from '../types.js';
export { resolveStudioSpriteSheet } from './pet-atlas-preview.js';

export const PET_DEFAULT_CFG: DesktopPetConfig = {
  enabled: false, character: 'pup', style: 'auto', size: 'md', anchor: 'bottomRight',
  x: null, y: null, alwaysOnTop: true, autoHideOnMirror: true,
  showSpeechBubble: true, clickSound: true, showMarketTicker: false, marketPriceOnly: false,
  autonomousRoam: false, smartPresence: false, temperament: 'calm',
};
export const PET_CHAR_KEYS: Readonly<Partial<Record<VectorCompanionId, OasisMessageKey>>> = {
  pup: 'oasis.pet.pup', golden: 'oasis.pet.golden', whale: 'oasis.pet.whale', rocky: 'oasis.pet.rocky', joi: 'oasis.pet.joi', tars: 'oasis.pet.tars',
  claude: 'oasis.pet.claude', gemini: 'oasis.pet.gemini', chatgpt: 'oasis.pet.chatgpt', grok: 'oasis.pet.grok',
};
export const PET_MOODS: readonly VectorCompanionMood[] = ['idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep'];
export const PET_SIZES: ReadonlyArray<{ id: DesktopPetSize; key: OasisMessageKey }> = [
  { id: 'sm', key: 'oasis.pet.sizeSm' }, { id: 'md', key: 'oasis.pet.sizeMd' }, { id: 'lg', key: 'oasis.pet.sizeLg' }, { id: 'xl', key: 'oasis.pet.sizeXl' },
];
export const PET_ANCHORS: ReadonlyArray<{ id: Exclude<DesktopPetAnchor, 'custom'>; key: OasisMessageKey }> = [
  { id: 'bottomRight', key: 'oasis.pet.anchorBR' }, { id: 'bottomLeft', key: 'oasis.pet.anchorBL' }, { id: 'topRight', key: 'oasis.pet.anchorTR' },
];
export const PET_SWITCHES: ReadonlyArray<readonly [
  'alwaysOnTop' | 'showSpeechBubble' | 'clickSound' | 'autonomousRoam' | 'smartPresence' | 'showMarketTicker' | 'marketPriceOnly',
  OasisMessageKey,
]> = [
  ['alwaysOnTop', 'oasis.pet.alwaysOnTop'], ['showSpeechBubble', 'oasis.pet.speechBubble'],
  ['clickSound', 'oasis.pet.clickSound'], ['autonomousRoam', 'oasis.pet.autonomousRoam'],
  ['smartPresence', 'oasis.pet.smartPresence'], ['showMarketTicker', 'oasis.pet.marketTicker'],
  ['marketPriceOnly', 'oasis.pet.marketPriceOnly'],
];
export interface StudioPetMarketPillItem { readonly label: string; readonly price: string; readonly delta: string; readonly dir: 'up' | 'down' | 'flat'; }

export function formatStudioPetMarketPreview(
  items: readonly MarketQuote[] | undefined,
  locale: string,
  priceOnly: boolean,
): StudioPetMarketPillItem[] {
  if (!items || !items.length) return [];
  return items.slice(0, 2).map((q) => ({
    label: priceOnly ? '' : marketDisplayLabel(q, locale),
    price: formatMarketPrice(q.price, priceOnly ? '' : q.currency, true),
    delta: priceOnly ? '' : formatMarketDeltaPct(q.changePct),
    dir: quoteDirection(q.changePct),
  }));
}

export function sendNativePetPlay(
  api: StudioTransport,
  enabled: boolean,
  kind: 'poke' | 'stroll' | 'chase' | 'trick' | 'spin' | 'treat' | 'dance' | 'chat',
  extra?: { quip?: string; durationMs?: number; humorPct?: number },
): void {
  if (!enabled) return;
  const payload = { kind, ...(extra ?? {}) };
  if (typeof api.sendPetEvent === 'function') {
    void api.sendPetEvent(payload).catch(() => {});
  }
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

function playSynthNotes(
  id: VectorCompanionId,
  notes: ReadonlyArray<{ midi: number; delayMs?: number; durationMs?: number; vel?: number }>,
  volume: number,
): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    previewAudioCtx ??= new Ctx();
    const ctx = previewAudioCtx;
    const schedule = () => {
      const t0 = ctx.currentTime + 0.01, vol = Math.max(0.03, Math.min(0.14, volume * 0.16));
      let maxEndMs = 260;
      for (const n of notes) {
        const delayMs = n.delayMs ?? 0, durMs = n.durationMs ?? 240;
        if (delayMs + durMs > maxEndMs) maxEndMs = delayMs + durMs;
        const osc = ctx.createOscillator(), g = ctx.createGain(), start = t0 + delayMs / 1000, dur = durMs / 1000;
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

export function playPreviewChime(id: VectorCompanionId, combo: boolean, volume: number, semitoneShift = 0): void {
  const base = getVectorCompanionChime(id, combo);
  const notes = semitoneShift
    ? base.map((n) => ({ ...n, midi: Math.max(48, Math.min(104, n.midi + semitoneShift)) }))
    : base;
  playSynthNotes(id, notes, volume);
}

export function playSignatureSound(id: VectorCompanionId, variant: 'poke' | 'trick' | 'dance' | 'bump', volume: number): void {
  if (variant === 'poke' || variant === 'trick') { playPreviewChime(id, variant === 'trick', volume); return; }
  const base = getVectorCompanionChime(id, true);
  const notes = variant === 'bump'
    ? (id === 'rocky' ? [64, 71, 76, 83].map((midi, i) => ({ midi, delayMs: i < 3 ? 0 : 36, durationMs: 380, vel: 0.7 })) : base)
    : [...base, ...base.slice(0, 2).map((n) => ({ midi: Math.min(104, n.midi + 7), vel: 0.62 }))].map((n, i) => ({
        midi: n.midi, delayMs: i * 86, durationMs: 260, vel: n.vel ?? 0.55,
      }));
  playSynthNotes(id, notes, volume);
}

function isRpcMode(api: StudioTransport): boolean {
  return api.isRpcTransport === true || api.hostManagedStageWrites === true;
}

export function isDirectSidecarHttp(api: StudioTransport): boolean {
  if (isRpcMode(api)) return false;
  if (typeof window === 'undefined' || typeof window.location?.protocol !== 'string') return true;
  return /^https?:$/i.test(window.location.protocol);
}

function buildHttpPoseUrl(char: VectorCompanionId, pose: string, token: string): string {
  if (token.startsWith('data:')) return token;
  if (token.startsWith('/pet-art/')) return resolveSidecarUrl(token);
  const dot = token.lastIndexOf('.');
  const hash = dot > 0 ? token.slice(0, dot) : token;
  const ext = dot > 0 && token.slice(dot + 1) === 'p' ? 'png' : 'webp';
  return resolveSidecarUrl(`/pet-art/${char}/${pose}.${ext}?v=${hash}`);
}

/**
 * Resolves lightweight versioned `/pet-art/<id>/<pose>.<ext>?v=<hash>` URLs from Studio snapshots.
 * Uses HTTP cache directly on Sidecar `http:`/`https:`, inline `data:` URIs in offline preview/tests,
 * and falls back to a one-time cached RPC (`studio.getPetArt`) or `/api/pet-art` bridge fetch on Hub/blob frames.
 */
export function useResolvedPetArt(raw?: Readonly<Record<string, string>>): Readonly<Record<string, string>> | undefined {
  const api = useStudioApi();
  const rpcMode = isRpcMode(api);
  const rawKey = raw ? Object.entries(raw).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('|') : '';
  const needsBridgeFetch = Boolean(
    raw && Object.values(raw).some((v) => typeof v === 'string' && v.startsWith('/pet-art/')) && !isDirectSidecarHttp(api),
  );
  const [bridged, setBridged] = useState<Readonly<Record<string, string>> | null>(() => (rawKey && cachedArtKey === rawKey ? cachedArtUris : null));
  const [retryTick, setRetryTick] = useState(0);
  useEffect(() => { setRetryTick(0); }, [rawKey]);
  useEffect(() => {
    if (!needsBridgeFetch || !rawKey) return;
    if (cachedArtKey === rawKey && cachedArtUris) { setBridged(cachedArtUris); return; }
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRetry = () => { if (!cancelled && retryTick < 3) timer = setTimeout(() => setRetryTick((n) => n + 1), 1500 * (1 << retryTick)); };
    const req = rpcMode
      ? api.callRpc<{ uris?: Record<string, string> }>('studio.getPetArt', {}).then((r) => (r.ok ? r.data ?? null : null))
      : studioFetch('/api/pet-art').then((r) => (r.ok ? r.json() as Promise<{ uris?: Record<string, string> }> : null));
    void req.then((d) => {
      if (cancelled) return;
      if (d?.uris && Object.keys(d.uris).length) { cachedArtKey = rawKey; cachedArtUris = d.uris; setBridged(d.uris); }
      else scheduleRetry();
    }).catch(scheduleRetry);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [api, needsBridgeFetch, rawKey, rpcMode, retryTick]);
  const directArt = useMemo(() => {
    if (!raw || needsBridgeFetch) return undefined;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = typeof v === 'string' && v.startsWith('/pet-art/') ? resolveSidecarUrl(v) : v;
    return out;
  }, [raw, needsBridgeFetch]);
  return needsBridgeFetch ? (bridged ?? undefined) : directArt;
}

/**
 * Resolves all dynamic poses for the currently selected companion character.
 */
export function useResolvedPetPoses(
  character: VectorCompanionId,
  manifest?: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Readonly<Record<string, string>> | undefined {
  const api = useStudioApi();
  const rpcMode = isRpcMode(api);
  const rawChar = manifest?.[character];
  const entries = useMemo(() => (rawChar ? Object.entries(rawChar).sort(([a], [b]) => a.localeCompare(b)) : []), [rawChar]);
  const stamp = entries.map(([k, v]) => `${k}:${v.startsWith('data:') ? v.length : v}`).join('|');
  const inlineData = entries.length > 0 && entries.every(([, v]) => v.startsWith('data:'));
  const directHttp = !inlineData && entries.length > 0 && isDirectSidecarHttp(api);
  const needsFetch = !inlineData && !directHttp && entries.length > 0;

  const httpUrls = useMemo(() => {
    if (!directHttp) return undefined;
    const out: Record<string, string> = {};
    for (const [pose, tok] of entries) out[pose] = buildHttpPoseUrl(character, pose, tok);
    return out;
  }, [character, directHttp, entries]);

  const [fetched, setFetched] = useState<{ char: VectorCompanionId; stamp: string; poses: Readonly<Record<string, string>> } | null>(() => {
    const hit = cachedPosesByChar.get(character);
    return hit && hit.stamp === stamp ? { char: character, stamp, poses: hit.poses } : null;
  });
  const [poseRetry, setPoseRetry] = useState(0);
  useEffect(() => { setPoseRetry(0); }, [character, stamp]);

  useEffect(() => {
    if (!needsFetch || !stamp) return;
    const hit = cachedPosesByChar.get(character);
    if (hit && hit.stamp === stamp) { setFetched({ char: character, stamp, poses: hit.poses }); return; }
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const retry = () => { if (!cancelled && poseRetry < 3) timer = setTimeout(() => setPoseRetry((n) => n + 1), 1500 * (1 << poseRetry)); };
    const req = rpcMode
      ? api.callRpc<{ poses?: Record<string, string> }>('studio.getPetArt', { char: character }).then((r) => (r.ok ? r.data ?? null : null))
      : studioFetch(`/api/pet-art?char=${encodeURIComponent(character)}`).then((r) => (r.ok ? r.json() as Promise<{ poses?: Record<string, string> }> : null));
    void req.then((d) => {
      if (cancelled) return;
      if (d?.poses && Object.keys(d.poses).length) { cachedPosesByChar.set(character, { stamp, poses: d.poses }); setFetched({ char: character, stamp, poses: d.poses }); }
      else retry();
    }).catch(retry);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [api, character, needsFetch, rpcMode, stamp, poseRetry]);

  if (inlineData) return rawChar;
  if (directHttp) return httpUrls;
  return fetched && fetched.char === character && fetched.stamp === stamp ? fetched.poses : undefined;
}

const cachedAtlasByChar = new Map<string, { urlKey: string; uri: string; preview?: string }>();
const MAX_ATLAS_CACHE = 16;

function setBoundedAtlasCache(key: string, val: { urlKey: string; uri: string; preview?: string }): void {
  cachedAtlasByChar.delete(key);
  cachedAtlasByChar.set(key, val);
  if (cachedAtlasByChar.size > MAX_ATLAS_CACHE) {
    const oldest = cachedAtlasByChar.keys().next().value;
    if (oldest !== undefined) cachedAtlasByChar.delete(oldest);
  }
}

export interface ResolvedPetAtlas {
  readonly url: string; readonly previewUri?: string; readonly cols: number; readonly rows: number;
  readonly frameWidth?: number; readonly frameHeight?: number; readonly facing?: 'left' | 'right';
  readonly blendMode: OasisPetManifest['blendMode']; readonly states: OasisPetManifest['states'];
}

export function useResolvedPetAtlas(
  character: string,
  builtinAtlases?: Readonly<Record<string, StudioPetAtlasInfo>>,
  customPets?: readonly StudioCustomPetEntry[],
): ResolvedPetAtlas | null {
  const api = useStudioApi();
  const rpcMode = isRpcMode(api);
  const meta = useMemo(() => {
    if (character.startsWith('custom:')) {
      const c = customPets?.find((e) => e.characterId === character);
      return c ? { rawUrl: c.atlasUrl, facing: c.facing, cols: c.cols, rows: c.rows, frameWidth: c.frameWidth, frameHeight: c.frameHeight, blendMode: c.blendMode, states: c.states } : null;
    }
    const b = builtinAtlases?.[character];
    return b ? { rawUrl: b.atlasUrl, facing: b.manifest.facing, cols: b.manifest.cols, rows: b.manifest.rows, frameWidth: b.manifest.frameWidth, frameHeight: b.manifest.frameHeight, blendMode: b.manifest.blendMode, states: b.manifest.states } : null;
  }, [character, builtinAtlases, customPets]);
  const direct = Boolean(meta && (meta.rawUrl.startsWith('data:') || isDirectSidecarHttp(api)));
  const needsFetch = Boolean(meta && !direct);
  const [bridged, setBridged] = useState<{ key: string; uri: string; preview?: string } | null>(() => {
    if (!meta) return null;
    const hit = cachedAtlasByChar.get(character);
    return hit && hit.urlKey === meta.rawUrl ? { key: meta.rawUrl, uri: hit.uri, preview: hit.preview } : null;
  });
  useEffect(() => {
    if (!needsFetch || !meta) return;
    const hit = cachedAtlasByChar.get(character);
    if (hit && hit.urlKey === meta.rawUrl) { setBridged({ key: meta.rawUrl, uri: hit.uri, preview: hit.preview }); return; }
    let cancelled = false;
    const req = rpcMode
      ? api.callRpc<{ atlas?: string; preview?: string }>('studio.getPetArt', { char: character, includeAtlas: true }).then((r) => (r.ok ? r.data ?? null : null))
      : studioFetch(`/api/pet-art?char=${encodeURIComponent(character)}&includeAtlas=1`).then((r) => (r.ok ? r.json() as Promise<{ atlas?: string; preview?: string }> : null));
    void req.then((d) => {
      if (cancelled || !d?.atlas) return;
      setBoundedAtlasCache(character, { urlKey: meta.rawUrl, uri: d.atlas, preview: d.preview });
      setBridged({ key: meta.rawUrl, uri: d.atlas, preview: d.preview });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [api, character, meta, needsFetch, rpcMode]);

  if (!meta) return null;
  const url = direct ? (meta.rawUrl.startsWith('/pet-art/') ? resolveSidecarUrl(meta.rawUrl) : meta.rawUrl) : (bridged && bridged.key === meta.rawUrl ? bridged.uri : '');
  if (!url) return null;
  return { url, facing: meta.facing, previewUri: direct ? undefined : bridged?.preview, cols: meta.cols, rows: meta.rows, frameWidth: meta.frameWidth, frameHeight: meta.frameHeight, blendMode: meta.blendMode, states: meta.states };
}

export function useResolvedCustomRosterArt(
  customPets?: readonly StudioCustomPetEntry[],
): Readonly<Record<string, { atlas?: string; preview?: string }>> {
  const api = useStudioApi();
  const rpcMode = isRpcMode(api);
  const direct = isDirectSidecarHttp(api);
  const sig = useMemo(() => (customPets ?? []).map((c) => `${c.characterId}:${c.atlasUrl}`).join('|'), [customPets]);
  const [resolved, setResolved] = useState<Record<string, { atlas?: string; preview?: string }>>({});
  useEffect(() => {
    if (direct || !customPets?.length) return;
    let cancelled = false;
    for (const c of customPets) {
      if (c.atlasUrl.startsWith('data:')) continue;
      const hit = cachedAtlasByChar.get(c.characterId);
      if (hit && hit.urlKey === c.atlasUrl) {
        setResolved((p) => (p[c.characterId]?.atlas === hit.uri ? p : { ...p, [c.characterId]: { atlas: hit.uri, preview: hit.preview } }));
        continue;
      }
      const req = rpcMode
        ? api.callRpc<{ atlas?: string; preview?: string }>('studio.getPetArt', { char: c.characterId, includeAtlas: true }).then((r) => (r.ok ? r.data ?? null : null))
        : studioFetch(`/api/pet-art?char=${encodeURIComponent(c.characterId)}&includeAtlas=1`).then((r) => (r.ok ? r.json() as Promise<{ atlas?: string; preview?: string }> : null));
      void req.then((d) => {
        if (cancelled || !d?.atlas) return;
        setBoundedAtlasCache(c.characterId, { urlKey: c.atlasUrl, uri: d.atlas, preview: d.preview });
        setResolved((p) => ({ ...p, [c.characterId]: { atlas: d.atlas, preview: d.preview } }));
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [api, direct, rpcMode, sig]);
  return resolved;
}
