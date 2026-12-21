import { syncAgyCliThemes, type ThemeConfig } from '@agy-oasis/theme-engine/node.js';
import type { CliIo } from './cli-context.js';

const failure = (error: unknown) => 'Cannot sync agy CLI themes. ' + (error instanceof Error ? error.message : String(error));

export function exportCliThemes(io: CliIo, cliDataDir: string, currentTheme: ThemeConfig, target: string, json: boolean) {
  const action = target === 'cli-stop' ? 'stop' : 'export';
  try {
    const result = syncAgyCliThemes({ cliDataDir, currentTheme, action });
    const { conflicts, written, unchanged } = result;
    const ok = conflicts.length === 0;
    if (json) io.stdout(JSON.stringify({ ok, ...result }) + '\n');
    else if (action === 'stop') io.stdout('Oasis CLI theme sync paused. Existing themes were kept.\n');
    else {
      io.stdout(`Oasis themes in ${result.dir}\n${written.length} updated · ${unchanged} unchanged · ${conflicts.length} skipped\n`);
      if (written.length + unchanged) io.stdout('Run /theme in agy to select ' +
        (result.currentName ? 'Oasis Current or a fixed preset.\n' : 'a fixed preset.\n'));
      if (!ok) io.stderr('Kept existing files. Move or rename them before retrying.\n' + conflicts.join('\n') + '\n');
    }
    return ok ? 0 : 1;
  } catch (err) {
    const error = failure(err);
    if (json) io.stdout(JSON.stringify({ ok: false, error }) + '\n');
    else io.stderr(error + '\n');
    return 1;
  }
}

export function refreshCliTheme(io: CliIo, cliDataDir: string, currentTheme: ThemeConfig) {
  try {
    const result = syncAgyCliThemes({ cliDataDir, currentTheme, action: 'refresh' });
    if (result.conflicts.length) io.stderr('Skipped edited or missing oasis-current.json. Run "agy-oasis theme cli-sync" to review.\n');
  } catch (err) {
    io.stderr('Oasis preference saved. ' + failure(err) + '\n');
  }
}
