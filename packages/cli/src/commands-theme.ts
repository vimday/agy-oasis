import path from 'node:path';
import { OASIS_PROTOCOL_VERSION, PROSE_ACCENTS, ThemePresetIdSchema, type ProseAccent } from '@agy-oasis/protocol';
import { discoverLocalTypography, exportCustomNativeThemePlugin } from '@agy-oasis/theme-engine/node.js';
import { getThemePreset, TYPOGRAPHY_PRESETS, type ThemeMode, type ThemePresetId } from '@agy-oasis/theme-engine';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';
import { fitHelp } from './usage.js';

export async function cmdThemeNativeExport(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  let presetArg = '';
  let modeArg: ThemeMode | 'both' | '' = '';
  let dirArg = '';
  for (let i = 0; i < args.length; i++) {
    const tok = args[i] ?? '';
    if (tok === '--mode') { modeArg = (args[++i] ?? '').toLowerCase() as ThemeMode | 'both'; continue; }
    if (tok === '--dir') { dirArg = args[++i] ?? ''; continue; }
    if (!presetArg && !tok.startsWith('-')) presetArg = tok;
  }
  const ctx = openSettingsContext(env);
  try {
    const cfg = ctx.settings.getConfig().theme;
    let presetId: ThemePresetId = cfg.preset as ThemePresetId;
    let useLiveParams = !presetArg;
    if (presetArg) {
      const parsed = ThemePresetIdSchema.safeParse(presetArg);
      if (!parsed.success) {
        io.stderr(`Invalid preset "${presetArg}" for native-export.\n`);
        return 1;
      }
      presetId = parsed.data as ThemePresetId;
    }
    const presetMeta = getThemePreset(presetId);
    const cfgMode = cfg.params.mode === 'dark' || cfg.params.mode === 'light' ? cfg.params.mode : (presetMeta.adaptive ? 'both' : presetMeta.mode);
    const mode: ThemeMode | 'both' = modeArg || (useLiveParams ? cfgMode : (presetMeta.adaptive ? 'both' : presetMeta.mode));
    if (mode !== 'dark' && mode !== 'light' && mode !== 'both') {
      io.stderr(`Invalid --mode "${mode}". Use: dark | light | both\n`);
      return 1;
    }
    const outDir = path.resolve(dirArg || path.join(ctx.paths.oasisHome, 'native-themes-export'));
    const seedOverrides = useLiveParams
      ? (mode === cfg.params.mode
          ? {
              surfaceHue: cfg.params.surfaceHue, surfaceChroma: cfg.params.surfaceChroma,
              baseL: cfg.params.baseL, stepDeltaL: cfg.params.stepDeltaL,
              accentHue: cfg.params.accentHue, accentChroma: cfg.params.accentChroma,
              warmth: cfg.params.warmth, contrast: cfg.params.contrast,
            }
          : {
              surfaceHue: cfg.params.surfaceHue, surfaceChroma: cfg.params.surfaceChroma,
              accentHue: cfg.params.accentHue, accentChroma: cfg.params.accentChroma,
              warmth: cfg.params.warmth, contrast: cfg.params.contrast,
            })
      : undefined;
    const res = exportCustomNativeThemePlugin({
      outDir,
      presetId,
      mode,
      seedOverrides,
      version: OASIS_PROTOCOL_VERSION,
    });
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ ok: true, preset: presetId, mode, ...res }, null, 2) + '\n');
    } else {
      io.stdout(
        `Exported ${res.count} zero-CDP native theme(s) (${presetId}, ${mode}) to ${res.dir}\n` +
        `Copy into ~/.gemini/config/plugins/agy-oasis-custom-themes/ and apply under Settings → Appearance → Preset.\n`,
      );
    }
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdThemeOptics(
  kind: 'prose' | 'grain' | 'headings',
  args: string[],
  flags: Set<string>,
  io: CliIo,
): Promise<number> {
  const env = io.env ?? process.env;
  const val = (args[0] ?? '').toLowerCase();
  const ctx = openSettingsContext(env);
  try {
    const p = ctx.settings.getConfig().theme.params;
    if (!val || val === 'status') {
      const out = { proseAccent: p.proseAccent ?? 'balanced', surfaceGrain: Boolean(p.surfaceGrain), editorialHeadings: Boolean(p.editorialHeadings) };
      io.stdout(flags.has('--json') ? JSON.stringify(out, null, 2) + '\n'
        : `proseAccent=${out.proseAccent} surfaceGrain=${out.surfaceGrain} editorialHeadings=${out.editorialHeadings}\n`);
      return 0;
    }
    if (kind === 'prose') {
      if (!(PROSE_ACCENTS as readonly string[]).includes(val)) {
        io.stderr(`Invalid prose accent "${val}". Use: ${PROSE_ACCENTS.join(' | ')}\n`);
        return 1;
      }
      const proseAccent = val as ProseAccent;
      ctx.settings.updateConfig({ theme: { params: { proseAccent } } });
      await notifySettingsChange(io, '/api/theme', { proseAccent });
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, proseAccent }) + '\n' : `Oasis prose accent set to ${proseAccent}\n`);
      return 0;
    }
    if (val !== 'on' && val !== 'off') {
      io.stderr(`Invalid ${kind} value "${val}". Use: on | off\n`);
      return 1;
    }
    const enabled = val === 'on';
    const patch = kind === 'grain' ? { surfaceGrain: enabled } : { editorialHeadings: enabled };
    const extraTop = kind === 'headings' && enabled ? { applyTypographyToHost: true } : {};
    ctx.settings.updateConfig({ theme: { ...extraTop, params: patch } });
    await notifySettingsChange(io, '/api/theme', { ...patch, ...extraTop });
    io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, ...patch }) + '\n'
      : `Oasis ${kind === 'grain' ? 'matte micro-grain' : 'editorial display headings'} ${enabled ? 'enabled' : 'disabled'}\n`);
    return 0;
  } finally {
    ctx.db.close();
  }
}

