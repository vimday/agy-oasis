import type { StoredFocusDaily } from '@agy-oasis/store';

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function hasActivity(day?: StoredFocusDaily): boolean {
  return Boolean(day && (day.activeSeconds > 0 || day.turns > 0 || day.keystrokes > 0 || day.typedChars > 0));
}

export function computeFocusStreakDays(days: ReadonlyMap<string, StoredFocusDaily>, now = new Date()): number {
  const cursor = new Date(now);
  // Yesterday's streak is still in progress until today ends.
  if (!hasActivity(days.get(formatDateKey(cursor)))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (hasActivity(days.get(formatDateKey(cursor)))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Each cell represents one local calendar day, including the gaps between sessions. */
export function buildFocusHeatmap(rows: readonly StoredFocusDaily[], now = new Date()) {
  const days = new Map(rows.map((row) => [row.dateKey, row]));
  let active = false;
  const cells = Array.from({ length: 35 }, (_, i) => {
    const cursor = new Date(now);
    cursor.setDate(cursor.getDate() - (34 - i));
    const date = formatDateKey(cursor);
    const day = days.get(date);
    const turns = day?.turns ?? 0;
    const focusMinutes = Math.round((day?.activeSeconds ?? 0) / 60);
    const worked = hasActivity(day);
    active ||= worked;
    const level = worked ? Math.min(4, Math.max(1, Math.ceil(turns / 10))) : 0;
    return { date, turns, focusMinutes, level: level as 0 | 1 | 2 | 3 | 4 };
  });
  return active ? cells : [];
}
