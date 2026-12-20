import { stripVTControlCharacters } from 'node:util';
import { formatDurationMinutes, type ScenePreset } from '@agy-oasis/protocol';

export interface TuiState {
  scene: ScenePreset;
  telemetryEnabled?: boolean;
  focusEnabled?: boolean;
  muted: boolean;
  daemonAlive: boolean;
  orbState: string;
  ctxPct: number | null;
  quota5hPct: number | null;
  quota7dPct: number | null;
  activeSessions: number;
  focusMinutes: number;
  dailyGoalMinutes: number;
  terrariumStage: number;
  recentEvents: Array<{ event: string; tool?: string; ts: number }>;
}

const ORB_FRAMES: Record<string, string[]> = {
  idle: ['◌', '◌'],
  solving: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
  searching: ['◐', '◓', '◑', '◒'],
  working: ['⣾', '⣽', '⣻', '⢿', '⡿', '⣟', '⣯', '⣷'],
  composing: ['◴', '◷', '◶', '◵'],
  connecting: ['◜', '◠', '◝', '◞', '◡', '◟'],
  waiting: ['◎', '○'],
};

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const wideCell = /[\p{Emoji_Presentation}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\ufe0f\uff01-\uff60\uffe0-\uffe6]/u;

export function stripAnsi(text: string): string {
  return stripVTControlCharacters(text);
}

// One terminal row per hook, even when a tool name contains escapes, line breaks or emoji.
export function cell(text: string, width: number): string {
  if (width <= 0) return '';
  const clean = stripAnsi(text).replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, ' ');
  if (/^[\x20-\x7e]*$/.test(clean)) {
    return clean.length > width ? clean.slice(0, width - 1) + '…' : clean.padEnd(width);
  }
  let result = '';
  let used = 0;
  for (const { segment, index } of graphemes.segment(clean)) {
    const size = wideCell.test(segment) ? 2 : /^\p{M}+$/u.test(segment) ? 0 : 1;
    if (used + size > width || (used + size === width && index + segment.length < clean.length)) {
      return result + '…' + ' '.repeat(Math.max(0, width - used - 1));
    }
    used += size;
    result += segment;
  }
  return result + ' '.repeat(width - used);
}

export interface TuiOptions {
  columns?: number;
  rows?: number;
  color?: boolean;
  interactive?: boolean;
}

