import { render } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatDurationMinutes } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget } from '../studio-context.js';
import { LakeArt, type LandscapeTone } from './FocusLandscape.js';
import { Horizon, IconChevronRight, IconDownload } from './Icons.js';
import { downloadBlob } from './usage-data.js';

const papers = {
  dawn: { paper: '#e3f2eb', ink: '#163f40', accent: '#167563' },
  dusk: { paper: '#ffe9d4', ink: '#4e2c43', accent: '#a24542' },
  night: { paper: '#102836', ink: '#effbf5', accent: '#8ee2c1' },
};
const tones: LandscapeTone[] = ['dawn', 'dusk', 'night'];
interface CardDetails {
  date: string;
  focusMinutes: number;
  turns: number;
  t: TranslatorFn;
}
type CardProps = CardDetails & { tone: LandscapeTone };

function valid(details: CardDetails) {
  const { date, turns, focusMinutes } = details;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date) return false;
  return Number.isSafeInteger(turns) && turns >= 0 && Number.isFinite(focusMinutes) && focusMinutes >= 0;
}

export function PostcardArt({ date, turns, focusMinutes, t, tone }: CardProps) {
  const id = useId();
  const { ink, paper, accent } = papers[tone];
  const duration = formatDurationMinutes(focusMinutes, {
    d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
  });
  const size = Math.min(57, 235 / Array.from(duration).reduce((n, c) => n + (/[^\x00-\xff]/.test(c) ? 1 : .6), 0));
  const caption = t('oasis.postcard.focus');
  const unit = t('oasis.postcard.turns');
  return (
    <svg viewBox="0 0 600 315" width="1600" height="840" role="img"
      aria-label={date + ' · ' + caption + ' ' + duration + ' · ' + unit + ' ' + turns}>
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stop-color={paper} />
          <stop offset=".25" stop-color={paper} stop-opacity=".98" />
          <stop offset=".43" stop-color={paper} stop-opacity=".82" />
          <stop offset=".69" stop-color={paper} stop-opacity="0" />
        </linearGradient>
      </defs>
      <g transform="translate(-126 0) scale(1.407)">
        <LakeArt stage={Math.min(5, 1 + Math.floor(focusMinutes / 30))} tone={tone} adaptiveColors={false} />
      </g>
      <path d="M0 0H600V315H0Z" fill={`url(#${id})`} />
      <g font-family='-apple-system, "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Helvetica Neue", Arial, sans-serif' fill={ink}>
        <g transform="translate(35 33)"><Horizon color={accent} /></g>
        <text x="68" y="52" font-size="21" font-weight="600" letter-spacing="-.7">Oasis</text>
        <text x="34" y="117" font-size="16" fill={accent} font-weight="500">{caption}</text>
        <text x="31" y="176" font-size={size} font-weight="600" letter-spacing="-1.8">{duration}</text>
        <text x="34" y="211" font-size="18" font-weight="600">{turns}
          <tspan dx="8" font-size="15" font-weight="400">{unit}</tspan>
        </text>
        <path d="M35 245h162" stroke={ink} stroke-opacity=".19" />
        <text x="34" y="277" font-size="15" font-weight="500" letter-spacing="1.5">{date.replaceAll('-', '  /  ')}</text>
      </g>
    </svg>
  );
}

// Only render explicitly approved aggregate fields, never clone a Studio page or serialize the snapshot.
export async function postcardPng(props: CardProps): Promise<Blob> {
  if (!valid(props)) throw new Error('Invalid focus day');
  const root = document.createElement('div');
  let source: string;
  try {
    render(<PostcardArt {...props} />, root);
    source = new XMLSerializer().serializeToString(root.firstElementChild!);
  } finally {
    render(null, root);
  }
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 840;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png',
  ));
}

export function FocusPostcard({ date, turns, focusMinutes, t }: CardDetails) {
  const [open, setOpen] = useState(false);
  const [tone, setTone] = useState<LandscapeTone>('dusk');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const groupId = useId();
  const props = { date, turns, focusMinutes, tone, t };
  const pending = useRef<symbol | null>(null);
  const available = valid(props);
  useLayoutEffect(() => {
    setBusy(false);
    setFailed(false);
    return () => { pending.current = null; };
  }, [date, tone, open, available]);
  useSearchTarget('oasis.postcard.open', () => {
    if (!available) return;
    setOpen(true);
    trigger.current?.focus?.({ preventScroll: true });
    trigger.current?.scrollIntoView?.({ block: 'center' });
  });
  if (!available) return null;
  const save = async () => {
    if (pending.current) return;
    const task = pending.current = Symbol();
    setBusy(true);
    setFailed(false);
    try {
      const png = await postcardPng(props);
      if (pending.current === task && trigger.current?.isConnected) downloadBlob(png, 'oasis-' + date + '.png');
    } catch {
      if (pending.current === task) setFailed(true);
    } finally {
      if (pending.current === task) { pending.current = null; setBusy(false); }
    }
  };
  return (
    <div class="oasis-postcard" onKeyDown={(e) => {
      if (open && e.key === 'Escape' && !e.isComposing) {
        e.stopPropagation(); e.preventDefault(); setOpen(false); trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" class="oasis-btn ghost sm" aria-expanded={open}
        aria-controls={open ? groupId : undefined} onClick={() => setOpen(!open)}>
        <svg width="17" height="15" viewBox="0 0 20 16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="18" height="14" rx="2.5" />
          <path d="m2 12 5-5 4 4 3-2 4 4" /><circle cx="13" cy="5" r="1" />
        </svg>
        {t('oasis.postcard.open')} <span aria-hidden="true" class="oasis-chevron" data-open={String(open)}><IconChevronRight size={13} /></span>
      </button>
      {open && <div id={groupId} class="oasis-print">
        <div class="oasis-print-art"><PostcardArt {...props} /></div>
        <div class="oasis-between">
          <div class="oasis-seg" role="group" aria-label={t('oasis.theme')}>
            {tones.map((key) => <button type="button" key={key} onClick={() => setTone(key)} disabled={busy}
              data-tone={key} aria-pressed={tone === key} data-active={String(tone === key)}>
              <i style={{ background: papers[key].accent }} />{t(`oasis.postcard.${key}`)}
            </button>)}
          </div>
          <button class="oasis-btn primary sm" type="button" disabled={busy} onClick={save}>
            <IconDownload size={14} />{t('oasis.postcard.save')}
          </button>
        </div>
        <span class="oasis-muted">{t('oasis.postcard.hint')}</span>
        {failed && <span class="oasis-error" role="alert">{t('oasis.atelier.exportFailed')}</span>}
      </div>}
    </div>
  );
}
