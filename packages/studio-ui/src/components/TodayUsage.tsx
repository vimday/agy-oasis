import { useMemo, useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import { formatCompactTokens, formatCurrency, formatDurationMinutes, formatUsageCost, type UsageBreakdownItem } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '../types.js';
import type { TranslatorFn } from '../App.js';
import { FocusPostcard } from './FocusPostcard.js';
import { FocusRecapCard } from './FocusRecapCard.js';

function tokens(row: UsageBreakdownItem) {
  return row.inputTokens + row.outputTokens + row.cacheReadTokens;
}

export function TodayUsage({ snapshot, model, onModel, t }: {
  snapshot: StudioSnapshot; model: string; onModel: (model: string) => void; t: TranslatorFn;
}) {
  const [date, setDate] = useState('');
  const [selected, setWin] = useState<'today' | 'days7' | 'days30'>();
  const duration = (minutes: number) => formatDurationMinutes(minutes, {
    d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
  });
  const windows = snapshot.usageWindows;
  // The first render can be a placeholder. Only a user's choice pins the window.
  const win = selected ?? (windows?.today.totalRequests ? 'today' : windows?.days7.totalRequests ? 'days7'
    : windows?.days30.totalRequests ? 'days30' : 'today');
  const usage = windows?.[win] ?? snapshot.todayUsage;
  const hasAnyUsage = Boolean(usage?.totalRequests || windows?.today.totalRequests || windows?.days7.totalRequests || windows?.days30.totalRequests);
  const total = usage ? usage.totalInputTokens + usage.totalOutputTokens + usage.totalCacheReadTokens : 0;
  const missing = usage?.unpricedRequests ?? 0;
  const models = [...(usage?.byModel ?? [])].sort((a, b) => tokens(b) - tokens(a));
  const days = snapshot.focusEnabled === false ? [] : snapshot.heatmap;
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  // The 35-day window rolls daily. Anchor its columns to the first actual date.
  const weekdays = useMemo(() => {
    const start = Date.parse(days[0]?.date);
    if (!Number.isFinite(start)) return [];
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(start + i * 86_400_000));
  }, [days[0]?.date, locale]);
  const current = days.find((d) => d.date === date) ?? days.at(-1);
  if (snapshot.telemetryEnabled === false || (snapshot.focusEnabled === false && !hasAnyUsage)) return null;
  const winTitle = windows ? t('oasis.popover.usage') : t('oasis.studio.dayTotal');
  return (
    <div class="oasis-day">
      <div class="oasis-day-summary">
        {usage && hasAnyUsage && <section class="oasis-card oasis-models">
          <div class="oasis-card-head">
            <div class="oasis-row" style={{ gap: '8px' }}>
              <h3>{winTitle}</h3>
              {windows && (
                <div class="oasis-seg" role="group" aria-label={winTitle}>
                  {([['today', 'oasis.usage.today'], ['days7', 'oasis.usage.last7d'], ['days30', 'oasis.usage.last30d']] as const).map(([id, key]) => (
                    <button key={id} type="button" data-active={String(win === id)} aria-pressed={win === id} onClick={() => setWin(id)}>
                      {t(key)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span class="oasis-muted">{usage.totalRequests.toLocaleString()} {t('oasis.dashboard.reqsUnit')}</span>
          </div>
          <div class="oasis-between">
            <strong>{formatCompactTokens(total)} <small>{t('oasis.usage.tokensUnit', 'tokens')}</small></strong>
            <span title={t('oasis.telemetry.cost')}>
              {formatUsageCost(formatCurrency(usage.totalCostUsd, snapshot.currency, snapshot.fxRates), usage.totalRequests, missing)}
            </span>
          </div>
          {missing > 0 && <div class="oasis-muted">{t('oasis.studio.unpriced', undefined, { n: missing })}</div>}
          <div class="oasis-model-list" role="group" aria-label={t('oasis.studio.models')}>
            {models.map((m, i) => {
              const fraction = total ? tokens(m) / total : 0;
              const color = ['var(--oasis-accent)', 'var(--oasis-week)', 'var(--oasis-warn)'][Math.min(i, 2)];
              return <button key={m.key} type="button" aria-pressed={model === m.key}
                class="oasis-model" data-model={m.key} title={m.key + ' · ' + t('oasis.studio.recentOnly')}
                onClick={() => onModel(model === m.key ? '' : m.key)}>
                <span class="oasis-truncate">{m.key}</span>
                <span class="oasis-bar"><span style={{ width: fraction * 100 + '%', background: color }} /></span>
                <span class="oasis-mono">{formatCompactTokens(tokens(m))}</span>
                <span class="oasis-mono oasis-model-pct">{total ? Math.round(fraction * 100) + '%' : '—'}</span>
              </button>;
            })}
          </div>
        </section>}
        {snapshot.focusEnabled !== false && <FocusRecapCard snapshot={snapshot} t={t} />}
      </div>
      {current && <section class="oasis-card oasis-activity">
        <div class="oasis-card-head"><h3>{t('oasis.dashboard.heatmap')}</h3>
          <span class="oasis-muted">{days[0].date} – {days.at(-1)?.date}</span></div>
        {!!weekdays.length && <div class="oasis-weekdays" aria-hidden="true">
          {weekdays.map((label, i) => <span key={i}>{label}</span>)}
        </div>}
        <div class="oasis-heatmap">
          {days.map((d, i) => {
            const label = d.date + ' · ' + d.turns + ' ' + t('oasis.time.turnsUnit') + ' · ' + duration(d.focusMinutes);
            return <button type="button" key={d.date} class="oasis-heat-cell" data-level={d.level} aria-label={label} title={label}
              aria-pressed={current.date === d.date} tabIndex={current.date === d.date ? 0 : -1}
              onClick={() => setDate(d.date)}
              onKeyDown={(e) => {
                const targets: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 7,
                  ArrowDown: i + 7, Home: 0, End: days.length - 1 };
                if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !Object.hasOwn(targets, e.key)) return;
                e.preventDefault();
                const next = targets[e.key];
                if (!days[next]) return;
                setDate(days[next].date);
                (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
              }}>{/^\d{4}-\d{2}-\d{2}$/.test(d.date) && <span aria-hidden="true">{Number(d.date.slice(-2))}</span>}</button>;
          })}
        </div>
        <div class="oasis-day-detail">
          <div class="oasis-day-selection" aria-live="polite">
            <time class="oasis-mono" dateTime={current.date}>{current.date}</time>
            <span class="oasis-muted oasis-mono">{duration(current.focusMinutes)} · {current.turns} {t('oasis.time.turnsUnit')}</span>
          </div>
          <FocusPostcard date={current.date} turns={current.turns} focusMinutes={current.focusMinutes} t={t} />
        </div>
      </section>}
    </div>
  );
}