export function renderTuiFrame(state: TuiState, tick = 0, options: TuiOptions = {}): string {
  const width = Math.min(58, Math.max(1, Math.floor(options.columns || 58)));
  const rows = Math.max(1, Math.floor(options.rows || 24));
  const interactive = options.interactive ?? true;
  const color = (s: string, style: string) => options.color === false ? s : `\x1b[${style}m${s}\x1b[0m`;
  const pct = (n: number | null) => n === null || !Number.isFinite(n) ? null : Math.min(100, Math.max(0, Math.round(n)));
  const scene = state.scene.toUpperCase();
  const daemon = state.daemonAlive ? 'LIVE' : 'CLI';
  const sound = state.muted ? 'Muted' : 'Sound on';
  const minutes = formatDurationMinutes(state.focusMinutes);
  const goal = formatDurationMinutes(state.dailyGoalMinutes);
  const enabled = state.telemetryEnabled !== false;
  const mode = enabled && Object.hasOwn(ORB_FRAMES, state.orbState) ? state.orbState : 'idle';
  const frames = ORB_FRAMES[mode];
  const glyph = frames[tick % frames.length] ?? '◌';
  const values = [pct(state.ctxPct), pct(state.quota5hPct), pct(state.quota7dPct)];
  const percent = (v: number | null) => v === null ? '—' : `${v}%`;

  const focus = state.focusEnabled === false ? 'Off' : `${minutes} / ${goal}`;
  if (width < 26 || rows < 10) {
    const room = rows - Number(interactive);
    const header = width >= 26 ? `OASIS  ${scene}  ${daemon}  ${sound}` : `${scene}  ${daemon}`;
    const quotas = `5h ${percent(values[1])}  7d ${percent(values[2])}`;
    const context = `Ctx ${percent(values[0])}`;
    const lines = enabled ? [
      header,
      width >= 22 ? `${context}  ${mode}` : context,
      ...(width < quotas.length ? [`5h ${percent(values[1])}`, `7d ${percent(values[2])}`] : [quotas]),
      `Focus ${focus.replaceAll(' ', '')}`,
      ...(width < 22 ? [mode] : []),
      ...(width < 26 ? [sound] : []),
    ] : [header, 'Telemetry off', ...(width < 26 ? [sound] : [])];
    const shown = lines.slice(0, room);
    if (interactive) shown.push(width < 22 ? 'q Quit  m Sound' : 'q Quit  m Sound  1–3');
    return shown.map((s) => cell(s, width).trimEnd()).join('\n');
  }

  const inner = width - 4;
  const narrow = width < 42;
  const border = (left: string, right: string) => color(left + '─'.repeat(width - 2) + right, '2');
  const rail = color('│', '2');
  const row = (body: string) => `${rail} ${body} ${rail}`;
  const pair = (left: string, right: string, style = '1') =>
    row(cell(left, inner - right.length - 1) + ' ' + color(right, style));
  const metric = (label: string, n: number | null, accent: string, warning: boolean) => {
    const barWidth = inner - 19;
    const value = percent(n).padStart(4);
    if (n === null) return pair(label, 'No data', '2');
    if (barWidth < 5) return pair(label, value, warning ? '1;33' : '1');
    const used = Math.round(n * barWidth / 100);
    const bar = color('━'.repeat(used), warning ? '33' : accent) + color('─'.repeat(barWidth - used), '2');
    return row(label.padEnd(13) + bar + '  ' + color(value, warning ? '1;33' : '1'));
  };
  const sessions = `${state.activeSessions} active${narrow ? '' : state.activeSessions === 1 ? ' session' : ' sessions'}`;
  const soundText = width < 32 && !state.muted ? 'Sound' : sound;
  const lines = [
    border('╭', '╮'),
    row(color(cell(`OASIS ${glyph} ${mode}`, inner - daemon.length), '1;36') + color(daemon, state.daemonAlive ? '32' : '2')),
    pair(enabled ? `${scene}  ${sessions}` : scene, soundText, '2'),
    border('├', '┤'),
  ];
  if (!enabled) {
    lines.push(pair('Telemetry', 'Off', '2'));
  } else {
    if (values.every((v) => v === null)) {
      lines.push(pair('Context & quota', '—', '2'));
    } else {
      lines.push(
        metric('Context used', values[0], '36', (values[0] ?? 0) >= 80),
        metric('5h left', values[1], '32', (values[1] ?? 100) <= 20),
        metric('7d left', values[2], '34', (values[2] ?? 100) <= 20),
      );
    }
    const focusText = focus.length > inner - 6 ? focus.replaceAll(' ', '') : focus;
    const label = narrow || state.focusEnabled === false ? 'Focus' :
      width < 50 ? 'Focus today' : `Focus  ·  Terrarium ${state.terrariumStage}/5`;
    lines.push(pair(label, focusText));
  }
  const available = rows - lines.length - 1 - Number(interactive);
  if (available >= 3 && state.telemetryEnabled !== false) {
    lines.push(border('├', '┤'), row(color(cell('Recent activity', inner), '2')));
    if (!state.recentEvents.length) {
      const prompt = !narrow && !state.activeSessions && state.ctxPct === null;
      lines.push(row(cell(prompt ? 'Start a chat in Antigravity or agy.' : 'No hook events yet', inner)));
    }
    for (const ev of state.recentEvents.slice(0, Math.min(4, available - 2))) {
      const date = new Date(ev.ts);
      const time = Number.isFinite(date.getTime()) ? date.toTimeString().slice(0, 8) : '--:--:--';
      const stamp = narrow ? time.slice(0, 5) : time;
      const label = ev.tool ? `${ev.event} · ${ev.tool}` : ev.event;
      lines.push(row(color(stamp, '2') + '  ' + cell(label, inner - stamp.length - 2)));
    }
  }
  lines.push(border('╰', '╯'));
  if (interactive) {
    const keys = width >= 52
      ? '1 Zen  2 Studio  3 Stage  m Sound  r Refresh  q Quit'
      : width >= 30
        ? '1–3 Scene  m Sound  r  q Quit'
        : '1–3 Scene  m Sound  q Quit';
    lines.push(color(keys, '2'));
  }
  return lines.join('\n');
}

