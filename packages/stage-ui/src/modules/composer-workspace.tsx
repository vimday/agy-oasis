import { render } from 'preact';
import type { GitWorkspaceState } from '@agy-oasis/protocol';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition } from '../floating-layer.js';
import { dispatchLexicalText, focusLexicalEditor, replaceComposerDraft } from '../lexical-ops.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';
import { GIT_MENU_CSS, GitMenuPortalView, WORKSPACE_CSS, handleWorkspaceDropOrPaste } from './composer-workspace-views.js';

export function createComposerWorkspaceModule(
  registerPromptEnhance: (fn: (() => Promise<void>) | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let menuMount: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let barCard: HTMLElement | null = null;
  let barBtnEl: HTMLButtonElement | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let menuOpen = false;
  let loadingBranches = false;
  let switchingBranch = '';
  let ghostText = '';
  let ghostConvId = '';
  let predictTimer: ReturnType<typeof setTimeout> | null = null;
  let predictSeq = 0;
  let disposed = false;
  let listenersBound = false;

  const shouldRun = (s: StageState) =>
    s.config.telemetry.hudShowGitBar ||
    s.config.composer.largeFileDropEnabled ||
    s.config.composer.sidebarFolderDrop ||
    s.config.composer.intentPredictor ||
    s.config.ai.intentPredictorEnabled ||
    s.config.ai.promptEnhancerEnabled;

  const closeMenuDom = () => {
    menuOpen = false;
    loadingBranches = false;
    if (menuMount) { render(null, menuMount.container); menuMount.dispose(); menuMount = null; }
    if (!disposed && lastCtx && mountHandle?.host.style.display !== 'none') paint(lastCtx);
  };

  const paintMenuPortal = (ctx: StageRuntimeContext) => {
    const git = ctx.getState().git;
    if (!menuOpen || !git?.branch || !ctx.doc.body) {
      if (menuMount) { render(null, menuMount.container); menuMount.dispose(); menuMount = null; }
      return;
    }
    if (!menuMount || !menuMount.host.isConnected) {
      if (menuMount) { render(null, menuMount.container); menuMount.dispose(); }
      menuMount = ctx.anchors.mountShadowHost('git-branch-menu', ctx.doc.body, { css: GIT_MENU_CSS });
    }
    applyShadowScheme(menuMount.host, ctx.isDark());
    const anchorRect = (barBtnEl ?? mountHandle?.host)?.getBoundingClientRect() ?? null;
    const pos = clampPopoverPosition({ anchorRect, width: 240, estimatedHeight: 240, align: 'left', preferAbove: true, win: ctx.win });

    render(
      <GitMenuPortalView
        git={git}
        pos={pos}
        loading={loadingBranches}
        switching={switchingBranch}
        t={ctx.t}
        onSwitchBranch={(branch) => {
          if (branch === git.branch) { ctx.floating.close('gitBranchMenu'); return; }
          const ws = git.repoRoot || ctx.getState().activeConversation?.workspacePath || '';
          if (!ws || !ctx.bridge.rpc) { ctx.toast(ctx.t('oasis.toast.workspacePathUnavailable'), 'error'); return; }
          switchingBranch = branch;
          paintMenuPortal(ctx);
          void ctx.bridge.rpc<{ ok?: boolean; error?: string; git?: GitWorkspaceState }>('git.switchBranch', { workspacePath: ws, branch })
            .then((res) => {
              switchingBranch = '';
              if (disposed || !lastCtx) return;
              if (res?.ok !== false) {
                if (res?.git) lastCtx.syncPartial({ git: res.git });
                lastCtx.toast(lastCtx.t('oasis.toast.switchedToBranch', { branch }), 'success');
                lastCtx.floating.close('gitBranchMenu');
              } else {
                lastCtx.toast(res?.error || lastCtx.t('oasis.toast.failedToSwitchBranch', { branch }), 'error');
                paintMenuPortal(lastCtx);
              }
            })
            .catch((err) => {
              switchingBranch = '';
              if (disposed || !lastCtx) return;
              lastCtx.toast(err instanceof Error ? err.message : lastCtx.t('oasis.toast.branchSwitchFailed'), 'error');
              paintMenuPortal(lastCtx);
            });
        }}
      />,
      menuMount.container,
    );
  };

  const openBranchMenu = (ctx: StageRuntimeContext) => {
    menuOpen = true;
    ctx.floating.open('gitBranchMenu');
    const s = ctx.getState();
    const ws = s.git?.repoRoot || s.activeConversation?.workspacePath || '';
    if (ws && ctx.bridge.rpc) {
      loadingBranches = true;
      paint(ctx);
      void ctx.bridge.rpc<GitWorkspaceState | { git?: GitWorkspaceState }>('git.getState', { workspacePath: ws, includeBranches: true })
        .then((res) => {
          loadingBranches = false;
          if (disposed || !lastCtx) return;
          const nextGit = res && 'git' in res && res.git ? res.git : (res as GitWorkspaceState | null);
          if (nextGit && typeof nextGit.branch === 'string') lastCtx.syncPartial({ git: nextGit });
          if (menuOpen) paintMenuPortal(lastCtx);
        })
        .catch(() => {
          loadingBranches = false;
          if (!disposed && lastCtx && menuOpen) paintMenuPortal(lastCtx);
        });
    } else {
      paint(ctx);
    }
  };

  const alignHostToCard = (host: HTMLElement, card: HTMLElement | null, win: Window) => {
    const cr = card?.getBoundingClientRect?.();
    if (!cr || cr.width <= 0 || cr.height <= 0) {
      if (host.style.display !== 'none') host.style.display = 'none';
      if (menuOpen) lastCtx?.floating.close('gitBranchMenu');
      return;
    }
    const vh = win.innerHeight || 900;
    const top = `${Math.min(Math.round(cr.bottom + 4), Math.max(8, vh - 30))}px`;
    const left = `${Math.round(cr.left)}px`;
    const width = `${Math.max(160, Math.round(cr.width))}px`;
    if (host.style.display !== '') host.style.display = '';
    if (host.style.left !== left) host.style.left = left;
    if (host.style.top !== top) host.style.top = top;
    if (host.style.width !== width) host.style.width = width;
  };

  const paint = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    if (ghostText && ghostConvId !== (s.activeConversation?.conversationId ?? '')) { ghostText = ''; ghostConvId = ''; }
    const candidate = ctx.anchors.findOuterComposerCard();
    const card = candidate && !candidate.isContentEditable && candidate.getAttribute('role') !== 'textbox' ? candidate : null;
    const branch = (s.git?.branch || '').trim();
    const cleanGhost = ghostText.trim();
    const wantBar = (s.config.telemetry.hudShowGitBar && branch) || cleanGhost;
    if (wantBar && !card && barCard?.isConnected && mountHandle?.host.isConnected) {
      alignHostToCard(mountHandle.host, null, ctx.win);
      return;
    }
    barCard = wantBar ? card : null;
    if (!wantBar || !card || !ctx.doc.body) {
      if (menuOpen) ctx.floating.close('gitBranchMenu');
      if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; barBtnEl = null; }
      return;
    }
    if (!unregFloating) {
      unregFloating = ctx.floating.register({
        id: 'gitBranchMenu',
        getHost: () => menuMount?.host ?? null,
        getAnchor: () => barBtnEl ?? mountHandle?.host ?? null,
        onClose: closeMenuDom,
      });
    }
    if (!mountHandle || !mountHandle.host.isConnected || mountHandle.host.parentElement !== ctx.doc.body) {
      if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); }
      mountHandle = ctx.anchors.mountShadowHost('composer-workspace', ctx.doc.body, { css: WORKSPACE_CSS });
    }
    applyShadowScheme(mountHandle.host, ctx.isDark());
    alignHostToCard(mountHandle.host, card, ctx.win);
    const git = s.config.telemetry.hudShowGitBar && branch ? (s.git ?? null) : null;

    render(
      <div>
        {git && branch && (
          <div class="oasis-git-row">
            <button
              type="button"
              class="oasis-git-bar"
              ref={(el) => { barBtnEl = el; }}
              data-open={menuOpen ? '1' : '0'}
              title={git.repoRoot || ctx.t('oasis.workspace.switchBranch')}
              onClick={(e) => {
                e.stopPropagation();
                if (menuOpen) ctx.floating.close('gitBranchMenu');
                else openBranchMenu(ctx);
              }}
            >
              <span>⎇ {branch}</span>
              {git.dirty && <span class="oasis-git-dirty" title={ctx.t('oasis.workspace.uncommitted')}>●</span>}
              {git.ahead > 0 && <span>↑{git.ahead}</span>}
              {git.behind > 0 && <span>↓{git.behind}</span>}
              {git.worktrees.length > 1 && <span>· {git.worktrees.length} wt</span>}
            </button>
          </div>
        )}
        {cleanGhost && (
          <div class="oasis-ghost">
            <span>✦ {cleanGhost}</span>
            <span class="oasis-ghost-hint">
              <button type="button" class="oasis-ghost-btn" onClick={() => acceptGhost(ctx)}>{ctx.t('oasis.workspace.acceptGhost')}</button>
              <button type="button" class="oasis-ghost-btn" onClick={() => { ghostText = ''; paint(ctx); }}>{ctx.t('oasis.workspace.dismissGhost')}</button>
            </span>
          </div>
        )}
      </div>,
      mountHandle.container,
    );
    paintMenuPortal(ctx);
  };

  const acceptGhost = (ctx: StageRuntimeContext) => {
    if (!ghostText) return;
    const editor = ctx.anchors.findComposerEditor();
    if (editor) {
      focusLexicalEditor(editor, ctx.win, ctx.doc);
      dispatchLexicalText(editor, ghostText, ctx.doc);
    }
    ghostText = '';
    ghostConvId = '';
    paint(ctx);
  };

  const enhancePrompt = async () => {
    const ctx = lastCtx;
    if (!ctx || !ctx.getState().config.ai.promptEnhancerEnabled) return;
    const editor = ctx.anchors.findComposerEditor();
    if (!editor) { ctx.toast(ctx.t('oasis.toast.composerInputNotFound'), 'warning'); return; }
    const draft = (editor.textContent || '').trim();
    if (!draft) { ctx.toast(ctx.t('oasis.toast.typePromptBeforeEnhance'), 'info'); return; }
    try {
      const ws = ctx.getState().git?.repoRoot || ctx.getState().activeConversation?.workspacePath;
      const res = await ctx.bridge.rpc?.<{ enhanced?: string; error?: string }>('ai.enhancePrompt', { prompt: draft, workspacePath: ws });
      const enhanced = (res?.enhanced || '').trim();
      if (!enhanced || enhanced === draft) {
        ctx.toast(res?.error || ctx.t('oasis.toast.promptUnchanged'), 'warning');
        return;
      }
      replaceComposerDraft(editor, enhanced, ctx.doc, ctx.win);
      ctx.dispatchHookMood('happy', ctx.t('oasis.toast.promptEnhanced'));
      ctx.toast(ctx.t('oasis.toast.promptEnhanced'), 'success');
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : ctx.t('oasis.toast.promptEnhanceFailed'), 'error');
    }
  };

  const onDropOrPaste = (e: DragEvent | ClipboardEvent) => { if (lastCtx) handleWorkspaceDropOrPaste(e, lastCtx); };

  const onEditorKeydown = (e: KeyboardEvent) => {
    const ctx = lastCtx;
    if (!ctx || ctx.floating.hasAnyOpen() || ctx.isNativePageOpen()) return;
    if (e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target instanceof Element)) return;
    const st = ctx.getState();
    const wantPredict = Boolean(st.config.composer.intentPredictor || st.config.ai.intentPredictorEnabled);
    if (!ghostText && !wantPredict) return;
    if (!e.target.closest('[contenteditable="true"], textarea, [role="textbox"]')) return;
    const editor = ctx.anchors.findComposerEditor();
    if (!editor || !editor.contains(e.target)) return;

    const popupOpen = Boolean(ctx.doc.querySelector('[role="listbox"]:not([data-oasis-root]), [role="menu"]:not([data-oasis-root]), [data-radix-popper-content-wrapper]'));
    if (ghostText && !popupOpen) {
      if (e.code === 'Tab' && !e.shiftKey) { e.preventDefault(); acceptGhost(ctx); return; }
      if (e.code === 'Escape') { e.preventDefault(); ghostText = ''; paint(ctx); return; }
    }
    if (!wantPredict) return;
    if (predictTimer !== null) clearTimeout(predictTimer);
    const seq = ++predictSeq;
    predictTimer = setTimeout(async () => {
      predictTimer = null;
      const cur = lastCtx;
      if (disposed || !cur || seq !== predictSeq || !editor.isConnected) return;
      const draft = (editor.textContent || '').trim();
      const cid = cur.getState().activeConversation?.conversationId || '';
      if (draft.length < 12 || !cid) return;
      try {
        const res = await cur.bridge.rpc?.<{ suggestion?: string; confidence?: number }>('ai.predictIntent', { conversationId: cid, draft });
        if (disposed || seq !== predictSeq || !lastCtx) return;
        if (lastCtx.getState().activeConversation?.conversationId !== cid) return;
        if (res?.suggestion && (res.confidence ?? 0) >= 0.45) { ghostText = res.suggestion; ghostConvId = cid; paint(lastCtx); }
      } catch {}
    }, 650);
  };

  const bindListeners = (ctx: StageRuntimeContext) => {
    if (listenersBound) return;
    listenersBound = true;
    ctx.doc.addEventListener('drop', onDropOrPaste, true);
    ctx.doc.addEventListener('paste', onDropOrPaste, true);
    ctx.doc.addEventListener('keydown', onEditorKeydown, true);
  };

  const unbindListeners = (ctx: StageRuntimeContext | null) => {
    if (!listenersBound || !ctx) return;
    listenersBound = false;
    ctx.doc.removeEventListener('drop', onDropOrPaste, true);
    ctx.doc.removeEventListener('paste', onDropOrPaste, true);
    ctx.doc.removeEventListener('keydown', onEditorKeydown, true);
  };

  return {
    id: 'composerWorkspace',
    shouldEnable: shouldRun,
    mount(ctx) { disposed = false; lastCtx = ctx; registerPromptEnhance(enhancePrompt); bindListeners(ctx); paint(ctx); },
    update(ctx) { lastCtx = ctx; paint(ctx); },
    onCardResize(card, ctx) {
      lastCtx = ctx;
      if (mountHandle?.host.isConnected) {
        const anchor = card?.matches?.('[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-testid="side-question-panel"]')
          ? ctx.anchors.findOuterComposerCard() : card;
        if (anchor && (anchor !== barCard || mountHandle.host.style.display === 'none')) { paint(ctx); return; }
        alignHostToCard(mountHandle.host, anchor, ctx.win);
        if (menuOpen) paintMenuPortal(ctx);
      } else if (card && (ghostText || (ctx.getState().config.telemetry.hudShowGitBar && ctx.getState().git?.branch))) paint(ctx);
    },
    onRemountCheck(ctx) {
      lastCtx = ctx;
      const s = ctx.getState();
      const candidate = ctx.anchors.findOuterComposerCard();
      const card = candidate && !candidate.isContentEditable && candidate.getAttribute('role') !== 'textbox' ? candidate : null;
      const wantBar = Boolean(card && ctx.doc.body && ((s.config.telemetry.hudShowGitBar && (s.git?.branch || '').trim()) || ghostText.trim()));
      if (!wantBar) { if (mountHandle) paint(ctx); return; }
      if (card === barCard && mountHandle?.host.isConnected && mountHandle.host.parentElement === ctx.doc.body && mountHandle.host.style.display !== 'none') {
        alignHostToCard(mountHandle.host, card, ctx.win);
        return;
      }
      paint(ctx);
    },
    dispose() {
      disposed = true; predictSeq += 1;
      if (predictTimer !== null) { clearTimeout(predictTimer); predictTimer = null; }
      registerPromptEnhance(null);
      unbindListeners(lastCtx);
      unregFloating?.(); unregFloating = null;
      ghostText = ''; menuOpen = false; switchingBranch = ''; loadingBranches = false;
      if (menuMount) { render(null, menuMount.container); menuMount.dispose(); menuMount = null; }
      if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; }
      barBtnEl = null; barCard = null; lastCtx = null;
    },
  };
}
