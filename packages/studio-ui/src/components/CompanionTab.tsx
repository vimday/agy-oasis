import { formatDurationMinutes } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSnapshot } from '../types.js';
import { useRef } from 'preact/hooks';
import { useSearchTarget } from '../studio-context.js';
import { QuotaCard } from './QuotaCard.js';
import { CacheAdvisorBanner } from './CacheAdvisorCard.js';
import { MarketPulseCard } from './MarketPulseCard.js';
import { MissionLanesCard } from './MissionLanesCard.js';
import { SessionRowList } from './SessionRowList.js';
import { FocusChronometerDial } from './FocusChronometerDial.js';
import { requiresAttention, type SessionView } from './view-state.js';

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

export function CompanionTab({ snapshot, onLocalPatch, onStatus, isDark, accentRgb, hostActions, view, setView, inspect, t }: CompanionTabProps) {
  const { chronometer: focus, sessions } = snapshot;
  const units = {
    d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
  };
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
  const safeFocusMins = Number.isFinite(focus.todayMinutes) && focus.todayMinutes > 0 ? focus.todayMinutes : 0;
  const safeFocusGoal = Number.isFinite(focus.dailyGoalMinutes) && focus.dailyGoalMinutes > 0 ? focus.dailyGoalMinutes : 0;
  const rawFocusPct = safeFocusGoal > 0 ? Math.round((safeFocusMins / safeFocusGoal) * 100) : 0;
  const goal = Math.max(0, Math.min(100, rawFocusPct));
  const attention = sessions.filter(requiresAttention);
  const attentionButton = useRef<HTMLButtonElement>(null);
  useSearchTarget('oasis.studio.attention', () => {
    attentionButton.current?.focus?.({ preventScroll: true });
    attentionButton.current?.scrollIntoView?.({ block: 'nearest' });
  });
  const groups = {
    all: sessions,
    active: sessions.filter((s) => s.orbState !== 'idle' || s.subagents.some((a) => a.status === 'running')),
    attention,
  };
  const filters = [
    ['all', 'oasis.studio.all'],
    ['active', 'oasis.status.active'],
    ['attention', 'oasis.studio.attention'],
  ] as const;

  const focusEnabled = snapshot.focusEnabled !== false;
  const stageLevel = focusEnabled ? Math.max(0, Math.min(5, Math.round(Number.isFinite(focus.terrariumStage) ? focus.terrariumStage : 0))) : 0;
  const focusTone = snapshot.scene === 'stage' && !snapshot.theme.applyToHost ? 'dusk' : isDark ? 'night' : 'dawn';
  const focusFirst = snapshot.scene === 'zen' && focusEnabled;
  const quota = <QuotaCard snapshot={snapshot} t={t} isDark={isDark} accentRgb={accentRgb}
    onLocalPatch={onLocalPatch} onStatus={onStatus} />;
  return (
    <>
      <div class="oasis-overview" data-focus-first={String(focusFirst)}>
        {!focusFirst && quota}
        <section class="oasis-card oasis-focus" data-tone={focusTone} title={focusEnabled && focus.terrariumLabel ? `${t('oasis.telemetry.terrarium')} · ${stageLevel}/5` : undefined}>
          <div class="oasis-card-head">
            <h3>{t('oasis.studio.focus')}</h3>
            {focusEnabled && (
              <span class="oasis-focus-stage" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => <i key={n} data-lit={String(n <= stageLevel)} />)}
              </span>
            )}
          </div>
          <div class="oasis-focus-instrument">
            <div class="oasis-focus-copy">
              {!focusEnabled ? <span class="oasis-focus-off">{t('oasis.studio.focusOff')}</span> : <>
                <div class="oasis-focus-time">
                  <strong>{formatDurationMinutes(focus.todayMinutes, units)}</strong>
                  <span>/ {formatDurationMinutes(focus.dailyGoalMinutes, units)}</span>
                </div>
                <div class="oasis-focus-goal">
                  <div class="oasis-bar" role="progressbar" aria-label={t('oasis.studio.focus')} aria-valuenow={goal} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${rawFocusPct}%`}>
                    <span style={{ width: `${goal}%` }} />
                  </div>
                </div>
                <div class="oasis-focus-detail">
                  <span>{focus.completedTasks} {t('oasis.time.turnsUnit')}</span>
                  {focus.streakDays > 0 && <span>{t('oasis.studio.streak', undefined, { n: focus.streakDays })}</span>}
                </div>
              </>}
            </div>
            <FocusChronometerDial
              todayMinutes={focus.todayMinutes}
              dailyGoalMinutes={focus.dailyGoalMinutes}
              stage={stageLevel}
              enabled={focusEnabled}
              tone={focusTone}
            />
          </div>
        </section>
        {focusFirst && quota}
      </div>
      <CacheAdvisorBanner snapshot={snapshot} onInspect={inspect} onStatus={onStatus} />
      <MissionLanesCard snapshot={snapshot} onSelectSession={(cid) => setView({ filter: 'all', expandedId: cid, reveal: true })} />
      <MarketPulseCard snapshot={snapshot} onLocalPatch={onLocalPatch} onStatus={onStatus} t={t} />
      <section class="oasis-card oasis-sessions">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.sessions')}</h3>
          {(sessions.length > 0 || view.filter !== 'all') &&
            <div class="oasis-seg oasis-session-filters" role="group" aria-label={t('oasis.studio.sessions')}>
              {filters.map(([id, key]) => {
                const selected = view.filter === id;
                if (id === 'attention' && !selected && !attention.length) return null;
                return <button key={id} type="button" ref={id === 'attention' ? attentionButton : undefined}
                  aria-pressed={selected} data-filter={id} data-active={String(selected)}
                  onClick={() => setView({ filter: id, reveal: false })}>
                  {t(key)} <span>{groups[id].length}</span>
                </button>;
              })}
            </div>}
        </div>
        <SessionRowList sessions={groups[view.filter]} view={view} setView={setView}
          requests={snapshot.requests} inspect={inspect} currency={snapshot.currency} fxRates={snapshot.fxRates}
          localizeStatus={status} hostActions={hostActions} t={t} />
      </section>
    </>
  );
}
