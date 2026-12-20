import { realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSourceKindSchema, OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol';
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
import { commandHelp, getCommand, overviewHelp } from './usage.js';

export async function runCli(
  argv: string[],
  io: CliIo = {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    env: process.env,
    terminal: process.stdout,
  },
): Promise<number> {
  const flags = new Set<string>();
  const positional: string[] = [];
  const values = new Map<string, string>();
  let duplicate: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    const option = token.split('=', 1)[0];
    if (option === '--days' || option === '--source' || option === '--by') {
      if (values.has(option)) duplicate = option;
      flags.add(option);
      const value = token !== option ? token.slice(option.length + 1)
        : argv[i + 1]?.startsWith('-') ? '' : argv[++i] ?? '';
      values.set(option, value);
    } else if (token.startsWith('-')) {
      flags.add(token);
    } else {
      positional.push(token);
    }
  }

  if (flags.has('--version') || (flags.has('-v') && positional[0] !== 'doctor') || positional[0] === 'version') {
    io.stdout(`${OASIS_PROTOCOL_VERSION}\n`);
    return 0;
  }
  const help = flags.has('--help') || flags.has('-h') || positional[0] === 'help';
  if (positional[0] === 'help') positional.shift();
  const [cmd, ...rest] = positional;
  if (!cmd && (help || argv.length === 0)) {
    io.stdout(overviewHelp());
    return 0;
  }
  const command = getCommand(cmd);
  if (!command) {
    const problem = cmd ? `Unknown command: ${cmd}` : `Expected a command before ${argv[0]}`;
    io.stderr(`${problem}\nRun agy-oasis --help to see available commands.\n`);
    return 1;
  }
  if (help) {
    io.stdout(commandHelp(cmd, command));
    return 0;
  }
  const invalid = (message: string): number => {
    io.stderr(`${message}\nRun agy-oasis ${cmd} --help for options.\n`);
    return 1;
  };
  for (const flag of flags) {
    if (cmd === 'doctor' && (flag === '-v' || flag === '-V')) continue;
    if (!command.flags.includes(flag)) return invalid(`Unknown option for ${cmd}: ${flag}`);
  }
  const maxArgs = cmd === 'packs' ? 2 : command.argument ? 1 : 0;
  if (rest.length > maxArgs) return invalid(`Unexpected argument: ${rest[maxArgs]}`);
  if (command.choices && rest.length && !command.choices.includes(rest[0])) {
    return invalid(`Invalid ${cmd} option: ${rest[0]}`);
  }
  if (duplicate) return invalid(`Pass ${duplicate} only once.`);
  if (flags.has('--today') && flags.has('--days')) return invalid('Choose --today or --days N.');
  for (const [key, value] of values) {
    if (key === '--days') {
      const n = Number(value);
      if (!/^\d+$/.test(value) || n < 1 || !Number.isSafeInteger(n * 86_400_000) || n > 100_000_000) {
        return invalid('Pass a positive whole number, for example --days 7.');
      }
    }
    if (key === '--source' && !DataSourceKindSchema.safeParse(value).success) {
      return invalid(`Choose a source from ${DataSourceKindSchema.options.join(', ')}.`);
    }
    if (key === '--by' && value !== 'model' && value !== 'source') return invalid('Choose --by model or --by source.');
    rest.push(key, value);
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
      return invalid(`Unknown command: ${cmd}`);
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
