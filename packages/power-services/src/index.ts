import { join } from 'node:path';
import { getOasisPaths, type OasisPaths } from '@agy-oasis/protocol';
import type { OasisDb } from '@agy-oasis/store';
import {
  AccountRepository,
  createCredentialVault,
  MemoryCredentialVault,
  parseScopeKey,
  scopeKeyFor,
  type AccountScope,
  type CredentialVault,
} from './accounts/index.js';
import { createAiAssistService, UnifiedLlmClient, type AiAssistService } from './ai-assist/index.js';
import {
  ClaudeCliBackend,
  CodexCliBackend,
  CompanionModAdapterBackend,
  CustomApiAgentBackend,
  ExternalWorkerOrchestrator,
  InMemoryWakeupStore,
  loadCompanionAdapterManifest,
  WakeupCoordinator,
  type WorkerBackend,
} from './external-agents/index.js';
import {
  createOasisAccountPersistence,
  createOasisTitleCache,
  createOasisTranslationCache,
  createOasisWakeupStore,
} from './oasis-adapters.js';
import {
  createLocalHtmlPreviewStore,
  listWorkspaceOfficeFiles,
  previewSpreadsheetFile,
  readValidatedDocxFile,
  type LocalHtmlPreviewStore,
} from './preview/index.js';
import {
  buildProxyProcessEnv,
  buildProxyRelaunchArgs,
  chromiumProxyArgs,
  createProxyFetcher,
  detectSystemProxies,
  probeProxyConnectivity,
  scheduleProxyRelaunch,
  type DynamicProxyFetcher,
} from './proxy/index.js';
import {
  createWslCdpBridge,
  discoverKnownSshHosts,
  ensureDeviceIdentity,
  exportUsageToSharedFolder,
  importUsageFromSharedFolder,
  isWslEnvironment,
  pullUsageFromSshHost,
  SshRemoteManager,
  WebdavSyncService,
  type WslCdpBridge,
} from './remote-sync/index.js';
import {
  buildEditResendPayload,
  buildHostEditResendExpression,
  buildHostForkExpression,
  buildSessionForkPayload,
  buildSideQuestionPromotionPayload,
  exportConversationMarkdown,
  searchConversationHistory,
} from './session-ops/index.js';
import { resolveEffectiveHome } from './shared/security.js';

export * from './shared/security.js';
export * from './accounts/index.js';
export * from './proxy/index.js';
export * from './remote-sync/index.js';
export * from './ai-assist/index.js';
export * from './external-agents/index.js';
export * from './preview/index.js';
export * from './session-ops/index.js';
export * from './oasis-adapters.js';

export interface CreatePowerServicesOptions {
  db?: OasisDb;
  paths?: OasisPaths;
  vault?: CredentialVault;
  env?: NodeJS.ProcessEnv;
  workerBundleCode?: string;
  startWakeupReconciler?: boolean;
  discoverCompanionMods?: boolean;
  proxyUrl?: string;
  proxyBypass?: string;
  getProxyUrl?: () => string | undefined;
  getProxyBypass?: () => string | undefined;
}

