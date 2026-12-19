import type { AnchorRegistry } from './anchor-registry.js';
import {
  collectReactProviders,
  getMetadataStepIndex,
  navigateToConversation,
  readUserStepFiber,
  resolveActiveConversationId,
} from './host-fiber.js';
import type { StageBridge } from './types.js';

export {
  collectReactProviders,
  findHostOverviewProvider,
  findHostRouter,
  getMetadataStepIndex,
  getReactFiber,
  navigateToConversation,
  readUserStepFiber,
  resolveActiveConversationId,
  resolveOverviewContentHost,
  type HostFiberNode,
  type HostProviderEntry,
  type HostRouteNode,
  type HostRouterHandle,
  type UserStepFiberInfo,
} from './host-fiber.js';

export function replaceUserTextItems(
  items: ReadonlyArray<Record<string, unknown>>,
  text: string,
): Array<Record<string, unknown>> {
  let inserted = false;
  const out: Array<Record<string, unknown>> = [];
  for (const item of items) {
    const chunk = item?.chunk as { case?: string } | undefined;
    if (chunk?.case !== 'text') {
      out.push(item);
      continue;
    }
    if (!inserted) {
      inserted = true;
      out.push({ ...item, chunk: { case: 'text', value: text } });
    }
  }
  if (!inserted) out.unshift({ chunk: { case: 'text', value: text } });
  return out;
}

