import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import { formatResetCountdown } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { QuotaBucketItem, QuotaSnapshot, StudioSnapshot } from '../types.js';
import { DualQuotaRing, quotaToneColor } from './DualQuotaRing.js';
import { IconSync } from './Icons.js';
import { formatBurnEtaMinutes, getV24Copy } from './v24-labels.js';

interface QuotaCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (message: string) => void;
  isDark: boolean;
  accentRgb: readonly [number, number, number];
  t: TranslatorFn;
}

function valid(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0 && value <= 1;
}

// A half-tenth such as 50.05% should round the same way as Intl.NumberFormat.
function tenths(value: number) {
  return Math.round((value + Number.EPSILON) * 1000);
}

function resetMs(bucket?: QuotaBucketItem) {
  return Date.parse(bucket?.resetTime ?? '');
}

export function quotaView(quota: QuotaSnapshot, now: number) {
  const primary = (window: '5h' | '7d', value: number | null) => {
    const matches = quota.buckets.filter((b) =>
      (b.window === window || (window === '7d' && b.window === 'weekly')) && b.remainingFraction === value);
    // Match the official parser before expiring a bucket. Another plan with the same
    // percentage must never silently replace an expired primary window.
    const bucket = matches.findLast((b) => /gemini/i.test(b.group ?? '')) ?? matches[0];
    const reset = resetMs(bucket);
    return { bucket, reset, value: valid(value) && !(reset <= now) ? value : null };
  };
  const five = primary('5h', quota.fiveHourRemaining);
  const week = primary('7d', quota.sevenDayRemaining);
  const extra = quota.buckets.filter((b) =>
    b !== five.bucket && b !== week.bucket && valid(b.remainingFraction) && !(resetMs(b) <= now));
  // Both fractions are measured at fetchedAt. Comparing a cached balance with
  // a freshly extrapolated target would manufacture headroom as time passes.
  const expected = quota.sevenDayPaceExpected;
  const pace = week.value !== null && week.reset > now && valid(expected)
    ? { expected, points: (tenths(week.value) - tenths(expected)) / 10 }
    : null;
  return { five, week, pace, extra };
}

function useQuotaTime(quota: QuotaSnapshot) {
  const [, redraw] = useState(0);
  const now = Date.now();
  const next = Math.min(...quota.buckets.map(resetMs).filter((ms) => ms > now));
  useEffect(() => {
    if (!Number.isFinite(next) || typeof document === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const time = Date.now();
      if (time < next) {
        timer = setTimeout(() => { redraw(Date.now()); schedule(); }, Math.min(30_000, next - time));
      }
    };
    const onVis = () => {
      if (document.hidden) clearTimeout(timer);
      else { redraw(Date.now()); schedule(); }
    };
    schedule();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [next]);
  return now;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    Boolean(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)')?.matches),
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const sync = () => setReduced(Boolean(query.matches));
    sync();
    query.addEventListener?.('change', sync);
    return () => query.removeEventListener?.('change', sync);
  }, []);
  return reduced;
}