export interface LiveTuiController {
  loadState: () => Promise<TuiState> | TuiState;
  onScene: (scene: ScenePreset) => Promise<void> | void;
  onToggleMute: () => Promise<void> | void;
  once?: boolean;
  color?: boolean;
  stdout?: Pick<NodeJS.WriteStream, 'write' | 'isTTY'>
    & Partial<Pick<NodeJS.WriteStream, 'columns' | 'rows' | 'on' | 'off'>>;
  stdin?: NodeJS.ReadStream;
  env?: NodeJS.ProcessEnv;
}

export async function runLiveTui(ctrl: LiveTuiController): Promise<void> {
  const out = ctrl.stdout ?? process.stdout;
  const input = ctrl.stdin ?? process.stdin;
  const env = ctrl.env ?? process.env;
  const interactive = !ctrl.once && Boolean(out.isTTY && input.isTTY) && env.TERM !== 'dumb';
  const render = (state: TuiState, tick: number) => renderTuiFrame(state, tick, {
    columns: out.columns, rows: interactive ? out.rows : undefined, interactive,
    color: Boolean(out.isTTY && (input.isTTY || ctrl.once) && env.TERM !== 'dumb' && !env.NO_COLOR && ctrl.color !== false),
  });
  if (!interactive) {
    out.write(render(await ctrl.loadState(), 0) + '\n');
    return;
  }

  let tick = 0;
  let running = true;
  let previous = '';
  let pending = Promise.resolve();
  let queued = 0;
  const wasRaw = input.isRaw;
  const wasFlowing = input.readableFlowing;
  await new Promise<void>((resolve, reject) => {
    const finish = () => {
      if (!running) return;
      running = false;
      clearInterval(timer);
      out.off?.('resize', onResize);
      input.off('data', onData);
      input.off('end', finish);
      input.off('close', finish);
      process.off('SIGINT', finish);
      process.off('SIGTERM', finish);
      try { input.setRawMode(Boolean(wasRaw)); } catch {}
      if (wasFlowing !== true) input.pause();
      out.write('\x1b[?25h\x1b[?1049l');
      // The caller may close the database as soon as runLiveTui returns.
      pending.then(resolve, reject);
    };

    const draw = (action?: () => Promise<void> | void) => {
      if (!running || (queued && !action)) return;
      queued++;
      pending = pending.then(async () => {
        if (!running) return;
        if (action) await action();
        if (!running) return;
        const state = await ctrl.loadState();
        if (!running) return;
        const frame = render(state, tick++);
        if (frame !== previous) out.write('\x1b[H\x1b[2K' + frame.replaceAll('\n', '\r\n\x1b[2K') + '\x1b[J');
        previous = frame;
      }).finally(() => { queued--; });
      void pending.catch(finish);
    };

    const onResize = () => { previous = ''; draw(); };
    const onData = (chunk: string | Buffer) => {
      const key = chunk.toString();
      if (key === 'q' || key === '\u0003') finish();
      else if (key === 'r') draw(() => { previous = ''; });
      else if (key === 'm') draw(() => ctrl.onToggleMute());
      else if (key === '1' || key === '2' || key === '3') {
        const scene = (['zen', 'studio', 'stage'] as const)[Number(key) - 1];
        draw(() => ctrl.onScene(scene));
      }
    };
    input.setRawMode(true);
    const timer = setInterval(draw, 1000);
    out.on?.('resize', onResize);
    input.on('data', onData);
    input.once('end', finish);
    input.once('close', finish);
    process.once('SIGINT', finish);
    process.once('SIGTERM', finish);
    input.resume();
    out.write('\x1b[?1049h\x1b[?25l');
    draw();
  });
}
