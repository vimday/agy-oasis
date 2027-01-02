export { orbModeForHook, isSessionActive } from './session-state.js';
export { resolveSessionLiveSpeed, type ResolveSessionLiveSpeedInput, type SessionLiveSpeed } from './session-speed.js';
export {
  NativeAudioCompanionBridge,
  type AudioCompanionProbeResult,
  type CompanionCommand,
  type ScreenMirrorStatusResult,
} from './audio-bridge.js';
export {
  HookReceiver,
  moodForOrbMode,
  type HookIngestEvent,
  type HookReceiverOptions,
  type LiveSessionTrack,
} from './hook-receiver.js';
export { DiagnosticsRing } from './diagnostics-ring.js';
export { openNativeOasisPage, resolveHubTargetId, type OpenStudioResult } from './open-studio.js';
export { SpoolTailer } from './spool-tailer.js';
export { LocalHtmlPreviewJail } from './local-html-jail.js';
export {
  listMcpAppResources, OASIS_ATELIER_RESOURCE_URI, OASIS_CARD_MIME_TYPE, OASIS_CARD_RESOURCE_URI,
  OASIS_COCKPIT_RESOURCE_URI, OASIS_MCP_APP_RESOURCES, readMcpAppHtml, readMcpAppResourceByUri, renderOasisMcpAppHtml,
  type OasisMcpAppResourceDef, type OasisMcpAppView,
} from './mcp-app-resources.js';
export {
  OASIS_MCP_TOOLS,
  OasisToolExecutor,
  type ExternalAgentAdapter,
  type McpToolCallResult,
  type McpToolDefinition,
  type OasisToolExecutorDeps,
} from './mcp-tools.js';
export {
  ThinMcpBridge,
  runStdioMcpServer,
  type JsonRpcRequest,
  type JsonRpcResponse,
  type ThinMcpBridgeOptions,
} from './mcp-server.js';
export {
  assertExternalAgentAllowed,
  createExternalAgentAdapter,
  createOfficeHttpHandler,
  createWslRelayAdapter,
  filterSafeWorkspaceRoots,
} from './power-adapter.js';
export {
  createOfflineProxyUpdateFetch,
  executeHostRelaunch,
  executeOfflineHostRelaunch,
  type HostRelaunchDeps,
} from './daemon-relaunch.js';
export { resolveActiveCustomCss } from './stage-sync.js';
export { isAllowedLoopbackHost, isAllowedSidecarHost } from './sidecar-http.js';
export { createFullRpcRegistry, type DaemonRpcDeps, type OfficePreviewHandle } from './rpc/index.js';
export { evictPreviousSidecar, isCurrentServerOwner, isPidAlive, readLiveServerInfo, removeServerInfo, writeServerInfo } from './server-info.js';
export { handleAuthenticatedRoute, sendJson, type SidecarRouteContext } from './sidecar-routes.js';
export { buildStudioSnapshot, mapVoice, type SnapshotBuilderDeps } from './snapshot-builder.js';
export {
  buildHookMoodExpression,
  buildStageInjectionSource,
  buildStageSyncExpression,
  buildSwarmInjectionSource,
  resolveStageRpcTimeoutMs,
  type StageSyncPayload,
} from './stage-injector.js';
export {
  detectHostProcessInfo,
  hostAutoRelaunchEnabled,
  parsePosixEtimeSec,
  scheduleHostColdStartBootstrap,
  type HostProcessInfo,
} from './host-bootstrap.js';
export {
  OasisUpdateService, isAllowedGitHubDownloadUrl, formatReleaseNotesForLocale,
  type OasisUpdateServiceOptions, type UpdateCheckSnapshot, type UpdateFetchFn, type UpdateFetchInit, type UpdateInstallPhase, type UpdateServiceState,
} from './update-checker.js';
export {
  formatSigningTranscript, verifySignedArtifactEnvelope,
  type VerifyArtifactSignatureResult,
} from './artifact-signature.js';
export {
  findMarketplaceManagedDir, formatMarketplaceManageHint, isOasisCliLauncherTarget, isOasisManifestDir, resolvePluginDir,
} from './plugin-location.js';
export {
  applyPluginUpdate, isMarketplaceManagedInstall, parseSha256Checksum, readInstalledPluginVersion,
  validateAndDecodeReleaseBundle, verifyDetachedEd25519Signature,
  type ApplyUpdateResult, type DecodedReleaseBundle,
} from './update-installer.js';
export {
  getRollbackInfo, rollbackPluginUpdate, saveRollbackSlot,
  type RollbackInfo, type RollbackUpdateResult,
} from './update-rollback.js';
export {
  searchConversationHistory,
  type HistorySearchHit,
  type HistorySearchScope,
} from '@agy-oasis/power-services';
export {
  buildWebhookPayload, dispatchRuleWebhook, isPrivateIpAddress, isSafeWebhookUrl,
  type WebhookEventPayload, type WebhookFetchFn,
} from './rule-webhook.js';
export {
  startSidecarDaemon,
  verifySidecarToken,
  type RunningSidecarDaemon,
  type SidecarServerOptions,
} from './sidecar-server.js';
