import { SidebarBeamController } from '@agy-oasis/sensory-engine';
import { isOasisInternalNode } from '../anchor-registry.js';
import { readUserStepFiber, resolveActiveConversationId, triggerNativeEditResend, triggerNativeFork } from '../native-session-ops.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';
import { AutoAllowGuard } from './auto-allow-guard.js';
import { EditResendModalController } from './edit-resend-modal.js';
import { OfficePreviewModalController } from './office-preview-modal.js';
import {
  buildActionIconSvg, createSidebarRowTracker, detectSidebarRowSection, extractSidebarConversationId, formatShortDate,
  resolveQuotaTone, resolveSidebarRowState,
} from './sidebar-row-state.js';
import { clearShikiHarmonizer, syncShikiHarmonizer } from './shiki-harmonizer.js';
import { clearThoughtCursiveMarkers, syncThoughtCursiveMarkers, wantsThoughtCursive } from './thought-cursive.js';

const DATE_PREFIX_ATTR = 'data-oasis-date-prefix';
const TURN_BAR_ATTR = 'data-oasis-turn-bar';
const OFFICE_FILE_RE = /\.(?:xlsx|xls|csv|tsv|docx)$/i;

/** Extracts clean user message text from a host bubble, stripping all injected Oasis controls. */
export function extractCleanBubbleText(bubble: Element): string {
  const clone = bubble.cloneNode(true) as Element;
  const injected = clone.querySelectorAll(`[data-oasis-root], [${TURN_BAR_ATTR}]`);
  for (let i = 0; i < injected.length; i++) injected[i].remove();
  return (clone.textContent || '').trim();
}

