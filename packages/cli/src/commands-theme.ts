import { PROSE_ACCENTS, type ProseAccent } from '@agy-oasis/protocol';
import { discoverLocalTypography } from '@agy-oasis/theme-engine/node.js';
import { TYPOGRAPHY_PRESETS } from '@agy-oasis/theme-engine';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';
import { fitHelp } from './usage.js';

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
    ctx.settings.updateConfig({ theme: { params: patch } });
    await notifySettingsChange(io, '/api/theme', patch);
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
          ...(disc.recommended ? [`Detected    ${disc.recommended.source}: ${disc.recommended.monoFontFamily}`] : []),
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
        monoFontFamily: rec.monoFontFamily,
        italicFontFamily: rec.italicFontFamily,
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
