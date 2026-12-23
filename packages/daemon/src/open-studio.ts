import type { TargetManager } from '@agy-oasis/host-bridge';
import type { DiagnosticsRing } from './diagnostics-ring.js';

export interface OpenStudioResult {
  ok: boolean;
  opened: boolean;
  targetId: string | null;
  reason?: string;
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
  if (ctxTargetId && ctxTargetId !== 'studio-http' && attachedHubs.includes(ctxTargetId)) {
    return ctxTargetId;
  }
  if (conversationId && hubActiveCascades) {
    const byConversation = attachedHubs.find((id) => hubActiveCascades.get(id) === conversationId);
    if (byConversation) return byConversation;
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
