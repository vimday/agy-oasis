/**
 * Structured, single-line actionable background-task summaries for desktop companion bubbles.
 * Keeps urgent alerts (`waiting`, `error`, long-running `done`) concise (<= 64 chars) so clicking
 * the companion pill jumps straight to the triggering Antigravity session.
 */

export interface PetActionSummaryInput {
  readonly kind: 'waiting' | 'error' | 'done';
  readonly isZh: boolean;
  readonly toolName?: string | null;
  readonly errorText?: string | null;
  readonly sessionTitle?: string | null;
  readonly taskDurationSec?: number | null;
}

const MAX_BUBBLE_CHARS = 64;

function cleanSingleLine(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function clampText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  if (maxLen <= 1) return text.slice(0, maxLen);
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

function shortToolName(raw: string | null | undefined): string {
  const cleaned = cleanSingleLine(raw);
  if (!cleaned) return '';
  // Strip verbose MCP prefixes like `mcp_server_tool` to keep the readable action name
  const parts = cleaned.split(/[/:]/).filter(Boolean);
  const tail = parts[parts.length - 1] ?? cleaned;
  return clampText(tail.replace(/^mcp_[a-z0-9-]+_/i, ''), 26);
}

export function formatShortDurationSec(rawSec: number | null | undefined): string {
  if (typeof rawSec !== 'number' || !Number.isFinite(rawSec) || rawSec < 1) return '';
  const sec = Math.round(rawSec);
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

export function formatPetActionSummary(input: PetActionSummaryInput): string {
  const { kind, isZh } = input;
  const tool = shortToolName(input.toolName);
  const title = clampText(cleanSingleLine(input.sessionTitle), 26);
  const err = clampText(cleanSingleLine(input.errorText), 36);
  const dur = formatShortDurationSec(input.taskDurationSec);

  if (kind === 'waiting') {
    const subject = tool || title;
    const prefix = isZh ? '⏳ 等待确认' : '⏳ Approval';
    if (subject) return clampText(`${prefix} · ${subject}`, MAX_BUBBLE_CHARS);
    return isZh ? '⏳ 等待确认 · 点击切回会话' : '⏳ Approval needed · Click to focus';
  }

  if (kind === 'error') {
    const prefix = isZh ? '⚠ 报错' : '⚠ Error';
    const detail = err && err.toLowerCase() !== 'error' ? err : (tool || title);
    if (detail) return clampText(`${prefix} · ${detail}`, MAX_BUBBLE_CHARS);
    return isZh ? '⚠ 任务报错 · 点击查看' : '⚠ Task error · Click to inspect';
  }

  const subject = title || tool;
  const prefix = isZh ? '✓ 完成' : '✓ Done';
  const suffix = dur ? ` (${dur})` : '';
  if (subject) return clampText(`${prefix} · ${subject}${suffix}`, MAX_BUBBLE_CHARS);
  return clampText(
    isZh ? `✓ 后台任务完成${suffix}` : `✓ Background task done${suffix}`,
    MAX_BUBBLE_CHARS,
  );
}
