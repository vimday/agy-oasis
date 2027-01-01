import { realpathSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { parse, resolve as resolvePath, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ExternalAgentsConfig } from '@agy-oasis/protocol';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import type { DevToolsTarget, WslRelayAdapter } from '@agy-oasis/host-bridge';
import type { ExternalAgentAdapter } from './mcp-tool-defs.js';
import { resolveConfinedWorkspaceDir } from './rpc/types.js';

export function assertExternalAgentAllowed(
  extCfg: ExternalAgentsConfig,
  rawBackend?: string,
  resolvedKind?: string,
): void {
  if (!extCfg.enabled) {
    throw Object.assign(new Error('External agents are disabled in Oasis settings.'), { code: 'EXTERNAL_AGENTS_DISABLED' });
  }
  const norm = (rawBackend ?? '').trim().toLowerCase().split('::', 1)[0] ?? '';
  const kind = resolvedKind || (
    norm === 'codex' || norm.startsWith('codex-') ? 'codex' :
    norm === 'claude' || norm.startsWith('claude-') ? 'claude' :
    norm === 'custom-api' || norm.startsWith('api-') || norm.startsWith('api:') ? 'custom-api' :
    norm === 'companion' || norm.startsWith('companion-') ? 'companion-adapter' :
    ''
  );
  if (kind === 'codex' && !extCfg.codexEnabled) {
    throw Object.assign(new Error('Codex external agent backend is disabled in Oasis settings.'), { code: 'EXTERNAL_BACKEND_DISABLED' });
  }
  if (kind === 'claude' && !extCfg.claudeEnabled) {
    throw Object.assign(new Error('Claude external agent backend is disabled in Oasis settings.'), { code: 'EXTERNAL_BACKEND_DISABLED' });
  }
  if (kind === 'custom-api' && !extCfg.customApiEnabled) {
    throw Object.assign(new Error('Custom API external agent backend is disabled in Oasis settings.'), { code: 'EXTERNAL_BACKEND_DISABLED' });
  }
  if (kind === 'companion-adapter' && !extCfg.companionAdaptersEnabled) {
    throw Object.assign(new Error('Companion external agent adapters are disabled in Oasis settings.'), { code: 'EXTERNAL_BACKEND_DISABLED' });
  }
}

export function createExternalAgentAdapter(
  power: PowerServices,
  _db: OasisDb,
  settings: SettingsStore,
  getWorkspaceRoots?: () => string[],
): ExternalAgentAdapter {
  const orch = power.externalAgents.orchestrator;
  const safeCwd = (raw: unknown): string => {
    const s = typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
    return getWorkspaceRoots ? resolveConfinedWorkspaceDir(s, getWorkspaceRoots()) : (s ?? process.cwd());
  };

  return {
    async listWorkers(args) {
      const cfg = settings.getConfig();
      orch.syncApiProviders(cfg.ai.providers);
      const convId = typeof args.conversationId === 'string' ? args.conversationId : undefined;
      const stored = orch.listWorkers(convId ? { ownerConversationId: convId } : undefined);
      return {
        enabled: cfg.externalAgents.enabled,
        backends: orch.listBackends(),
        activeWorkers: stored.filter((w) => w.status === 'running'),
        recentWorkers: stored.slice(0, 20),
      };
    },

    async ask(args) {
      const cfg = settings.getConfig();
      orch.syncApiProviders(cfg.ai.providers);
      const target = typeof args.target === 'string' ? args.target : undefined;
      const resolved = orch.resolveBackend(target).backend;
      assertExternalAgentAllowed(cfg.externalAgents, target, resolved?.kind);
      const sysPrompt = typeof args.systemPrompt === 'string' && args.systemPrompt.trim() ? args.systemPrompt.trim() : '';
      const rawPrompt = String(args.prompt ?? '');
      const res = await orch.ask({
        target,
        prompt: sysPrompt ? `${sysPrompt}\n\n${rawPrompt}` : rawPrompt,
        cwd: safeCwd(args.cwd),
        reasoningEffort: typeof args.reasoningEffort === 'string' ? args.reasoningEffort : undefined,
      });
      return {
        ok: res.ok,
        backendId: res.backendId,
        text: res.text,
        durationMs: res.durationMs,
        error: res.error,
      };
    },

    async runWorker(args) {
      const cfg = settings.getConfig();
      orch.syncApiProviders(cfg.ai.providers);
      const sessionId = typeof args.sessionId === 'string' && args.sessionId.trim() ? args.sessionId.trim() : undefined;
      if (args.waitOnly) {
        if (!sessionId) return { ok: false, code: 'SESSION_ID_REQUIRED', error: 'waitOnly requires sessionId' };
        const waited = await orch.waitWorkers({
          workerIds: [sessionId],
          until: 'all',
          waitMs: typeof args.waitMs === 'number' ? args.waitMs : 30_000,
        });
        const worker = waited.workers[0] ?? orch.getWorker(sessionId);
        return { ok: waited.ok && Boolean(worker), timedOut: waited.timedOut, worker, missingIds: waited.missingIds };
      }
      const target = typeof args.target === 'string' && args.target ? args.target : undefined;
      const resolved = orch.resolveBackend(target).backend;
      assertExternalAgentAllowed(cfg.externalAgents, target, resolved?.kind);
      const rec = orch.runWorker({
        workerId: sessionId,
        target,
        prompt: String(args.prompt ?? ''),
        cwd: safeCwd(args.cwd),
        ownerConversationId: typeof args.conversationId === 'string' ? args.conversationId : undefined,
        maxConcurrentWorkers: cfg.externalAgents.maxConcurrentWorkers,
      });
      return { ok: true, workerId: rec.workerId, status: rec.status, backend: rec.backendId, worker: rec };
    },

    async waitWorkers(args) {
      const members = Array.isArray(args.members) ? args.members.map(String) : [];
      const until = args.until === 'any' ? 'any' : 'all';
      const waitMs = typeof args.waitMs === 'number' ? args.waitMs : 60_000;
      const ids = members.length ? members : orch.listWorkers({ status: 'running' }).map((w) => w.workerId);
      const res = await orch.waitWorkers({ workerIds: ids, until, waitMs });
      return {
        ok: res.ok,
        timedOut: res.timedOut,
        completedIds: res.completedIds,
        pendingIds: res.pendingIds,
        ...(res.missingIds?.length ? { missingIds: res.missingIds } : {}),
        workers: res.workers,
      };
    },
  };
}

function readPostJson(req: IncomingMessage): Promise<{ body: Record<string, unknown>; tooLarge?: boolean; aborted?: boolean }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const finish = (val: { body: Record<string, unknown>; tooLarge?: boolean; aborted?: boolean }) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    req.on('data', (c: Buffer) => {
      if (settled) return;
      total += c.length;
      if (total > 65_536) { chunks.length = 0; req.resume(); finish({ body: {}, tooLarge: true }); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown;
        finish({ body: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {} });
      } catch {
        finish({ body: {} });
      }
    });
    req.on('close', () => finish({ body: {}, aborted: !req.complete }));
    req.on('error', () => finish({ body: {}, aborted: true }));
  });
}

