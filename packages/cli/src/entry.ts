import { realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol';
import {
  cmdDoctor,
  cmdInstallScript,
  cmdJournal,
  cmdLocale,
  cmdPacks,
  cmdPiano,
  cmdRecap,
  cmdScene,
  cmdStatus,
  cmdTheme,
  cmdTui,
  cmdUsage,
  cmdValidate,
  type CliIo,
} from './commands.js';

const HELP_TEXT = `agy-oasis v${OASIS_PROTOCOL_VERSION} — Oasis System for Antigravity

Usage: agy-oasis <command> [options]

Commands:
  status [--json]                          Compact statusline for tmux/zsh/Ghostty
  tui [--once]                             Interactive ANSI dashboard (orb/ctx/quota)
  scene [zen|studio|stage]                 Show or switch progressive scene preset
  locale [auto|en|zh-CN|...]               Show or set effective UI language
  piano [melody|keymap|repeat|queue|piano|spectrum|pulse|spacewalk|cyberpunk|off|<track>|mute|unmute]
                                           Configure piano/visualizer
  theme [list|<preset>|host-on|host-off]   Inspect/select theme preset (7 OKLCH) or opt-in
  recap [--json]                           Daily focus & today's telemetry recap (Markdown)
  usage [--days N] [--json]                Multi-source App+CLI token & cost summary
  journal [--days N] [--json]              Daily Focus Chronometer & Terrarium journal
  packs                                    List/validate Oasis Open Packs
  install                                  Install agy-oasis plugin to ~/.gemini/config/plugins/
  uninstall [--purge]                      Uninstall agy-oasis plugin cleanly
  doctor [--verbose] [--json]              Run runtime, DB, CDP, hook, and live diagnostics
  validate [dir] [--json]                  Validate plugin manifest & strict schema
`;

export async function runCli(
  argv: string[],
  io: CliIo = {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    env: process.env,
  },
): Promise<number> {
  const flags = new Set<string>();
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === '--days' && i + 1 < argv.length) {
      positional.push(token, argv[++i]!);
    } else if (token.startsWith('--days=')) {
      positional.push('--days', token.slice('--days='.length));
    } else if (token.startsWith('-')) {
      flags.add(token);
    } else {
      positional.push(token);
    }
  }

  const [cmd = 'help', ...rest] = positional;
  if (flags.has('--version') || flags.has('-v') || cmd === 'version') {
    if (cmd === 'help' || cmd === 'version') {
      io.stdout(`${OASIS_PROTOCOL_VERSION}\n`);
      return 0;
    }
    if (cmd === 'doctor') flags.add('--verbose');
  }
  if (flags.has('--help') || flags.has('-h') || cmd === 'help') {
    io.stdout(HELP_TEXT);
    return 0;
  }

  switch (cmd) {
    case 'status':
      return cmdStatus(flags, io);
    case 'tui':
      return cmdTui(flags, io);
    case 'scene':
      return cmdScene(rest, flags, io);
    case 'locale':
      return cmdLocale(rest, flags, io);
    case 'piano':
      return cmdPiano(rest, flags, io);
    case 'theme':
      return cmdTheme(rest, flags, io);
    case 'recap':
      return cmdRecap(flags, io);
    case 'usage':
      return cmdUsage(rest, flags, io);
    case 'journal':
      return cmdJournal(rest, flags, io);
    case 'packs':
      return cmdPacks(rest, flags, io);
    case 'install':
      return cmdInstallScript('install', rest, io);
    case 'uninstall': {
      const forwardArgs = [...rest];
      if (flags.has('--purge')) {
        forwardArgs.push(process.platform === 'win32' ? '-Purge' : '--purge');
      }
      return cmdInstallScript('uninstall', forwardArgs, io);
    }
    case 'doctor':
      return cmdDoctor(flags, io);
    case 'validate':
      return cmdValidate(rest, flags, io);
    default:
      io.stderr(`Unknown command: ${cmd}\n\n${HELP_TEXT}`);
      return 1;
  }
}

export function isCliDirectEntry(argv1 = process.argv[1] ?? '', metaUrl = import.meta.url): boolean {
  if (!argv1) return false;
  const rawBase = basename(argv1);
  if (rawBase === 'agy-oasis' || rawBase === 'agy-oasis.mjs') return true;
  try {
    const resolvedArg = realpathSync(argv1);
    const resolvedSelf = realpathSync(fileURLToPath(metaUrl));
    if (resolvedArg === resolvedSelf) return true;
    const resolvedBase = basename(resolvedArg);
    if (resolvedBase === 'agy-oasis' || resolvedBase === 'agy-oasis.mjs') return true;
  } catch {
    // Fallback to basename check when path cannot be stat'd
  }
  return rawBase === 'entry.js' || rawBase === 'entry.ts';
}

if (isCliDirectEntry()) {
  void runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
}