export async function triggerNativeFork(opts: {
  doc: Document;
  win: Window;
  anchors: AnchorRegistry;
  bridge: StageBridge;
  stepEl?: Element | null;
  conversationId?: string;
  turnNumber?: number;
}): Promise<{ ok: boolean; newConversationId?: string; promotedViaSideQuestion?: boolean; error?: string }> {
  const fiberInfo = readUserStepFiber(opts.stepEl);
  const cid =
    fiberInfo?.cascadeId ||
    opts.conversationId ||
    resolveActiveConversationId(opts.doc, opts.win, opts.anchors, opts.stepEl);
  if (!cid) return { ok: false, error: 'No active conversation' };

  const providers = collectReactProviders(opts.doc, opts.stepEl);
  const svc = providers.find((p) => typeof p.value.forkConversation === 'function')?.value as {
    getCascadeTrajectory?: (p: { cascadeId: string }) => Promise<{
      trajectory?: { steps?: Array<{ metadata?: Record<string, unknown>; step?: { case?: string } }> };
    }>;
    forkConversation: (p: Record<string, unknown>) => Promise<{ newCascadeId?: string }>;
    startCascade?: (p: Record<string, unknown>) => Promise<unknown>;
    deleteCascadeTrajectory?: (id: string) => Promise<unknown>;
    updateConversationAnnotations?: (ids: string[], ann: Record<string, unknown>, merge: boolean) => Promise<unknown>;
  } | undefined;

  if (svc) {
    try {
      let forkAt = -1;
      const baseStep = fiberInfo?.stepIndex ?? -1;
      if (baseStep >= 0 && typeof svc.getCascadeTrajectory === 'function') {
        const traj = await svc.getCascadeTrajectory({ cascadeId: cid });
        const steps = traj?.trajectory?.steps ?? [];
        const nextUser = steps.find(
          (st) => getMetadataStepIndex(st.metadata) > baseStep && st.step?.case === 'userInput',
        );
        const nextIdx = nextUser ? getMetadataStepIndex(nextUser.metadata) : -1;
        forkAt = nextIdx > baseStep ? nextIdx - 1 : -1;
      }
      let res: { newCascadeId?: string } | undefined;
      let promotedViaSideQuestion = false;
      try {
        res = await svc.forkConversation({ sourceCascadeId: cid, forkAtStepIndex: forkAt, targetForkWorkspace: 1 });
      } catch (err) {
        if (!/invoked subagents/i.test(String(err)) || typeof svc.startCascade !== 'function') throw err;
        const sqId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
        let started = false;
        try {
          await svc.startCascade({
            cascadeId: sqId,
            trajectoryType: 22,
            source: 1,
            baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: cid } },
          });
          started = true;
          res = await svc.forkConversation({ sourceCascadeId: sqId, forkAtStepIndex: forkAt, targetForkWorkspace: 1 });
          promotedViaSideQuestion = true;
        } finally {
          if (started && typeof svc.deleteCascadeTrajectory === 'function') {
            try { await svc.deleteCascadeTrajectory(sqId); } catch {}
          }
        }
      }
      if (res?.newCascadeId) {
        let linkEl: Element | null = null;
        if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
          linkEl = opts.doc.querySelector(`a[href="/c/${CSS.escape(cid)}"]`);
        } else {
          for (const a of Array.from(opts.doc.querySelectorAll('a[href]'))) {
            if (a.getAttribute('href') === `/c/${cid}`) { linkEl = a; break; }
          }
        }
        let linkTitle = 'Fork';
        if (linkEl) {
          const clone = linkEl.cloneNode(true) as Element;
          for (const pfx of Array.from(clone.querySelectorAll('[data-oasis-date-prefix]'))) pfx.remove();
          linkTitle = clone.textContent?.trim() || 'Fork';
        }
        try { await svc.updateConversationAnnotations?.([res.newCascadeId], { title: `${linkTitle} (Fork)` }, true); } catch {}
        navigateToConversation(res.newCascadeId, opts.doc, opts.win);
        return { ok: true, newConversationId: res.newCascadeId, promotedViaSideQuestion };
      }
    } catch (err) {
      if (!opts.bridge.rpc) return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  if (opts.bridge.rpc) {
    try {
      const rpcRes = await opts.bridge.rpc<{
        ok?: boolean;
        newConversationId?: string;
        promotedViaSideQuestion?: boolean;
        error?: string;
        fallbackReason?: string;
      }>('session.fork', { conversationId: cid, turnNumber: opts.turnNumber, stepIndex: fiberInfo?.stepIndex });
      if (rpcRes?.ok && rpcRes.newConversationId) {
        navigateToConversation(rpcRes.newConversationId, opts.doc, opts.win);
        return { ok: true, newConversationId: rpcRes.newConversationId, promotedViaSideQuestion: rpcRes.promotedViaSideQuestion };
      }
      return { ok: false, error: rpcRes?.error || rpcRes?.fallbackReason || 'Fork unavailable' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { ok: false, error: 'Fork service unavailable' };
}

export async function triggerNativeEditResend(opts: {
  doc: Document;
  win: Window;
  anchors: AnchorRegistry;
  bridge: StageBridge;
  stepEl?: Element | null;
  conversationId?: string;
  turnNumber?: number;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const trimmed = opts.text.trim();
  if (!trimmed) return { ok: false, error: 'Message cannot be empty' };
  const fiberInfo = readUserStepFiber(opts.stepEl);
  const cid =
    fiberInfo?.cascadeId ||
    opts.conversationId ||
    resolveActiveConversationId(opts.doc, opts.win, opts.anchors, opts.stepEl);
  if (!cid) return { ok: false, error: 'No active conversation' };

  const providers = collectReactProviders(opts.doc, opts.stepEl);
  const chatCtx = providers.find((p) => typeof p.value.sendMessage === 'function' && p.value.stepHandler)?.value as {
    stepHandler: { revertToIndex?: (id: string, idx: number, o: { conversationOnly: boolean }) => Promise<unknown> };
    sendMessage: (payload: Record<string, unknown>) => Promise<unknown>;
  } | undefined;

  if (fiberInfo && fiberInfo.stepIndex >= 0 && chatCtx?.stepHandler?.revertToIndex) {
    let reverted = false;
    try {
      const items = replaceUserTextItems(fiberInfo.step.items ?? [], trimmed);
      await chatCtx.stepHandler.revertToIndex(cid, fiberInfo.stepIndex - 1, { conversationOnly: true });
      reverted = true;
      await chatCtx.sendMessage({
        type: 1,
        cascadeId: cid,
        items,
        media: fiberInfo.step.media ?? [],
        resend: 'edit',
        commentOverrides: {
          artifactComments: fiberInfo.step.artifactComments ?? [],
          fileDiffComments: fiberInfo.step.fileDiffComments ?? [],
          fileComments: fiberInfo.step.fileComments ?? [],
        },
      });
      return { ok: true };
    } catch (err) {
      if (reverted || !opts.bridge.rpc) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  }

  if (opts.bridge.rpc) {
    try {
      const rollbackStepIndex = fiberInfo && fiberInfo.stepIndex >= 0 ? fiberInfo.stepIndex - 1 : undefined;
      const res = await opts.bridge.rpc<{ ok?: boolean; error?: string; fallbackReason?: string }>('session.editResend', {
        conversationId: cid,
        turnNumber: opts.turnNumber,
        stepIndex: fiberInfo?.stepIndex,
        rollbackStepIndex,
        text: trimmed,
      });
      if (res?.ok) return { ok: true };
      return { ok: false, error: res?.error || res?.fallbackReason || 'Edit & resend failed' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { ok: false, error: 'Edit service unavailable' };
}

export async function triggerExportMarkdown(opts: {
  doc: Document;
  bridge: StageBridge;
  conversationId: string;
  includeToolOutputs?: boolean;
  includeThinking?: boolean;
}): Promise<{ ok: boolean; filename?: string; markdown?: string; turnCount?: number; bytes?: number; error?: string }> {
  if (!opts.conversationId) return { ok: false, error: 'No active conversation' };
  if (!opts.bridge.rpc) return { ok: false, error: 'Sidecar bridge unavailable' };
  try {
    const res = await opts.bridge.rpc<{
      ok?: boolean;
      filename?: string;
      markdown?: string;
      turnCount?: number;
      bytes?: number;
      error?: string;
    }>('session.exportMarkdown', {
      conversationId: opts.conversationId,
      includeToolOutputs: opts.includeToolOutputs ?? true,
      includeThinking: opts.includeThinking ?? false,
    });
    if (!res?.ok || !res.markdown) {
      return { ok: false, error: res?.error || 'Conversation has no exportable turns' };
    }
    const filename = res.filename || `oasis-${opts.conversationId.slice(0, 8)}.md`;
    if (
      typeof Blob !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function' &&
      opts.doc.body
    ) {
      const blob = new Blob([res.markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = opts.doc.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      opts.doc.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 10_000);
    }
    return { ok: true, filename, markdown: res.markdown, turnCount: res.turnCount, bytes: res.bytes };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function copyToClipboard(text: string, doc: Document, win: Window): Promise<boolean> {
  try {
    if (win.navigator?.clipboard?.writeText) {
      await win.navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    doc.body?.appendChild(ta);
    ta.select();
    const ok = doc.execCommand?.('copy') ?? false;
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}
