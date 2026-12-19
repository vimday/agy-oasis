import {
  LocalePreferenceSchema,
  PianoMelodyLoopModeSchema,
  PianoMelodyTrackSchema,
  PianoModeSchema,
  PianoTypingModeSchema,
  ScenePresetSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';
import { detectDefaultPrismPetAssetsDir } from '@agy-oasis/store';
import { PRESET_SEEDS, listThemePresets, type ThemePresetId } from '@agy-oasis/theme-engine';
import { openCliContext, postLiveSidecar, type CliIo } from './commands-telemetry.js';

export async function cmdScene(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openCliContext(env);
  try {
    if (!target) {
      const current = ctx.settings.getConfig().scene;
      io.stdout(flags.has('--json') ? JSON.stringify({ scene: current }) + '\n' : `${current}\n`);
      return 0;
    }
    const parsed = ScenePresetSchema.safeParse(target);
    if (!parsed.success) {
      io.stderr(`Invalid scene "${target}". Use: zen | studio | stage\n`);
      return 1;
    }
    const next = ctx.settings.applyScenePreset(parsed.data);
    await postLiveSidecar(env, '/api/scene', { scene: parsed.data });
    io.stdout(
      flags.has('--json')
        ? JSON.stringify({ ok: true, scene: next.scene, muted: next.sensory.muted }) + '\n'
        : `Oasis scene set to ${next.scene}\n`,
    );
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdLocale(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openCliContext(env);
  try {
    if (!target) {
      const loc = ctx.settings.getConfig().locale;
      io.stdout(
        flags.has('--json')
          ? JSON.stringify(loc) + '\n'
          : `locale=${loc.locale} translateHostUi=${loc.translateHostUi}\n`,
      );
      return 0;
    }
    const parsed = LocalePreferenceSchema.safeParse(target);
    if (!parsed.success) {
      io.stderr(`Invalid locale "${target}". Use: auto | en | zh-CN | zh-TW | ja | ko | de | es | fr | pt-BR | ru | th | tr | vi\n`);
      return 1;
    }
    const next = ctx.settings.updateConfig({ locale: { locale: parsed.data } });
    await postLiveSidecar(env, '/api/language', { language: parsed.data });
    io.stdout(
      flags.has('--json')
        ? JSON.stringify({ ok: true, locale: next.locale.locale }) + '\n'
        : `Oasis locale set to ${next.locale.locale}\n`,
    );
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdPiano(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openCliContext(env);
  try {
    if (!target) {
      const s = ctx.settings.getConfig().sensory;
      const out = {
        pianoMode: s.pianoMode,
        pianoTypingMode: s.pianoTypingMode,
        pianoMelodyTrack: s.pianoMelodyTrack,
        pianoMelodyLoop: s.pianoMelodyLoop,
        acousticEngine: s.acousticEngine,
        muted: s.muted,
      };
      io.stdout(
        flags.has('--json')
          ? JSON.stringify(out, null, 2) + '\n'
          : `mode=${out.pianoMode} typing=${out.pianoTypingMode} track=${out.pianoMelodyTrack} loop=${out.pianoMelodyLoop} voice=${out.acousticEngine} muted=${out.muted}\n`,
      );
      return 0;
    }
    if (target === 'mute' || target === 'unmute') {
      const muted = target === 'mute';
      const next = ctx.settings.updateConfig({ sensory: { muted } });
      await postLiveSidecar(env, '/api/settings', { muted });
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, muted: next.sensory.muted }) + '\n' : `Oasis audio ${muted ? 'muted' : 'unmuted'}\n`);
      return 0;
    }
    const loopParsed = PianoMelodyLoopModeSchema.safeParse(target);
    if (loopParsed.success) {
      const next = ctx.settings.updateConfig({ sensory: { pianoMelodyLoop: loopParsed.data } });
      await postLiveSidecar(env, '/api/settings', { pianoMelodyLoop: loopParsed.data });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, pianoMelodyLoop: next.sensory.pianoMelodyLoop }) + '\n'
          : `Oasis piano playback loop set to ${next.sensory.pianoMelodyLoop}\n`,
      );
      return 0;
    }
    const visualizerParsed = PianoModeSchema.safeParse(target);
    if (visualizerParsed.success) {
      const next = ctx.settings.updateConfig({ sensory: { pianoMode: visualizerParsed.data } });
      await postLiveSidecar(env, '/api/settings', { pianoMode: visualizerParsed.data });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, pianoMode: next.sensory.pianoMode }) + '\n'
          : `Oasis composer visualizer set to ${next.sensory.pianoMode}\n`,
      );
      return 0;
    }
    const modeParsed = PianoTypingModeSchema.safeParse(target);
    if (modeParsed.success) {
      const next = ctx.settings.updateConfig({ sensory: { pianoTypingMode: modeParsed.data } });
      await postLiveSidecar(env, '/api/settings', { pianoTypingMode: modeParsed.data });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, pianoTypingMode: next.sensory.pianoTypingMode }) + '\n'
          : `Oasis piano typing mode set to ${next.sensory.pianoTypingMode}\n`,
      );
      return 0;
    }
    const trackParsed = PianoMelodyTrackSchema.safeParse(target);
    if (trackParsed.success) {
      const next = ctx.settings.updateConfig({
        sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: trackParsed.data },
      });
      await postLiveSidecar(env, '/api/settings', { pianoTypingMode: 'melody', pianoMelodyTrack: trackParsed.data });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, pianoTypingMode: 'melody', pianoMelodyTrack: next.sensory.pianoMelodyTrack }) + '\n'
          : `Oasis melody track set to ${next.sensory.pianoMelodyTrack}\n`,
      );
      return 0;
    }
    io.stderr(
      `Invalid piano option "${target}". Use: melody | keymap | repeat | queue | mute | unmute | ${PianoModeSchema.options.join(' | ')} | ${PianoMelodyTrackSchema.options.join(' | ')}\n`,
    );
    return 1;
  } finally {
    ctx.db.close();
  }
}

