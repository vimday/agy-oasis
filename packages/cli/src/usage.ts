import {
  DataSourceKindSchema, LocaleCodeSchema, OASIS_PROTOCOL_VERSION, PianoMelodyLoopModeSchema, PianoMelodyTrackSchema,
  PianoModeSchema, PianoTypingModeSchema, ScenePresetSchema, ThemePresetIdSchema,
} from '@agy-oasis/protocol';

interface Command {
  group: 'Monitor' | 'Customize' | 'Maintain';
  description: string;
  flags: readonly string[];
  argument?: string;
  choices?: readonly string[];
  details?: string;
  synopsis?: string;
}

const json = ['--json'];
const days = ['--days', '--json'];
const pianoOptions = [
  ...PianoTypingModeSchema.options, ...PianoMelodyLoopModeSchema.options,
  ...PianoModeSchema.options, ...PianoMelodyTrackSchema.options, 'mute', 'unmute',
];
const commands: Record<string, Command> = {
  status: { group: 'Monitor', description: 'Print a one-line status for your shell', flags: json },
  tui: {
    group: 'Monitor', description: 'Watch context, quota and recent activity', flags: ['--once', '--no-color'],
    details: 'Press 1, 2 or 3 to switch scenes, m to toggle sound and q to quit.\nUse --once to print a single snapshot. Pipes always receive plain text.',
  },
  usage: {
    group: 'Monitor', description: 'Review usage and compare costs by model or source',
    flags: [...days, '--today', '--source', '--by'],
    synopsis: '[--today | --days N] [--source ID] [--by model|source] [--json]',
    details: [
      'Default window is the last 7 × 24 hours. --today starts at local midnight.',
      `--source filters one recorded source (${DataSourceKindSchema.options.join(', ')}).`,
      '--by ranks groups by estimated cost, then by token count.',
      '',
      'agy-oasis usage --today --by model',
      'agy-oasis usage --days 30 --source cli --by model --json',
    ].join('\n'),
  },
  journal: {
    group: 'Monitor', description: 'Check focus time, turns and streaks', flags: days,
    details: 'Include today and the previous N − 1 local days. Defaults to 7 days.',
  },
  recap: { group: 'Monitor', description: 'Print today’s focus recap as Markdown', flags: json },
  scene: {
    group: 'Customize', description: 'Choose a scene', argument: 'preset', flags: json,
    choices: ScenePresetSchema.options,
  },
  piano: {
    group: 'Customize', description: 'Set sound, typing mode or visualizer', argument: 'option', flags: json,
    choices: pianoOptions,
    details: [
      'Sound        mute, unmute',
      'Typing       ' + PianoTypingModeSchema.options.join(', '),
      'Playback     ' + PianoMelodyLoopModeSchema.options.join(', '),
      'Visualizer   ' + PianoModeSchema.options.join(', '),
      'Tracks       ' + PianoMelodyTrackSchema.options.slice(0, 5).join(', '),
      '             ' + PianoMelodyTrackSchema.options.slice(5).join(', '),
      '',
      'Selecting a track switches typing to melody mode.',
    ].join('\n'),
  },
  theme: {
    group: 'Customize', description: 'List presets or change the host theme', argument: 'option', flags: json,
    choices: ['list', 'host-on', 'host-off', ...ThemePresetIdSchema.options],
    details: 'Use list to see all presets. Selecting one preserves your host setting.\nUse host-on to apply it to Antigravity or host-off to restore native styling.',
  },
  locale: {
    group: 'Customize', description: 'Choose the interface language', argument: 'language', flags: json,
    choices: ['auto', ...LocaleCodeSchema.options],
  },
  packs: {
    group: 'Customize', description: 'List installed packs and validation results', flags: json,
    argument: 'import-prismpet [dir]', choices: ['import-prismpet'],
  },
  doctor: {
    group: 'Maintain', description: 'Check runtime, hooks and the sidecar', flags: ['--verbose', '--json'],
    details: 'Use -v or --verbose to include live diagnostics.',
  },
  validate: { group: 'Maintain', description: 'Validate the plugin with agy', argument: 'dir', flags: json },
  install: { group: 'Maintain', description: 'Install the plugin from a local checkout', flags: [] },
  uninstall: {
    group: 'Maintain', description: 'Remove the plugin, keeping your data by default', flags: ['--purge'],
    details: 'Passing --purge also deletes local Oasis data and packs.',
  },
};

export function getCommand(name: string): Command | undefined {
  return Object.hasOwn(commands, name) ? commands[name] : undefined;
}

export function commandHelp(name: string, command: Command): string {
  const options = command.flags.map((f) => f === '--days' ? '[--days N]' : `[${f}]`);
  const arg = command.argument ? ` [${command.argument}]` : '';
  const usage = [`agy-oasis ${name}${arg}`, command.synopsis ?? options.join(' ')].filter(Boolean).join(' ');
  const details = command.details ?? command.choices?.join(', ');
  return [usage, command.description, details].filter(Boolean).join('\n\n') + '\n';
}

export function overviewHelp(): string {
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
  return lines.join('\n') + '\n';
}
