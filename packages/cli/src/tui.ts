import { formatDurationMinutes, type ScenePreset } from '@agy-oasis/protocol';

export interface TuiState {
  scene: ScenePreset;
  muted: boolean;
  daemonAlive: boolean;
  orbState: string;
  ctxPct: number;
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

const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*m/g;
const INNER_WIDTH = 56;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, '');
}

function boxRow(content: string, borderColor: string, reset: string): string {
  const vis = stripAnsi(content).length;
  const pad = Math.max(0, INNER_WIDTH - vis);
  return `${borderColor}│${reset}${content}${' '.repeat(pad)}${borderColor}│${reset}`;
}

function renderBar(pct: number, width = 18): string {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const filled = Math.round((clamped / 100) * width);
  return `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, width - filled))} ${String(clamped).padStart(3)}%`;
}

export function renderTuiFrame(state: TuiState, tick = 0): string {
  const frames = ORB_FRAMES[state.orbState] ?? ORB_FRAMES.idle;
  const glyph = frames[tick % frames.length] ?? '◌';
  const dim = '\x1b[2m';
  const bold = '\x1b[1m';
  const teal = '\x1b[36m';
  const green = '\x1b[32m';
  const yellow = '\x1b[33m';
  const reset = '\x1b[0m';

  const statusColor = state.daemonAlive ? green : yellow;
  const q5 = state.quota5hPct === null ? 'Team/N/A' : renderBar(state.quota5hPct, 14);
  const q7 = state.quota7dPct === null ? 'Team/N/A' : renderBar(state.quota7dPct, 14);
  const focusPct = Math.round((state.focusMinutes / Math.max(1, state.dailyGoalMinutes)) * 100);
  const hLine = '─'.repeat(INNER_WIDTH);

  const lines = [
    `${teal}╭${hLine}╮${reset}`,
    boxRow(` ${bold}OASIS${reset} ${teal}${glyph}${reset}  Scene: ${bold}${state.scene.toUpperCase()}${reset}  Audio: ${state.muted ? 'MUTED' : 'ON'}  Daemon: ${statusColor}${state.daemonAlive ? 'LIVE' : 'CLI'}${reset}`, teal, reset),
    `${teal}├${hLine}┤${reset}`,
    boxRow(` State   : ${bold}${state.orbState.padEnd(14)}${reset} Active Sessions: ${state.activeSessions}`, teal, reset),
    boxRow(` Context : ${renderBar(state.ctxPct, 22)}`, teal, reset),
    boxRow(` 5h Quota: ${q5}`, teal, reset),
    boxRow(` 7d Quota: ${q7}`, teal, reset),
    boxRow(` Focus   : ${formatDurationMinutes(state.focusMinutes)} / ${formatDurationMinutes(state.dailyGoalMinutes)} (${focusPct}%) · Stage ${state.terrariumStage}`, teal, reset),
    `${teal}├${hLine}┤${reset}`,
    boxRow(` ${dim}Recent Activity${reset}`, teal, reset),
  ];

  const recent = state.recentEvents.slice(0, 4);
  if (recent.length === 0) {
    lines.push(boxRow(` ${dim}  No recent hook events recorded yet.${reset}`, teal, reset));
  } else {
    for (const ev of recent) {
      const label = `${ev.event}${ev.tool ? ` (${ev.tool})` : ''}`.slice(0, 40).padEnd(40);
      const d = new Date(ev.ts);
      const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      lines.push(boxRow(`   ${label} ${dim}${time}${reset}`, teal, reset));
    }
  }

  lines.push(`${teal}╰${hLine}╯${reset}`);
  lines.push(`${dim}Keys: [1] Zen  [2] Studio  [3] Stage  [m] Mute  [q] Quit${reset}`);
  return lines.join('\n');
}

export interface LiveTuiController {
  loadState: () => Promise<TuiState> | TuiState;
  onScene: (scene: ScenePreset) => Promise<void> | void;
  onToggleMute: () => Promise<void> | void;
  once?: boolean;
  stdout?: Pick<NodeJS.WriteStream, 'write' | 'isTTY'>;
  stdin?: NodeJS.ReadStream;
}

export async function runLiveTui(ctrl: LiveTuiController): Promise<void> {
  const out = ctrl.stdout ?? process.stdout;
  if (ctrl.once || !out.isTTY) {
    const state = await ctrl.loadState();
    out.write(renderTuiFrame(state, 0) + '\n');
    return;
  }

  let tick = 0;
  let running = true;
  const draw = async () => {
    if (!running) return;
    const state = await ctrl.loadState();
    out.write('\x1b[2J\x1b[H' + renderTuiFrame(state, tick++) + '\n');
  };

  await draw();
  const timer = setInterval(() => void draw(), 1000);
  const input = ctrl.stdin ?? process.stdin;

  await new Promise<void>((resolve) => {
    const onData = (key: string) => {
      if (key === 'q' || key === '\u0003') {
        finish();
      } else if (key === '1') {
        void Promise.resolve(ctrl.onScene('zen')).then(draw).catch(() => {});
      } else if (key === '2') {
        void Promise.resolve(ctrl.onScene('studio')).then(draw).catch(() => {});
      } else if (key === '3') {
        void Promise.resolve(ctrl.onScene('stage')).then(draw).catch(() => {});
      } else if (key === 'm') {
        void Promise.resolve(ctrl.onToggleMute()).then(draw).catch(() => {});
      }
    };

    const finish = () => {
      if (!running) return;
      running = false;
      clearInterval(timer);
      input.off('data', onData);
      process.off('SIGINT', finish);
      process.off('SIGTERM', finish);
      if (input.isTTY) {
        try { input.setRawMode(false); } catch {}
      }
      input.pause();
      resolve();
    };

    if (input.isTTY) {
      try { input.setRawMode(true); } catch {}
    }
    input.resume();
    input.setEncoding('utf8');
    input.on('data', onData);
    process.once('SIGINT', finish);
    process.once('SIGTERM', finish);
  });
}
