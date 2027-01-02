import {
  CURRENCY_META,
  formatCompactTokens,
  formatCurrency,
  formatUsageCost,
  formatDurationMinutes,
  formatPercent,
} from './formatters.js';

export interface DailyFocusRecapModelItem {
  model: string;
  requests?: number;
  tokens?: number;
  unpricedRequests?: number;
  costUsd?: number;
}

export interface DailyFocusRecapSessionItem {
  title: string;
  source?: string;
  model?: string;
  ctxPct?: number;
}

export interface DailyFocusRecapInput {
  date: string;
  scene?: string;
  focusMinutes?: number;
  goalMinutes?: number;
  streakDays?: number;
  terrariumTier?: string;
  turnsCompleted?: number;
  totalRequests?: number;
  totalTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheHitRate?: number;
  unpricedRequests?: number;
  costUsd?: number;
  costLocal?: number;
  currency?: string;
  quota5hRemainingPct?: number | null;
  quota7dRemainingPct?: number | null;
  quotaSummary?: string | null;
  topModels?: readonly DailyFocusRecapModelItem[];
  activeSessions?: readonly DailyFocusRecapSessionItem[];
}

function formatSceneLabel(scene?: string): string {
  if (!scene) return 'Zen';
  return scene.charAt(0).toUpperCase() + scene.slice(1).toLowerCase();
}

function formatCostRef(input: DailyFocusRecapInput): string {
  const currency = (input.currency ?? 'USD').toUpperCase();
  if (currency !== 'USD' && typeof input.costLocal === 'number' && Number.isFinite(input.costLocal)) {
    const decimals = CURRENCY_META[currency]?.decimals ?? 2;
    return `${currency} ${input.costLocal.toFixed(decimals)}`;
  }
  const usd = input.costUsd;
  if (typeof usd !== 'number' || !Number.isFinite(usd)) return '—';
  return `${formatCurrency(usd, 'USD')} USD`;
}

/**
 * Pure, browser-safe formatter generating a clean paste-ready Daily Focus Recap in Markdown.
 */
export function formatDailyFocusRecapMarkdown(input: DailyFocusRecapInput): string {
  const date = input.date?.trim() || new Date().toISOString().slice(0, 10);
  const focusMin = Math.max(0, Math.round(input.focusMinutes ?? 0));
  const goalMin = Math.max(1, Math.round(input.goalMinutes ?? 120));
  const streak = Math.max(0, Math.round(input.streakDays ?? 0));
  const totalTokens =
    input.totalTokens ??
    (input.inputTokens ?? 0) + (input.outputTokens ?? 0) + (input.cacheReadTokens ?? 0);
  const requests = Math.max(0, Math.round(input.totalRequests ?? 0));

  const focusGoalPct = formatPercent(Math.min(100, (focusMin / goalMin) * 100));
  const lines: string[] = [
    `# Oasis Daily Focus Recap — ${date}`,
    '',
    `- **Scene**: ${formatSceneLabel(input.scene)}`,
    `- **Focus**: ${formatDurationMinutes(focusMin)} / ${formatDurationMinutes(goalMin)} goal (${focusGoalPct}) · ${streak}d streak${input.terrariumTier ? ` · ${input.terrariumTier}` : ''}${typeof input.turnsCompleted === 'number' ? ` · ${input.turnsCompleted} turns` : ''}`,
  ];

  const price = formatUsageCost(formatCostRef(input), requests, input.unpricedRequests);
  const pricePart = price === '—' ? 'price unavailable' : price + ' ref';
  const missingPart = input.unpricedRequests ? ' · ' + input.unpricedRequests + ' unpriced' : '';
  const cachePart =
    typeof input.cacheHitRate === 'number' && Number.isFinite(input.cacheHitRate)
      ? ` · ${formatPercent(input.cacheHitRate, { isRatio: input.cacheHitRate <= 1 })} cache hit`
      : '';
  lines.push(
    `- **Usage**: ${formatCompactTokens(totalTokens)} tokens · ${requests} requests · ${pricePart}${missingPart}${cachePart}`,
  );

  const q5 = typeof input.quota5hRemainingPct === 'number' ? `${Math.round(input.quota5hRemainingPct)}%` : null;
  const q7 = typeof input.quota7dRemainingPct === 'number' ? `${Math.round(input.quota7dRemainingPct)}%` : null;
  if (q5 || q7) {
    const parts = [q5 ? `5h ${q5} remaining` : null, q7 ? `7d ${q7} remaining` : null].filter(Boolean);
    lines.push(`- **Quota Headroom**: ${parts.join(' · ')}`);
  } else if (input.quotaSummary?.trim()) {
    lines.push(`- **Quota Headroom**: ${input.quotaSummary.trim()}`);
  }

  if (input.topModels && input.topModels.length > 0) {
    lines.push('', '## Top Models');
    for (const item of input.topModels.slice(0, 5)) {
      const meta: string[] = [];
      if (typeof item.requests === 'number') meta.push(`${item.requests} reqs`);
      if (typeof item.tokens === 'number') meta.push(`${formatCompactTokens(item.tokens)} tok`);
      if (typeof item.costUsd === 'number') {
        meta.push(formatUsageCost(formatCurrency(item.costUsd), item.requests ?? 0, item.unpricedRequests));
      }
      lines.push(`- ${item.model}${meta.length ? ` (${meta.join(' · ')})` : ''}`);
    }
  }

  if (input.activeSessions && input.activeSessions.length > 0) {
    lines.push('', '## Active Sessions');
    for (const sess of input.activeSessions.slice(0, 6)) {
      const meta: string[] = [];
      if (sess.source) meta.push(sess.source);
      if (sess.model) meta.push(sess.model);
      if (typeof sess.ctxPct === 'number') meta.push(`ctx ${Math.round(sess.ctxPct)}%`);
      const title = sess.title.trim() || 'Untitled Session';
      lines.push(`- ${title}${meta.length ? ` — ${meta.join(' · ')}` : ''}`);
    }
  }

  return `${lines.join('\n')}\n`;
}