export async function cmdThemeFont(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const sub = args[0] ?? 'status';
  const ctx = openSettingsContext(env);
  try {
    if (sub === 'status') {
      const th = ctx.settings.getConfig().theme;
      const p = th.params;
      const disc = discoverLocalTypography({ homeDir: env.HOME || env.USERPROFILE });
      const out = {
        applyTypographyToHost: Boolean(th.applyTypographyToHost),
        applyToHost: th.applyToHost,
        monoFontFamily: p.monoFontFamily,
        italicFontFamily: p.italicFontFamily,
        ligatures: p.ligatures,
        fontFeatures: p.fontFeatures,
        italicComments: p.italicComments,
        italicKeywords: p.italicKeywords,
        fontThicken: p.fontThicken,
        applyMonoToUi: Boolean(p.applyMonoToUi),
        editorialHeadings: Boolean(p.editorialHeadings),
        proseAccent: p.proseAccent ?? 'balanced',
        surfaceGrain: Boolean(p.surfaceGrain),
        detected: disc.recommended,
      };
      if (flags.has('--json')) {
        io.stdout(JSON.stringify(out, null, 2) + '\n');
      } else {
        const lines = [
          `Host fonts  ${th.applyToHost ? 'On (with host theme)' : th.applyTypographyToHost ? 'On (typography only)' : 'Off'}${p.applyMonoToUi ? ' · Chat & UI ligatures On' : ''}`,
          `Monospace   ${p.monoFontFamily || '(host default)'}`,
          `Italic      ${p.italicFontFamily || '(inherit)'} · comments=${p.italicComments ? 'on' : 'off'} keywords=${p.italicKeywords ? 'on' : 'off'}`,
          `Features    ${p.fontFeatures || 'calt, liga'} · ligatures=${p.ligatures ? 'on' : 'off'} thicken=${p.fontThicken ? 'on' : 'off'}`,
          ...(disc.recommended ? [`Detected    ${disc.recommended.source}${disc.recommended.monoFontFamily ? `: ${disc.recommended.monoFontFamily}` : ` (${disc.recommended.fontFeatures || 'italics'})`}`] : []),
        ];
        io.stdout(fitHelp(lines.join('\n'), io.terminal?.columns || 80) + '\n');
      }
      return 0;
    }
    if (sub === 'import-ghostty' || sub === 'import') {
      const disc = discoverLocalTypography({ homeDir: env.HOME || env.USERPROFILE, bypassCache: true });
      const rec = disc.recommended;
      if (!rec) {
        io.stderr('No Ghostty or Neovim font configuration found in ~/.config/ghostty or ~/.config/nvim.\n');
        return 1;
      }
      const patch = {
        applyTypographyToHost: true,
        ...(rec.monoFontFamily ? { monoFontFamily: rec.monoFontFamily } : {}),
        ...(rec.italicFontFamily ? { italicFontFamily: rec.italicFontFamily } : {}),
        fontFeatures: rec.fontFeatures,
        ligatures: rec.ligatures,
        italicComments: rec.italicComments,
        italicKeywords: rec.italicKeywords,
        fontThicken: rec.fontThicken,
      };
      ctx.settings.updateConfig({ theme: { applyTypographyToHost: true, params: { ...patch } } });
      await notifySettingsChange(io, '/api/theme', patch);
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, source: rec.source, ...patch }) + '\n'
        : `Imported ${rec.source} typography (${rec.monoFontFamily}) and enabled host fonts.\n`);
      return 0;
    }
    if (sub === 'host-on' || sub === 'host-off') {
      const applyTypographyToHost = sub === 'host-on';
      ctx.settings.updateConfig({ theme: { applyTypographyToHost } });
      await notifySettingsChange(io, '/api/theme', { applyTypographyToHost });
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, applyTypographyToHost }) + '\n'
        : `Oasis host typography ${applyTypographyToHost ? 'enabled' : 'disabled'}\n`);
      return 0;
    }
    if (sub === 'ui-on' || sub === 'ui-off') {
      const applyMonoToUi = sub === 'ui-on';
      const patch = { applyMonoToUi, ...(applyMonoToUi ? { applyTypographyToHost: true } : {}) };
      ctx.settings.updateConfig({ theme: { ...(applyMonoToUi ? { applyTypographyToHost: true } : {}), params: { applyMonoToUi } } });
      await notifySettingsChange(io, '/api/theme', patch);
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, ...patch }) + '\n'
        : `Oasis Chat & UI ligature typography ${applyMonoToUi ? 'enabled' : 'disabled'}\n`);
      return 0;
    }
    if (sub === 'reset') {
      const native = TYPOGRAPHY_PRESETS[0]!;
      const patch = {
        applyTypographyToHost: false,
        applyMonoToUi: false,
        editorialHeadings: false,
        fontFamily: '',
        monoFontFamily: native.monoFontFamily,
        italicFontFamily: native.italicFontFamily,
        fontFeatures: native.fontFeatures,
        ligatures: native.ligatures,
        italicComments: native.italicComments,
        italicKeywords: native.italicKeywords,
        fontThicken: native.fontThicken,
      };
      ctx.settings.updateConfig({ theme: { applyTypographyToHost: false, params: { ...patch } } });
      await notifySettingsChange(io, '/api/theme', patch);
      io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, reset: true }) + '\n' : 'Oasis typography reset to host default\n');
      return 0;
    }
    const presetTarget = sub === 'preset' ? args[1] : sub;
    const preset = TYPOGRAPHY_PRESETS.find((p) => p.id === presetTarget);
    if (!preset) {
      io.stderr(`Unknown font option "${sub}". Use: status | import-ghostty | host-on | host-off | ui-on | ui-off | reset | ${TYPOGRAPHY_PRESETS.map((p) => p.id).join(' | ')}\n`);
      return 1;
    }
    const patch = {
      applyTypographyToHost: preset.id !== 'native',
      editorialHeadings: Boolean(preset.editorialHeadings),
      fontFamily: preset.uiFontFamily ?? '',
      monoFontFamily: preset.monoFontFamily,
      italicFontFamily: preset.italicFontFamily,
      fontFeatures: preset.fontFeatures,
      ligatures: preset.ligatures,
      italicComments: preset.italicComments,
      italicKeywords: preset.italicKeywords,
      fontThicken: preset.fontThicken,
    };
    ctx.settings.updateConfig({ theme: { applyTypographyToHost: patch.applyTypographyToHost, params: { ...patch } } });
    await notifySettingsChange(io, '/api/theme', patch);
    io.stdout(flags.has('--json') ? JSON.stringify({ ok: true, preset: preset.id, ...patch }) + '\n'
      : `Oasis typography preset set to ${preset.name} (${preset.monoFontFamily || 'host native'})\n`);
    return 0;
  } finally {
    ctx.db.close();
  }
}
