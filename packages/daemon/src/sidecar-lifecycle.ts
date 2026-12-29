import { readMtimeCachedFile } from './studio-asset-server.js';

export function readOptionalFile(candidates: Array<string | undefined>): string {
  return readMtimeCachedFile(candidates).content;
}

export { ensureHubStudioInjected, openNativeOasisPage, resolveHubTargetId, type OpenStudioResult } from './open-studio.js';
export { readMtimeCachedFile, servePublicStudioAsset } from './studio-asset-server.js';
export {
  broadcastSwarmTheme,
  collectStageSyncPayload,
  createCdpTargetManager,
  dispatchStageSyncToHubs,
  resolveActiveCustomCss,
  type StagePayloadDeps,
} from './stage-sync.js';
export { startDaemonBackgroundLoops, type BackgroundLoopDeps } from './daemon-loops.js';
export { executeHostRelaunch, type HostRelaunchDeps } from './daemon-relaunch.js';