export function createSidebarSessionOpsModule(): StageHostModule {
  let beamCtrl: SidebarBeamController | null = null;
  let autoAllow: AutoAllowGuard | null = null;
  const officeModal = new OfficePreviewModalController();
  const editModal = new EditResendModalController();
  const decoratedPrefixEls = new Set<HTMLElement>();
  const turnActionBars = new Set<HTMLElement>();
  const busyForkTurns = new Set<string>();
  let officeClickListener: ((e: MouseEvent) => void) | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  const rowTracker = createSidebarRowTracker();
  const rowHold = new Map<HTMLElement, { cid: string | null; state: 'running' | 'waiting'; until: number }>();
  let rowHoldTimer: ReturnType<typeof setTimeout> | null = null;
  let sidebarMO: MutationObserver | null = null;
  let observedSidebar: HTMLElement | null = null;
  let sidebarMoTimer: ReturnType<typeof setTimeout> | null = null;
  const clearRowHoldTimer = () => { if (rowHoldTimer !== null) { clearTimeout(rowHoldTimer); rowHoldTimer = null; } };

  const stopSidebarObserver = () => {
    if (sidebarMoTimer !== null) { clearTimeout(sidebarMoTimer); sidebarMoTimer = null; }
    sidebarMO?.disconnect(); sidebarMO = null; observedSidebar = null;
  };

  const shouldEnable = (s: StageState) =>
    s.config.theme.sidebarBeamStyle !== 'off' || s.config.telemetry.sidebarShowCreationDate ||
    s.config.composer.autoAllowGuard || s.config.composer.sessionForkButtons ||
    s.config.composer.officePreviewModal || Boolean(s.officePreview) || wantsThoughtCursive(s) ||
    Boolean(s.config.theme.enabled && s.config.theme.applyToHost);

  const pruneDetached = () => {
    for (const el of decoratedPrefixEls) if (!el.isConnected) decoratedPrefixEls.delete(el);
    for (const bar of turnActionBars) if (!bar.isConnected) turnActionBars.delete(bar);
    beamCtrl?.pruneDisconnected();
  };

  const syncSidebarRows = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const wantBeam = s.config.theme.sidebarBeamStyle !== 'off';
    if (wantBeam) {
      if (!beamCtrl) beamCtrl = new SidebarBeamController(ctx.doc);
      beamCtrl.mount({
        style: s.config.theme.sidebarBeamStyle === 'off' ? 'sweep' : s.config.theme.sidebarBeamStyle,
        palette: s.config.theme.borderBeamPalette,
        speedPct: Math.round(s.config.theme.borderBeamSpeed * 100),
        quotaTone: resolveQuotaTone(s.quota ?? s.telemetry?.quota), isDark: ctx.isDark(),
      });
    } else if (beamCtrl) {
      beamCtrl.dispose(); beamCtrl = null; rowHold.clear(); clearRowHoldTimer();
    }

    const sidebar = ctx.anchors.findSidebar();
    if (!sidebar) { stopSidebarObserver(); rowHold.clear(); clearRowHoldTimer(); beamCtrl?.reconcile(new Map()); return; }
    const wantObserver = wantBeam || Boolean(s.config.telemetry.sidebarShowCreationDate);
    if (wantObserver && typeof MutationObserver === 'function' && observedSidebar !== sidebar) {
      stopSidebarObserver();
      observedSidebar = sidebar;
      sidebarMO = new MutationObserver((records) => {
        if (sidebarMoTimer !== null || !records.some((r) => !isOasisInternalNode(r.target))) return;
        sidebarMoTimer = setTimeout(() => { sidebarMoTimer = null; if (lastCtx) syncSidebarRows(lastCtx); }, 32);
      });
      sidebarMO.observe(sidebar, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'href', 'data-running', 'data-status', 'aria-busy', 'data-selected', 'aria-selected', 'aria-current', 'data-active', 'data-cascade-id', 'data-conversation-id', 'data-testid'] });
    } else if (!wantObserver && sidebarMO) {
      stopSidebarObserver();
    }

    const rows = sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row');
    const stateMap = s.sidebarStates ?? {};
    const activeRows = new Map<HTMLElement, 'running' | 'waiting'>();
    const nowMs = Date.now();
    let minHoldUntil = Infinity;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!(row instanceof HTMLElement) || isOasisInternalNode(row)) continue;
      const cid = extractSidebarConversationId(row);
      const info = cid ? stateMap[cid] : undefined;

      if (beamCtrl) {
        const visual = resolveSidebarRowState(row, cid, s, rowTracker, nowMs, ctx.win);
        if (visual !== 'idle') { activeRows.set(row, visual); rowHold.set(row, { cid, state: visual, until: nowMs + 450 }); }
        else { const held = rowHold.get(row); if (held && held.cid === cid && held.until > nowMs && detectSidebarRowSection(row) !== 'idle') { activeRows.set(row, held.state); if (held.until < minHoldUntil) minHoldUntil = held.until; } else rowHold.delete(row); }
      }

      const existingPrefix = row.querySelector(`[${DATE_PREFIX_ATTR}="1"]`) as HTMLElement | null;
      if (s.config.telemetry.sidebarShowCreationDate && info?.createdAt) {
        const dateStr = formatShortDate(info.createdAt);
        if (dateStr) {
          if (existingPrefix) {
            if (existingPrefix.textContent !== dateStr) existingPrefix.textContent = dateStr;
          } else {
            const span = ctx.doc.createElement('span');
            span.setAttribute(DATE_PREFIX_ATTR, '1');
            span.setAttribute('data-oasis-root', 'sidebar-date');
            span.setAttribute('translate', 'no');
            span.style.cssText = 'opacity:.78;font-size:10px;font-variant-numeric:tabular-nums;margin-right:5px;flex-shrink:0;';
            span.textContent = dateStr;
            row.insertBefore(span, row.firstChild);
            decoratedPrefixEls.add(span);
          }
        }
      } else if (existingPrefix) {
        existingPrefix.remove();
        decoratedPrefixEls.delete(existingPrefix);
      }
    }
    for (const r of rowHold.keys()) if (!r.isConnected) rowHold.delete(r);
    clearRowHoldTimer();
    if (minHoldUntil < Infinity) {
      rowHoldTimer = setTimeout(() => { rowHoldTimer = null; if (lastCtx) syncSidebarRows(lastCtx); }, Math.max(16, minHoldUntil - nowMs + 12));
    }
    beamCtrl?.reconcile(activeRows);
  };

  const syncTurnButtons = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    if (!s.config.composer.sessionForkButtons) { clearTurnButtons(); return; }
    const view = ctx.anchors.findConversationView();
    if (!view) return;

    // Prefer native [data-testid="user-input-step"] + [data-testid="user-message-actions"] hover bar!
    const steps = Array.from(view.querySelectorAll('[data-testid="user-input-step"]'));
    const targets: Array<{ stepEl: HTMLElement; bubbleEl: HTMLElement | null; actionsHost: HTMLElement; outsideFallback: boolean }> = [];

    if (steps.length > 0) {
      for (const st of steps) {
        if (!(st instanceof HTMLElement) || isOasisInternalNode(st)) continue;
        const nativeActions = st.querySelector('[data-testid="user-message-actions"]') as HTMLElement | null;
        const bubble = st.querySelector('[data-testid="user-message-bubble"]') as HTMLElement | null;
        if (nativeActions) {
          targets.push({ stepEl: st, bubbleEl: bubble, actionsHost: nativeActions, outsideFallback: false });
        } else if (bubble?.parentElement) {
          targets.push({ stepEl: st, bubbleEl: bubble, actionsHost: bubble.parentElement, outsideFallback: true });
        }
      }
    } else {
      const bubbles = view.querySelectorAll('[data-testid="user-message-bubble"]');
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (b instanceof HTMLElement && !isOasisInternalNode(b) && b.parentElement) {
          targets.push({ stepEl: b, bubbleEl: b, actionsHost: b.parentElement, outsideFallback: true });
        }
      }
    }

    for (let i = 0; i < targets.length; i++) {
      const { stepEl, bubbleEl, actionsHost, outsideFallback } = targets[i];
      const turnNumber = i + 1;
      const existingBar = (outsideFallback && bubbleEl && typeof bubbleEl.after === 'function'
        ? (bubbleEl.nextElementSibling?.matches?.(`[${TURN_BAR_ATTR}="1"]`) ? bubbleEl.nextElementSibling : null)
        : actionsHost.querySelector(`[${TURN_BAR_ATTR}="1"]`)) as HTMLElement | null;
      if (existingBar) {
        existingBar.dataset.oasisTurn = String(turnNumber);
        const editBtn = existingBar.querySelector('button[data-oasis-op="edit"]') as HTMLButtonElement | null;
        const forkBtn = existingBar.querySelector('button[data-oasis-op="fork"]') as HTMLButtonElement | null;
        const editTitle = ctx.t('oasis.session.editResendTitle'), forkTitle = ctx.t('oasis.session.forkTitle');
        if (editBtn && editBtn.title !== editTitle) { editBtn.title = editTitle; editBtn.setAttribute('aria-label', editTitle); }
        if (forkBtn && forkBtn.title !== forkTitle) { forkBtn.title = forkTitle; forkBtn.setAttribute('aria-label', forkTitle); }
        continue;
      }

      const bar = ctx.doc.createElement('span');
      bar.setAttribute(TURN_BAR_ATTR, '1');
      bar.dataset.oasisTurn = String(turnNumber);
      bar.setAttribute('data-oasis-root', `turn-ops-${turnNumber}`);
      bar.setAttribute('translate', 'no');
      bar.style.cssText = outsideFallback
        ? 'display:inline-flex;align-items:center;gap:2px;margin-top:3px;opacity:.65;'
        : 'display:inline-flex;align-items:center;gap:2px;flex-shrink:0;';

      const mkIconBtn = (kind: 'edit' | 'fork', title: string, onClick: (btn: HTMLButtonElement) => void) => {
        const b = ctx.doc.createElement('button');
        b.type = 'button';
        b.setAttribute('data-oasis-op', kind);
        b.title = title;
        b.setAttribute('aria-label', title);
        b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground,inherit);cursor:pointer;outline:none;transition:background .12s,color .12s;';
        b.addEventListener('mouseenter', () => { b.style.background = 'rgba(127,127,127,.14)'; b.style.color = 'var(--foreground,inherit)'; });
        b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; b.style.color = 'var(--muted-foreground,inherit)'; });
        b.addEventListener('focus', () => { try { if (b.matches(':focus-visible')) { b.style.outline = '2px solid var(--primary, #2d7a5f)'; b.style.outlineOffset = '1px'; } } catch {} });
        b.addEventListener('blur', () => { b.style.outline = 'none'; });
        b.appendChild(buildActionIconSvg(ctx.doc, kind));
        b.addEventListener('click', (e) => { e.stopPropagation(); onClick(b); });
        return b;
      };

      // Edit button (never mounted inside bubble text!)
      bar.appendChild(
        mkIconBtn('edit', ctx.t('oasis.session.editResendTitle'), () => {
          const liveCtx = lastCtx ?? ctx;
          const fiberInfo = readUserStepFiber(stepEl);
          const cleanText = fiberInfo?.rawText || (bubbleEl ? extractCleanBubbleText(bubbleEl) : '');
          const cid = resolveActiveConversationId(liveCtx.doc, liveCtx.win, liveCtx.anchors, stepEl);
          editModal.open(liveCtx, {
            initialText: cleanText,
            onConfirm: (editedText) =>
              triggerNativeEditResend({
                doc: liveCtx.doc,
                win: liveCtx.win,
                anchors: liveCtx.anchors,
                bridge: liveCtx.bridge,
                stepEl,
                conversationId: cid,
                turnNumber: Number(bar.dataset.oasisTurn) || turnNumber,
                text: editedText,
              }),
          });
        }),
      );

      // Fork button with module-level concurrency guard, busy spinner & immediate navigation + toast
      bar.appendChild(
        mkIconBtn('fork', ctx.t('oasis.session.forkTitle'), (btn) => {
          const liveCtx = lastCtx ?? ctx;
          const liveTurn = Number(bar.dataset.oasisTurn) || turnNumber;
          const cid = resolveActiveConversationId(liveCtx.doc, liveCtx.win, liveCtx.anchors, stepEl);
          const turnKey = `${cid}:${liveTurn}`;
          if (busyForkTurns.has(turnKey)) return;
          busyForkTurns.add(turnKey);
          btn.disabled = true;
          const spinSvg = buildActionIconSvg(liveCtx.doc, 'busy');
          btn.replaceChildren(spinSvg);
          if (!liveCtx.win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
            spinSvg.animate?.([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 800, iterations: Infinity });
          }
          void triggerNativeFork({
            doc: liveCtx.doc,
            win: liveCtx.win,
            anchors: liveCtx.anchors,
            bridge: liveCtx.bridge,
            stepEl,
            conversationId: cid,
            turnNumber: liveTurn,
          })
            .then((res) => {
              if (res.ok) liveCtx.toast(liveCtx.t('oasis.toast.forkedConversation'), 'success');
              else liveCtx.toast(res.error || liveCtx.t('oasis.toast.forkFailed'), 'error');
            })
            .catch((err) => {
              liveCtx.toast(err instanceof Error ? err.message : liveCtx.t('oasis.toast.forkFailed'), 'error');
            })
            .finally(() => {
              busyForkTurns.delete(turnKey);
              btn.disabled = false;
              btn.replaceChildren(buildActionIconSvg(liveCtx.doc, 'fork'));
            });
        }),
      );

      if (outsideFallback && bubbleEl && typeof bubbleEl.after === 'function') bubbleEl.after(bar); else actionsHost.appendChild(bar);
      turnActionBars.add(bar);
    }
  };

  const clearTurnButtons = () => {
    for (const bar of turnActionBars) bar.remove();
    turnActionBars.clear();
  };

  const syncOfficeClick = (ctx: StageRuntimeContext) => {
    const want = ctx.getState().config.composer.officePreviewModal;
    if (want && !officeClickListener) {
      officeClickListener = (e: MouseEvent) => {
        if (!lastCtx) return;
        const target = e.target as HTMLElement | null;
        const link = target?.closest('a[href], [data-file-path]') as HTMLElement | null;
        if (!link || isOasisInternalNode(link)) return;
        const filePath = (link.getAttribute('data-file-path') || link.getAttribute('href') || '').trim();
        if (!filePath || /^(?:https?|mailto|javascript|data|tel):/i.test(filePath) || !OFFICE_FILE_RE.test(filePath)) return;
        e.preventDefault(); e.stopPropagation();
        void lastCtx.openOfficePreview(filePath);
      };
      ctx.doc.addEventListener('click', officeClickListener, true);
    } else if (!want && officeClickListener) {
      ctx.doc.removeEventListener('click', officeClickListener, true);
      officeClickListener = null;
    }
  };

  const syncAll = (ctx: StageRuntimeContext) => {
    lastCtx = ctx;
    pruneDetached();
    const s = ctx.getState();
    syncSidebarRows(ctx);
    syncTurnButtons(ctx);
    const convView = ctx.anchors.findConversationView();
    syncThoughtCursiveMarkers(ctx.doc, wantsThoughtCursive(s), convView);
    syncShikiHarmonizer(ctx.doc, Boolean(s.config.theme.enabled && s.config.theme.applyToHost), convView);
    syncOfficeClick(ctx);
    officeModal.sync(ctx);
    editModal.sync(ctx);

    if (s.config.composer.autoAllowGuard) {
      const opts = {
        enabled: true,
        scope: s.autoAllowScope ?? 'once',
        turboOnly: s.autoAllowTurboOnly ?? true,
        onAudit: (evt: unknown) => ctx.bridge.emit?.({ event: 'autoAllowAudit', type: 'autoAllowAudit', audit: evt }),
      };
      if (!autoAllow) autoAllow = new AutoAllowGuard(ctx.doc, opts);
      else autoAllow.updateOptions(opts);
      autoAllow.scan();
    } else {
      autoAllow = null;
    }
  };

  return {
    id: 'sidebarSessionOps',
    shouldEnable,
    mount: syncAll,
    update: syncAll,
    onRemountCheck: (ctx) => { lastCtx = ctx; pruneDetached(); syncSidebarRows(ctx); syncTurnButtons(ctx); const cv = ctx.anchors.findConversationView(); const s = ctx.getState(); syncThoughtCursiveMarkers(ctx.doc, wantsThoughtCursive(s), cv); syncShikiHarmonizer(ctx.doc, Boolean(s.config.theme.enabled && s.config.theme.applyToHost), cv); autoAllow?.scan(); },
    dispose() {
      stopSidebarObserver(); clearRowHoldTimer();
      rowTracker.domActiveCids.clear(); rowTracker.domStoppedAt.clear(); rowHold.clear();
      beamCtrl?.dispose(); beamCtrl = null; autoAllow = null; officeModal.dispose(); editModal.dispose();
      for (const el of decoratedPrefixEls) el.remove();
      decoratedPrefixEls.clear(); clearTurnButtons(); busyForkTurns.clear();
      if (lastCtx) { clearThoughtCursiveMarkers(lastCtx.doc); clearShikiHarmonizer(lastCtx.doc); }
      if (officeClickListener && lastCtx) { lastCtx.doc.removeEventListener('click', officeClickListener, true); officeClickListener = null; }
      lastCtx = null;
    },
  };
}
