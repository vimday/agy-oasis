import { sceneHelp } from './scene-guide.js';
import { TELEMETRY_RETENTION_DAYS } from '@agy-oasis/store';
import { generateCompletion, type CompletionShell } from './completion.js';
import {
  AmbientSoundscapeSchema, DataSourceKindSchema, DESKTOP_PET_CHARACTERS, DESKTOP_PET_SIZES, DESKTOP_PET_STYLES, LocaleCodeSchema, OASIS_PROTOCOL_VERSION,
  PianoMelodyLoopModeSchema, PianoMelodyTrackSchema, PianoModeSchema, PianoTypingModeSchema, ScenePresetSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';

export interface Command {
  group: 'Monitor' | 'Customize' | 'Maintain';
  description: string;
  flags: readonly string[];
  argument?: string;
  required?: boolean;
  choices?: readonly string[];
  details?: string;
  synopsis?: string;
}

const json = ['--json'];
const days = ['--days', '--json'];
const pianoOptions = [
  ...PianoTypingModeSchema.options, ...PianoMelodyLoopModeSchema.options,
  ...PianoModeSchema.options, ...PianoMelodyTrackSchema.options, 'ambient', 'mute', 'unmute',
];
const commands: Record<string, Command> = {
  status: { group: 'Monitor', description: 'Print a one-line status for your shell', flags: json },
  tui: {
    group: 'Monitor', description: 'Watch context, quota and recent activity', flags: ['--once', '--no-color'],
    details: [
      sceneHelp(true), '',
      'Press m to toggle sound, r to refresh and q to quit.',
      'Use --once to print a single snapshot. Pipes always receive plain text.',
    ].join('\n'),
  },
  usage: {
    group: 'Monitor', description: 'Review usage and compare costs by model or source',
    flags: [...days, '--today', '--source', '--by', '--compare'],
    synopsis: '[--today | --days N] [--source ID] [--by model|source] [--compare] [--json]',
    details: [
      'Default window is the last 7 × 24 hours. --today starts at local midnight.',
      `Requests are retained for ${TELEMETRY_RETENTION_DAYS} days. For comparisons use --days ${Math.floor(TELEMETRY_RETENTION_DAYS / 2)} or less.`,
      `--source filters one recorded source (${DataSourceKindSchema.options.join(', ')}).`,
      '--by ranks groups by estimated cost, then by token count.',
      '--compare shows the preceding window. For --today it ends at the same',
      'local time yesterday. Cost changes require both periods to be priced.',
      '',
      'agy-oasis usage --today --compare --by model',
      'agy-oasis usage --days 30 --source cli --by model --json',
    ].join('\n'),
  },
  journal: {
    group: 'Monitor', description: 'Check focus time, turns and streaks', flags: days,
    details: 'Include today and the previous N − 1 local days. Defaults to 7 days, up to 3650.',
  },
  recap: { group: 'Monitor', description: 'Print today’s focus recap as Markdown', flags: json },
  search: {
    group: 'Monitor',
    description: 'Search local Antigravity transcripts, artifacts, code and commands',
    argument: 'query',
    flags: ['--scope', '--limit', '--json'],
    details: 'Search local App + CLI session history without cloud calls.\n\n  agy-oasis search "CacheAdvisor" --scope code --limit 10',
  },
  scene: {
    group: 'Customize', description: 'Focus, track work or play. Stage turns on sound.', argument: 'preset', flags: json,
    choices: ScenePresetSchema.options,
    details: [sceneHelp(), '', 'Run scene alone to show the current mode.',
      'Applying a preset again restores its defaults.'].join('\n'),
  },
  piano: {
    group: 'Customize', description: 'Set sound, typing mode or visualizer', argument: 'option', flags: json,
    choices: pianoOptions,
    details: [
      'Sound        mute, unmute',
      'Ambient      ambient: ' + AmbientSoundscapeSchema.options.join(', '),
      'Typing       ' + PianoTypingModeSchema.options.join(', '),
      'Playback     ' + PianoMelodyLoopModeSchema.options.join(', '),
      'Visualizer   ' + PianoModeSchema.options.join(', '),
      'Tracks       ' + PianoMelodyTrackSchema.options.slice(0, 5).join(', '),
      '             ' + PianoMelodyTrackSchema.options.slice(5).join(', '),
      '',
      'Selecting a track switches typing to melody mode.',
    ].join('\n'),
  },
  pet: {
    group: 'Customize',
    description: 'Configure the floating desktop pet, custom atlases, or vector companion',
    argument: 'action [value]',
    choices: ['status', 'on', 'off', 'character', 'style', 'size', 'anchor', 'import', 'list', 'remove', 'say', 'chat', 'poke', 'stroll', 'chase', 'trick', 'dance', 'spin', 'treat', ...DESKTOP_PET_CHARACTERS],
    flags: ['--style', '--size', '--temperament', '--anchor', '--roam', '--no-roam', '--smart-presence', '--no-smart-presence', '--market', '--no-market', '--price-only', '--no-price-only', '--in-app', '--id', '--name', '--physics', '--blend', '--json'],
    synopsis: '[--style auto|...] [--size sm|md|lg|xl] [--temperament quiet|calm|playful] [--anchor bottomRight|...] [--roam|--no-roam] [--smart-presence|--no-smart-presence] [--market|--no-market] [--price-only|--no-price-only] [--in-app] [--id <slug>] [--name <label>] [--physics gentle|playful|lively|still] [--blend crossfade|snap] [--json]',
    details: [
      'Actions      status, on [char], off, character <id>, style <id>, size <sm|md|lg|xl>, anchor <pos>,',
      '             import <path>, list, remove <id>, say <text>, chat [text], poke, stroll, chase, trick, dance, spin, treat',
      'Characters   ' + DESKTOP_PET_CHARACTERS.join(', ') + ', custom:<slug>',
      'Styles       ' + DESKTOP_PET_STYLES.join(', '),
      'Sizes        ' + DESKTOP_PET_SIZES.join(', '),
      'Temperaments quiet, calm, playful',
      'Anchors      bottomRight, bottomLeft, topRight',
      'Import Flags --id <slug> --name <label> --physics gentle|playful|lively|still --blend crossfade|snap',
      '',
      'Import Confirmo 8x7 PNG/WebP or Codex 8x9/8x11 sprite sheets with "agy-oasis pet import <path>".',
    ].join('\n'),
  },
  theme: {
    group: 'Customize', description: 'List presets, change host theme/optics/fonts, or export native/CLI themes', argument: 'option [value]', flags: [...json, '--mode', '--dir'],
    choices: ['list', 'host-on', 'host-off', 'cli-sync', 'cli-stop', 'native-export', 'font', 'fonts', 'prose', 'grain', 'headings', ...ThemePresetIdSchema.options],
    details: [
      'Run theme list to see presets. Selecting one preserves your host setting.',
      'host-on applies the theme to Antigravity. host-off restores native styling.',
      'prose [minimal|balanced|editorial], grain [on|off], headings [on|off] tune editorial reading optics.',
      'font|fonts [status|import-ghostty|host-on|host-off|ui-on|ui-off|reset|<12 presets>] manages Ghostty/Neovim fonts & ligatures.',
      'native-export [preset] [--mode dark|light|both] [--dir <path>] writes a standalone zero-CDP Antigravity Theme Plugin.',
      `cli-sync exports all 57 CLI themes (${ThemePresetIdSchema.options.length} presets + dual-polarity variants + Oasis Current).`,
      'In agy, run /theme and choose Oasis Current or a fixed preset.',
      'cli-stop pauses updates and leaves your theme files in place.',
    ].join('\n'),
  },
  locale: {
    group: 'Customize', description: 'Choose the interface language', argument: 'language', flags: json,
    choices: ['auto', ...LocaleCodeSchema.options],
  },
  packs: {
    group: 'Customize', description: 'List installed packs and validation results', flags: json,
    argument: 'import-prismpet [dir]', choices: ['import-prismpet'],
    details: 'Import from a directory or the default PrismPet location.',
  },
  doctor: {
    group: 'Maintain', description: 'Check runtime, hooks and the sidecar', flags: ['--verbose', '--json'],
    details: 'Use -v or --verbose to include live diagnostics.',
  },
  relaunch: {
    group: 'Maintain', description: 'Relaunch Antigravity with CDP + proxy, or toggle auto-recovery',
    argument: 'mode', choices: ['auto-on', 'auto-off'], flags: ['--dry-run', '--json'],
    details: [
      'Run without arguments to smoothly relaunch Antigravity with CDP and saved proxy settings.',
      'auto-on   Automatically recover freshly started hosts (<=5 min) after App upgrades.',
      'auto-off  Disable automatic relaunch on cold start (manual relaunch stays available).',
      '--dry-run Print the launch command without restarting Antigravity.',
    ].join('\n'),
  },
  update: {
    group: 'Maintain', description: 'Check for, install, or roll back updates from GitHub Releases',
    flags: ['--check', '--rollback', '--channel', '--json'],
    synopsis: '[--check] [--rollback] [--channel stable|beta] [--json]',
    details: [
      'Use --check to inspect available versions without installing.',
      'Use --rollback to restore the previous installed plugin version.',
      'Pass --channel stable or --channel beta to switch release channels.',
    ].join('\n'),
  },
  validate: { group: 'Maintain', description: 'Validate the plugin with agy', argument: 'dir', flags: json },
  install: { group: 'Maintain', description: 'Install the plugin from a local checkout', flags: [] },
  uninstall: {
    group: 'Maintain', description: 'Remove the plugin, keeping your data by default', flags: ['--purge'],
    details: 'Passing --purge also deletes local Oasis data and packs.',
  },
  version: {
    group: 'Maintain', description: 'Print the installed agy-oasis version', flags: [],
  },
  completion: {
    group: 'Maintain', description: 'Output shell completion script (zsh, bash, fish)',
    argument: 'shell', flags: [], choices: ['zsh', 'bash', 'fish'],
    required: true,
    details: [
      'zsh    source <(agy-oasis completion zsh)',
      'bash   source <(agy-oasis completion bash)',
      'fish   agy-oasis completion fish | source',
    ].join('\n'),
  },
};

export function getCommand(name: string): Command | undefined {
  return Object.hasOwn(commands, name) ? commands[name] : undefined;
}

// Keep command labels aligned while wrapping descriptions in a narrow pane.
export function fitHelp(text: string, columns: number) {
  const width = Math.max(16, Math.min(80, Math.floor(columns || 80)));
  return text.split('\n').map((line) => {
    if (line.length <= width) return line;
    const label = line.match(/^(?: *\S+ {2,}| +)/)?.[0] ?? '';
    const rows: string[] = [];
    const prefix = width >= 38 ? label : label.trimEnd();
    if (width < 38 && prefix) rows.push(prefix);
    const indent = ' '.repeat(width >= 38 ? label.length : label ? 4 : 0);
    let current = width >= 38 ? prefix : indent;
    for (const word of line.slice(label.length).split(/\s+/)) {
      if (current.trim() && current.length + 1 + word.length > width) {
        rows.push(current.trimEnd());
        current = indent;
      }
      // Preserve long preset and track IDs as one token in a split terminal.
      if (!current.trim() && current.length + word.length > width) current = '';
      current += current && !current.endsWith(' ') ? ' ' + word : word;
    }
    rows.push(current);
    return rows.join('\n');
  }).join('\n');
}

export function commandHelp(name: string, command: Command, columns = 80): string {
  const options = command.flags.map((f) => (f === '--days' ? '[--days N]' : f === '--channel' ? '[--channel stable|beta]' : `[${f}]`));
  const arg = !command.argument ? '' : command.required ? ` <${command.argument}>` : ` [${command.argument}]`;
  const usage = [`agy-oasis ${name}${arg}`, command.synopsis ?? options.join(' ')].filter(Boolean).join(' ');
  const details = command.details ?? command.choices?.join(', ');
  return fitHelp([usage, command.description, details].filter(Boolean).join('\n\n'), columns) + '\n';
}

export function overviewHelp(columns = 80): string {
  const lines = [`Oasis for Antigravity  v${OASIS_PROTOCOL_VERSION}`, '', 'Usage: agy-oasis <command> [options]'];
  let group = '';
  for (const [name, command] of Object.entries(commands)) {
    if (group !== command.group) {
      group = command.group;
      lines.push('', group);
    }
    lines.push(`  ${name.padEnd(12)}${command.description}`);
  }
  lines.push('', 'Run agy-oasis <command> --help for options or --version for the version.');
  return fitHelp(lines.join('\n'), columns) + '\n';
}

export type { CompletionShell };

export function renderCompletionScript(shell: CompletionShell): string {
  return generateCompletion(shell, commands);
}
