import { useEffect, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatDurationMinutes,
  formatRelativeAge,
  formatResetCountdown,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioHostActions } from '../transport.js';
import type { OrbState, ScenePreset, StudioSnapshot } from '../types.js';
import { DualQuotaRing, quotaToneColor } from './DualQuotaRing.js';
import { FocusRecapCard } from './FocusRecapCard.js';
import { IconMute, IconVolume } from './Icons.js';
import { ParticleOrb } from './ParticleOrb.js';
import { SessionRowList } from './SessionRowList.js';
import { TerrariumVessel } from './TerrariumVessel.js';

interface CompanionTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  isDark: boolean;
  accentRgb: readonly [number, number, number];
  hostActions?: StudioHostActions;
  t: TranslatorFn;
}

const SCENES: ScenePreset[] = ['zen', 'studio', 'stage'];
const ORB_PREVIEW_MODES: OrbState[] = ['idle', 'solving', 'searching', 'working', 'composing', 'connecting', 'waiting'];
const ORB_PREVIEW_LABELS: Partial<Record<OrbState, OasisMessageKey>> = {
  solving: 'oasis.companion.orbSolving',
  searching: 'oasis.companion.orbSearching',
  composing: 'oasis.companion.orbComposing',
  connecting: 'oasis.companion.orbConnecting',
};

function compactGroupPrefix(group?: string): string {
  if (!group) return '';
  if (/gemini/i.test(group)) return 'Gemini ';
  if (/claude|gpt|anthropic|openai/i.test(group)) return 'Claude/GPT ';
  return `${group.split(/\s+/)[0]} `;
}

