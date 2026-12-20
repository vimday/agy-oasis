import { useEffect, useState } from 'preact/hooks';
import { formatDurationMinutes, formatResetCountdown } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSnapshot } from '../types.js';
import { DualQuotaRing, quotaToneColor } from './DualQuotaRing.js';
import { IconSync } from './Icons.js';
import { SessionRowList } from './SessionRowList.js';
import { TerrariumVessel } from './TerrariumVessel.js';

interface CompanionTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (message: string) => void;
  isDark: boolean;
  accentRgb: readonly [number, number, number];
  hostActions?: StudioHostActions;
  t: TranslatorFn;
}

function pct(value: number | null) {
  return value === null ? '—' : `${Math.round(value * 100)}%`;
}

export function CompanionTab({ snapshot, onLocalPatch, onStatus, isDark, accentRgb, hostActions, t }: CompanionTabProps) {
  const studioApi = useStudioApi();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const { quota, chronometer: focus, sessions } = snapshot;
  const { fiveHourRemaining: five, sevenDayRemaining: week, sevenDayPaceExpected: pace } = quota;
  const hasCountdown = quota.buckets.some((b) => b.resetTime && Date.parse(b.resetTime) > now);

  useEffect(() => {
    if (!hasCountdown || typeof document === 'undefined') return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      clearInterval(timer);
      if (document.hidden) return;
      setNow(Date.now());
      timer = setInterval(() => setNow(Date.now()), 30_000);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, [hasCountdown]);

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
  const rows = [
    { id: '5h', value: five, label: t('oasis.telemetry.quota5h'), tone: 'var(--oasis-accent)' },
    { id: '7d', value: week, label: t('oasis.telemetry.quota7d'), tone: 'var(--oasis-week)' },
  ].map((r) => ({ ...r, bucket: quota.buckets.find((b) => b.window === r.id && b.remainingFraction === r.value) }));
  const extra = quota.buckets.filter((b) => !rows.some((r) => r.bucket === b));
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
        <section class="oasis-card oasis-focus">
          <div class="oasis-card-head">
            <h3>{t('oasis.studio.focus')}</h3>
            {focus.streakDays > 0 && <span class="oasis-muted">{t('oasis.studio.streak', undefined, { n: focus.streakDays })}</span>}
          </div>
          <div class="oasis-instrument">
            <div class="oasis-col">
              <div class="oasis-row">
                <strong>{formatDurationMinutes(focus.todayMinutes, units)}</strong>
                <span class="oasis-muted">/ {formatDurationMinutes(focus.dailyGoalMinutes, units)}</span>
              </div>
              <div class="oasis-bar" role="progressbar" aria-label={t('oasis.studio.focus')} aria-valuenow={goal}>
                <span style={{ width: `${goal}%` }} />
              </div>
              <div class="oasis-between oasis-muted">
                <span>{focus.completedTasks} {t('oasis.time.turnsUnit')}</span><span>{goal}%</span>
              </div>
            </div>
            <div title={`${t('oasis.telemetry.terrarium')} · ${focus.terrariumStage}/5`}>
              <TerrariumVessel stage={focus.terrariumStage} size={86} />
            </div>
          </div>
        </section>
      </div>
      <section class="oasis-card oasis-sessions">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.sessions')} <span class="oasis-muted">{sessions.length}</span></h3>
          {!!sessions.length && <span class="oasis-muted">{active} {t('oasis.status.active')}</span>}
        </div>
        <SessionRowList sessions={sessions} currency={snapshot.currency} fxRates={snapshot.fxRates}
          localizeStatus={status} hostActions={hostActions} t={t} />
      </section>
    </>
  );
}
