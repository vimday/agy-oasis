import { useEffect, useState } from 'preact/hooks';
import { formatDurationMinutes, formatResetCountdown } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSnapshot } from '../types.js';
import { DualQuotaRing, quotaToneColor } from './DualQuotaRing.js';
import { IconSync } from './Icons.js';
import { SessionRowList } from './SessionRowList.js';
import { FocusLandscape } from './FocusLandscape.js';
import type { SessionView } from './view-state.js';

interface CompanionTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (message: string) => void;
  isDark: boolean;
  accentRgb: readonly [number, number, number];
  hostActions?: StudioHostActions;
  view: SessionView;
  setView: (patch: Partial<SessionView>) => void;
  inspect: (id: string) => void;
  t: TranslatorFn;
}

function pct(value: number | null) {
  return value === null ? '—' : `${Math.round(value * 100)}%`;
}

export function CompanionTab({ snapshot, onLocalPatch, onStatus, isDark, accentRgb, hostActions, view, setView, inspect, t }: CompanionTabProps) {
  const studioApi = useStudioApi();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const { quota, chronometer: focus, sessions } = snapshot;
  const nextReset = Math.min(...quota.buckets.map((b) => Date.parse(b.resetTime ?? '')).filter((ms) => ms > now));

  useEffect(() => {
    if (!Number.isFinite(nextReset) || typeof document === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      if (time < nextReset) timer = setTimeout(sync, Math.min(30_000, nextReset - time));
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
  }, [nextReset]);

  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await studioApi.refreshQuota();
      const fresh = await studioApi.getSnapshot();
      onLocalPatch({ quota: fresh.quota });
      setNow(Date.now());
      if (!fresh.quota.updatedAt) onStatus(t('oasis.studio.quotaEmpty'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    } finally { setBusy(false); }
  };
  const units = {
    d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
  };
  const current = (b: typeof quota.buckets[number]) => Number.isFinite(b.remainingFraction) &&
    !(b.resetTime && Date.parse(b.resetTime) <= now);
  const rows = [
    { id: '5h', value: quota.fiveHourRemaining, label: t('oasis.telemetry.quota5h'), tone: 'var(--oasis-accent)' },
    { id: '7d', value: quota.sevenDayRemaining, label: t('oasis.telemetry.quota7d'), tone: 'var(--oasis-week)' },
  ].map((r) => {
    const matching = quota.buckets.filter((b) => b.window === r.id && b.remainingFraction === r.value);
    const bucket = matching.find(current);
    return { ...r, bucket, value: (matching.length && !bucket) || !Number.isFinite(r.value) ? null : r.value };
  });
  const [five, week] = rows.map((r) => r.value);
  const pace = week === null ? null : quota.sevenDayPaceExpected;
  const extra = quota.buckets.filter((b) => current(b) && !rows.some((r) => r.bucket === b));
  const status = (st: string) => {
    switch (st) {
      case 'idle': return t('oasis.status.idle');
      case 'waiting': return t('oasis.status.waiting');
      case 'error': return t('oasis.power.errorLabel');
      case 'done': return t('oasis.session.doneSubagents');
      case 'solving': return t('oasis.companion.orbSolving');
      case 'searching': return t('oasis.companion.orbSearching');
      case 'composing': return t('oasis.companion.orbComposing');
      case 'connecting': return t('oasis.status.connecting');
      default: return t('oasis.status.working');
    }
  };
  const goal = Math.min(100, Math.round((focus.todayMinutes / Math.max(1, focus.dailyGoalMinutes)) * 100));
  const active = sessions.filter((s) => s.orbState !== 'idle').length;
  const displaySessions = view.active ? sessions.filter((s) => s.orbState !== 'idle') : sessions;
  const noQuota = five === null && week === null && !extra.length;

  return (
    <>
      <div class="oasis-overview">
        <section class="oasis-card oasis-quota">
          <div class="oasis-card-head">
            <h3>{t('oasis.studio.quota')}</h3>
            <div class="oasis-row">
              {quota.accountLabel && quota.accountLabel.toLowerCase() !== 'unknown' &&
                <span class="oasis-muted oasis-truncate" title={quota.accountLabel}>{quota.accountLabel}</span>}
              <button type="button" class="oasis-icon-btn" disabled={busy} onClick={() => void refresh()}
                aria-label={t('oasis.action.refresh')} title={quota.updatedAt
                  ? t('oasis.popover.updatedAgo', undefined, { age: new Date(quota.updatedAt).toLocaleString() })
                  : t('oasis.action.refresh')}>
                <IconSync class={busy ? 'oasis-spin' : undefined} />
              </button>
            </div>
          </div>
          <div class="oasis-instrument">
            <DualQuotaRing fiveHour={five} sevenDay={week} paceExpected={pace}
              state={snapshot.activeOrbState} isDark={isDark} accentRgb={accentRgb} />
            <div class="oasis-quota-values">
              {noQuota ? <span class="oasis-muted">{t('oasis.studio.quotaEmpty')}</span> : rows.map((r) => {
                const countdown = formatResetCountdown(r.bucket?.resetTime, now, units);
                return (
                  <div key={r.id} class="oasis-quota-row">
                    <span class="oasis-legend-dot" style={{ background: quotaToneColor(r.value, r.tone) }} />
                    <span>{r.label}</span>
                    <strong>{pct(r.value)}</strong>
                    {countdown && <small>{t('oasis.popover.resetsIn', undefined, { time: countdown })}</small>}
                  </div>
                );
              })}
              {pace !== null && <div class="oasis-quota-row oasis-muted">
                <span class="oasis-legend-dot" style={{ background: 'var(--oasis-warn)' }} />
                <span>{t('oasis.telemetry.paceMarker')}</span><span>{pct(pace)}</span>
              </div>}
            </div>
          </div>
          {extra.length > 0 && <div class="oasis-row">{extra.map((b) => (
            <span key={b.id} class="oasis-pill" title={formatResetCountdown(b.resetTime, now, units) ?? ''}>
              {b.group} {b.window} · {pct(b.remainingFraction)}
            </span>
          ))}</div>}
        </section>
        <section class="oasis-card oasis-focus" title={snapshot.focusEnabled !== false && focus.terrariumLabel ? `${t('oasis.telemetry.terrarium')} · ${focus.terrariumStage}/5` : undefined}>
          <FocusLandscape stage={snapshot.focusEnabled === false ? 0 : focus.terrariumStage} dark={isDark} />
          <div class="oasis-focus-copy">
            <h3>{t('oasis.studio.focus')}</h3>
            {snapshot.focusEnabled === false ? <span>{t('oasis.studio.focusOff')}</span> : <>
              <div class="oasis-focus-time">
                <strong>{formatDurationMinutes(focus.todayMinutes, units)}</strong>
                <span>/ {formatDurationMinutes(focus.dailyGoalMinutes, units)}</span>
              </div>
              <div class="oasis-focus-goal">
                <div class="oasis-bar" role="progressbar" aria-label={t('oasis.studio.focus')} aria-valuenow={goal}>
                  <span style={{ width: `${goal}%` }} />
                </div>
                <span>{goal}%</span>
              </div>
              <div class="oasis-focus-detail">
                <span>{focus.completedTasks} {t('oasis.time.turnsUnit')}</span>
                {focus.streakDays > 0 && <span>{t('oasis.studio.streak', undefined, { n: focus.streakDays })}</span>}
              </div>
            </>}
          </div>
        </section>
      </div>
      <section class="oasis-card oasis-sessions">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.sessions')}</h3>
          {(sessions.length > 0 || view.active) && <div class="oasis-seg" role="group" aria-label={t('oasis.studio.sessions')}>
            <button type="button" aria-pressed={!view.active} data-active={String(!view.active)}
              onClick={() => setView({ active: false })}>{t('oasis.studio.all')} {sessions.length}</button>
            <button type="button" aria-pressed={view.active} data-active={String(view.active)}
              onClick={() => setView({ active: true })}>{t('oasis.status.active')} {active}</button>
          </div>}
        </div>
        <SessionRowList sessions={displaySessions} view={view} setView={setView}
          requests={snapshot.requests} inspect={inspect} currency={snapshot.currency} fxRates={snapshot.fxRates}
          localizeStatus={status} hostActions={hostActions} t={t} />
      </section>
    </>
  );
}
