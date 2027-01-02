import {
  AnyPackSchema,
  inferHookSourceProduct,
  OASIS_PROTOCOL_VERSION,
  RulesPackSchema,
  SCENE_PRESET_PATCHES,
  ScenePresetSchema,
  type AnyPack,
  type FocusJournalStats,
  type HookSourceProduct,
  type OasisPaths,
  type QuotaSnapshot,
  type RulesPack,
} from '@agy-oasis/protocol';
import { searchConversationHistory, type HistorySearchScope } from '@agy-oasis/power-services';
import type { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import type { ExchangeRateCache } from '@agy-oasis/telemetry';
import type { LiveSessionTrack } from './hook-receiver.js';
import {
  handleAppApplyAtelier, handleAppSnapshot, handleAppThemeCatalog, handleOpenAtelier, handleOpenCockpit,
} from './mcp-app-handlers.js';
import { buildMcpFocusRecapResult, formatLocalDateKey } from './mcp-focus-recap.js';
import {
  OASIS_MCP_TOOLS,
  type ExternalAgentAdapter,
  type McpToolCallResult,
  type McpToolDefinition,
} from './mcp-tool-defs.js';

export { OASIS_MCP_TOOLS, type ExternalAgentAdapter, type McpToolCallResult, type McpToolDefinition };

export interface OasisToolExecutorDeps {
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  rulesEngine: RulesEngine;
  paths?: OasisPaths;
  fxCache?: ExchangeRateCache;
  getLiveSessionCount?: () => number;
  getLiveSessions?: () => LiveSessionTrack[];
  getOwnerMode?: () => 'sidecar' | 'cli';
  getQuotaSnapshot?: () => QuotaSnapshot | null;
  getFocusStats?: () => FocusJournalStats;
  onConfigChanged?: () => void;
  externalAdapter?: ExternalAgentAdapter;
}

function okResult(text: string, structuredContent: Record<string, unknown>): McpToolCallResult {
  return { content: [{ type: 'text', text }], structuredContent };
}

function errResult(message: string): McpToolCallResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

/**
 * Shared tool executor backing both Sidecar `/mcp` and pure-CLI headless MCP stdio mode.
 */
export class OasisToolExecutor {
  private readonly deps: OasisToolExecutorDeps;

  constructor(deps: OasisToolExecutorDeps) {
    this.deps = deps;
  }

  async callTool(name: string, rawArgs: unknown): Promise<McpToolCallResult> {
    const args =
      rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
        ? (rawArgs as Record<string, unknown>)
        : {};

    try {
      switch (name) {
        case 'oasis_status':
          return this.handleStatus();
        case 'oasis_open_cockpit':
          return handleOpenCockpit(this.deps);
        case 'oasis_open_atelier':
          return handleOpenAtelier(this.deps);
        case 'oasis_app_snapshot':
          return handleAppSnapshot(this.deps);
        case 'oasis_app_theme_catalog':
          return handleAppThemeCatalog(this.deps);
        case 'oasis_app_apply_atelier':
          return handleAppApplyAtelier(this.deps, args);
        case 'oasis_set_scene':
          return this.handleSetScene(args);
        case 'oasis_create_pack':
          return this.handleCreatePack(args);
        case 'oasis_update_rules':
          return this.handleUpdateRules(args);
        case 'oasis_focus_recap':
          return this.handleFocusRecap(args);
        case 'oasis_search_history':
          return this.handleSearchHistory(args);
        case 'external_list_workers':
          return await this.handleExternalList(args);
        case 'external_ask':
          return await this.handleExternalAsk(args);
        case 'external_worker_run':
          return await this.handleExternalWorkerRun(args);
        case 'external_wait_workers':
          return await this.handleExternalWait(args);
        default:
          return errResult(`Unknown Oasis tool: ${name}`);
      }
    } catch (err) {
      return errResult(err instanceof Error ? err.message : String(err));
    }
  }

  private todayDateKey(): string {
    return formatLocalDateKey();
  }

  private handleStatus(): McpToolCallResult {
    const cfg = this.deps.settings.getConfig();
    const packs = this.deps.packs.listSummaries();
    const focusEnabled = cfg.telemetry.enabled && cfg.telemetry.focusChronometer;
    const today = focusEnabled ? this.deps.db.getFocusDaily(this.todayDateKey()) : null;
    const recentHooks = cfg.telemetry.enabled
      ? this.deps.db.listHookEvents(cfg.telemetry.includeCli ? 20 : 60)
          .filter((h) => cfg.telemetry.includeCli || inferHookSourceProduct({
            source: typeof h.raw?.source === 'string' ? (h.raw.source as HookSourceProduct) : undefined,
            transcriptPath: h.transcriptPath || (typeof h.raw?.transcriptPath === 'string' ? h.raw.transcriptPath : undefined),
            artifactDirectoryPath: typeof h.raw?.artifactDirectoryPath === 'string' ? h.raw.artifactDirectoryPath : undefined,
          }) !== 'cli')
          .slice(0, 20)
      : [];
    const activeSessions = cfg.telemetry.enabled ? this.deps.getLiveSessionCount?.() ?? 0 : 0;
    const focusMinutes = Math.round((today?.activeSeconds ?? 0) / 60);
    const owner = this.deps.getOwnerMode?.() ?? 'cli';
    const quota = cfg.telemetry.enabled ? this.deps.getQuotaSnapshot?.() ?? null : null;
    const quota5hRemainingPct = quota?.primary5h ? Math.round(quota.primary5h.remainingFraction * 100) : null;
    const quota7dRemainingPct = quota?.primary7d ? Math.round(quota.primary7d.remainingFraction * 100) : null;

    const payload = {
      title: 'Oasis System',
      version: OASIS_PROTOCOL_VERSION,
      owner,
      scene: cfg.scene,
      muted: cfg.sensory.muted,
      themePreset: cfg.theme.preset,
      themeEnabled: cfg.theme.enabled,
      applyToHost: cfg.theme.applyToHost,
      locale: cfg.locale.locale,
      translateHostUi: cfg.locale.translateHostUi,
      pianoMode: cfg.sensory.pianoMode,
      pianoTypingMode: cfg.sensory.pianoTypingMode,
      pianoMelodyTrack: cfg.sensory.pianoMelodyTrack,
      pianoMelodyLoop: cfg.sensory.pianoMelodyLoop,
      desktopPet: cfg.desktopPet,
      activeSessions,
      packCount: packs.length,
      focusEnabled, focusMinutes,
      quota5hRemainingPct,
      quota7dRemainingPct,
      recentHookCount: recentHooks.length,
      summary: `Scene: ${cfg.scene} (${owner}) · ${activeSessions} session(s) · ${packs.length} pack(s)${focusEnabled ? ` · ${focusMinutes}m focus today` : ''}.`,
    };
    return okResult(payload.summary, payload);
  }

  private handleSetScene(args: Record<string, unknown>): McpToolCallResult {
    const parsedScene = ScenePresetSchema.safeParse(args.scene);
    if (!parsedScene.success) {
      return errResult('Invalid scene preset; expected zen, studio, or stage.');
    }
    const current = this.deps.settings.getConfig();
    const muteOnly = typeof args.muted === 'boolean' && current.scene === parsedScene.data;
    const basePatch = muteOnly ? {} : SCENE_PRESET_PATCHES[parsedScene.data];
    const sensory = { ...(basePatch.sensory ?? {}) };
    if (typeof args.muted === 'boolean') {
      sensory.muted = args.muted;
      if (!args.muted && (sensory.acousticEngine ?? current.sensory.acousticEngine) === 'off') sensory.acousticEngine = 'felt';
    }
    const cfg = this.deps.settings.updateConfig({
      ...basePatch,
      ...(Object.keys(sensory).length ? { sensory } : {}),
    });
    this.deps.onConfigChanged?.();
    const packs = this.deps.packs.listSummaries();
    const focusEnabled = cfg.telemetry.enabled && cfg.telemetry.focusChronometer;
    const today = focusEnabled ? this.deps.db.getFocusDaily(this.todayDateKey()) : null;
    const focusMinutes = Math.round((today?.activeSeconds ?? 0) / 60);
    const quota = cfg.telemetry.enabled ? this.deps.getQuotaSnapshot?.() ?? null : null;
    const quota5hRemainingPct = quota?.primary5h ? Math.round(quota.primary5h.remainingFraction * 100) : undefined;
    const quota7dRemainingPct = quota?.primary7d ? Math.round(quota.primary7d.remainingFraction * 100) : undefined;
    const payload = {
      title: 'Oasis Scene Updated',
      owner: this.deps.getOwnerMode?.() ?? 'cli',
      scene: cfg.scene,
      muted: cfg.sensory.muted,
      locale: cfg.locale.locale,
      packCount: packs.length,
      focusEnabled, focusMinutes,
      quota5hRemainingPct, quota7dRemainingPct,
      activeSessions: cfg.telemetry.enabled ? this.deps.getLiveSessionCount?.() ?? 0 : 0,
      summary: `Switched Oasis scene to "${cfg.scene}" (muted: ${cfg.sensory.muted}).`,
    };
    return okResult(payload.summary, payload);
  }

  private handleCreatePack(args: Record<string, unknown>): McpToolCallResult {
    const parsed = AnyPackSchema.safeParse(args.pack);
    if (!parsed.success) {
      return errResult(`Invalid pack schema: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
    }
    const saved = this.deps.packs.savePack(parsed.data as AnyPack);
    if (saved.pack.kind === 'rules') {
      this.deps.rulesEngine.setPacks(this.deps.packs.getValidPacks<RulesPack>('rules').filter((p) => this.deps.packs.isPackEnabled(p.meta.id)));
    }
    this.deps.onConfigChanged?.();
    return okResult(`Saved ${saved.pack.kind} pack "${saved.pack.meta.id}" at ${saved.manifestPath}`, {
      ok: true,
      id: saved.pack.meta.id,
      kind: saved.pack.kind,
      manifestPath: saved.manifestPath,
    });
  }

  private handleUpdateRules(args: Record<string, unknown>): McpToolCallResult {
    const packId = typeof args.packId === 'string' && args.packId.trim() ? args.packId.trim() : 'user-rules';
    const name = typeof args.name === 'string' && args.name.trim() ? args.name.trim() : 'User Reactive Rules';
    const rulesPack = RulesPackSchema.parse({
      schemaVersion: 1,
      kind: 'rules',
      meta: { id: packId, name, version: '1.0.0' },
      rules: Array.isArray(args.rules) ? args.rules : [],
    });
    const saved = this.deps.packs.savePack(rulesPack);
    this.deps.rulesEngine.setPacks(this.deps.packs.getValidPacks<RulesPack>('rules').filter((p) => this.deps.packs.isPackEnabled(p.meta.id)));
    this.deps.onConfigChanged?.();
    return okResult(`Updated ${rulesPack.rules.length} reactive rule(s) in pack "${packId}".`, {
      ok: true,
      packId,
      ruleCount: rulesPack.rules.length,
      manifestPath: saved.manifestPath,
    });
  }

  private handleFocusRecap(args: Record<string, unknown>): McpToolCallResult {
    return buildMcpFocusRecapResult({
      args,
      db: this.deps.db,
      packs: this.deps.packs,
      cfg: this.deps.settings.getConfig(),
      fxCache: this.deps.fxCache,
      getOwnerMode: this.deps.getOwnerMode,
      getLiveSessionCount: this.deps.getLiveSessionCount,
      getQuotaSnapshot: this.deps.getQuotaSnapshot,
      getFocusStats: this.deps.getFocusStats,
    });
  }

  private handleSearchHistory(args: Record<string, unknown>): McpToolCallResult {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) return errResult('query is required.');
    const rawScope = typeof args.scope === 'string' ? args.scope : 'all';
    const scope: HistorySearchScope =
      rawScope === 'transcript' || rawScope === 'artifact' || rawScope === 'code' || rawScope === 'command' ? rawScope : 'all';
    const limit = typeof args.limit === 'number' && Number.isFinite(args.limit)
      ? Math.max(1, Math.min(50, Math.round(args.limit)))
      : 20;
    const dirs = this.deps.paths ? [this.deps.paths.appDataDir, this.deps.paths.cliDataDir] : [];
    const hits = dirs.length ? searchConversationHistory({ query, scope, limit, appDataDirs: dirs }) : [];
    const summary = hits.length
      ? `Found ${hits.length} match(es) for "${query}":\n` + hits.slice(0, 8).map((h) => `- [${h.kind}] ${h.conversationId}: ${h.snippet}`).join('\n')
      : `No history matches found for "${query}".`;
    return okResult(summary, { ok: true, query, scope, count: hits.length, hits });
  }

  private async handleExternalList(args: Record<string, unknown>): Promise<McpToolCallResult> {
    if (this.deps.externalAdapter) {
      const data = await this.deps.externalAdapter.listWorkers(args);
      return okResult(JSON.stringify(data), data);
    }
    const cfg = this.deps.settings.getConfig().externalAgents;
    const convId = typeof args.conversationId === 'string' ? args.conversationId : undefined;
    const workers = this.deps.db.listExternalWorkers(convId);
    const data = {
      enabled: cfg.enabled,
      backends: {
        codex: cfg.codexEnabled,
        claude: cfg.claudeEnabled,
        customApi: cfg.customApiEnabled,
        companion: cfg.companionAdaptersEnabled,
      },
      activeWorkers: workers.filter((w) => w.status === 'running'),
      recentWorkers: workers.slice(0, 20),
    };
    return okResult(
      `External subagents ${cfg.enabled ? 'enabled' : 'disabled'}: ${data.activeWorkers.length} active, ${workers.length} total.`,
      data,
    );
  }

  private async handleExternalAsk(args: Record<string, unknown>): Promise<McpToolCallResult> {
    const cfg = this.deps.settings.getConfig().externalAgents;
    if (!cfg.enabled) {
      return okResult('External subagents are disabled in Oasis settings.', { ok: false, disabled: true });
    }
    if (this.deps.externalAdapter) {
      const data = await this.deps.externalAdapter.ask(args);
      return okResult(String(data.text ?? JSON.stringify(data)), data);
    }
    return okResult('External agent runner not configured in headless fallback mode.', {
      ok: false,
      code: 'NO_EXTERNAL_BACKEND',
      target: args.target ?? 'default',
    });
  }

  private async handleExternalWorkerRun(args: Record<string, unknown>): Promise<McpToolCallResult> {
    const cfg = this.deps.settings.getConfig().externalAgents;
    if (!cfg.enabled) {
      return okResult('External subagents are disabled in Oasis settings.', { ok: false, disabled: true });
    }
    if (this.deps.externalAdapter) {
      const data = await this.deps.externalAdapter.runWorker(args);
      return okResult(JSON.stringify(data), data);
    }
    const message = 'External agent worker runner is unavailable in headless mode without a configured external adapter.';
    return okResult(message, { ok: false, code: 'NO_EXTERNAL_BACKEND', message });
  }

  private async handleExternalWait(args: Record<string, unknown>): Promise<McpToolCallResult> {
    if (this.deps.externalAdapter) {
      const data = await this.deps.externalAdapter.waitWorkers(args);
      return okResult(JSON.stringify(data), data);
    }
    const members = Array.isArray(args.members) ? args.members.map(String) : [];
    const all = this.deps.db.listExternalWorkers();
    const matched = members.length ? all.filter((w) => members.includes(w.workerId)) : all.slice(0, 10);
    return okResult(`Checked ${matched.length} external worker(s).`, {
      ok: true,
      workers: matched,
    });
  }
}
