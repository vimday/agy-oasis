import { join } from 'node:path';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { isAudioSuppressed, OASIS_PROTOCOL_VERSION, parseCustomPetSlug, type RulesPack } from '@agy-oasis/protocol';
import { detectDefaultPrismPetAssetsDir, importCustomPetFromBuffers, importCustomPetFromZipBuffer, removeCustomPet } from '@agy-oasis/store';
import {
  compileFromThemeConfig,
  discoverLocalTypography,
  listCustomCssThemes,
  listThemePresets,
  loadThemeCss,
} from '@agy-oasis/theme-engine/node.js';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import { resolvePetEventDispatch } from '../desktop-pet-helpers.js';
import { executeHostRelaunch } from '../daemon-relaunch.js';
import {
  clearDesktopPetArtCache, isDesktopPetCharacterId, loadCustomDesktopPetFile,
  loadDesktopPetArtAsset, loadDesktopPetArtUris, loadDesktopPetCharPoseUris,
} from '../pet-assets.js';
import { deleteStudioCss, saveStudioCss } from './custom-css.js';
import { listStudioRules, saveStudioRules } from './rules-helper.js';
import { registerTypedRpc, type DaemonRpcDeps } from './types.js';

export function registerThemeSensoryPacksRpcs(registry: RpcRegistry, deps: DaemonRpcDeps): void {
  // 3. Theme (5 RPCs)
  registerTypedRpc(registry, 'theme.getCompiledCss', ({ params, systemMode, applyToHost }) => {
    const cfg = deps.settings.getConfig().theme;
    if (applyToHost === false) return { css: '', hash: 'native' };
    const merged = params ? { ...cfg, params: { ...cfg.params, ...params } } : cfg;
    const compiled = compileFromThemeConfig(merged, { systemMode });
    return { css: compiled.css, hash: compiled.hash };
  });

  registerTypedRpc(registry, 'theme.listPresets', () => ({
    presets: listThemePresets().map((p) => ({ ...p }) as Record<string, unknown>),
  }));

  registerTypedRpc(registry, 'theme.discoverFonts', () => ({
    ok: true,
    ...discoverLocalTypography(),
  }) as Record<string, unknown>);

  registerTypedRpc(registry, 'theme.listCustomCss', ({ id } = {}) => {
    const loaded = id ? loadThemeCss(deps.paths.themePacksDir, id) : null;
    const themes = loaded?.themes ?? listCustomCssThemes(deps.paths.themePacksDir);
    return {
      themes: themes.map(({ id, name, mtimeMs, bytes }) => ({ id, name, mtimeMs, bytes })),
      ...(loaded ? { css: loaded.css, builtin: loaded.builtin && !loaded.fallback, builtinCss: loaded.builtinCss } : {}),
    };
  });

  registerTypedRpc(registry, 'theme.saveCustomCss', (params) => {
    const res = saveStudioCss(deps, params);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok: res.ok, css: res.css };
  });

  registerTypedRpc(registry, 'theme.deleteCustomCss', ({ id }) => {
    const res = deleteStudioCss(deps, id);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok: res.ok };
  });

  // 4. Sensory + Stage Emit (7 RPCs)
  registerTypedRpc(registry, 'sensory.getState', () => {
    const cfg = deps.settings.getConfig().sensory;
    return {
      muted: cfg.muted,
      mood: deps.getCurrentMood(),
      nativeAudioAvailable: deps.audioBridge.isAvailable() && deps.audioBridge.isSoundBankAvailable(),
      screenMirrored: deps.audioBridge.isScreenMirrored(),
    };
  });

  registerTypedRpc(registry, 'sensory.playNote', ({ midi, velocity, durationMs }) => {
    const cfg = deps.settings.getConfig().sensory;
    if (isAudioSuppressed(cfg, deps.audioBridge.isScreenMirrored())) return { ok: true };
    const ok = deps.audioBridge.send({
      cmd: 'pianoNotes',
      notes: [[midi, Math.max(1, Math.min(127, Math.round(velocity * 127))), 0, durationMs]],
      volume: cfg.volume,
    });
    return { ok };
  });

  registerTypedRpc(registry, 'sensory.pianoNotes', ({ notes, volume }) => {
    const cfg = deps.settings.getConfig().sensory;
    if (volume === 0 || isAudioSuppressed(cfg, deps.audioBridge.isScreenMirrored())) return { ok: true };
    const ok = deps.audioBridge.send({
      cmd: 'pianoNotes',
      notes: notes as Array<[number, number, number, number]>,
      volume: volume ?? cfg.volume,
    });
    return { ok };
  });

  registerTypedRpc(registry, 'sensory.triggerChime', ({ slot }) => {
    const cfg = deps.settings.getConfig().sensory;
    if (isAudioSuppressed(cfg, deps.audioBridge.isScreenMirrored())) return { ok: true };
    const notes: Array<[number, number, number, number]> =
      slot === 'error'
        ? [[57, 74, 0, 320], [54, 68, 80, 420]]
        : [[62, 72, 0, 360], [69, 68, 70, 460]];
    const ok = deps.audioBridge.send({ cmd: 'pianoNotes', notes, volume: cfg.volume });
    return { ok };
  });

  registerTypedRpc(registry, 'sensory.setMood', ({ mood }) => {
    deps.setCurrentMood(mood);
    deps.onDispatchMood(mood);
    return { ok: true };
  });

  registerTypedRpc(registry, 'sensory.setMuted', ({ muted }) => {
    deps.settings.updateConfig({ sensory: { muted } });
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok: true };
  });

  registerTypedRpc(registry, 'stage.emit', async ({ event, payload }, ctx) => {
    if (event === 'stageMountError') {
      const errText = typeof payload?.error === 'string' && payload.error.trim() ? payload.error.trim().slice(0, 600) : 'Unknown stage mount error';
      deps.diagnostics?.record('error', 'cdp', 'STAGE_MOUNT_ERROR', errText, { meta: { targetId: ctx.targetId } });
      return { ok: false, error: errText };
    }
    if (event === 'stageYield') { deps.diagnostics?.setStageYielded(ctx.targetId, Boolean(payload?.yielded)); return { ok: true }; }
    if (event === 'loadNativeStudio') {
      const res = await deps.onLoadNativeStudio?.(ctx.targetId);
      return res ?? { ok: false, loaded: false, targetId: null, reason: 'no_handler' };
    }
    if (event === 'openStudio') {
      const route = typeof payload?.route === 'string' ? payload.route : '/oasis';
      const section = typeof payload?.section === 'string' && payload.section.trim() ? payload.section.trim() : undefined;
      const res = await deps.onStudioOpen?.(ctx.targetId, route, section);
      deps.onStateChanged();
      return res ?? { ok: true, opened: false, targetId: null, reason: 'no_handler' };
    }
    if (event === 'activeCascade') {
      const rawCid = payload?.cid ?? payload?.conversationId;
      const cid = typeof rawCid === 'string' && rawCid.trim() ? rawCid.trim() : null;
      deps.setHubActiveCascade?.(ctx.targetId, cid);
      deps.onBroadcastStage();
    } else if (event === 'typing' && payload) {
      const keys = Number(payload.keystrokes ?? 1) || 1;
      deps.onTypingCadence?.(keys);
      const { enabled, focusChronometer } = deps.settings.getConfig().telemetry;
      if (!enabled || !focusChronometer) return { ok: true };
      const chars = Number(payload.typedChars ?? keys) || keys;
      deps.focusChronometer.recordTypingBatch(keys, chars);
    } else if (event === 'mood' && typeof payload?.mood === 'string') {
      deps.setCurrentMood(payload.mood);
    }
    deps.onStateChanged();
    return { ok: true };
  });

  // 5. Packs (6 RPCs)
  const syncEnabledRulesPacks = (): void => {
    deps.rulesEngine.setPacks(
      deps.packs.getValidPacks<RulesPack>('rules').filter((p) => deps.packs.isPackEnabled(p.meta.id)),
    );
  };

  registerTypedRpc(registry, 'packs.list', ({ kind }) => ({
    packs: deps.packs.listSummaries(kind),
  }));

  registerTypedRpc(registry, 'packs.reload', () => {
    const list = deps.packs.reloadIfChanged();
    syncEnabledRulesPacks();
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { count: list.length };
  });

  registerTypedRpc(registry, 'packs.create', ({ pack, overwrite }) => {
    const saved = deps.packs.savePack(pack, { overwrite });
    if (saved.pack.kind === 'rules') syncEnabledRulesPacks();
    deps.onStateChanged();
    deps.onBroadcastStage();
    return (
      deps.packs.listSummaries(saved.pack.kind).find((p) => p.id === saved.pack.meta.id) ?? {
        id: saved.pack.meta.id,
        kind: saved.pack.kind,
        name: saved.pack.meta.name,
        version: saved.pack.meta.version,
        sourcePath: saved.manifestPath,
        mtimeMs: Date.now(),
        valid: true,
      }
    );
  });

  registerTypedRpc(registry, 'packs.toggle', ({ id, enabled }) => {
    deps.packs.togglePack(id, enabled);
    syncEnabledRulesPacks();
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok: true, id, enabled };
  });

  registerTypedRpc(registry, 'packs.delete', ({ kind, id }) => {
    const ok = deps.packs.deletePack(kind, id);
    if (kind === 'rules') syncEnabledRulesPacks();
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok };
  });

  registerTypedRpc(registry, 'packs.importPrismpet', ({ sourceDir, packId }) => {
    const resolvedDir = sourceDir?.trim() || detectDefaultPrismPetAssetsDir() || undefined;
    const imported = deps.packs.importPrismPetSprites({ ...(resolvedDir ? { sourceDir: resolvedDir } : {}), packId });
    deps.onStateChanged();
    deps.onBroadcastStage();
    return {
      id: imported.pack.meta.id,
      kind: 'entity',
      name: imported.pack.meta.name,
      version: imported.pack.meta.version,
      sourcePath: imported.manifestPath,
      mtimeMs: Date.now(),
      valid: true,
      speciesCount: imported.speciesIds?.length ?? 1,
      propsImported: Array.isArray(imported.propsImported) ? imported.propsImported.length : (imported.propsImported ?? 0),
      totalSpritesCopied: imported.totalSpritesCopied ?? imported.importedStates.length,
    };
  });

  // 5b. Studio Snapshot, Rules & System Parity (5 V7.0 RPCs)
  registerTypedRpc(registry, 'studio.getSnapshot', () => deps.buildSnapshot?.() ?? {});
  registerTypedRpc(registry, 'studio.getPetArt', ({ char, includeAtlas }) => {
    if (!deps.baseDir) return { ok: true, uris: {}, poses: {} };
    const slug = char ? parseCustomPetSlug(char) : null;
    if (slug) {
      const atlas = loadCustomDesktopPetFile(slug, 'atlas', deps.paths);
      const preview = loadCustomDesktopPetFile(slug, 'preview', deps.paths);
      const distinctPreview = preview && (!atlas || preview.hash !== atlas.hash) ? preview : null;
      return { ok: true, char, ...(atlas ? { atlas: atlas.dataUri } : {}), ...(distinctPreview ? { preview: distinctPreview.dataUri } : {}) };
    }
    if (char && isDesktopPetCharacterId(char)) {
      const atlas = includeAtlas ? loadDesktopPetArtAsset(char, deps.baseDir, deps.paths, 'atlas') : null;
      return { ok: true, char, poses: loadDesktopPetCharPoseUris(char, deps.baseDir, deps.paths), ...(atlas ? { atlas: atlas.dataUri } : {}) };
    }
    return { ok: true, uris: loadDesktopPetArtUris(deps.baseDir, deps.paths) };
  });
  registerTypedRpc(registry, 'pet.importCustom', ({ fileName, dataBase64, id, name, zhName, format, chromakey, cols, rows, fps, physics, blendMode }) => {
    try {
      const cleanB64 = dataBase64.replace(/^data:[^,]*;base64,/i, '').trim();
      if (!cleanB64 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanB64)) return { ok: false, error: 'Invalid base64 image payload' };
      const bytes = Buffer.from(cleanB64, 'base64');
      const root = join(deps.paths.oasisHome, 'pet-art');
      const opts = {
        ...(id ? { id } : {}), ...(name ? { name } : {}), ...(zhName ? { zhName } : {}),
        ...(format ? { format } : {}), ...(chromakey ? { chromakey } : {}),
        ...(cols !== undefined ? { cols } : {}), ...(rows !== undefined ? { rows } : {}), ...(fps !== undefined ? { fps } : {}),
        ...(physics ? { physics } : {}), ...(blendMode ? { blendMode } : {}),
      };
      const isZip = fileName.toLowerCase().endsWith('.zip') || (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04);
      const res = isZip
        ? importCustomPetFromZipBuffer(root, fileName, bytes, opts)
        : importCustomPetFromBuffers(root, { filename: fileName, atlasBuffer: bytes }, opts);
      clearDesktopPetArtCache(); deps.onStateChanged(); deps.onBroadcastStage();
      return { ok: true, characterId: res.characterId, manifest: res.manifest, chromakeyApplied: res.manifest.chromakeyApplied === 'magenta' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
  registerTypedRpc(registry, 'pet.deleteCustom', ({ id }) => {
    const slug = parseCustomPetSlug(id) ?? id;
    const removed = removeCustomPet(join(deps.paths.oasisHome, 'pet-art'), slug);
    if (!removed) return { ok: false, error: `Custom companion "${slug}" not found` };
    if (deps.settings.getConfig().desktopPet.character === `custom:${slug}`) {
      deps.settings.updateConfig({ desktopPet: { character: 'pup' } });
    }
    deps.onCustomPetDeleted?.(`custom:${slug}`);
    clearDesktopPetArtCache(); deps.onStateChanged(); deps.onBroadcastStage();
    return { ok: true, removed: slug };
  });
  registerTypedRpc(registry, 'pet.event', async ({ kind, quip, durationMs, humorPct }) => {
    const cleanQuip = typeof quip === 'string' ? quip.replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 64) : '';
    const finalQuip = cleanQuip || (kind === 'chat' ? (deps.pickPetChatQuip?.() ?? '') : '');
    if (kind === 'speech' && !finalQuip) return { ok: false, handled: false, error: 'quip text is required' };
    const cfg = deps.settings.getConfig();
    if (!deps.audioBridge.isAvailable() || !cfg.desktopPet.enabled) {
      return { ok: false, handled: false, error: !deps.audioBridge.isAvailable() ? 'floating desktop pet requires macOS companion' : 'desktop pet is disabled' };
    }
    const dispatch = resolvePetEventDispatch({
      kind, character: cfg.desktopPet.character, finalQuip, baseDir: deps.baseDir, paths: deps.paths,
      locale: cfg.locale.locale, hostLang: deps.getHostLang?.() ?? (process.env.LC_ALL || process.env.LANG || null),
    });
    if (!dispatch.ok) return { ok: false, handled: false, error: dispatch.error };
    const dur = Math.max(600, Math.min(6000, Math.round(durationMs ?? (kind === 'chat' ? 4800 : 2800))));
    deps.onPetPlayEvent?.(dispatch.dispatchKind, humorPct);
    const handled = await deps.audioBridge.sendPetEvent({
      kind: dispatch.dispatchKind, ...(dispatch.effectiveQuip ? { quip: dispatch.effectiveQuip } : {}),
      ...(typeof humorPct === 'number' ? { humorPct } : {}), durationMs: dur,
    });
    return {
      ok: true, handled, kind: dispatch.dispatchKind,
      ...(dispatch.frontFacingChase ? { requestedKind: 'chase', convertedTo: 'stroll', note: dispatch.note } : {}),
      ...(dispatch.effectiveQuip ? { quip: dispatch.effectiveQuip } : {}),
    };
  });
  registerTypedRpc(registry, 'rules.list', () => ({ rules: listStudioRules(deps.packs) }));
  registerTypedRpc(registry, 'rules.save', ({ rules }) => { const res = saveStudioRules(deps.packs, deps.rulesEngine, rules); deps.onStateChanged(); return res; });
  registerTypedRpc(registry, 'system.relaunch', async ({ withProxy }) => {
    const { result } = await executeHostRelaunch(deps, { withProxy: withProxy !== false });
    return { ok: result.scheduled, message: result.scheduled ? `Relaunch scheduled (${result.reason})` : undefined, error: result.scheduled ? undefined : result.reason };
  });
  registerTypedRpc(registry, 'system.getVersionInfo', async ({ force, channel }) => {
    const cfg = deps.settings.getConfig();
    const useChannel = channel ?? cfg.updates.channel;
    const effectiveLang = resolveEffectiveLocale(cfg.locale.locale, process.env.LC_ALL || process.env.LANG || 'en');
    const upd = deps.updateService
      ? (force ? await deps.updateService.check({ force: true, channel: useChannel, language: effectiveLang }) : deps.updateService.getState())
      : null;
    const diagSnap = deps.diagnostics?.snapshot(deps.getDiagnosticsGauges?.() ?? {});
    const diagnosticsErrors = diagSnap ? diagSnap.events.filter((e) => e.level === 'error').length : 0;
    return {
      ok: true,
      currentVersion: OASIS_PROTOCOL_VERSION,
      protocolVersion: OASIS_PROTOCOL_VERSION,
      nodeVersion: process.versions.node,
      uptimeSec: Math.max(0, Math.round((Date.now() - (deps.startedAtMs ?? Date.now())) / 1000)),
      diagnosticsErrors,
      channel: upd?.channel ?? useChannel,
      latestVersion: upd?.latestVersion ?? null,
      updateAvailable: upd?.updateAvailable ?? false,
      ...(typeof upd?.upToDate === 'boolean' ? { upToDate: upd.upToDate } : {}),
      canAutoUpdate: upd?.canAutoUpdate ?? false,
      releaseUrl: upd?.releaseUrl,
      releaseNotes: upd?.releaseNotes,
      publishedAt: upd?.publishedAt,
      checkedAt: upd?.checkedAt,
      updateStatus: upd?.updateStatus ?? 'idle',
      ...(upd?.updateError || upd?.error ? { updateError: upd.updateError || upd.error } : {}),
    };
  }, { timeoutMs: 20_000 });
}
