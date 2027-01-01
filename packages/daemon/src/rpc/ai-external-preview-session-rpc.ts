import { randomBytes } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  aiKeyVaultTarget,
  llmConfigFromProtocolProfile,
  toProtocolExternalWorkerInfo,
  type SpreadsheetPageResult,
} from '@agy-oasis/power-services';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import { resolveHubTargetId } from '../open-studio.js';
import { assertExternalAgentAllowed } from '../power-adapter.js';
import { registerTypedRpc, resolveConfinedWorkspaceDir, type DaemonRpcDeps } from './types.js';

function normalizeOfficePage(handleId: string, filePath: string, page: SpreadsheetPageResult): Record<string, unknown> {
  const sheetNames = page.sheets.map((s) => s.name);
  return {
    handleId,
    fileName: basename(filePath),
    kind: 'spreadsheet',
    format: page.format,
    sheets: sheetNames,
    activeSheet: page.activeSheetName || sheetNames[page.activeSheetIndex] || '',
    columns: page.columns,
    rows: page.rows.map((r) => r.map((c) => String(c ?? ''))),
    totalRows: page.matchedRows ?? page.totalRows,
    offset: page.rowOffset,
    limit: page.rowLimit,
  };
}

export function registerAiExternalPreviewSessionRpcs(registry: RpcRegistry, deps: DaemonRpcDeps): void {
  const resolveDefaultLlm = () => {
    const aiCfg = deps.settings.getConfig().ai;
    const profile =
      aiCfg.providers.find((p) => p.id === aiCfg.defaultProviderId) ?? aiCfg.providers[0];
    return profile ? llmConfigFromProtocolProfile(profile) : undefined;
  };

  // 9. AI Assist (7 RPCs)
  registerTypedRpc(registry, 'ai.listProviders', () => ({
    providers: deps.settings.getConfig().ai.providers,
  }));

  registerTypedRpc(registry, 'ai.saveProvider', async ({ apiKey, ...profile }) => {
    const cfg = deps.settings.getConfig().ai;
    const existing = cfg.providers.find((p) => p.id === profile.id);
    let hasApiKey = existing?.hasApiKey ?? profile.hasApiKey;
    if (apiKey && apiKey.trim()) {
      const res = await deps.power.vault.write(aiKeyVaultTarget(profile.id), apiKey.trim());
      hasApiKey = res.ok;
      if (res.ok) await deps.power.vault.remove(`agy-oasis-ai:${profile.id}`).catch(() => {});
    }
    const nextProfile = { ...profile, hasApiKey };
    const others = cfg.providers.filter((p) => p.id !== profile.id);
    const providers = [...others, nextProfile];
    deps.settings.updateConfig({
      ai: { providers, defaultProviderId: cfg.defaultProviderId ?? nextProfile.id },
      externalAgents: { customApiEnabled: true },
    });
    deps.power.externalAgents.orchestrator.syncApiProviders(providers);
    deps.onStateChanged();
    return nextProfile;
  });

  registerTypedRpc(registry, 'ai.deleteProvider', async ({ id }) => {
    const cfg = deps.settings.getConfig().ai;
    const providers = cfg.providers.filter((p) => p.id !== id);
    await Promise.all([
      deps.power.vault.remove(aiKeyVaultTarget(id)).catch(() => {}),
      deps.power.vault.remove(`agy-oasis-ai:${id}`).catch(() => {}),
    ]);
    deps.settings.updateConfig({
      ai: {
        providers,
        defaultProviderId: cfg.defaultProviderId === id ? (providers[0]?.id ?? null) : cfg.defaultProviderId,
      },
    });
    deps.power.externalAgents.orchestrator.syncApiProviders(providers);
    deps.onStateChanged();
    return { ok: true };
  });

  registerTypedRpc(registry, 'ai.translateThinking', async ({ text, targetLocale }, ctx) => {
    const llm = resolveDefaultLlm();
    const mode = deps.settings.getConfig().ai.thinkingTranslatorMode;
    const res = await deps.power.aiAssist.translateThinking({
      text,
      targetLang: targetLocale,
      engine: llm && mode === 'llm' ? 'ai' : 'free',
      transport: mode === 'free-edge' ? 'edge' : 'google-gtx',
      provider: llm,
    }, ctx.signal);
    return { translated: res.text, cached: res.cached };
  }, { timeoutMs: 90_000 });

  registerTypedRpc(registry, 'ai.translateTitle', async ({ title, targetLocale }, ctx) => {
    const llm = resolveDefaultLlm();
    const res = await deps.power.aiAssist.translateTitle({
      title,
      targetLang: targetLocale,
      engine: llm ? 'ai' : 'free',
      provider: llm,
    }, ctx.signal);
    return { translated: res.text, cached: res.cached };
  }, { timeoutMs: 90_000 });

  registerTypedRpc(registry, 'ai.predictIntent', async ({ draft }, ctx) => {
    const provider = resolveDefaultLlm();
    if (!provider) return { suggestion: '', confidence: 0 };
    const res = await deps.power.aiAssist.predictIntent({
      turns: [{ role: 'user', content: draft }],
      provider,
    }, ctx.signal);
    return { suggestion: res.suggestion, confidence: res.suggestion ? 0.72 : 0 };
  }, { timeoutMs: 90_000 });

  registerTypedRpc(registry, 'ai.enhancePrompt', async ({ prompt, workspacePath }, ctx) => {
    const provider = resolveDefaultLlm();
    if (!provider) return { enhanced: prompt };
    const confined = workspacePath ? resolveConfinedWorkspaceDir(workspacePath, deps.getWorkspaceRoots()) : deps.getWorkspaceRoots()[0];
    const res = await deps.power.aiAssist.enhancePrompt({
      draft: prompt,
      workspacePath: confined,
      provider,
    }, ctx.signal);
    return { enhanced: res.enhanced || prompt };
  }, { timeoutMs: 90_000 });

  // 10. External Agents (5 RPCs)
  registerTypedRpc(registry, 'external.listWorkers', () => ({
    workers: deps.power.externalAgents.orchestrator.listWorkers().map(toProtocolExternalWorkerInfo),
  }));

  registerTypedRpc(registry, 'external.ask', async ({ backend, prompt, cwd, model }, ctx) => {
    const cfg = deps.settings.getConfig();
    deps.power.externalAgents.orchestrator.syncApiProviders(cfg.ai.providers);
    const resolved = deps.power.externalAgents.orchestrator.resolveBackend(backend).backend;
    assertExternalAgentAllowed(cfg.externalAgents, backend, resolved?.kind);
    const res = await deps.power.externalAgents.orchestrator.ask({
      backend,
      prompt,
      cwd: resolveConfinedWorkspaceDir(cwd, deps.getWorkspaceRoots()),
      model,
      signal: ctx.signal,
    });
    return { output: res.text || res.error || '', durationMs: res.durationMs };
  }, { timeoutMs: 615_000 });

  registerTypedRpc(registry, 'external.workerRun', ({ backend, prompt, cwd, ownerConversationId }) => {
    const cfg = deps.settings.getConfig();
    deps.power.externalAgents.orchestrator.syncApiProviders(cfg.ai.providers);
    const resolved = deps.power.externalAgents.orchestrator.resolveBackend(backend).backend;
    assertExternalAgentAllowed(cfg.externalAgents, backend, resolved?.kind);
    const rec = deps.power.externalAgents.orchestrator.runWorker({
      backend,
      prompt,
      cwd: resolveConfinedWorkspaceDir(cwd, deps.getWorkspaceRoots()),
      ownerConversationId,
      maxConcurrentWorkers: cfg.externalAgents.maxConcurrentWorkers,
    });
    deps.onStateChanged();
    deps.onBroadcastStage();
    return toProtocolExternalWorkerInfo(rec);
  });

  registerTypedRpc(registry, 'external.waitWorkers', async ({ workerIds, timeoutMs }, ctx) => {
    const res = await deps.power.externalAgents.orchestrator.waitWorkers({
      workerIds,
      until: 'all',
      waitMs: timeoutMs ?? 60_000,
      signal: ctx.signal,
    });
    return { workers: res.workers.map(toProtocolExternalWorkerInfo) };
  }, { timeoutMs: 615_000 });

  registerTypedRpc(registry, 'external.cancelWorker', ({ workerId }) => {
    const ok = deps.power.externalAgents.orchestrator.cancelWorker(workerId);
    deps.onStateChanged();
    deps.onBroadcastStage();
    return { ok };
  });

  // 11. Preview (5 RPCs)
  registerTypedRpc(registry, 'preview.officeList', () => {
    try {
      const files = deps.power.preview.listWorkspaceOfficeFiles(deps.getWorkspaceRoots());
      return { ok: true, files: files.map((f) => f.path) };
    } catch (err) {
      return { ok: false, files: [], error: err instanceof Error ? err.message : String(err) };
    }
  });
  const rememberOfficeHandle = (handle: { handleId: string; filePath: string; workspaceRoot: string; createdAtMs: number; sheetNames?: string[] }) => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const [k, v] of deps.officeHandles) {
      if (v.createdAtMs < cutoff) deps.officeHandles.delete(k);
    }
    while (deps.officeHandles.size >= 64) {
      const oldest = deps.officeHandles.keys().next().value;
      if (!oldest) break;
      deps.officeHandles.delete(oldest);
    }
    deps.officeHandles.set(handle.handleId, handle);
  };
  registerTypedRpc(registry, 'preview.officeOpen', ({ filePath }) => {
    // Strictly validate against server-known workspace roots (never trust caller-supplied workspaceRoot).
    const roots = deps.getWorkspaceRoots();
    const ext = extname(filePath).toLowerCase();
    const handleId = `off_${randomBytes(6).toString('hex')}`;
    if (ext === '.docx') {
      const doc = deps.power.preview.readValidatedDocxFile(filePath, { allowedWorkspaceRoots: roots });
      rememberOfficeHandle({ handleId, filePath: doc.filePath, workspaceRoot: roots[0] ?? '', createdAtMs: Date.now() });
      return {
        handleId,
        fileName: basename(doc.filePath),
        kind: 'docx',
        filePath: doc.filePath,
        sizeBytes: doc.sizeBytes,
        paragraphs: doc.textPreview.split('\n\n').filter(Boolean),
      };
    }
    const page = deps.power.preview.previewSpreadsheetFile(filePath, { allowedWorkspaceRoots: roots, rowOffset: 0, rowLimit: 200 });
    rememberOfficeHandle({
      handleId,
      filePath,
      workspaceRoot: roots[0] ?? '',
      createdAtMs: Date.now(),
      sheetNames: page.sheets.map((s) => s.name),
    });
    return normalizeOfficePage(handleId, filePath, page);
  });

  registerTypedRpc(registry, 'preview.officePage', ({ handleId, sheet, offset, limit, query }) => {
    const handle = deps.officeHandles.get(handleId);
    if (!handle) throw new Error(`Unknown office preview handle: ${handleId}`);
    const roots = deps.getWorkspaceRoots();
    let sheetIndex = 0;
    if (sheet) {
      const byName = handle.sheetNames?.indexOf(sheet) ?? -1;
      if (byName >= 0) sheetIndex = byName;
      else if (/^\d+$/.test(sheet)) sheetIndex = Number(sheet);
    }
    const page = deps.power.preview.previewSpreadsheetFile(handle.filePath, {
      allowedWorkspaceRoots: roots,
      sheetIndex,
      rowOffset: offset,
      rowLimit: limit,
      query,
    });
    handle.sheetNames = page.sheets.map((s) => s.name);
    return normalizeOfficePage(handleId, handle.filePath, page);
  });

  registerTypedRpc(registry, 'preview.localHtmlRegister', ({ filePath }) => {
    // Strictly validate against server-known workspace roots (never trust caller-supplied workspaceRoot).
    const info = deps.getServerInfo();
    if (!info || !info.port) throw new Error('Sidecar HTTP server is not listening');
    const reg = deps.htmlJail.register(filePath, { allowedRoots: deps.getWorkspaceRoots() });
    const origin = `http://${info.host}:${info.port}`;
    return { url: `${origin}${reg.urlPath}`, token: reg.token, expiresAt: Date.now() + 30 * 60 * 1000 };
  });

  registerTypedRpc(registry, 'preview.localHtmlRevoke', ({ token }) => ({
    ok: deps.htmlJail.revoke(token),
  }));

  // 12. Session Ops (5 RPCs)
  registerTypedRpc(registry, 'session.fork', async ({ conversationId, turnNumber, stepIndex }, ctx) => {
    const tm = deps.getTargetManager();
    const targetId = resolveHubTargetId(tm, ctx.targetId, conversationId, deps.hubActiveCascades);
    if (!tm || !targetId) return { ok: false, error: tm ? 'No attached Antigravity hub window' : 'CDP target unavailable' };
    const expr = deps.power.sessionOps.buildHostForkExpression({
      conversationId,
      ...(stepIndex !== undefined ? { forkAtStepIndex: stepIndex } : {}),
      ...(turnNumber !== undefined ? { turnNumber } : {}),
    });
    const res = (await tm.evaluateTarget(targetId, expr, { awaitPromise: true, timeoutMs: 15_000 })) as
      | { ok?: boolean; newConversationId?: string; promotedViaSideQuestion?: boolean; fallbackReason?: string }
      | null;
    if (!res) return { ok: false, error: 'No attached Antigravity hub window' };
    return {
      ok: Boolean(res.ok),
      newConversationId: res.newConversationId,
      promotedViaSideQuestion: res.promotedViaSideQuestion,
      fallbackReason: res.fallbackReason,
      error: res.ok ? undefined : res.fallbackReason,
    };
  });

  registerTypedRpc(registry, 'session.editResend', async ({ conversationId, turnNumber, stepIndex, rollbackStepIndex, text }, ctx) => {
    const tm = deps.getTargetManager();
    const targetId = resolveHubTargetId(tm, ctx.targetId, conversationId, deps.hubActiveCascades);
    if (!tm || !targetId) return { ok: false, error: tm ? 'No attached Antigravity hub window' : 'CDP target unavailable' };
    const expr = deps.power.sessionOps.buildHostEditResendExpression({
      conversationId,
      ...(rollbackStepIndex !== undefined ? { rollbackStepIndex } : stepIndex !== undefined ? { rollbackStepIndex: stepIndex - 1 } : {}),
      ...(stepIndex !== undefined ? { stepIndex } : {}),
      ...(turnNumber !== undefined ? { turnNumber } : {}),
      editedPrompt: text,
    });
    const res = (await tm.evaluateTarget(targetId, expr, { awaitPromise: true, timeoutMs: 15_000 })) as
      | { ok?: boolean; fallbackReason?: string }
      | null;
    if (!res) return { ok: false, error: 'No attached Antigravity hub window' };
    return { ok: Boolean(res.ok), fallbackReason: res.fallbackReason, error: res.ok ? undefined : res.fallbackReason };
  });

  registerTypedRpc(registry, 'session.exportMarkdown', ({ conversationId, includeToolOutputs, includeThinking, title }) => {
    try {
      const exported = deps.power.sessionOps.exportConversationMarkdown(conversationId, {
        appDataDir: deps.paths.appDataDir,
        includeTools: includeToolOutputs,
        includeToolOutputs,
        includeThinking,
        title,
      });
      return { ok: true, filename: exported.filename, markdown: exported.markdown, turnCount: exported.turnCount, bytes: exported.bytes };
    } catch (err) {
      return { ok: false, filename: '', markdown: '', turnCount: 0, bytes: 0, error: err instanceof Error ? err.message : String(err) };
    }
  });

  registerTypedRpc(registry, 'session.searchHistory', ({ query, limit }) => {
    const hits = deps.power.sessionOps.searchConversationHistory({
      query,
      appDataDirs: [deps.paths.appDataDir, deps.paths.cliDataDir],
      limit,
    });
    return { hits: hits as unknown as Record<string, unknown>[] };
  });

  registerTypedRpc(registry, 'session.compact', async ({ conversationId }, ctx) => {
    const tm = deps.getTargetManager();
    if (!tm) return { ok: false };
    const hubs = tm.getAttachedHubIds();
    const exactId = conversationId ? hubs.find((id) => deps.hubActiveCascades?.get(id) === conversationId) ?? null : null;
    const singleUnreported = Boolean(conversationId && !exactId && hubs.length === 1 && !deps.hubActiveCascades?.get(hubs[0]!));
    const targetId = conversationId ? (exactId ?? (singleUnreported ? hubs[0]! : null)) : resolveHubTargetId(tm, ctx.targetId, undefined, deps.hubActiveCascades);
    if (!targetId) return { ok: false };
    const cidJson = JSON.stringify(conversationId ?? '');
    const res = await tm.evaluateTarget(
      targetId,
      `(() => { try { const want = ${cidJson}, st = globalThis.__OasisStage; if (${singleUnreported ? 'true' : 'false'} && want) { const cur = String(st?.getDiagnostics?.()?.activeCascadeId || '').trim(); if (cur && cur !== want) return false; const p = String(location?.pathname || ''); const pm = p.match(/^\\/(?:c|conversation)\\/([^/?#]+)/i); if (pm?.[1] && decodeURIComponent(pm[1]) !== want) return false; const um = String(location?.href || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i); if (um?.[0] && um[0].toLowerCase() !== want.toLowerCase()) return false; } if (typeof st?.triggerCompact === 'function') return st.triggerCompact() !== false; if (typeof st?.runtime?.triggerCompact === 'function') return st.runtime.triggerCompact() !== false; } catch {} return false; })()`,
    );
    return { ok: Boolean(res) };
  });
}
