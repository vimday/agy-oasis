import { useState } from 'preact/hooks';
import { formatCompactTokens, formatCurrency, formatDurationMinutes, type UsageBreakdownItem } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '../types.js';
import type { TranslatorFn } from '../App.js';
import { FocusRecapCard } from './FocusRecapCard.js';

function tokens(row: UsageBreakdownItem) {
  return row.inputTokens + row.outputTokens + row.cacheReadTokens;
}

export function TodayUsage({ snapshot, model, onModel, t }: {
  snapshot: StudioSnapshot; model: string; onModel: (model: string) => void; t: TranslatorFn;
}) {
  const [date, setDate] = useState('');
  const duration = (minutes: number) => formatDurationMinutes(minutes, {
    d: t('oasis.time.daysShort'), h: t('oasis.time.hoursShort'), m: t('oasis.time.countdownMinutes'),
  });
  const usage = snapshot.todayUsage;
  const total = usage ? usage.totalInputTokens + usage.totalOutputTokens + usage.totalCacheReadTokens : 0;
  const missing = usage?.unpricedRequests ?? 0;
  const models = [...(usage?.byModel ?? [])].sort((a, b) => tokens(b) - tokens(a));
  const days = snapshot.focusEnabled === false ? [] : snapshot.heatmap;
  const current = days.find((d) => d.date === date) ?? days.at(-1);
  if (snapshot.focusEnabled === false && !usage?.totalRequests) return null;
  return (
    <div class="oasis-day">
      {usage && usage.totalRequests > 0 && <section class="oasis-card oasis-models">
        <div class="oasis-card-head">
          <h3>{t('oasis.studio.dayTotal')}</h3>
          <span class="oasis-muted">{usage.totalRequests.toLocaleString()} {t('oasis.dashboard.reqsUnit')}</span>
        </div>
        <div class="oasis-between">
          <strong>{formatCompactTokens(total)} <small>{t('oasis.usage.tokensUnit', 'tokens')}</small></strong>
          <span title={t('oasis.telemetry.cost')}>{missing >= usage.totalRequests ? '—' :
            (missing ? '≥ ' : '') + formatCurrency(usage.totalCostUsd, snapshot.currency, snapshot.fxRates)}</span>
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
              <span>{formatCompactTokens(tokens(m))}</span>
              <span>{total ? Math.round(fraction * 100) + '%' : '—'}</span>
            </button>;
          })}
        </div>
      </section>}
      {snapshot.focusEnabled !== false && <div class="oasis-activity">
        {current && <section class="oasis-card">
          <div class="oasis-card-head"><h3>{t('oasis.dashboard.heatmap')}</h3>
            <span class="oasis-muted">{days[0].date} – {days.at(-1)?.date}</span></div>
          <div class="oasis-heatmap">
            {days.map((d, i) => {
              const label = d.date + ' · ' + d.turns + ' ' + t('oasis.time.turnsUnit') + ' · ' + duration(d.focusMinutes);
              return <button type="button" key={d.date} class="oasis-heat-cell" data-level={d.level} aria-label={label} title={label}
                aria-pressed={current.date === d.date} tabIndex={current.date === d.date ? 0 : -1}
                onClick={() => setDate(d.date)}
                onKeyDown={(e) => {
                  const targets: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 7,
                    ArrowDown: i + 7, Home: 0, End: days.length - 1 };
                  if (!Object.hasOwn(targets, e.key)) return;
                  e.preventDefault();
                  const next = targets[e.key];
                  if (!days[next]) return;
                  setDate(days[next].date);
                  (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                }} />;
            })}
          </div>
          <div class="oasis-muted" aria-live="polite">{current.date} · {current.turns} {t('oasis.time.turnsUnit')} · {duration(current.focusMinutes)}</div>
        </section>}
        <FocusRecapCard snapshot={snapshot} t={t} />
      </div>}
    </div>
  );
}
