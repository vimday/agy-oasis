import { SidebarBeamController } from '@agy-oasis/sensory-engine';
import { isOasisInternalNode } from '../anchor-registry.js';
import {
  readUserStepFiber,
  resolveActiveConversationId,
  triggerNativeEditResend,
  triggerNativeFork,
} from '../native-session-ops.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';
import { AutoAllowGuard } from './auto-allow-guard.js';
import { EditResendModalController } from './edit-resend-modal.js';
import { OfficePreviewModalController } from './office-preview-modal.js';

const DATE_PREFIX_ATTR = 'data-oasis-date-prefix';
const TURN_BAR_ATTR = 'data-oasis-turn-bar';
const OFFICE_FILE_RE = /\.(?:xlsx|xls|csv|tsv|docx)$/i;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Extracts clean user message text from a host bubble, stripping all injected Oasis controls. */
export function extractCleanBubbleText(bubble: Element): string {
  const clone = bubble.cloneNode(true) as Element;
  const injected = clone.querySelectorAll(`[data-oasis-root], [${TURN_BAR_ATTR}]`);
  for (let i = 0; i < injected.length; i++) injected[i].remove();
  return (clone.textContent || '').trim();
}

function formatShortDate(tsMs: number): string {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildActionIconSvg(doc: Document, kind: 'edit' | 'fork' | 'busy'): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.45');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG_NS, 'path');
  if (kind === 'edit') {
    path.setAttribute('d', 'M11.2 2.4a1.6 1.6 0 0 1 2.3 2.3L6 12.2 3 13l.8-3 7.4-7.6z');
  } else if (kind === 'fork') {
    path.setAttribute('d', 'M5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 6.5V10m6-3.5c0 2-6 1.2-6 3.5');
  } else {
    path.setAttribute('d', 'M8 2.5a5.5 5.5 0 1 1-4.8 2.8');
  }
  svg.appendChild(path);
  return svg;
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

  const shouldEnable = (s: StageState) =>
    s.config.theme.sidebarBeamStyle !== 'off' ||
    s.config.telemetry.sidebarShowCreationDate ||
    s.config.composer.autoAllowGuard ||
    s.config.composer.sessionForkButtons ||
    s.config.composer.officePreviewModal ||
    Boolean(s.officePreview);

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
      });
    } else if (beamCtrl) {
      beamCtrl.dispose();
      beamCtrl = null;
    }

    const sidebar = ctx.anchors.findSidebar();
    if (!sidebar) return;

    const rows = sidebar.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row');
    const stateMap = s.sidebarStates ?? {};
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!(row instanceof HTMLElement) || isOasisInternalNode(row)) continue;
      const cid = (row.getAttribute('data-cascade-id') || row.getAttribute('data-conversation-id') || '').trim();
      const info = cid ? stateMap[cid] : undefined;

      if (beamCtrl) {
        const inferred =
          info?.state ??
          (row.querySelector('[data-testid="waiting-indicator"]')
            ? 'waiting'
            : row.querySelector('.animate-spin, [data-running="true"]')
              ? 'running'
              : 'idle');
        beamCtrl.decorateRow(row, inferred);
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
      const existingBar = actionsHost.querySelector(`[${TURN_BAR_ATTR}="1"]`) as HTMLElement | null;
      if (existingBar) {
        // Refresh localized titles when the user switches language.
        const editBtn = existingBar.querySelector('button[data-oasis-op="edit"]') as HTMLButtonElement | null;
        const forkBtn = existingBar.querySelector('button[data-oasis-op="fork"]') as HTMLButtonElement | null;
        const editTitle = ctx.t('oasis.session.editResendTitle');
        const forkTitle = ctx.t('oasis.session.forkTitle');
        if (editBtn) { editBtn.title = editTitle; editBtn.setAttribute('aria-label', editTitle); }
        if (forkBtn) { forkBtn.title = forkTitle; forkBtn.setAttribute('aria-label', forkTitle); }
        continue;
      }
      const turnNumber = i + 1;

      const bar = ctx.doc.createElement('span');
      bar.setAttribute(TURN_BAR_ATTR, '1');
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
                turnNumber,
                text: editedText,
              }),
          });
        }),
      );

      // Fork button with module-level concurrency guard, busy spinner & immediate navigation + toast
      bar.appendChild(
        mkIconBtn('fork', ctx.t('oasis.session.forkTitle'), (btn) => {
          const liveCtx = lastCtx ?? ctx;
          const cid = resolveActiveConversationId(liveCtx.doc, liveCtx.win, liveCtx.anchors, stepEl);
          const turnKey = `${cid}:${turnNumber}`;
          if (busyForkTurns.has(turnKey)) return;
          busyForkTurns.add(turnKey);
          btn.disabled = true;
          btn.replaceChildren(buildActionIconSvg(liveCtx.doc, 'busy'));
          void triggerNativeFork({
            doc: liveCtx.doc,
            win: liveCtx.win,
            anchors: liveCtx.anchors,
            bridge: liveCtx.bridge,
            stepEl,
            conversationId: cid,
            turnNumber,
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

      actionsHost.appendChild(bar);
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
        const filePath = link.getAttribute('data-file-path') || link.getAttribute('href') || '';
        if (!OFFICE_FILE_RE.test(filePath)) return;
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
    onRemountCheck: syncAll,
    dispose() {
      beamCtrl?.dispose(); beamCtrl = null;
      autoAllow = null;
      officeModal.dispose();
      editModal.dispose();
      for (const el of decoratedPrefixEls) el.remove();
      decoratedPrefixEls.clear();
      clearTurnButtons();
      busyForkTurns.clear();
      if (officeClickListener && lastCtx) {
        lastCtx.doc.removeEventListener('click', officeClickListener, true);
        officeClickListener = null;
      }
      lastCtx = null;
    },
  };
}