export function QuotaCard({ snapshot, onLocalPatch, onStatus, isDark, accentRgb, t }: QuotaCardProps) {
  const api = useStudioApi();
  const { quota } = snapshot;
  const now = useQuotaTime(quota);
  const reducedMotion = useReducedMotion();
  const { five, week, pace, extra } = quotaView(quota, now);
  const [busy, setBusy] = useState(false);
  const pending = useRef<symbol | null>(null);
  const latest = useRef(quota);
  useLayoutEffect(() => { latest.current = quota; }, [quota]);
  useLayoutEffect(() => {
    setBusy(false);
    return () => { pending.current = null; };
  }, [api, quota.accountLabel]);

  const refresh = async () => {
    if (pending.current) return;
    const task = pending.current = Symbol();
    setBusy(true);
    try {
      const result = await api.refreshQuota();
      if (pending.current !== task) return;
      if (!result.ok) throw new Error(t('oasis.studio.unavailable'));
      const fresh = await api.getSnapshot();
      if (pending.current !== task || fresh.telemetryEnabled === false) return;
      if (!fresh.quota.updatedAt) onStatus(t('oasis.studio.quotaEmpty'));
      else if (fresh.quota.updatedAt >= latest.current.updatedAt) onLocalPatch({ quota: fresh.quota });
    } catch (err) {
      if (pending.current === task) onStatus(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    } finally {
      if (pending.current === task) {
        pending.current = null;
        setBusy(false);
      }
    }
  };

  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const v24 = getV24Copy(snapshot.language, snapshot.hostAppearance?.lang);
  const isZhTw = locale === 'zh-TW';
  const formats = useMemo(() => ({
    short: new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
    full: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'long' }),
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }),
  }), [locale]);
  const pct = (value: number | null) => value === null ? '—' : formats.percent.format(value);
  const resetLabel = (bucket?: QuotaBucketItem) => {
    const ms = resetMs(bucket);
    if (!bucket || !Number.isFinite(ms) || ms <= now) return null;
    const remaining = formatResetCountdown(bucket.resetTime, now, {
      d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
    });
    const description = t('oasis.quota.resetAt', undefined, { time: formats.full.format(ms) }) + ' · ' +
      t('oasis.popover.resetsIn', undefined, { time: remaining ?? '' });
    return <time dateTime={new Date(ms).toISOString()} title={description} aria-label={description}>
      {t('oasis.quota.resetAt', undefined, { time: formats.short.format(ms) })}
    </time>;
  };
  const burnMeta = (burn?: { burnPctPerHour?: number | null; etaMinutes?: number | null; willLastUntilReset?: boolean | null } | null) => {
    if (!burn || typeof burn.burnPctPerHour !== 'number' || !Number.isFinite(burn.burnPctPerHour) || burn.burnPctPerHour <= 0) return null;
    const warn = burn.willLastUntilReset === false;
    const etaText = formatBurnEtaMinutes(burn.etaMinutes, v24.isZh, isZhTw);
    const tail = warn
      ? (etaText ? v24.burnEta(etaText) : (v24.isZh ? (isZhTw ? '消耗過快，可能提前耗盡' : '消耗过快，可能提前耗尽') : 'May deplete before reset'))
      : v24.burnLasts;
    return (
      <div class="oasis-burn-eta oasis-mono" data-warn={String(warn)}>
        <span>-{burn.burnPctPerHour.toFixed(1)}%/h</span>
        <span aria-hidden="true">·</span>
        <span>{tail}</span>
      </div>
    );
  };
  const rows = [
    { ...five, burn: quota.fiveHourBurn ?? five.bucket, label: t('oasis.telemetry.quota5h'), color: 'var(--oasis-accent)' },
    { ...week, burn: quota.sevenDayBurn ?? week.bucket, label: t('oasis.telemetry.quota7d'), color: 'var(--oasis-week)' },
  ];
  const updated = quota.updatedAt > 0 && Number.isFinite(new Date(quota.updatedAt).getTime())
    ? t('oasis.popover.updatedAgo', undefined, { age: formats.full.format(quota.updatedAt) }) : '';
  return (
    <section class="oasis-card oasis-quota" aria-busy={busy}>
      <div class="oasis-card-head">
        <h3>{t('oasis.studio.quota')}</h3>
        <div class="oasis-row">
          {quota.accountLabel && quota.accountLabel.toLowerCase() !== 'unknown' &&
            <span class="oasis-muted oasis-truncate" title={quota.accountLabel}>{quota.accountLabel}</span>}
          <button type="button" class="oasis-icon-btn" disabled={busy} onClick={() => void refresh()}
            aria-label={t('oasis.popover.refreshQuota')} title={updated || t('oasis.popover.refreshQuota')}>
            <IconSync class={busy ? 'oasis-spin' : undefined} />
          </button>
        </div>
      </div>
      <div class="oasis-instrument">
        <DualQuotaRing fiveHour={five.value} sevenDay={week.value} paceExpected={pace?.expected ?? null}
          quiet={reducedMotion || snapshot.scene === 'zen' || snapshot.sensory?.screenMirrored}
          state={snapshot.activeOrbState} isDark={isDark} accentRgb={accentRgb} />
        <div class="oasis-quota-values">
          {five.value === null && week.value === null && !extra.length
            ? <span class="oasis-muted">{t('oasis.studio.quotaEmpty')}</span>
            : rows.map((row) => (
              <div class="oasis-quota-row" key={row.label}>
                <div class="oasis-quota-top">
                  <i aria-hidden="true" style={{ background: quotaToneColor(row.value, row.color) }} />
                  <span>{row.label}</span>
                  <strong class="oasis-mono">{pct(row.value)}</strong>
                </div>
                {row.value !== null && resetLabel(row.bucket)}
                {row.value !== null && burnMeta(row.burn)}
              </div>
            ))}
        </div>
      </div>
      {pace && <div class="oasis-pace" title={updated}>
        <span>{t('oasis.telemetry.paceMarker')} <b>{pct(pace.expected)}</b></span>
        <strong data-below={pace.points < 0}>
          {pace.points === 0 ? t('oasis.quota.onPace') : t(pace.points > 0 ? 'oasis.quota.above' : 'oasis.quota.below',
            undefined, { n: Math.abs(pace.points).toLocaleString(locale) })}
        </strong>
      </div>}
      {!!extra.length && <div class="oasis-quota-extra">{extra.map((b, i) => (
        <div class="oasis-between" key={b.id + i}>
          <span>{b.group} {b.window} · {pct(b.remainingFraction)}</span>
          {resetLabel(b)}
        </div>
      ))}</div>}
    </section>
  );
}
