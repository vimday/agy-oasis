import {
  AmbientSoundscapeSchema,
  isAudioSuppressed,
  LocalePreferenceSchema,
  PianoMelodyLoopModeSchema,
  PianoMelodyTrackSchema,
  PianoModeSchema,
  PianoTypingModeSchema,
  ScenePresetSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';
import { detectDefaultPrismPetAssetsDir, PackManager } from '@agy-oasis/store';
import { PRESET_SEEDS, getPresetMeta, getThemePreset, listThemePresets, type ThemePresetId } from '@agy-oasis/theme-engine';
import { cmdThemeFont, cmdThemeOptics } from './commands-theme.js';
import { exportCliThemes, refreshCliTheme } from './theme-sync.js';
import { notifySettingsChange, openSettingsContext, setMuted, type CliIo } from './cli-context.js';
import { sceneGuide, sceneHelp } from './scene-guide.js';
import { fitHelp } from './usage.js';

export async function cmdScene(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const width = io.terminal?.columns || Number(env.COLUMNS) || 80;
  const ctx = openSettingsContext(env);
  try {
    if (!target) {
      const { scene, sensory } = ctx.settings.getConfig();
      if (flags.has('--json')) io.stdout(JSON.stringify({ scene }) + '\n');
      else if (!io.terminal?.isTTY) io.stdout(scene + '\n');
      else {
        const { name, role } = sceneGuide[scene];
        const current = `${name} · ${role} · ${isAudioSuppressed(sensory) ? 'Muted' : 'Sound on'}`;
        io.stdout(fitHelp([current, '', 'Preset defaults', sceneHelp()].join('\n'), width) + '\n');
      }
      return 0;
    }
    const parsed = ScenePresetSchema.safeParse(target);
    if (!parsed.success) {
      io.stderr(`Invalid scene "${target}". Use: zen | studio | stage\n`);
      return 1;
    }
    const next = ctx.settings.applyScenePreset(parsed.data);
    await notifySettingsChange(io, '/api/scene', { scene: parsed.data });
    const { name, role, defaults } = sceneGuide[next.scene];
    io.stdout(
      flags.has('--json')
        ? JSON.stringify({ ok: true, scene: next.scene, muted: next.sensory.muted, soundEnabled: !isAudioSuppressed(next.sensory) }) + '\n'
        : fitHelp(`Oasis scene set to ${name} · ${role} · ${defaults}`, width) + '\n',
    );
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdLocale(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openSettingsContext(env);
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
    await notifySettingsChange(io, '/api/language', { language: parsed.data });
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
  const ctx = openSettingsContext(env);
  try {
    if (!target) {
      const s = ctx.settings.getConfig().sensory;
      const out = {
        pianoMode: s.pianoMode,
        pianoTypingMode: s.pianoTypingMode,
        pianoMelodyTrack: s.pianoMelodyTrack,
        pianoMelodyLoop: s.pianoMelodyLoop,
        acousticEngine: s.acousticEngine,
        ambientSoundscape: s.ambientSoundscape,
        muted: s.muted,
        soundEnabled: !isAudioSuppressed(s),
      };
      if (io.terminal?.isTTY && !flags.has('--json')) {
        const lines = [
          `Visualizer   ${s.pianoMode}`, `Sound        ${out.soundEnabled ? 'On' : 'Muted'} · ${s.acousticEngine}`,
          `Typing       ${s.pianoTypingMode}`, `Track        ${s.pianoMelodyTrack} · ${s.pianoMelodyLoop}`,
        ];
        io.stdout(fitHelp(lines.join('\n'), io.terminal.columns) + '\n');
        return 0;
      }
      io.stdout(
        flags.has('--json')
          ? JSON.stringify(out, null, 2) + '\n'
          : `mode=${out.pianoMode} typing=${out.pianoTypingMode} track=${out.pianoMelodyTrack} loop=${out.pianoMelodyLoop} voice=${out.acousticEngine} sound=${out.soundEnabled ? 'on' : 'off'}\n`,
      );
      return 0;
    }
    if (target === 'ambient') {
      const amb = AmbientSoundscapeSchema.safeParse(args[1] ?? '');
      if (!amb.success) { io.stderr(`Invalid ambient mode. Use: ${AmbientSoundscapeSchema.options.join(' | ')}\n`); return 1; }
      const next = ctx.settings.updateConfig({ sensory: { ambientSoundscape: amb.data } });
      await notifySettingsChange(io, '/api/settings', { ambientSoundscape: amb.data });
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, ambientSoundscape: next.sensory.ambientSoundscape }) + '\n'
        : `Oasis focus soundscape set to ${next.sensory.ambientSoundscape}\n`);
      return 0;
    }
    if (target === 'mute' || target === 'unmute') {
      const muted = target === 'mute';
      const next = await setMuted(ctx.settings, io, muted);
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, muted: next.muted, acousticEngine: next.acousticEngine }) + '\n' : `Oasis audio ${muted ? 'muted' : 'unmuted'}\n`);
      return 0;
    }
    const loopParsed = PianoMelodyLoopModeSchema.safeParse(target);
    if (loopParsed.success) {
      const next = ctx.settings.updateConfig({ sensory: { pianoMelodyLoop: loopParsed.data } });
      await notifySettingsChange(io, '/api/settings', { pianoMelodyLoop: loopParsed.data });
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
      await notifySettingsChange(io, '/api/settings', { pianoMode: visualizerParsed.data });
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
      await notifySettingsChange(io, '/api/settings', { pianoTypingMode: modeParsed.data });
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
      await notifySettingsChange(io, '/api/settings', { pianoTypingMode: 'melody', pianoMelodyTrack: trackParsed.data });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, pianoTypingMode: 'melody', pianoMelodyTrack: next.sensory.pianoMelodyTrack }) + '\n'
          : `Oasis melody track set to ${next.sensory.pianoMelodyTrack}` +
            (next.sensory.volume === 0 ? ' · volume is 0% in Modes\n'
              : isAudioSuppressed(next.sensory) ? ' · run "agy-oasis piano unmute" for sound\n' : '\n'),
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

