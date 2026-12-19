import { createCodedError } from '../shared/security.js';
import { isValidConversationId } from './markdown-export.js';

export interface HostForkExpressionOptions {
  conversationId: string;
  forkAtStepIndex?: number;
  turnNumber?: number;
  exact?: boolean;
  allowSideQuestionFallback?: boolean;
  targetForkWorkspace?: number;
  newTitle?: string;
}

export interface HostEditResendExpressionOptions {
  conversationId: string;
  rollbackStepIndex?: number;
  stepIndex?: number;
  turnNumber?: number;
  editedPrompt: string;
}

export interface HostForkResult {
  ok: boolean;
  newConversationId?: string;
  promotedViaSideQuestion?: boolean;
  forkedAtStepIndex?: number;
  fallbackReason?: string;
}

export interface HostEditResendResult {
  ok: boolean;
  conversationId?: string;
  revertedToStep?: number;
  fallbackReason?: string;
}

const DISCOVER_FIBER_HELPERS = `
  const readStepIndex = (meta, fallback) => {
    const src = meta && meta.sourceTrajectoryStepInfo && meta.sourceTrajectoryStepInfo.stepIndex;
    if (Number.isInteger(src)) return src;
    if (meta && Number.isInteger(meta.stepIndex)) return meta.stepIndex;
    return fallback;
  };
  const collectProviders = () => {
    const out = [];
    const seenVals = new Set();
    const seenFibers = new Set();
    const push = (val) => {
      if (val && typeof val === 'object' && !seenVals.has(val)) {
        seenVals.add(val);
        out.push(val);
      }
    };
    const scope = globalThis.__oasisScopeExports;
    if (scope && typeof scope === 'object') {
      for (const k of Object.keys(scope)) {
        try { push(scope[k]); } catch {}
      }
    }
    const fiberOf = (el) => {
      if (!el || typeof el !== 'object') return null;
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
      return fk ? el[fk] : null;
    };
    const walkUp = (start) => {
      let node = start;
      while (node && !seenFibers.has(node)) {
        seenFibers.add(node);
        try {
          if (node.memoizedProps && node.memoizedProps.value !== undefined) push(node.memoizedProps.value);
          if (node.memoizedState && node.memoizedState.memoizedState !== undefined) push(node.memoizedState.memoizedState);
        } catch {}
        node = node.return;
      }
    };
    if (typeof document !== 'undefined') {
      const seeds = [
        document.querySelector('[aria-label="Message input"],[data-agy-original-aria-label="Message input"]'),
        document.querySelector('a[href="/customizations"]'),
        document.querySelector('[data-testid="conversation-view"]'),
        document.querySelector('[data-testid="agent-input-box"]'),
        document.querySelector('#root') && document.querySelector('#root').firstElementChild,
        document.body && document.body.firstElementChild,
      ];
      for (const el of seeds) {
        const f = fiberOf(el);
        if (f) walkUp(f);
      }
      const rootEl = document.querySelector('#root');
      if (rootEl) {
        const ck = Object.keys(rootEl).find((k) => k.startsWith('__reactContainer$'));
        let rootFiber = (ck && rootEl[ck]) || fiberOf(rootEl.firstElementChild || (document.body && document.body.firstElementChild));
        if (rootFiber) {
          while (rootFiber.return) rootFiber = rootFiber.return;
          const startNode = (rootFiber.stateNode && rootFiber.stateNode.current) || rootFiber;
          const stack = [startNode];
          const visitedTree = new Set();
          while (stack.length > 0) {
            const node = stack.pop();
            if (!node || visitedTree.has(node)) continue;
            visitedTree.add(node);
            try {
              if (node.memoizedProps && node.memoizedProps.value !== undefined) push(node.memoizedProps.value);
            } catch {}
            if (node.sibling) stack.push(node.sibling);
            if (node.child) stack.push(node.child);
          }
        }
      }
    }
    return out;
  };
  const resolveTurnUserSteps = async (svc, cascadeId) => {
    if (!svc || typeof svc.getCascadeTrajectory !== 'function') return [];
    const data = await svc.getCascadeTrajectory({ cascadeId });
    const steps = (data && data.trajectory && Array.isArray(data.trajectory.steps)) ? data.trajectory.steps : [];
    const users = [];
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (st && st.step && st.step.case === 'userInput') {
        users.push(readStepIndex(st.metadata, i));
      }
    }
    return users;
  };
`;

