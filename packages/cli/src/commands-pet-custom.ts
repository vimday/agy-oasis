import { join } from 'node:path';
import { getOasisPaths, parseCustomPetSlug } from '@agy-oasis/protocol';
import { importCustomPetFromPath, listCustomPetManifests, removeCustomPet } from '@agy-oasis/store';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';
import { fitHelp } from './usage.js';

export interface CustomPetCliFlags {
  id?: string;
  name?: string;
  physics?: 'chibi' | 'anime' | 'realistic' | 'rigid';
  blend?: 'crisp' | 'crossfade';
}

const formatLine = (text: string, io: CliIo, width: number): string =>
  (io.terminal?.isTTY ? fitHelp(text, width) : text) + '\n';

const emitErr = (io: CliIo, flags: Set<string>, message: string): number => {
  if (flags.has('--json')) io.stdout(JSON.stringify({ ok: false, error: message }) + '\n');
  else io.stderr(`${message}\n`);
  return 1;
};

export async function cmdPetCustomAction(
  action: 'import' | 'list' | 'remove',
  extra: readonly string[],
  flags: Set<string>,
  opts: CustomPetCliFlags,
  io: CliIo,
  width: number,
): Promise<number> {
  const env = io.env ?? process.env;
  const petArtRoot = join(getOasisPaths(env, 'cli').oasisHome, 'pet-art');

  if (action === 'list') {
    if (extra.length > 0) return emitErr(io, flags, `Unexpected argument: ${extra[0]}`);
    const items = listCustomPetManifests(petArtRoot);
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ ok: true, items }, null, 2) + '\n');
      return 0;
    }
    if (!items.length) {
      io.stdout(formatLine('No custom companions imported yet. Run "agy-oasis pet import <path>" to add a Confirmo or Codex sprite sheet.', io, width));
      return 0;
    }
    const rows = items.map((m) => `custom:${m.id.padEnd(16)} ${m.name} (${m.cols}x${m.rows}, ${m.sourceFormat}, ${m.blendMode})`);
    io.stdout(formatLine(rows.join('\n'), io, width));
    return 0;
  }

  if (action === 'import') {
    const sourcePath = extra[0]?.trim();
    if (!sourcePath || extra.length > 1) {
      return emitErr(io, flags, 'Pass a sprite sheet file, folder, or ZIP path: agy-oasis pet import <path>');
    }
    try {
      const res = importCustomPetFromPath(petArtRoot, sourcePath, {
        ...(opts.id ? { id: opts.id } : {}),
        ...(opts.name ? { name: opts.name } : {}),
        ...(opts.physics ? { physics: opts.physics } : {}),
        ...(opts.blend ? { blendMode: opts.blend } : {}),
      });
      await notifySettingsChange(io, '/api/settings/reload', {});
      const chromakeyApplied = res.manifest.chromakeyApplied === 'magenta';
      if (flags.has('--json')) {
        io.stdout(JSON.stringify({
          ok: true,
          characterId: `custom:${res.manifest.id}`,
          manifest: res.manifest,
          chromakeyApplied,
        }, null, 2) + '\n');
      } else {
        const keyNote = chromakeyApplied ? ' · #FF00FF chromakey + de-spill applied' : '';
        io.stdout(formatLine(
          `Imported custom companion "custom:${res.manifest.id}" (${res.manifest.cols}x${res.manifest.rows} ${res.manifest.sourceFormat}${keyNote}). Run "agy-oasis pet custom:${res.manifest.id}" to activate.`,
          io, width,
        ));
      }
      return 0;
    } catch (err) {
      return emitErr(io, flags, err instanceof Error ? err.message : String(err));
    }
  }

  // remove
  const rawId = extra[0]?.trim();
  if (!rawId || extra.length > 1) return emitErr(io, flags, 'Pass a custom pet ID to remove: agy-oasis pet remove <id>');
  const slug = parseCustomPetSlug(rawId) ?? rawId;
  const removed = removeCustomPet(petArtRoot, slug);
  if (!removed) return emitErr(io, flags, `Custom companion "${slug}" not found.`);
  const ctx = openSettingsContext(env);
  try {
    if (ctx.settings.getConfig().desktopPet.character === `custom:${slug}`) {
      ctx.settings.updateConfig({ desktopPet: { character: 'pup' } });
      await notifySettingsChange(io, '/api/settings', { desktopPet: { character: 'pup' } });
    }
    await notifySettingsChange(io, '/api/settings/reload', {});
  } finally {
    ctx.db.close();
  }
  if (flags.has('--json')) io.stdout(JSON.stringify({ ok: true, removed: slug }) + '\n');
  else io.stdout(formatLine(`Removed custom companion "custom:${slug}".`, io, width));
  return 0;
}