function paletteStrip(id: ThemePresetId): string {
  const p = getPresetMeta(id).preview;
  const strip = [p.s0, p.s4, p.primary, p.foreground].map((hex) => {
    const rgb = Number.parseInt(hex.slice(1), 16);
    return `\x1b[48;2;${rgb >> 16};${(rgb >> 8) & 255};${rgb & 255}m  `;
  });
  return strip.join('') + '\x1b[0m  ';
}

export async function cmdTheme(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const target = args[0];
  const ctx = openSettingsContext(env);
  try {
    if (!target) {
      const th = ctx.settings.getConfig().theme;
      const out = { preset: th.preset, applyToHost: th.applyToHost, enabled: th.enabled, mode: th.params.mode, proseAccent: th.params.proseAccent ?? 'balanced', surfaceGrain: Boolean(th.params.surfaceGrain), editorialHeadings: Boolean(th.params.editorialHeadings) };
      if (io.terminal?.isTTY && !flags.has('--json')) {
        const host = th.applyToHost ? 'Oasis' : 'Native';
        io.stdout(fitHelp(`Preset    ${th.preset} · ${th.params.mode}\nHost      ${host}\nOptics    prose=${out.proseAccent} · grain=${out.surfaceGrain ? 'on' : 'off'} · headings=${out.editorialHeadings ? 'on' : 'off'}`, io.terminal.columns) + '\n');
        return 0;
      }
      io.stdout(
        flags.has('--json')
          ? JSON.stringify(out, null, 2) + '\n'
          : `preset=${out.preset} applyToHost=${out.applyToHost} mode=${out.mode} proseAccent=${out.proseAccent} surfaceGrain=${out.surfaceGrain} editorialHeadings=${out.editorialHeadings}\n`,
      );
      return 0;
    }
    if (target === 'list') {
      const presets = listThemePresets();
      if (flags.has('--json')) {
        io.stdout(JSON.stringify({ presets }, null, 2) + '\n');
      } else {
        const rawWidth = io.terminal?.columns || Number(env.COLUMNS) || 80;
        const width = Math.max(20, Number.isFinite(rawWidth) ? rawWidth : 80);
        const color = io.terminal?.isTTY && !flags.has('--no-color') && !env.NO_COLOR && env.TERM !== 'dumb'
          && /^(truecolor|24bit)$/i.test(env.COLORTERM ?? '') && width >= 22;
        const selected = ctx.settings.getConfig().theme.preset;
        const lines: string[] = [];
        for (const mode of ['light', 'dark']) {
          const group = presets.filter((p) => p.mode === mode);
          if (!group.length) continue;
          if (lines.length) lines.push('');
          lines.push((mode === 'light' ? 'Light' : 'Dark') + ' · ' + group.length);
          for (const p of group) {
            const prefix = p.id === selected ? '✓ ' : '  ';
            const name = p.name.toLowerCase() !== p.id && width >= (color ? 40 : 30) ? '  ' + p.name : '';
            lines.push(prefix + (color ? paletteStrip(p.id) : '') + (name ? p.id.padEnd(10) + name : p.id));
          }
        }
        io.stdout(lines.join('\n') + '\n');
      }
      return 0;
    }
    if (target === 'font' || target === 'fonts') {
      return cmdThemeFont(args.slice(1), flags, io);
    }
    if (target === 'prose' || target === 'grain' || target === 'headings') return cmdThemeOptics(target, args.slice(1), flags, io);
    if (target === 'cli-sync' || target === 'cli-stop') {
      return exportCliThemes(io, ctx.paths.cliDataDir, ctx.settings.getConfig().theme, target, flags.has('--json'));
    }
    if (target === 'host-on' || target === 'host-off') {
      const applyToHost = target === 'host-on';
      const next = applyToHost
        ? ctx.settings.updateConfig({ theme: { applyToHost: true, enabled: true } })
        : ctx.settings.updateConfig({ theme: { resetToNative: true } });
      refreshCliTheme(io, ctx.paths.cliDataDir, next.theme);
      await notifySettingsChange(io, '/api/theme', applyToHost ? { applyToHost: true, enabled: true } : { resetToNative: true });
      io.stdout(
        flags.has('--json')
          ? JSON.stringify({ ok: true, applyToHost: next.theme.applyToHost, preset: next.theme.preset }) + '\n'
          : `Oasis host theme ${applyToHost ? 'enabled' : 'reset to native'}\n`,
      );
      return 0;
    }
    const presetParsed = ThemePresetIdSchema.safeParse(target);
    if (!presetParsed.success) {
      io.stderr(`Invalid theme "${target}". Use: list | host-on | host-off | cli-sync | cli-stop | font | fonts | prose | grain | headings | ${ThemePresetIdSchema.options.join(' | ')}\n`);
      return 1;
    }
    const presetId = presetParsed.data as ThemePresetId;
    const meta = getThemePreset(presetId);
    const seed = PRESET_SEEDS[presetId];
    const mode = meta.adaptive ? 'auto' : seed.mode;
    const surfaceStyle = meta.flat ? 'flat' : 'layered';
    const inkWarmth = seed.inkWarmth ?? 0;
    const next = ctx.settings.updateConfig({
      theme: {
        preset: presetId,
        params: {
          mode, baseL: seed.baseL, stepDeltaL: seed.stepDeltaL, accentHue: seed.accentHue, accentChroma: seed.accentChroma,
          surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth, inkWarmth, contrast: seed.contrast,
          flatBorderless: Boolean(meta.flat), surfaceStyle,
        },
      },
    });
    refreshCliTheme(io, ctx.paths.cliDataDir, next.theme);
    await notifySettingsChange(io, '/api/theme', {
      preset: presetId, mode, lightness: seed.baseL, stepDeltaL: seed.stepDeltaL, hue: seed.accentHue, chroma: seed.accentChroma,
      surfaceHue: seed.surfaceHue, surfaceChroma: seed.surfaceChroma, warmth: seed.warmth, inkWarmth, contrast: seed.contrast,
      flatBorderless: Boolean(meta.flat), surfaceStyle,
    });
    const { preset, applyToHost } = next.theme;
    if (flags.has('--json')) io.stdout(JSON.stringify({ ok: true, preset, applyToHost }) + '\n');
    else if (io.terminal?.isTTY) {
      const message = applyToHost ? `Preset ${preset} · Applied to host` :
        `Preset ${preset} · Native host styling\nTo apply it to Antigravity, run agy-oasis theme host-on.`;
      io.stdout(fitHelp(message, io.terminal.columns) + '\n');
    } else {
      io.stdout(`Oasis theme preset set to ${preset} (applyToHost=${applyToHost})` +
        (applyToHost ? '\n' : ' — run "agy-oasis theme host-on" to apply it to Antigravity\n'));
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdPacks(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const ctx = openSettingsContext(env);
  try {
    const packs = new PackManager({ packsDir: ctx.paths.packsDir, db: ctx.db, settingsStore: ctx.settings });
    if (args[0] === 'import-prismpet') {
      const sourceDir = args[1] || detectDefaultPrismPetAssetsDir() || '';
      if (!sourceDir) {
        io.stderr('No PrismPet assets directory found. Pass a path: agy-oasis packs import-prismpet <dir>\n');
        return 1;
      }
      const imported = packs.importPrismPetSprites({ sourceDir });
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
    const list = packs.listSummaries();
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ packsDir: packs.packsDir, count: list.length, packs: list }, null, 2) + '\n');
    } else if (list.length === 0) {
      io.stdout(`No packs installed yet in ${packs.packsDir}\n`);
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
