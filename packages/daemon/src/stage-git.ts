import { isDeepStrictEqual } from 'node:util';
import type { TargetManager } from '@agy-oasis/host-bridge';
import type { GitWorkspaceState } from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import { readGitWorkspaceState } from '@agy-oasis/telemetry';
import { buildStageSyncExpression } from './stage-injector.js';

type Route = string | null | undefined;
interface Workspace {
  value: GitWorkspaceState | null;
  pending: boolean;
  recipients: Map<string, Route>;
  routes: ReadonlyMap<string, Route>;
  settings: SettingsStore;
}

const byManager = new WeakMap<TargetManager, Map<string, Workspace>>();

// Keep only the last batch's active roots. A pending filesystem read can serve
// another frame, but its completion may only update current subscribers' Git field.
export function beginStageGitBatch(
  manager: TargetManager, settings: SettingsStore, routes: ReadonlyMap<string, Route>,
) {
  const previous = byManager.get(manager);
  const batch = new Map<string, Workspace>();
  byManager.set(manager, batch);

  const refresh = async (root: string, entry: Workspace) => {
    entry.pending = true;
    const git = await readGitWorkspaceState(root).catch(() => null);
    entry.pending = false;
    if (byManager.get(manager)?.get(root) !== entry || isDeepStrictEqual(entry.value, git)) return;
    const attached = manager.getAttachedHubIds();
    if (!attached.length || !entry.settings.getConfig().telemetry.enabled) return;
    entry.value = git;
    const expr = buildStageSyncExpression({ git });
    await Promise.allSettled(attached.filter((id) =>
      entry.recipients.has(id) && entry.recipients.get(id) === entry.routes.get(id)
    ).map((id) => manager.evaluateTarget(id, expr)));
  };

  return (root: string, ids: string[], route: Route): GitWorkspaceState | null => {
    let entry = batch.get(root);
    if (!entry) {
      entry = previous?.get(root) ?? { pending: false, value: null, recipients: new Map(), routes, settings };
      entry.routes = routes;
      entry.settings = settings;
      entry.recipients.clear();
      batch.set(root, entry);
      if (!entry.pending) void refresh(root, entry).catch(() => {});
    }
    for (const id of ids) entry.recipients.set(id, route);
    return entry.value;
  };
}
