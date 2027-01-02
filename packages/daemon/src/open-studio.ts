import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { TargetManager } from '@agy-oasis/host-bridge';
import type { DiagnosticsRing } from './diagnostics-ring.js';

export interface OpenStudioResult {
  ok: boolean;
  opened: boolean;
  targetId: string | null;
  reason?: string;
}

const studioCodeCache = new Map<string, { mtimeMs: number; content: string }>();

function readStudioBundleSource(baseDir?: string, explicitPath?: string): string | null {
  const candidates = [
    ...(explicitPath ? [explicitPath] : []),
    ...(baseDir ? [
      join(baseDir, '../../dist/studio-ui.js'),
      join(baseDir, '../dist/studio-ui.js'),
      join(baseDir, '../../../dist/plugin/dist/studio-ui.js'),
    ] : []),
  ];
  for (const p of candidates) {
    if (!p || !existsSync(p)) continue;
    try {
      const mtimeMs = statSync(p).mtimeMs;
      const hit = studioCodeCache.get(p);
      if (hit && hit.mtimeMs === mtimeMs) return hit.content;
      const content = readFileSync(p, 'utf8');
      studioCodeCache.set(p, { mtimeMs, content });
      return content;
    } catch {}
  }
  return null;
}

/**
 * Lazily injects `studio-ui.js` into an attached Hub window on first `/oasis` open
 * (keeps `stage-ui.js` ~400 KB leaner; safe because `entry.tsx` skips auto-mount when `__OasisStage` exists).
 */
export async function ensureHubStudioInjected(
  targetManager: TargetManager | null,
  targetId: string | null | undefined,
  baseDir?: string,
  studioBundlePath?: string,
  diagnostics?: DiagnosticsRing,
): Promise<{ ok: boolean; loaded: boolean; targetId: string | null; reason?: string }> {
  if (!targetManager) return { ok: true, loaded: false, targetId: null, reason: 'cdp_unavailable' };
  const attachedHubs = targetManager.getAttachedHubIds();
  if (!attachedHubs.length) return { ok: true, loaded: false, targetId: null, reason: 'no_attached_hubs' };
  const exactTarget = targetId && targetId !== 'studio-http' && attachedHubs.includes(targetId) ? targetId : null;
  const targets = exactTarget ? [exactTarget] : attachedHubs;
  const resolvedId = targets[0]!;
  const ready = `Boolean(globalThis.__OasisStage)
    && (!globalThis.__OasisStageToken || globalThis.__OasisStudioToken === globalThis.__OasisStageToken)
    && typeof globalThis.OasisStudio?.renderEmbeddedStudio === 'function'
    && typeof globalThis.OasisStudio?.unmountEmbeddedStudio === 'function'
    && typeof globalThis.OasisStudio?.STUDIO_CSS === 'string'`;
  let code: string | null | undefined;
  let loadedAny = false;
  let loadedTarget: string | null = null;
  let lastReason: string | undefined;
  for (const id of targets) {
    const already = await targetManager.evaluateTarget(id, ready, { timeoutMs: 2500 }).catch(() => false);
    if (already === true) { loadedAny = true; loadedTarget ??= id; continue; }
    if (code === undefined) code = readStudioBundleSource(baseDir, studioBundlePath);
    if (!code) {
      diagnostics?.record('warn', 'cdp', 'STUDIO_BUNDLE_MISSING', 'studio-ui.js not found for lazy Hub injection');
      return { ok: false, loaded: false, targetId: id, reason: 'bundle_missing' };
    }
    // esbuild's "var OasisStudio" is local to the evaluation wrapper. Publish
    // it explicitly and only on an attached stage, never on a host still booting.
    const ok = await targetManager.evaluateTarget(
      id,
      `(() => {
        if (!globalThis.__OasisStage) return false;
        if (${ready}) return true;
        ${code}
        globalThis.OasisStudio = OasisStudio;
        globalThis.__OasisStudioToken = globalThis.__OasisStageToken || 'local';
        return ${ready};
      })()`,
      { timeoutMs: 8000 },
    ).catch(() => false);
    if (ok === true) { loadedAny = true; loadedTarget ??= id; }
    else lastReason = 'eval_failed';
  }
  return { ok: loadedAny, loaded: loadedAny, targetId: loadedTarget ?? resolvedId, ...(loadedAny ? {} : { reason: lastReason ?? 'eval_failed' }) };
}

