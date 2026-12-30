import {
  AmbientSoundscapeSchema, DataSourceKindSchema, DESKTOP_PET_SIZES, DESKTOP_PET_STYLES,
  DesktopPetTemperamentSchema, PROSE_ACCENTS,
} from '@agy-oasis/protocol';
import { TYPOGRAPHY_PRESETS } from '@agy-oasis/theme-engine';
import type { Command } from './usage.js';

export type CompletionShell = 'zsh' | 'bash' | 'fish';

const values: Record<string, readonly string[]> = {
  '--source': DataSourceKindSchema.options, '--by': ['model', 'source'], '--days': ['1', '7', '30'], '--channel': ['stable', 'beta'],
  '--scope': ['all', 'transcript', 'artifact', 'code', 'command'], '--limit': ['10', '20', '50'],
  '--style': DESKTOP_PET_STYLES, '--size': DESKTOP_PET_SIZES, '--temperament': DesktopPetTemperamentSchema.options,
  '--anchor': ['bottomRight', 'bottomLeft', 'topRight'],
  '--physics': ['gentle', 'playful', 'lively', 'still'],
  '--blend': ['crossfade', 'snap'],
};
const subArgs: Record<string, readonly string[]> = {
  'piano:ambient': AmbientSoundscapeSchema.options,
  'theme:font': ['status', 'import-ghostty', 'host-on', 'host-off', 'ui-on', 'ui-off', 'reset', ...TYPOGRAPHY_PRESETS.map((p) => p.id)],
  'theme:fonts': ['status', 'import-ghostty', 'host-on', 'host-off', 'ui-on', 'ui-off', 'reset', ...TYPOGRAPHY_PRESETS.map((p) => p.id)],
  'theme:prose': ['status', ...PROSE_ACCENTS],
  'theme:grain': ['status', 'on', 'off'],
  'theme:headings': ['status', 'on', 'off'],
};
const choices = (c: Command) => [...new Set([...c.flags, '--no-color', '--help'])];
const escape = (s: string) => s.replace(/'/g, "'\\''");

function fish(entries: [string, Command][]) {
  const lines = [
    'complete -c agy-oasis -f',
    ...['help', 'version', 'no-color'].map((name) => `complete -c agy-oasis -n '__fish_use_subcommand' -l '${name}'`),
  ];
  for (const [name, c] of entries) {
    lines.push(`complete -c agy-oasis -n '__fish_use_subcommand' -a '${name}' -d '${escape(c.description)}'`);
    const seen = `__fish_seen_subcommand_from ${name}`;
    if (c.choices?.length) {
      const options = c.choices.join(' ');
      lines.push(`complete -c agy-oasis -n '${seen}; and not __fish_seen_subcommand_from ${options}' -a '${options}'`);
    }
    for (const [key, opts] of Object.entries(subArgs)) {
      const [subCmd, subArg] = key.split(':');
      if (subCmd === name) {
        lines.push(`complete -c agy-oasis -n '${seen}; and __fish_seen_subcommand_from ${subArg}' -a '${opts.join(' ')}'`);
      }
    }
    if (name === 'validate' || name === 'packs') {
      const gate = name === 'packs' ? '; and __fish_seen_subcommand_from import-prismpet' : '';
      lines.push(`complete -c agy-oasis -n '${seen}${gate}' -a '(__fish_complete_directories)'`);
    }
    for (const flag of choices(c)) {
      const blocked = flag === '--days' || flag === '--today' ? ['--days', '--today'] : [flag];
      const unused = blocked.map((f) => `not contains -- ${f} (commandline -opc); and not string match -q -- "${f}=*" (commandline -opc)`).join('; and ');
      const value = values[flag] ? ` -x -a '${values[flag].join(' ')}'` : '';
      lines.push(`complete -c agy-oasis -n '${seen}; and ${unused}' -l '${flag.slice(2)}'${value}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function generateCompletion(shell: CompletionShell, commands: Record<string, Command>): string {
  const entries = Object.entries(commands);
  if (shell === 'fish') return fish(entries);
  const zsh = shell === 'zsh';
  const names = entries.map(([name]) => name);
  const lines = zsh ? [
    '#compdef agy-oasis',
    '_agy_oasis() {',
    '  local -a descriptions',
    '  descriptions=(',
    ...entries.map(([name, c]) => `    '${name}:${escape(c.description)}'`),
    '  )',
    '  local cur="$words[CURRENT]"',
  ] : [
    '_agy_oasis_completions() {',
    '  local cur="${COMP_WORDS[COMP_CWORD]}"',
    '  COMPREPLY=()',
  ];
  // Only complete fixed schema values. Never run the CLI or evaluate user input on Tab.
  const suggest = (words: string) => zsh
    ? `compadd -- ${words}`
    : `COMPREPLY+=( $(compgen -W "${words}" -- "$cur") )`;
  lines.push(
    '  local cmd="" arg="" opt="" used=" " word value prefix="" i',
    zsh ? '  for ((i=2; i<CURRENT; i++)); do word="${words[i]}"' : '  for word in "${COMP_WORDS[@]:1:COMP_CWORD-1}"; do',
    '    if [[ -n $opt ]]; then',
    '      [[ $word == "=" ]] && continue',
    '      opt=""',
    '    elif [[ $word == -* ]]; then',
    '      used="$used${word%%=*} "',
    '      case "$word" in --source|--days|--by|--scope|--limit|--channel|--style|--size|--temperament|--anchor|--id|--name|--physics|--blend) opt="$word" ;; esac',
    '    elif [[ -z $cmd ]]; then cmd="$word"',
    '    else arg="$word"; fi',
    '  done',
    '  if [[ -z $cmd ]]; then',
    zsh ? "    _describe -t commands 'agy-oasis command' descriptions" : '    ' + suggest(names.join(' ')),
    '    ' + suggest('--help --version --no-color'),
    '    return',
    '  fi',
    '  case "$cur" in',
    '    --source=*|--days=*|--by=*|--scope=*|--limit=*|--channel=*|--style=*|--size=*|--temperament=*|--anchor=*|--id=*|--name=*|--physics=*|--blend=*) opt="${cur%%=*}"; prefix="$opt="; cur="${cur#*=}" ;;',
    '  esac',
    '  if [ -n "$opt" ] && [ "$cur" = "=" ]; then cur=""; fi',
    '  if [[ -n $opt ]]; then',
    ...(zsh ? ['    [[ -n $prefix ]] && compset -P "$prefix"'] : []),
    '    case "$cmd:$opt" in',
    ...Object.entries(values).map(([flag, options]) => {
      const keys = entries.filter(([, c]) => c.flags.includes(flag)).map(([name]) => name + ':' + flag);
      return `      ${keys.join('|')}) ${suggest(options.join(' '))} ;;`;
    }),
    '    esac',
    ...(!zsh ? ['    if [[ -n $prefix && ${#COMPREPLY[@]} -gt 0 ]]; then COMPREPLY=( "${COMPREPLY[@]/#/$prefix}" ); fi'] : []),
    '    return',
    '  fi',
    '  if [[ -z $arg ]]; then',
    '    case "$cmd" in',
    ...entries.filter(([, c]) => c.choices?.length).map(([name, c]) => `      ${name}) ${suggest(c.choices!.join(' '))} ;;`),
    '    esac',
    '  else',
    '    case "$cmd:$arg" in',
    ...Object.entries(subArgs).map(([k, opts]) => `      ${k}) ${suggest(opts.join(' '))} ;;`),
    '    esac',
    '  fi',
    '  if [[ $cur != -* && ( $cmd == validate || ( $cmd == packs && $arg == import-prismpet ) ) ]]; then',
    zsh ? '    _files -/' : '    while IFS= read -r value; do COMPREPLY+=( "$value/" ); done < <(compgen -d -- "$cur")',
    '  fi',
    '  local -a flags',
    '  case "$cmd" in',
    ...entries.map(([name, c]) => `    ${name}) flags=(${choices(c).join(' ')}) ;;`),
    '  esac',
    '  for value in "${flags[@]}"; do',
    '    [[ $used == *" $value "* ]] && continue',
    '    [[ $value == --today && $used == *" --days "* ]] && continue',
    '    [[ $value == --days && $used == *" --today "* ]] && continue',
    zsh ? '    compadd -- "$value"' : '    [[ $value == "$cur"* ]] && COMPREPLY+=( "$value" )',
    '  done',
    '  return 0',
    '}',
    zsh ? 'compdef _agy_oasis agy-oasis' : 'complete -F _agy_oasis_completions agy-oasis',
    '',
  );
  return lines.join('\n');
}