export interface PowerServices {
  readonly paths: OasisPaths;
  readonly vault: CredentialVault;
  getAccountRepository<S extends AccountScope>(scope?: S | string): AccountRepository<S>;
  readonly proxy: {
    readonly fetch: DynamicProxyFetcher;
    getProxyUrl(): string;
    setProxyUrl(url?: string): string;
    getBypass(): string;
    setBypass(bypass?: string): string;
    readonly detectSystemProxies: typeof detectSystemProxies;
    readonly probeProxyConnectivity: typeof probeProxyConnectivity;
    readonly chromiumProxyArgs: typeof chromiumProxyArgs;
    readonly buildProxyProcessEnv: typeof buildProxyProcessEnv;
    readonly buildProxyRelaunchArgs: typeof buildProxyRelaunchArgs;
    readonly scheduleProxyRelaunch: typeof scheduleProxyRelaunch;
  };
  readonly remoteSync: {
    readonly ssh: SshRemoteManager;
    readonly wsl: WslCdpBridge;
    readonly webdav: WebdavSyncService;
    readonly isWsl: () => boolean;
    readonly discoverKnownSshHosts: typeof discoverKnownSshHosts;
    readonly ensureDeviceIdentity: typeof ensureDeviceIdentity;
    readonly exportUsageToSharedFolder: typeof exportUsageToSharedFolder;
    readonly importUsageFromSharedFolder: typeof importUsageFromSharedFolder;
    readonly pullUsageFromSshHost: typeof pullUsageFromSshHost;
  };
  readonly llm: UnifiedLlmClient;
  readonly aiAssist: AiAssistService;
  readonly externalAgents: {
    readonly backends: Map<string, WorkerBackend>;
    readonly wakeup: WakeupCoordinator;
    readonly orchestrator: ExternalWorkerOrchestrator;
    registerBackend(backend: WorkerBackend): void;
    loadCompanionMod(modRootDir: string): CompanionModAdapterBackend;
    createCustomApiBackend: (options: ConstructorParameters<typeof CustomApiAgentBackend>[0]) => CustomApiAgentBackend;
  };
  readonly preview: {
    readonly localHtml: LocalHtmlPreviewStore;
    readonly listWorkspaceOfficeFiles: typeof listWorkspaceOfficeFiles;
    readonly previewSpreadsheetFile: typeof previewSpreadsheetFile;
    readonly readValidatedDocxFile: typeof readValidatedDocxFile;
  };
  readonly sessionOps: {
    readonly exportConversationMarkdown: typeof exportConversationMarkdown;
    readonly searchConversationHistory: typeof searchConversationHistory;
    readonly buildSessionForkPayload: typeof buildSessionForkPayload;
    readonly buildEditResendPayload: typeof buildEditResendPayload;
    readonly buildSideQuestionPromotionPayload: typeof buildSideQuestionPromotionPayload;
    readonly buildHostForkExpression: typeof buildHostForkExpression;
    readonly buildHostEditResendExpression: typeof buildHostEditResendExpression;
  };
  dispose(): Promise<void>;
}

