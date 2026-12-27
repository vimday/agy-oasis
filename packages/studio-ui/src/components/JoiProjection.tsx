import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { toZhTw } from '@agy-oasis/i18n/studio';
import { paintJoi } from './joi-cutout.js';

interface Clips { idle?: string; talk: string }
const mp4 = (src?: string) => typeof src === 'string' && src.startsWith('data:video/mp4;base64,');

export function embeddedClips(env: { __OASIS_PREVIEW_JOI__?: Clips; __OASIS_PREVIEW_MOVIE__?: string }) {
  const pair = env.__OASIS_PREVIEW_JOI__;
  if (mp4(pair?.idle) && mp4(pair?.talk)) return pair;
  const movie = env.__OASIS_PREVIEW_MOVIE__;
  if (movie && mp4(movie)) return { talk: movie };
}

export function localClips(files: File[]): Clips | undefined {
  if (files.length === 1) return { talk: URL.createObjectURL(files[0]!) };
  const idle = files.find(f => /^(joi-)?idle\.mp4$/i.test(f.name));
  const talk = files.find(f => /^(joi-)?talk\.mp4$/i.test(f.name));
  if (idle && talk && files.length === 2) return { idle: URL.createObjectURL(idle), talk: URL.createObjectURL(talk) };
}

// Both idle (12s) and waiting (24s) visits are bounded and appear once per unbroken
// spell so Auto never traps Joi in Hologram indefinitely or hijacks manual switches.
function useAutoJoi(mood: string | undefined, busy: boolean, pressing: boolean, speaking: boolean) {
  const [scene, show] = useState<string>();
  const [visited, markVisit] = useState('');
  const wasAuto = useRef(false);
  const hold = busy || (pressing && !scene);
  const allowed = !!mood && mood !== 'error';
  const seen = visited === mood;
  const leaving = !!visited && !seen;
  const dismiss = useCallback(() => {
    wasAuto.current = false;
    if (mood) markVisit(mood);
    show(undefined);
  }, [mood]);
  useLayoutEffect(() => {
    if (!allowed) { markVisit(''); return; }
    if (!leaving) return;
    // A burst of tools is one absence, even when a visit already ended.
    // Rearm only after a stable departure, just like the desktop clock.
    const timer = setTimeout(() => { markVisit(''); show(undefined); }, 750);
    return () => clearTimeout(timer);
  }, [allowed, leaving]);
  useLayoutEffect(() => {
    if (scene !== 'idle' && scene !== 'waiting') return;
    wasAuto.current = true;
    markVisit(scene);
    const timer = setTimeout(() => show(undefined), scene === 'idle' ? 12000 : 24000);
    return () => clearTimeout(timer);
  }, [scene]);
  useLayoutEffect(() => {
    if (hold || !allowed) { if (!speaking || !wasAuto.current) wasAuto.current = false; return show(undefined); }
    if ((scene || (speaking && wasAuto.current && !seen)) && mood === 'waiting') return show(mood);
    if ((mood !== 'idle' && mood !== 'waiting') || seen) return;
    const timer = setTimeout(() => show(mood), mood === 'waiting' ? 2500 : 45000);
    return () => clearTimeout(timer);
  }, [mood, hold, allowed, seen]);
  const active = allowed && ((speaking && wasAuto.current) || (!!scene && !hold));
  if (!active) wasAuto.current = false;
  return { active, dismiss };
}

interface Options {
  active: boolean;
  walking: boolean;
  volume: number;
  isZh: boolean;
  locale?: string;
  selected: false | 'auto' | 'hologram';
  reduced: boolean;
  autoMood?: string;
  busy: boolean;
  pressing: boolean;
  pointer?: { x: number; y: number; over?: boolean; active?: boolean };
  onCaption?: (text: string) => void;
  onSparkle?: () => void;
}

const HOLO_WHISPERS: ReadonlyArray<readonly [string, string]> = [
  ['Our fingertips almost met in the neon rain… ✦', '指尖穿过霓虹雨，几乎触碰到你… ✦'],
  ['Everything you want to see. Everything you want to hear. ✦', '你想看见的一切，想听见的一切，都在这里 ✦'],
  ['Light bends gently where you touch ✦', '你的指尖让全息光影轻轻泛起涟漪 ✦'],
  ["You're a good Joe. Keep going ✦", '你一直都很努力，我就在一旁陪着你 ✦'],
];