export function resolveHubTargetId(
  targetManager: TargetManager | null,
  ctxTargetId?: string,
  conversationId?: string,
  hubActiveCascades?: ReadonlyMap<string, string | null>,
): string | null {
  if (!targetManager) return null;
  const attachedHubs = targetManager.getAttachedHubIds();
  if (!attachedHubs.length) return null;
  if (conversationId && hubActiveCascades) {
    const byConversation = attachedHubs.find((id) => hubActiveCascades.get(id) === conversationId);
    if (byConversation) return byConversation;
  }
  if (ctxTargetId && ctxTargetId !== 'studio-http' && attachedHubs.includes(ctxTargetId)) {
    return ctxTargetId;
  }
  return attachedHubs.find((id) => Boolean(hubActiveCascades?.get(id))) ?? attachedHubs[0] ?? null;
}

export async function openNativeOasisPage(
  targetManager: TargetManager | null,
  targetId?: string,
  route = '/oasis',
  hubActiveCascades?: ReadonlyMap<string, string | null>,
  section?: string,
  diagnostics?: DiagnosticsRing,
  baseDir?: string,
  studioBundlePath?: string,
): Promise<OpenStudioResult> {
  if (!targetManager) {
    diagnostics?.record('warn', 'cdp', 'OPEN_STUDIO_NO_CDP', 'Cannot open Full Oasis: CDP TargetManager unavailable');
    return { ok: true, opened: false, targetId: null, reason: 'cdp_unavailable' };
  }
  const safeRoute = JSON.stringify(route.startsWith('/') ? route : '/oasis');
  const safeSection = section ? JSON.stringify(section) : 'undefined';
  const expr = `(() => {
    try {
      const st = globalThis.__OasisStage;
      if (typeof st?.openNativePage === 'function') { st.openNativePage(${safeSection}); return true; }
      if (typeof st?.runtime?.openNativePage === 'function') { st.runtime.openNativePage(${safeSection}); return true; }
    } catch {}
    try {
      const r = globalThis.__TSR_ROUTER__ || globalThis.__agyOasisScope?.router;
      if (r && typeof r.navigate === 'function') { r.navigate({ to: ${safeRoute} }); return true; }
    } catch {}
    return false;
  })()`;
  const attachedHubs = targetManager.getAttachedHubIds();
  if (!attachedHubs.length) {
    diagnostics?.record('warn', 'cdp', 'OPEN_STUDIO_NO_HUBS', 'Cannot open Full Oasis: no attached Antigravity Hub window');
    return { ok: true, opened: false, targetId: null, reason: 'no_attached_hubs' };
  }
  const preferredId = resolveHubTargetId(targetManager, targetId, undefined, hubActiveCascades);
  const candidates = [preferredId, ...attachedHubs.filter((id) => id !== preferredId)].filter(Boolean) as string[];
  for (const id of candidates) {
    await ensureHubStudioInjected(targetManager, id, baseDir, studioBundlePath, diagnostics).catch(() => {});
    const res = await targetManager.evaluateTarget(id, expr, { timeoutMs: 4000 }).catch(() => null);
    if (res === true) {
      await targetManager.bringToFront(id).catch(() => false);
      return { ok: true, opened: true, targetId: id };
    }
  }
  diagnostics?.record('warn', 'cdp', 'OPEN_STUDIO_REJECTED', 'None of the attached Antigravity Hub targets opened /oasis', {
    meta: { hubs: candidates.length, section: section ?? null },
  });
  return { ok: true, opened: false, targetId: null, reason: 'hub_eval_false' };
}
