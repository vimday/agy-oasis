import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { parse, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import type { DevToolsTarget, WslRelayAdapter } from '@agy-oasis/host-bridge';
import type { ExternalAgentAdapter } from './mcp-tool-defs.js';

export function createExternalAgentAdapter(
  power: PowerServices,
  _db: OasisDb,
  settings: SettingsStore,
): ExternalAgentAdapter {
  const orch = power.externalAgents.orchestrator;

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
      const res = await orch.ask({
        target,
        prompt: String(args.prompt ?? ''),
        cwd: typeof args.cwd === 'string' && args.cwd ? args.cwd : process.cwd(),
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
      if (args.waitOnly && sessionId) {
        const waited = await orch.waitWorkers({
          workerIds: [sessionId],
          until: 'all',
          waitMs: typeof args.waitMs === 'number' ? args.waitMs : 30_000,
        });
        return { ok: true, timedOut: waited.timedOut, worker: waited.workers[0] ?? orch.getWorker(sessionId) };
      }
      const rec = orch.runWorker({
        workerId: sessionId,
        target: typeof args.target === 'string' && args.target ? args.target : undefined,
        prompt: String(args.prompt ?? ''),
        cwd: typeof args.cwd === 'string' && args.cwd ? args.cwd : process.cwd(),
        ownerConversationId: typeof args.conversationId === 'string' ? args.conversationId : undefined,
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
        ok: true,
        timedOut: res.timedOut,
        completedIds: res.completedIds,
        pendingIds: res.pendingIds,
        workers: res.workers,
      };
    },
  };
}

function readPostJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (c: Buffer) => {
      total += c.length;
      if (total <= 65_536) chunks.push(c);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown;
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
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
      const body = req.method === 'POST' ? await readPostJson(req) : {};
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

const HOME_DIR_RESOLVED = resolvePath(homedir());

export function filterSafeWorkspaceRoots(raw: string[], max = 8): string[] {
  const isSafe = (p: string): boolean => {
    if (!p || !existsSync(p)) return false;
    const norm = resolvePath(p);
    return norm !== parse(norm).root && norm !== HOME_DIR_RESOLVED;
  };
  return [...new Set(raw.filter(isSafe))].slice(0, max);
}

export function proxyConfigFingerprint(p: {
  mode: string; host: string; port: number; username?: string; bypassList: string; disableHttp2: boolean;
}, pwVersion = 0): string {
  return `${p.mode}|${p.host}|${p.port}|${p.username ?? ''}|${p.bypassList}|${p.disableHttp2}|${pwVersion}`;
}
