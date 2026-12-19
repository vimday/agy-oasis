import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { formatDailyFocusRecapMarkdown, formatDurationMinutes } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioSnapshot } from '../types.js';

interface FocusRecapCardProps {
  snapshot: StudioSnapshot;
  t: TranslatorFn;
  compact?: boolean;
}

function localTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function FocusRecapCard({ snapshot, t, compact = false }: FocusRecapCardProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(!compact);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const markdown = useMemo(() => {
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    let costUsd = 0;
    const byModel = new Map<string, { requests: number; tokens: number; costUsd: number }>();

    for (const r of snapshot.requests) {
      const tok = r.inputTokens + r.cacheReadTokens + r.outputTokens;
      inputTokens += r.inputTokens;
      outputTokens += r.outputTokens;
      cacheReadTokens += r.cacheReadTokens;
      costUsd += r.costUsd;
      const cur = byModel.get(r.model) ?? { requests: 0, tokens: 0, costUsd: 0 };
      cur.requests += 1;
      cur.tokens += tok;
      cur.costUsd += r.costUsd;
      byModel.set(r.model, cur);
    }

    const totalIn = inputTokens + cacheReadTokens;
    const fx = snapshot.fxRates[snapshot.currency] ?? 1;
    const topModels = [...byModel.entries()]
      .sort((a, b) => b[1].tokens - a[1].tokens)
      .slice(0, 5)
      .map(([model, m]) => ({ model, requests: m.requests, tokens: m.tokens, costUsd: m.costUsd }));

    return formatDailyFocusRecapMarkdown({
      date: localTodayKey(),
      scene: snapshot.scene,
      focusMinutes: snapshot.chronometer.todayMinutes,
      goalMinutes: snapshot.chronometer.dailyGoalMinutes,
      streakDays: snapshot.chronometer.streakDays,
      terrariumTier: snapshot.chronometer.terrariumLabel,
      turnsCompleted: snapshot.chronometer.completedTasks,
      totalRequests: snapshot.requests.length,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheHitRate: totalIn > 0 ? cacheReadTokens / totalIn : 0,
      costUsd,
      costLocal: costUsd * fx,
      currency: snapshot.currency,
      quota5hRemainingPct: snapshot.quota.fiveHourRemaining !== null ? snapshot.quota.fiveHourRemaining * 100 : null,
      quota7dRemainingPct: snapshot.quota.sevenDayRemaining !== null ? snapshot.quota.sevenDayRemaining * 100 : null,
      topModels,
      activeSessions: snapshot.sessions.slice(0, 6).map((s) => ({
        title: s.title,
        source: s.source.toUpperCase(),
        model: s.model,
        ctxPct: s.ctxPercent,
      })),
    });
  }, [snapshot]);

  const handleCopy = async () => {
    const ok = await copyText(markdown);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { timerRef.current = null; setCopied(false); }, 2000);
  };

  const previewLines = markdown.trim().split('\n').slice(0, compact ? 4 : 8).join('\n');

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.global.recapTitle', 'Daily Focus Recap')}</h3>
        <div class="oasis-row">
          {compact && (
            <button
              type="button"
              class="oasis-btn sm"
              aria-expanded={expanded}
              aria-label={expanded ? t('oasis.recap.hide', 'Hide') : t('oasis.recap.preview', 'Preview')}
              onClick={() => setExpanded((v) => !v)}
            >
              <span>{expanded ? t('oasis.recap.hide', 'Hide') : t('oasis.recap.preview', 'Preview')}</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 120ms ease' }}
              >
                <path d="M2.5 4.25L6 7.75L9.5 4.25" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          )}
          <button
            type="button"
            class={`oasis-btn sm ${copied ? 'ok' : 'primary'}`}
            onClick={() => void handleCopy()}
          >
            {copied ? `✓ ${t('oasis.global.recapCopied', 'Copied')}` : t('oasis.global.copyRecap', 'Copy Markdown')}
          </button>
        </div>
      </div>
      {expanded ? (
        <pre class="oasis-recap-pre">{compact ? previewLines : markdown.trim()}</pre>
      ) : (
        <div class="oasis-row" style={{ gap: '6px' }}>
          <span class="oasis-pill">
            {formatDurationMinutes(snapshot.chronometer.todayMinutes)} / {formatDurationMinutes(snapshot.chronometer.dailyGoalMinutes)}
          </span>
          <span class="oasis-pill accent">{snapshot.chronometer.streakDays}{t('oasis.companion.streakSuffix', 'd streak')}</span>
          <span class="oasis-pill">{snapshot.requests.length} {t('oasis.dashboard.reqsUnit', 'reqs')}</span>
        </div>
      )}
    </section>
  );
}