export function createPowerServices(options: CreatePowerServicesOptions = {}): PowerServices {
  const env = options.env ?? process.env;
  const paths = options.paths ?? getOasisPaths(env);
  const vault = options.vault
    ?? ((env.AGY_OASIS_VAULT || '').trim().toLowerCase() === 'memory'
      ? new MemoryCredentialVault()
      : createCredentialVault({ env }));
  const accountPersistence = options.db ? createOasisAccountPersistence(options.db) : undefined;
  const accountRepos = new Map<string, AccountRepository<AccountScope>>();

  const proxyFetch = createProxyFetcher({
    proxyUrl: options.proxyUrl,
    bypass: options.proxyBypass,
    getProxyUrl: options.getProxyUrl,
    getBypass: options.getProxyBypass,
  });
  const fetchViaProxy = ((input: string | URL | Request, init?: RequestInit & { timeoutMs?: number; maxResponseBytes?: number; maxRedirects?: number }) => proxyFetch(String(input), {
    method: init?.method,
    headers: init?.headers as Record<string, string> | Headers | Array<[string, string]> | undefined,
    body: init?.body as string | Uint8Array | null | undefined,
    signal: init?.signal ?? undefined,
    timeoutMs: init?.timeoutMs,
    maxResponseBytes: init?.maxResponseBytes,
    maxRedirects: init?.maxRedirects,
    redirect: init?.redirect,
  })) as unknown as typeof fetch;

  const ssh = new SshRemoteManager({ env, workerBundleCode: options.workerBundleCode });
  const wsl = createWslCdpBridge({ env });
  const webdav = new WebdavSyncService({
    vault,
    fetchFn: (url, init) => proxyFetch(url, { method: init?.method, headers: init?.headers, body: init?.body, signal: init?.signal }),
  });

  const llm = new UnifiedLlmClient({ vault, fetchFn: fetchViaProxy });

  const aiAssist = createAiAssistService({
    llm,
    fetchFn: fetchViaProxy,
    translationCache: options.db ? createOasisTranslationCache(options.db) : undefined,
    titleCache: options.db ? createOasisTitleCache(options.db) : undefined,
  });

  const wakeupStore = options.db ? createOasisWakeupStore(options.db) : new InMemoryWakeupStore();
  const wakeup = new WakeupCoordinator({ store: wakeupStore, env });

  const backends = new Map<string, WorkerBackend>([
    ['codex', new CodexCliBackend({ env })],
    ['claude', new ClaudeCliBackend({ env })],
  ]);

  const orchestrator = new ExternalWorkerOrchestrator({
    backends,
    store: wakeupStore,
    wakeup,
    llm,
  });
  wakeup.setInflightChecker((workerId) => orchestrator.isInflight(workerId));
  if (options.startWakeupReconciler) {
    wakeup.startReconciliationLoop();
  }
  if (options.discoverCompanionMods) {
    orchestrator.discoverCompanionMods(join(resolveEffectiveHome(env), '.gemini', 'config', 'plugins'));
  }

  const localHtml = createLocalHtmlPreviewStore();
  const envHome = resolveEffectiveHome(env);

  return {
    paths,
    vault,
    getAccountRepository<S extends AccountScope>(scope: S | string = 'local' as S): AccountRepository<S> {
      const normalized = parseScopeKey(scope) as S;
      const key = scopeKeyFor(normalized);
      let repo = accountRepos.get(key);
      if (repo) {
        accountRepos.delete(key);
        accountRepos.set(key, repo);
      } else {
        if (accountRepos.size >= 32) {
          for (const oldest of accountRepos.keys()) {
            if (oldest !== 'local') { accountRepos.delete(oldest); break; }
          }
        }
        repo = new AccountRepository({ scope: normalized, vault, persistence: accountPersistence });
        accountRepos.set(key, repo);
      }
      return repo as AccountRepository<S>;
    },
    proxy: {
      fetch: proxyFetch,
      getProxyUrl: () => proxyFetch.getProxyUrl(),
      setProxyUrl: (url?: string) => proxyFetch.setProxyUrl(url),
      getBypass: () => proxyFetch.getBypass(),
      setBypass: (bypass?: string) => proxyFetch.setBypass(bypass),
      detectSystemProxies,
      probeProxyConnectivity,
      chromiumProxyArgs,
      buildProxyProcessEnv,
      buildProxyRelaunchArgs,
      scheduleProxyRelaunch,
    },
    remoteSync: {
      ssh,
      wsl,
      webdav,
      isWsl: () => isWslEnvironment({ env }),
      discoverKnownSshHosts: (opts = {}) => discoverKnownSshHosts({ env, home: envHome, ...opts }),
      ensureDeviceIdentity,
      exportUsageToSharedFolder: (opts) => exportUsageToSharedFolder({ env, home: envHome, ...opts }),
      importUsageFromSharedFolder: (opts) => importUsageFromSharedFolder({ env, home: envHome, ...opts }),
      pullUsageFromSshHost,
    },
    llm,
    aiAssist,
    externalAgents: {
      backends,
      wakeup,
      orchestrator,
      registerBackend(backend: WorkerBackend): void {
        backends.set(backend.id, backend);
      },
      loadCompanionMod(modRootDir: string): CompanionModAdapterBackend {
        const manifest = loadCompanionAdapterManifest(modRootDir);
        const backend = new CompanionModAdapterBackend(manifest);
        backends.set(backend.id, backend);
        return backend;
      },
      createCustomApiBackend: (opts) => new CustomApiAgentBackend(opts),
    },
    preview: {
      localHtml,
      listWorkspaceOfficeFiles,
      previewSpreadsheetFile,
      readValidatedDocxFile,
    },
    sessionOps: {
      exportConversationMarkdown,
      searchConversationHistory,
      buildSessionForkPayload,
      buildEditResendPayload,
      buildSideQuestionPromotionPayload,
      buildHostForkExpression,
      buildHostEditResendExpression,
    },
    async dispose(): Promise<void> {
      await orchestrator.dispose().catch(() => {});
      wakeup.stopReconciliationLoop();
      proxyFetch.destroy();
      ssh.closeAll();
      localHtml.clear();
      await wsl.close();
    },
  };
}