/**
 * Builds an async IIFE expression for CDP `Runtime.evaluate(..., { awaitPromise: true, returnByValue: true })`
 * that locates Antigravity's `forkConversation` service via unbounded React Fiber + `#root[__reactContainer$]`
 * discovery, resolves 1-based `turnNumber` via `getCascadeTrajectory` when needed, and supports side-question
 * promotion fallback without ever throwing unhandled exceptions.
 */
export function buildHostForkExpression(options: HostForkExpressionOptions): string {
  const conversationId = options.conversationId.trim();
  if (!isValidConversationId(conversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid conversationId for host fork expression');
  }
  const explicitStep = options.forkAtStepIndex;
  if (explicitStep !== undefined && (!Number.isInteger(explicitStep) || explicitStep < -1)) {
    throw createCodedError('INVALID_STEP_INDEX', 'forkAtStepIndex must be an integer >= -1');
  }
  const turnNumber = options.turnNumber;
  if (turnNumber !== undefined && (!Number.isInteger(turnNumber) || turnNumber < 1)) {
    throw createCodedError('INVALID_TURN_NUMBER', 'turnNumber must be a positive integer');
  }
  const exact = options.exact ?? (explicitStep !== undefined);
  const allowSideQuestionFallback = options.allowSideQuestionFallback !== false;
  const targetForkWorkspace = Number.isInteger(options.targetForkWorkspace) ? options.targetForkWorkspace! : 1;
  const newTitle = typeof options.newTitle === 'string' ? options.newTitle.trim().slice(0, 140) : '';

  return `(async () => {
  try {
    ${DISCOVER_FIBER_HELPERS}
    const candidates = collectProviders();
    const svc = candidates.find((v) => typeof v.forkConversation === 'function');
    if (!svc) {
      return { ok: false, fallbackReason: 'fork_service_unavailable' };
    }
    const sourceCascadeId = ${JSON.stringify(conversationId)};
    let forkAtStepIndex = ${JSON.stringify(explicitStep ?? -1)};
    const turnNumber = ${JSON.stringify(turnNumber ?? null)};
    const exact = ${JSON.stringify(exact)};
    const targetForkWorkspace = ${JSON.stringify(targetForkWorkspace)};
    const allowSq = ${JSON.stringify(allowSideQuestionFallback)};

    if (turnNumber !== null && ${JSON.stringify(explicitStep === undefined)}) {
      try {
        const userSteps = await resolveTurnUserSteps(svc, sourceCascadeId);
        if (userSteps.length >= turnNumber) {
          const nextUserStep = userSteps[turnNumber];
          forkAtStepIndex = Number.isInteger(nextUserStep) ? nextUserStep - 1 : -1;
        }
      } catch {}
    } else if (!exact && forkAtStepIndex >= 0) {
      try {
        const userSteps = await resolveTurnUserSteps(svc, sourceCascadeId);
        const nextUserStep = userSteps.find((idx) => idx > forkAtStepIndex);
        forkAtStepIndex = Number.isInteger(nextUserStep) ? nextUserStep - 1 : -1;
      } catch {}
    }

    let response = null;
    let promotedViaSideQuestion = false;
    try {
      response = await svc.forkConversation({ sourceCascadeId, forkAtStepIndex, targetForkWorkspace });
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (!allowSq || !/invoked subagents/i.test(msg) || typeof svc.startCascade !== 'function') {
        return { ok: false, fallbackReason: msg || 'fork_failed' };
      }
      const sqId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : ('sq-' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2, 10));
      let started = false;
      try {
        await svc.startCascade({
          cascadeId: sqId,
          trajectoryType: 22,
          source: 1,
          baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: sourceCascadeId } }
        });
        started = true;
        response = await svc.forkConversation({ sourceCascadeId: sqId, forkAtStepIndex, targetForkWorkspace });
        promotedViaSideQuestion = true;
      } catch (sqErr) {
        return { ok: false, fallbackReason: String((sqErr && sqErr.message) || sqErr || 'side_question_fork_failed') };
      } finally {
        if (started && typeof svc.deleteCascadeTrajectory === 'function') {
          try { await svc.deleteCascadeTrajectory(sqId); } catch {}
        }
      }
    }
    const newId = response && (response.newCascadeId || response.conversationId);
    if (!newId) {
      return { ok: false, fallbackReason: 'empty_fork_response' };
    }
    const title = ${JSON.stringify(newTitle)};
    if (title && typeof svc.updateConversationAnnotations === 'function') {
      try { await svc.updateConversationAnnotations([newId], { title }, true); } catch {}
    }
    return {
      ok: true,
      newConversationId: String(newId),
      promotedViaSideQuestion,
      forkedAtStepIndex: typeof (response && response.forkedAtStepIndex) === 'number' ? response.forkedAtStepIndex : forkAtStepIndex
    };
  } catch (err) {
    return { ok: false, fallbackReason: String((err && err.message) || err || 'unexpected_fork_error') };
  }
})()`;
}

/**
 * Builds an async IIFE expression for CDP `Runtime.evaluate(..., { awaitPromise: true, returnByValue: true })`
 * that locates Antigravity's `stepHandler.revertToIndex` + `sendMessage` via unbounded React Fiber + container
 * traversal, supports `rollbackStepIndex >= -1` (Turn 1 = `-1`) and `turnNumber` -> trajectory step resolution,
 * and returns structured `{ ok, conversationId?, revertedToStep?, fallbackReason? }` without throwing.
 */
export function buildHostEditResendExpression(options: HostEditResendExpressionOptions): string {
  const conversationId = options.conversationId.trim();
  if (!isValidConversationId(conversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid conversationId for host edit-resend expression');
  }
  if (options.rollbackStepIndex !== undefined && (!Number.isInteger(options.rollbackStepIndex) || options.rollbackStepIndex < -1)) {
    throw createCodedError('INVALID_STEP_INDEX', 'rollbackStepIndex must be an integer >= -1');
  }
  if (options.stepIndex !== undefined && (!Number.isInteger(options.stepIndex) || options.stepIndex < -1)) {
    throw createCodedError('INVALID_STEP_INDEX', 'stepIndex must be an integer >= -1');
  }
  if (options.turnNumber !== undefined && (!Number.isInteger(options.turnNumber) || options.turnNumber < 1)) {
    throw createCodedError('INVALID_TURN_NUMBER', 'turnNumber must be a positive integer');
  }
  const editedPrompt = options.editedPrompt.trim();
  if (!editedPrompt) {
    throw createCodedError('EMPTY_PROMPT', 'editedPrompt cannot be empty');
  }
  const computedRevert = options.rollbackStepIndex !== undefined
    ? options.rollbackStepIndex
    : options.stepIndex !== undefined
      ? (options.stepIndex <= 0 ? -1 : options.stepIndex - 1)
      : null;

  return `(async () => {
  try {
    ${DISCOVER_FIBER_HELPERS}
    const candidates = collectProviders();
    const ctx = candidates.find(
      (v) => v && typeof v.sendMessage === 'function' && v.stepHandler && typeof v.stepHandler.revertToIndex === 'function'
    );
    if (!ctx) {
      return { ok: false, fallbackReason: 'edit_resend_context_unavailable' };
    }
    const cascadeId = ${JSON.stringify(conversationId)};
    let revertTo = ${JSON.stringify(computedRevert)};
    const turnNumber = ${JSON.stringify(options.turnNumber ?? null)};
    if (revertTo === null) {
      if (turnNumber !== null) {
        const svc = candidates.find((v) => v && typeof v.getCascadeTrajectory === 'function');
        const userSteps = await resolveTurnUserSteps(svc, cascadeId);
        if (userSteps.length < turnNumber) {
          return { ok: false, fallbackReason: 'turn_step_not_found' };
        }
        revertTo = userSteps[turnNumber - 1] - 1;
      } else {
        revertTo = -1;
      }
    }
    const text = ${JSON.stringify(editedPrompt)};
    try {
      await ctx.stepHandler.revertToIndex(cascadeId, revertTo, { conversationOnly: true });
    } catch (revErr) {
      return { ok: false, fallbackReason: String((revErr && revErr.message) || revErr || 'revert_failed') };
    }
    try {
      await ctx.sendMessage({
        type: 1,
        cascadeId,
        items: [{ chunk: { case: 'text', value: text } }],
        media: [],
        resend: 'edit',
        commentOverrides: { artifactComments: [], fileDiffComments: [], fileComments: [] }
      });
    } catch (sendErr) {
      return { ok: false, revertedToStep: revertTo, fallbackReason: String((sendErr && sendErr.message) || sendErr || 'resend_failed') };
    }
    return { ok: true, conversationId: cascadeId, revertedToStep: revertTo };
  } catch (err) {
    return { ok: false, fallbackReason: String((err && err.message) || err || 'unexpected_edit_resend_error') };
  }
})()`;
}
