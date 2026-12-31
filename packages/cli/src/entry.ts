import { realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSourceKindSchema, DesktopPetSizeSchema, DesktopPetStyleSchema, DesktopPetTemperamentSchema, OASIS_PROTOCOL_VERSION, UpdateChannelSchema } from '@agy-oasis/protocol';
import {
  cmdDoctor,
  cmdInstallScript,
  cmdJournal,
  cmdLocale,
  cmdPacks,
  cmdPet,
  cmdPiano,
  cmdRecap,
  cmdRelaunch,
  cmdScene,
  cmdStatus,
  cmdTheme,
  cmdTui,
  cmdUpdate,
  cmdUsage,
  cmdValidate,
  type CliIo,
} from './commands.js';
import { cmdSearch } from './commands-search.js';
import { commandHelp, getCommand, overviewHelp, renderCompletionScript } from './usage.js';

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
    if (
      option === '--days' || option === '--source' || option === '--by' || option === '--scope' || option === '--limit' ||
      option === '--channel' || option === '--size' || option === '--style' || option === '--temperament' || option === '--anchor' ||
      option === '--id' || option === '--name' || option === '--physics' || option === '--blend' ||
      option === '--mode' || option === '--dir'
    ) {
      if (values.has(option)) duplicate = option;
      flags.add(option);
      const nextTok = argv[i + 1];
      const takeNext = nextTok !== undefined && (!nextTok.startsWith('-') || (option === '--days' && /^-\d/.test(nextTok)));
      const value = token !== option ? token.slice(option.length + 1)
        : takeNext ? argv[++i]! : '';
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
  const columns = io.terminal?.columns || Number(io.env?.COLUMNS) || 80;
  const help = flags.has('--help') || flags.has('-h') || positional[0] === 'help';
  if (positional[0] === 'help') positional.shift();
  const [cmd, ...rest] = positional;
  if (!cmd && (help || argv.length === 0)) {
    io.stdout(overviewHelp(columns));
    return 0;
  }
  const command = getCommand(cmd);
  if (!command) {
    const problem = cmd ? `Unknown command: ${cmd}` : `Expected a command before ${argv[0]}`;
    io.stderr(`${problem}\nRun agy-oasis --help to see available commands.\n`);
    return 1;
  }
  if (help) {
    io.stdout(commandHelp(cmd, command, columns));
    return 0;
  }
  const invalid = (message: string): number => {
    io.stderr(`${message}\nRun agy-oasis ${cmd} --help for options.\n`);
    return 1;
  };
  for (const flag of flags) {
    if (flag === '--no-color') continue;
    if (cmd === 'doctor' && (flag === '-v' || flag === '-V')) continue;
    if (!command.flags.includes(flag)) return invalid(`Unknown option for ${cmd}: ${flag}`);
  }
  const maxArgs = cmd === 'pet' ? (rest[0] === 'say' || rest[0] === 'chat' ? 32 : 2)
    : cmd === 'search' ? 16
      : cmd === 'theme' && ['font', 'fonts', 'prose', 'grain', 'headings', 'native-export'].includes(rest[0] ?? '') ? 3
        : cmd === 'piano' && rest[0] === 'ambient' ? 2
          : cmd === 'packs' ? 2 : command.argument ? 1 : 0;
  if (rest.length > maxArgs) return invalid(`Unexpected argument: ${rest[maxArgs]}`);
  if (command.choices && rest.length && !command.choices.includes(rest[0]) && !(cmd === 'pet' && rest[0]!.startsWith('custom:'))) {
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
    if (key === '--channel' && !UpdateChannelSchema.safeParse(value).success) {
      return invalid('Choose --channel stable or --channel beta.');
    }
    if (key === '--size' && !DesktopPetSizeSchema.safeParse(value).success) {
      return invalid(`Choose --size ${DesktopPetSizeSchema.options.join(', ')}.`);
    }
    if (key === '--style' && !DesktopPetStyleSchema.safeParse(value).success) {
      return invalid(`Choose --style ${DesktopPetStyleSchema.options.join(', ')}.`);
    }
    if (key === '--temperament' && !DesktopPetTemperamentSchema.safeParse(value).success) {
      return invalid(`Choose --temperament ${DesktopPetTemperamentSchema.options.join(', ')}.`);
    }
    if (key === '--anchor' && value !== 'bottomRight' && value !== 'bottomLeft' && value !== 'topRight') {
      return invalid('Choose --anchor bottomRight, bottomLeft, or topRight.');
    }
    if (key === '--scope' && !['all', 'transcript', 'artifact', 'code', 'command'].includes(value)) {
      return invalid('Choose --scope all, transcript, artifact, code, or command.');
    }
    if (key === '--limit') {
      const n = Number(value);
      if (!/^\d+$/.test(value) || n < 1 || n > 100) return invalid('Pass --limit between 1 and 100.');
    }
    if (key === '--mode' && value !== 'dark' && value !== 'light' && value !== 'both') {
      return invalid('Choose --mode dark, light, or both.');
    }
    if (key === '--dir' && !value.trim()) return invalid('Pass a target directory after --dir.');
    rest.push(key, value);
  }

  const runIo: CliIo = flags.has('--no-color')
    ? { ...io, env: { ...(io.env ?? process.env), NO_COLOR: '1' } }
    : io;

  switch (cmd) {
    case 'status':
      return cmdStatus(flags, runIo);
    case 'tui':
      return cmdTui(flags, runIo);
    case 'scene':
      return cmdScene(rest, flags, runIo);
    case 'locale':
      return cmdLocale(rest, flags, runIo);
    case 'piano':
      return cmdPiano(rest, flags, runIo);
    case 'pet':
      return cmdPet(rest, flags, runIo);
    case 'theme':
      return cmdTheme(rest, flags, runIo);
    case 'recap':
      return cmdRecap(flags, runIo);
    case 'search':
      return cmdSearch(rest, flags, runIo);
    case 'usage':
      return cmdUsage(rest, flags, runIo);
    case 'journal':
      return cmdJournal(rest, flags, runIo);
    case 'packs':
      return cmdPacks(rest, flags, runIo);
    case 'install':
      return cmdInstallScript('install', rest, runIo);
    case 'uninstall': {
      const forwardArgs = [...rest];
      if (flags.has('--purge')) {
        forwardArgs.push(process.platform === 'win32' ? '-Purge' : '--purge');
      }
      return cmdInstallScript('uninstall', forwardArgs, runIo);
    }
    case 'doctor':
      return cmdDoctor(flags, runIo);
    case 'relaunch':
      return cmdRelaunch(rest, flags, runIo);
    case 'update':
      return cmdUpdate(rest, flags, runIo);
    case 'validate':
      return cmdValidate(rest, flags, runIo);
    case 'completion': {
      const shell = rest[0];
      if (shell !== 'zsh' && shell !== 'bash' && shell !== 'fish') {
        return invalid('Choose a shell: zsh, bash, or fish.');
      }
      runIo.stdout(renderCompletionScript(shell));
      return 0;
    }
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
