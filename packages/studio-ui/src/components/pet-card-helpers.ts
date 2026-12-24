import { getVectorCompanionChime, type VectorCompanionId } from '@agy-oasis/sensory-engine';
import { useEffect, useState } from 'preact/hooks';
import { studioFetch } from '../api-client.js';

let previewAudioCtx: AudioContext | null = null;
let previewSuspendTimer: ReturnType<typeof setTimeout> | null = null;
let cachedArtKey = '';
let cachedArtUris: Readonly<Record<string, string>> | null = null;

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
        osc.type = id === 'joi' ? 'sine' : 'triangle';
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

/**
 * Resolves lightweight versioned `/pet-art/<id>.png?v=<hash>` URLs from Studio snapshots.
 * Uses HTTP cache directly on `http:`/`https:`, inline `data:` URIs in offline preview/tests,
 * and falls back to a one-time cached `/api/pet-art` fetch on sandboxed `blob:`/`plugin:` frames.
 */
export function useResolvedPetArt(raw?: Readonly<Record<string, string>>): Readonly<Record<string, string>> | undefined {
  const rawKey = raw ? `${raw.pup ?? ''}|${raw.golden ?? ''}|${raw.rocky ?? ''}|${raw.joi ?? ''}` : '';
  const needsBridgeFetch = Boolean(
    raw && Object.values(raw).some((v) => typeof v === 'string' && v.startsWith('/pet-art/'))
    && typeof window !== 'undefined' && !/^https?:$/i.test(window.location.protocol),
  );
  const [bridged, setBridged] = useState<Readonly<Record<string, string>> | null>(() => (rawKey && cachedArtKey === rawKey ? cachedArtUris : null));
  useEffect(() => {
    if (!needsBridgeFetch || !rawKey) return;
    if (cachedArtKey === rawKey && cachedArtUris) { setBridged(cachedArtUris); return; }
    let cancelled = false;
    void studioFetch('/api/pet-art')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { uris?: Record<string, string> } | null) => {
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