export function createOfficeHttpHandler(
  power: PowerServices,
  getWorkspaceRoots: () => string[],
  onRecentOfficeFiles?: (paths: string[]) => void,
) {
  return async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> => {
    if ((req.method !== 'GET' && req.method !== 'POST') || !url.pathname.startsWith('/office/')) return false;
    const send = (status: number, body: unknown) => {
      if (res.headersSent || res.writableEnded || res.destroyed) return;
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    const roots = getWorkspaceRoots();
    try {
      if (url.pathname === '/office/list') {
        const files = power.preview.listWorkspaceOfficeFiles(roots);
        onRecentOfficeFiles?.(files.slice(0, 12).map((f) => f.path));
        send(200, { ok: true, files });
        return true;
      }
      let body: Record<string, unknown> = {};
      if (req.method === 'POST') {
        const parsed = await readPostJson(req);
        if (parsed.aborted) return true;
        if (parsed.tooLarge) { send(413, { ok: false, error: 'Request body too large' }); return true; }
        body = parsed.body;
      }
      const filePath = (typeof body.filePath === 'string' ? body.filePath : url.searchParams.get('path') ?? '').trim();
      if (!filePath) {
        send(400, { ok: false, error: 'Missing path parameter' });
        return true;
      }
      if (url.pathname === '/office/spreadsheet') {
        const sheetIndex = Number(body.sheetIndex ?? url.searchParams.get('sheet') ?? 0) || 0;
        const rowOffset = Number(body.rowOffset ?? url.searchParams.get('offset') ?? 0) || 0;
        const rowLimit = Number(body.rowLimit ?? url.searchParams.get('limit') ?? 200) || 200;
        const query = typeof body.query === 'string' ? body.query : url.searchParams.get('q') ?? '';
        const data = power.preview.previewSpreadsheetFile(filePath, {
          allowedWorkspaceRoots: roots,
          sheetIndex,
          rowOffset,
          rowLimit,
          query,
        });
        onRecentOfficeFiles?.([filePath]);
        send(200, { ok: true, ...data, data });
        return true;
      }
      if (url.pathname === '/office/docx') {
        const doc = power.preview.readValidatedDocxFile(filePath, { allowedWorkspaceRoots: roots });
        onRecentOfficeFiles?.([doc.filePath]);
        send(200, {
          ok: true,
          filePath: doc.filePath,
          sizeBytes: doc.sizeBytes,
          entryCount: doc.entryCount,
          textPreview: doc.textPreview,
        });
        return true;
      }
      send(404, { ok: false, error: 'Unknown office route' });
      return true;
    } catch (err) {
      send(400, { ok: false, error: err instanceof Error ? err.message : String(err) });
      return true;
    }
  };
}

export function createWslRelayAdapter(power: PowerServices): WslRelayAdapter | undefined {
  if (!power.remoteSync.isWsl()) return undefined;
  return {
    endpointFor: (port: number) => power.remoteSync.wsl.endpointFor(port),
    rewriteTargets: (targets: DevToolsTarget[], port: number) =>
      power.remoteSync.wsl.rewriteTargets(targets as never, port) as unknown as DevToolsTarget[],
    close: () => power.remoteSync.wsl.close(),
  };
}

export function uriToFsPath(uri: string): string {
  if (!uri.startsWith('file://')) return uri;
  try { return fileURLToPath(uri); } catch { return uri; }
}

const normFsPath = (p: string): string => (process.platform === 'win32' ? p.toLowerCase() : p);

function resolveCanonicalHome(): string {
  const raw = homedir();
  try { return realpathSync.native(raw); } catch { return resolvePath(raw); }
}

export function filterSafeWorkspaceRoots(raw: string[], max = 8, homeOverride?: string): string[] {
  const homeReal = homeOverride
    ? (() => { try { return realpathSync.native(homeOverride); } catch { return resolvePath(homeOverride); } })()
    : resolveCanonicalHome();
  const homeNorm = normFsPath(homeReal);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const candidate of raw) {
    if (!candidate || candidate.includes('\0')) continue;
    let canonical: string;
    try { canonical = realpathSync.native(candidate); } catch { continue; }
    const norm = normFsPath(canonical);
    const rootPrefix = norm.endsWith(sep) ? norm : `${norm}${sep}`;
    if (norm === normFsPath(parse(canonical).root) || norm === homeNorm || homeNorm.startsWith(rootPrefix)) {
      continue;
    }
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(canonical);
      if (out.length >= max) break;
    }
  }
  return out;
}

export function proxyConfigFingerprint(p: {
  mode: string; host: string; port: number; username?: string; bypassList: string; disableHttp2: boolean;
}, pwVersion = 0): string {
  return `${p.mode}|${p.host}|${p.port}|${p.username ?? ''}|${p.bypassList}|${p.disableHttp2}|${pwVersion}`;
}