export async function cmdTheme(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openCliContext(env);
  try {
    if (!target) {
      const th = ctx.settings.getConfig().theme;
      const out = { preset: th.preset, applyToHost: th.applyToHost, enabled: th.enabled, mode: th.params.mode };
      io.stdout(
        flags.has('--json')
          ? JSON.stringify(out, null, 2) + '\n'
          : `preset=${out.preset} applyToHost=${out.applyToHost} mode=${out.mode}\n`,
      );
      return 0;
    }
    if (target === 'list') {
      const presets = listThemePresets();
      if (flags.has('--json')) {
        io.stdout(JSON.stringify({ presets }, null, 2) + '\n');
      } else {
        for (const p of presets) io.stdout(`${p.id.padEnd(10)} (${p.mode}) — ${p.name}\n`);
      }
      return 0;
    }
    if (target === 'host-on' || target === 'host-off') {
      const applyToHost = target === 'host-on';
      const next = applyToHost
        ? ctx.settings.updateConfig({ theme: { applyToHost: true, enabled: true } })
        : ctx.settings.updateConfig({ theme: { resetToNative: true } });
      await postLiveSidecar(env, '/api/theme', applyToHost ? { applyToHost: true, enabled: true } : { resetToNative: true });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, applyToHost: next.theme.applyToHost, preset: next.theme.preset }) + '\n'
          : `Oasis host theme ${applyToHost ? 'enabled' : 'reset to native'}\n`,
      );
      return 0;
    }
    const presetParsed = ThemePresetIdSchema.safeParse(target);
    if (!presetParsed.success) {
      io.stderr(`Invalid theme "${target}". Use: list | host-on | host-off | ${ThemePresetIdSchema.options.join(' | ')}\n`);
      return 1;
    }
    const presetId = presetParsed.data as ThemePresetId;
    const seed = PRESET_SEEDS[presetId];
    const next = ctx.settings.updateConfig({
      theme: {
        preset: presetId,
        params: {
          mode: seed.mode, baseL: seed.baseL, accentHue: seed.accentHue, accentChroma: seed.accentChroma,
          surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth, contrast: seed.contrast,
        },
      },
    });
    await postLiveSidecar(env, '/api/theme', {
      preset: presetId, mode: seed.mode, lightness: seed.baseL, hue: seed.accentHue, chroma: seed.accentChroma,
      surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth, contrast: seed.contrast,
    });
    io.stdout(
      flags.has('--json')
        ? JSON.stringify({ ok: true, preset: next.theme.preset, applyToHost: next.theme.applyToHost }) + '\n'
        : `Oasis theme preset set to ${next.theme.preset} (applyToHost=${next.theme.applyToHost})` +
          (next.theme.applyToHost ? '\n' : ' — run "agy-oasis theme host-on" to apply it to Antigravity\n'),
    );
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdPacks(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openCliContext(env);
  try {
    if (args[0] === 'import-prismpet') {
      const sourceDir = args[1] || detectDefaultPrismPetAssetsDir() || '';
      if (!sourceDir) {
        io.stderr('No PrismPet assets directory found. Pass a path: agy-oasis packs import-prismpet <dir>\n');
        return 1;
      }
      const imported = ctx.packs.importPrismPetSprites({ sourceDir });
      if (flags.has('--json')) {
        io.stdout(JSON.stringify(imported, null, 2) + '\n');
      } else {
        const speciesCount = imported.speciesIds?.length ?? 1;
        const propsCount = Array.isArray(imported.propsImported) ? imported.propsImported.length : 0;
        const spritesCount = imported.totalSpritesCopied ?? imported.importedStates.length;
        io.stdout(
          `Imported PrismPet (${speciesCount} species, ${spritesCount} sprites, ${propsCount} props) from ${sourceDir}\n`,
        );
      }
      return 0;
    }
    const list = ctx.packs.listSummaries();
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ packsDir: ctx.packs.packsDir, count: list.length, packs: list }, null, 2) + '\n');
    } else if (list.length === 0) {
      io.stdout(`No packs installed yet in ${ctx.packs.packsDir}\n`);
    } else {
      for (const p of list) {
        io.stdout(`${p.valid ? '✓' : '✗'} [${p.kind}] ${p.id} v${p.version} — ${p.name}\n`);
      }
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}