export function CompanionTab({ snapshot, onLocalPatch, isDark, accentRgb, hostActions, t }: CompanionTabProps) {
  const [previewOrb, setPreviewOrb] = useState<OrbState | null>(null);
  const [showOrbMenu, setShowOrbMenu] = useState(false);
  const [refreshingQuota, setRefreshingQuota] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (id === null) id = setInterval(() => setNowMs(Date.now()), 15_000); };
    const stop = () => { if (id !== null) { clearInterval(id); id = null; } };
    const onVis = () => { if (document.hidden) stop(); else { setNowMs(Date.now()); start(); } };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const displayedOrb = previewOrb ?? snapshot.activeOrbState;
  const localizeStatus = (st: string) => {
    if (st === 'working' || st === 'solving' || st === 'searching' || st === 'composing' || st === 'connecting' || st === 'running') {
      return t('oasis.status.working', st);
    }
    if (st === 'waiting') return t('oasis.status.waiting', 'waiting');
    if (st === 'idle') return t('oasis.status.idle', 'idle');
    return st;
  };
  const rawPlan =
    !snapshot.quota.accountLabel || snapshot.quota.accountLabel.toLowerCase() === 'unknown'
      ? snapshot.quota.planKind === 'team' ? t('oasis.companion.teamPlan', 'Team Plan') : t('oasis.companion.activePlan', 'Active Plan')
      : snapshot.quota.accountLabel;
  const planBadge = /gemini/i.test(rawPlan) ? t('oasis.quota.geminiPlan', 'Gemini Models Plan') : rawPlan;
  const terrariumTitle =
    snapshot.chronometer.terrariumLabel === 'Radiant Oasis'
      ? t('oasis.companion.radiant', 'Radiant Oasis')
      : snapshot.chronometer.terrariumLabel;
  const goalPct = Math.min(
    100,
    Math.round((snapshot.chronometer.todayMinutes / Math.max(1, snapshot.chronometer.dailyGoalMinutes)) * 100),
  );

  const handleScene = async (scene: ScenePreset) => {
    onLocalPatch({ scene });
    try { await studioApi.setScene(scene); } catch {}
  };

  const handleMute = async () => {
    const next = !snapshot.muted;
    onLocalPatch({ muted: next });
    try { await studioApi.setMuted(next); } catch {}
  };

  const handleRefreshQuota = async () => {
    if (refreshingQuota) return;
    setRefreshingQuota(true);
    try {
      await studioApi.refreshQuota();
      setNowMs(Date.now());
    } catch {}
    finally { setRefreshingQuota(false); }
  };

  const activeCount = snapshot.sessions.filter((s) => s.orbState !== 'idle').length;
  const orbFooterText = snapshot.sensory && snapshot.sensory.pianoMode !== 'off'
    ? `${snapshot.sensory.pianoMode} · ${snapshot.sensory.pianoTypingMode === 'melody' ? (snapshot.sensory.pianoMelodyTrack ?? 'nocturne') : snapshot.sensory.scale} · ${snapshot.muted ? t('oasis.stage.muted', 'Muted') : snapshot.voice}`
    : t('oasis.stage.orbIdleHint', 'Standing by · Ready for next turn');

  const bucket5h = snapshot.quota.buckets.find((b) => b.window === '5h');
  const bucket7d = snapshot.quota.buckets.find((b) => b.window === '7d');
  const reset5h = bucket5h?.resetTime ? formatResetCountdown(bucket5h.resetTime, nowMs) : '';
  const reset7d = bucket7d?.resetTime ? formatResetCountdown(bucket7d.resetTime, nowMs) : '';
  const updatedAge = snapshot.quota.updatedAt ? formatRelativeAge(snapshot.quota.updatedAt, nowMs) : '';
  const fmtResetsIn = (time: string) => t('oasis.popover.resetsIn', 'Resets in {time}').replace('{time}', time);
  const fmtUpdatedAgo = (age: string) => t('oasis.popover.updatedAgo', 'Updated {age}').replace('{age}', age);

  // Only show distinct secondary/family quota chips (avoid duplicating the primary 5h/7d rows)
  const extraBuckets = snapshot.quota.buckets.filter((b) => {
    if (b.id === bucket5h?.id || b.id === bucket7d?.id) return false;
    const isPrimaryGroup =
      (bucket5h?.group && b.group === bucket5h.group) ||
      (bucket7d?.group && b.group === bucket7d.group) ||
      (!b.group && (b.window === '5h' || b.window === '7d'));
    if (isPrimaryGroup && (b.window === '5h' || b.window === '7d')) return false;
    return true;
  });

  return (
    <div class="oasis-col" style={{ gap: '10px' }}>
      <div class="oasis-grid">
        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.stage.progressOrb', 'Progress Orb')}</h3>
            <div class="oasis-row">
              <span class={`oasis-pill ${displayedOrb === 'idle' ? '' : 'accent'}`}>
                <span class="oasis-led" />
                {localizeStatus(displayedOrb)}
              </span>
              <button
                type="button"
                class="oasis-btn sm ghost"
                aria-label={t('oasis.companion.previewOrbStates', 'Preview orb states')}
                aria-expanded={showOrbMenu}
                title={t('oasis.companion.previewOrbStates', 'Preview orb states')}
                onClick={() => setShowOrbMenu((v) => !v)}
              >
                ⋯
              </button>
            </div>
          </div>

          <div class="oasis-row" style={{ alignItems: 'center', gap: '12px' }}>
            <div class="oasis-orb-stage">
              <ParticleOrb
                state={displayedOrb}
                size={88}
                isDark={isDark}
                accentRgb={accentRgb}
                forceAnimate={previewOrb !== null && previewOrb !== 'idle'}
              />
            </div>
            <div class="oasis-col" style={{ flex: 1, minWidth: '140px', gap: '7px' }}>
              <div
                class="oasis-seg"
                role="group"
                aria-label={t('oasis.scene', 'Scene')}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', width: '100%' }}
              >
                {SCENES.map((s) => (
                  <button key={s} type="button" data-active={String(snapshot.scene === s)} onClick={() => void handleScene(s)}>
                    {t(`oasis.scene.${s}`, s)}
                  </button>
                ))}
              </div>
              <div class="oasis-row">
                <button type="button" class="oasis-btn sm" data-active={String(!snapshot.muted)} onClick={() => void handleMute()}>
                  {snapshot.muted ? <IconMute size={12} /> : <IconVolume size={12} />}
                  {snapshot.muted ? t('oasis.stage.muted', 'Muted') : t('oasis.stage.soundOn', 'Sound On')}
                </button>
              </div>
            </div>
          </div>

          {showOrbMenu && (
            <div class="oasis-row" style={{ gap: '4px', paddingTop: '6px', borderTop: '1px solid var(--oasis-b1)' }}>
              {ORB_PREVIEW_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  class={`oasis-btn sm ${previewOrb === m ? 'primary' : ''}`}
                  onClick={() => setPreviewOrb((cur) => (cur === m ? null : m))}
                >
                  {ORB_PREVIEW_LABELS[m] ? t(ORB_PREVIEW_LABELS[m]!, m) : localizeStatus(m)}
                </button>
              ))}
            </div>
          )}

          <div
            class="oasis-between oasis-muted oasis-mono"
            style={{ marginTop: 'auto', paddingTop: '6px', borderTop: '1px solid var(--oasis-b1)', fontSize: '10.5px' }}
          >
            <span class="oasis-truncate">{orbFooterText}</span>
          </div>
        </section>

        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.telemetry.quotaAndPace', 'Quota & Pace')}</h3>
            <div class="oasis-row" style={{ gap: '4px' }}>
              <span class="oasis-pill">{planBadge}</span>
              <button
                type="button"
                class="oasis-btn sm ghost"
                disabled={refreshingQuota}
                aria-label={t('oasis.action.refresh', 'Refresh')}
                title={updatedAge ? fmtUpdatedAgo(updatedAge) : t('oasis.action.refresh', 'Refresh')}
                onClick={() => void handleRefreshQuota()}
              >
                <span class={refreshingQuota ? 'oasis-spin' : ''}>↻</span>
              </button>
            </div>
          </div>
          <div class="oasis-row" style={{ alignItems: 'center', gap: '12px' }}>
            <DualQuotaRing
              fiveHour={snapshot.quota.fiveHourRemaining}
              sevenDay={snapshot.quota.sevenDayRemaining}
              paceExpected={snapshot.quota.sevenDayPaceExpected}
              planKind={snapshot.quota.planKind}
            />
            <div class="oasis-col" style={{ flex: 1, minWidth: '130px' }}>
              <div class="oasis-between">
                <span class="oasis-muted oasis-row" style={{ gap: '5px' }}>
                  <span class="oasis-legend-dot" style={{ background: quotaToneColor(snapshot.quota.fiveHourRemaining, 'var(--oasis-accent)') }} />
                  {t('oasis.telemetry.quota5h', '5h Window')}
                </span>
                <span class="oasis-mono">
                  {snapshot.quota.fiveHourRemaining === null ? '—' : `${Math.round(snapshot.quota.fiveHourRemaining * 100)}%`}
                  {reset5h && <span class="oasis-muted"> · {fmtResetsIn(reset5h)}</span>}
                </span>
              </div>
              <div class="oasis-between">
                <span class="oasis-muted oasis-row" style={{ gap: '5px' }}>
                  <span class="oasis-legend-dot" style={{ background: quotaToneColor(snapshot.quota.sevenDayRemaining, 'var(--oasis-ok)') }} />
                  {t('oasis.telemetry.quota7d', '7d Window')}
                </span>
                <span class="oasis-mono">
                  {snapshot.quota.sevenDayRemaining === null ? '—' : `${Math.round(snapshot.quota.sevenDayRemaining * 100)}%`}
                  {reset7d && <span class="oasis-muted"> · {fmtResetsIn(reset7d)}</span>}
                </span>
              </div>
              <div class="oasis-between">
                <span class="oasis-muted oasis-row" style={{ gap: '5px' }}>
                  <span class="oasis-legend-dot" style={{ background: 'var(--oasis-warn)' }} />
                  {t('oasis.telemetry.paceMarker', '7d Pace')}
                </span>
                <span class="oasis-mono" style={{ color: 'var(--oasis-warn)' }}>
                  {snapshot.quota.sevenDayPaceExpected === null ? '—' : `${Math.round(snapshot.quota.sevenDayPaceExpected * 100)}%`}
                </span>
              </div>
              {extraBuckets.length > 0 && (
                <div class="oasis-row" style={{ marginTop: '3px', gap: '4px' }}>
                  {extraBuckets.slice(0, 4).map((b) => {
                    const reset = b.resetTime ? formatResetCountdown(b.resetTime, nowMs) : '';
                    return (
                      <span key={b.id} class="oasis-pill" title={`${b.group ? `${b.group} ` : ''}${b.window}${reset ? ` · ${fmtResetsIn(reset)}` : ''}`}>
                        {compactGroupPrefix(b.group)}{b.window}: {Math.round(b.remainingFraction * 100)}%{reset ? ` (${reset})` : ''}
                      </span>
                    );
                  })}
                </div>
              )}
              {updatedAge && (
                <span class="oasis-muted oasis-mono" style={{ fontSize: '10px', marginTop: '2px' }}>
                  {fmtUpdatedAgo(updatedAge)}
                </span>
              )}
            </div>
          </div>
        </section>

        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.telemetry.terrarium', 'Daily Terrarium')}</h3>
            <span class="oasis-pill accent">{snapshot.chronometer.streakDays}{t('oasis.companion.streakSuffix', 'd streak')}</span>
          </div>
          <div class="oasis-row" style={{ alignItems: 'center', gap: '12px' }}>
            <TerrariumVessel stage={snapshot.chronometer.terrariumStage} size={68} />
            <div class="oasis-col" style={{ flex: 1, minWidth: '130px' }}>
              <div class="oasis-between">
                <strong style={{ fontSize: '12.5px' }}>{terrariumTitle}</strong>
                <span class="oasis-pill ok">{t('oasis.companion.stageLabel', 'Stage')} {snapshot.chronometer.terrariumStage}/5</span>
              </div>
              <span class="oasis-muted oasis-mono">
                <strong style={{ color: 'var(--oasis-fg)', fontWeight: 620 }}>{formatDurationMinutes(snapshot.chronometer.todayMinutes)}</strong>
                {' / '}
                {formatDurationMinutes(snapshot.chronometer.dailyGoalMinutes)} ({goalPct}%)
              </span>
              <div class="oasis-bar" style={{ height: '5px' }}>
                <span style={{ width: `${goalPct}%`, background: 'var(--oasis-ok)' }} />
              </div>
              <span class="oasis-muted">{snapshot.chronometer.completedTasks} {t('oasis.companion.turnsToday', 'turns today')}</span>
            </div>
          </div>
        </section>
      </div>

      <FocusRecapCard snapshot={snapshot} t={t} compact />

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.companion.activeSessions', 'Active Sessions')}</h3>
          <div class="oasis-row">
            <span class="oasis-pill ok">{activeCount} {t('oasis.status.active', 'Active')}</span>
            <span class="oasis-pill">{snapshot.sessions.length} {t('oasis.companion.total', 'total')}</span>
          </div>
        </div>
        <SessionRowList
          sessions={snapshot.sessions}
          currency={snapshot.currency}
          fxRates={snapshot.fxRates}
          localizeStatus={localizeStatus}
          hostActions={hostActions}
          t={t}
        />
      </section>
    </div>
  );
}