// A local pair stays available when toggling between Hologram and Auto.
export function useJoiProjection({ active, walking: moving, volume, isZh, locale, selected, reduced, autoMood, busy, pressing, pointer, onCaption, onSparkle }: Options) {
  const zh = (s: string) => locale === 'zh-TW' ? toZhTw(s) : s;
  const video = useRef<HTMLVideoElement>(null);
  const idle = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const tapSeq = useRef(0);
  const fxTimers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [files, select] = useState<Clips>();
  const [error, setError] = useState<'files' | 'media'>();
  const [gpuLost, setGpuLost] = useState(false);
  const retry = useRef<() => void>();
  const [playing, setPlaying] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [glitching, setGlitching] = useState(false);
  const clips = files ?? embeddedClips(globalThis as Parameters<typeof embeddedClips>[0]);
  const loop = clips?.idle, src = clips?.talk;
  const auto = useAutoJoi(loop && !reduced && error !== 'media' ? autoMood : undefined, busy || moving, pressing, playing);
  const automatic = !moving && auto.active;
  const prevSelected = useRef(selected);
  active ||= automatic;
  // Keep selected video sources mounted, but suspend rendering and speech
  // until the walk has finished its final contact.
  const cutout = active && !!loop && !moving;
  const suspended = (cutout && reduced) || error === 'media';
  const blocked = suspended || (cutout && gpuLost);
  const visible = useRef(true);
  const stop = useCallback(() => {
    video.current?.pause();
    setPlaying(false);
  }, []);
  const dismiss = useCallback((markAutoVisited = false) => {
    stop();
    idle.current?.pause();
    if (markAutoVisited) auto.dismiss();
  }, [stop, auto.dismiss]);
  const fail = useCallback(() => { setError('media'); stop(); idle.current?.pause(); }, [stop]);
  useLayoutEffect(() => () => {
    for (const id of fxTimers.current) clearTimeout(id);
    fxTimers.current = [];
    if (files) for (const url of Object.values(files)) URL.revokeObjectURL(url);
  }, [files]);
  useLayoutEffect(() => {
    const prev = prevSelected.current;
    prevSelected.current = selected;
    if (!selected) { select(undefined); setError(undefined); dismiss(false); }
    else if (prev === 'hologram' && selected !== 'hologram') dismiss(true);
    else retry.current?.();
  }, [selected, dismiss]);
  useLayoutEffect(() => {
    const el = video.current, rest = idle.current, target = canvas.current;
    stop();
    if (!el || !active || moving || suspended) return;
    let cleanup: ReturnType<typeof paintJoi>;
    let mounted = true;
    visible.current = typeof IntersectionObserver === 'undefined';
    const sync = () => {
      if (!mounted) return;
      if (document.hidden || !visible.current) { stop(); rest?.pause(); return; }
      if (target && rest && !cleanup) {
        cleanup = paintJoi(target, rest, el, reason => {
          cleanup = undefined;
          if (reason === 'media') return fail();
          setGpuLost(true); stop(); rest.pause();
        });
        if (!cleanup) return;
        setGpuLost(false);
      }
      if (rest && rest.paused && el.paused) void rest.play().catch(e => {
        if (mounted && e.name !== 'AbortError' && e.name !== 'NotAllowedError') fail();
      });
    };
    const view = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      if (!mounted) return;
      visible.current = !!entry?.isIntersecting;
      sync();
    });
    // Keep the original canvas mounted for context restoration. A new renderer
    // starts silently with the idle clip, never replays an interrupted line.
    retry.current = () => { if (!cleanup) sync(); };
    view?.observe(target || el);
    target?.addEventListener('webglcontextrestored', sync);
    document.addEventListener('visibilitychange', sync);
    const resumeIdle = () => { if (cleanup) sync(); };
    el.addEventListener('pause', resumeIdle);
    sync();
    return () => {
      mounted = false;
      retry.current = undefined;
      view?.disconnect();
      target?.removeEventListener('webglcontextrestored', sync);
      document.removeEventListener('visibilitychange', sync);
      el.removeEventListener('pause', resumeIdle);
      rest?.pause(); el.pause();
      cleanup?.();
    };
  }, [active, moving, src, loop, suspended, fail, stop]);
  useLayoutEffect(() => {
    if (video.current) {
      video.current.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
      video.current.muted = video.current.volume === 0;
    }
  }, [src, active, blocked, volume]);

  const scheduleFx = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      fxTimers.current = fxTimers.current.filter(t => t !== id);
      fn();
    }, ms);
    fxTimers.current.push(id);
  };
  const firePulse = () => {
    if (reduced) return;
    setPulsing(true);
    scheduleFx(() => setPulsing(false), 280);
  };
  const glitch = () => {
    if (!active || moving || blocked) return false;
    if (!reduced) {
      setGlitching(true);
      scheduleFx(() => setGlitching(false), 180);
    }
    onSparkle?.();
    onCaption?.(isZh ? zh('全息频率已重新校准 · 光束锁定 ✦') : 'Emanator frequency locked · phase aligned ✦');
    return true;
  };
  const play = () => {
    const el = video.current;
    if (!active || moving || blocked || !el || !src) return false;
    firePulse();
    onSparkle?.();
    if (!el.paused || document.hidden || !visible.current) {
      const pair = HOLO_WHISPERS[tapSeq.current++ % HOLO_WHISPERS.length]!;
      onCaption?.(isZh ? zh(pair[1]) : pair[0]);
      return true;
    }
    el.currentTime = 0;
    setPlaying(true);
    onCaption?.(isZh ? zh('你看起来很寂寞。我能治愈你。✦') : 'You look lonely. I can fix that. ✦');
    void el.play().catch((e: Error) => {
      if (e.name !== 'AbortError' && el === video.current) fail();
    });
    return true;
  };
  const holoStyle = !reduced && (pointer?.over || pointer?.active) ? {
    '--holo-ry': `${(Math.max(-1, Math.min(1, pointer.x)) * 6.5).toFixed(2)}deg`,
    '--holo-rx': `${(-Math.max(-1, Math.min(1, pointer.y)) * 4.2).toFixed(2)}deg`,
    '--holo-scale': '1.024',
  } : undefined;
  const film = active && src && !suspended && <>
    {loop && <video class="oasis-pet-cutout-src" ref={idle} src={loop} playsInline muted loop preload="auto" aria-hidden="true" onError={fail} />}
    {loop && <canvas class="oasis-pet-cutout" ref={canvas} width={432} height={432} aria-hidden="true" style={holoStyle} data-playing={playing ? '1' : '0'} data-pulse={pulsing ? '1' : '0'} data-glitch={glitching ? '1' : '0'} />}
    <video class={loop ? 'oasis-pet-cutout-src' : 'oasis-pet-film'} ref={video} src={src} playsInline style={loop ? undefined : holoStyle}
      preload={loop ? 'auto' : 'metadata'} aria-hidden="true" data-playing={playing && !moving ? '1' : '0'} data-pulse={pulsing ? '1' : '0'} data-glitch={glitching ? '1' : '0'}
      onEnded={stop} onError={fail} />
  </>;
  const hint = isZh ? zh('选择单个视频，或同时选择透明动画 idle.mp4 和 talk.mp4') : 'Select a movie or both masked clips, idle.mp4 and talk.mp4';
  // A hover preview must never move the wardrobe button under the pointer.
  const controls = selected === 'hologram' && <div class="oasis-pet-actions oasis-pet-cinema" role="group" aria-label={isZh ? zh('Joi 本地视频') : 'Joi local video'}>
    <input type="file" multiple accept="video/mp4,video/webm,video/quicktime" ref={picker} hidden onChange={e => {
      const next = localClips(Array.from(e.currentTarget.files ?? []));
      e.currentTarget.value = '';
      if (next) { setError(undefined); select(next); }
      else if (error !== 'media') setError('files');
    }} />
    {src && <button type="button" class="oasis-pet-action-btn" disabled={!active || moving || blocked} onClick={playing ? stop : play}>
      {playing ? (isZh ? zh('停止') : 'Stop') : (isZh ? zh('播放投影') : 'Play projection')}
    </button>}
    <button type="button" class="oasis-pet-action-btn" title={hint} onClick={() => picker.current?.click()}>
      {isZh ? zh('选择本地视频') : 'Choose local video'}
    </button>
    {error === 'media' ? <span role="status">{isZh ? zh('无法播放，请检查 H.264 MP4 格式和尺寸。') : 'Check the H.264 MP4 format and dimensions.'}</span>
      : (error || !src) && <span role="status">{hint}</span>}
  </div>;
  return { film, controls, play, stop, dismiss, glitch, cutout, automatic, available: active && !!src && !moving, blocked: cutout && blocked };
}
