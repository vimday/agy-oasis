import type { StoredFocusDaily } from '@agy-oasis/store';
import { formatDateKey } from './focus-calendar.js';

type Hour = StoredFocusDaily['hourly'][string];

export function focusHour(day: StoredFocusDaily, date: Date): Hour {
  const key = day.dateKey + '-' + String(date.getHours()).padStart(2, '0');
  return day.hourly[key] ??= {
    keystrokes: 0, typedChars: 0, inputTokens: 0, cacheTokens: 0, outputTokens: 0, activeSeconds: 0, turns: 0,
  };
}

// Multiple live signals can describe the same time. Keep disjoint whole-second
// spans per hour, leaving totals from older journals (which have no spans) intact.
function includeSpan(hour: Hour, start: number, end: number): number {
  const spans = hour.activeSpans ??= [];
  let at = 0;
  while (at < spans.length && spans[at][1] < start) ++at;
  let removed = 0, i = at;
  while (i < spans.length && spans[i][0] <= end) {
    const [a, b] = spans[i++];
    start = Math.min(start, a);
    end = Math.max(end, b);
    removed += b - a;
  }
  spans.splice(at, i - at, [start, end]);
  return end - start - removed;
}

export function creditActivity(
  getDay: (key: string) => StoredFocusDaily, nowMs: number, previousMs: number | null, isolatedSeconds: number,
): void {
  const end = Math.floor(nowMs / 1000);
  if (previousMs !== null && nowMs < previousMs && previousMs - nowMs <= 300_000) return;
  // A gap beyond the heartbeat is not evidence of sustained activity. An
  // isolated event just after midnight must not create a streak for yesterday.
  const start = previousMs !== null && nowMs >= previousMs && nowMs - previousMs <= 300_000
    ? Math.floor(previousMs / 1000)
    : Math.max(end - isolatedSeconds, new Date(nowMs).setHours(0, 0, 0, 0) / 1000);
  for (let t = start; t < end;) {
    const d = new Date(t * 1000);
    const until = Math.min(end, t + 3600 - d.getMinutes() * 60 - d.getSeconds());
    const day = getDay(formatDateKey(d));
    const hour = focusHour(day, d);
    const extra = includeSpan(hour, t, until);
    day.activeSeconds += extra;
    hour.activeSeconds += extra;
    t = until;
  }
}
