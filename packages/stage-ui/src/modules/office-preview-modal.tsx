import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { OfficePreviewSheetData, StageRuntimeContext } from '../types.js';
import { captureActiveFocus, restoreFocus, trapModalFocus } from './modal-a11y.js';

const MODAL_CSS = `
:host{all:initial}
${SHADOW_POLARITY_CSS}
:host{font-family:var(--oasis-font)}
@keyframes oasisOfficeIn{from{opacity:0;transform:translateY(5px) scale(.988)}to{opacity:1;transform:none}}
.oasis-backdrop{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.officePreviewModal};background:var(--oasis-scrim);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:24px}
.oasis-modal{width:min(920px,92vw);max-height:84vh;border-radius:var(--oasis-r-xl,14px);background:var(--oasis-pop-bg);backdrop-filter:var(--oasis-pop-filter);-webkit-backdrop-filter:var(--oasis-pop-filter);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);display:flex;flex-direction:column;overflow:hidden;font-size:12px;animation:oasisOfficeIn var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-mhead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 15px;border-bottom:1px solid var(--oasis-border-soft);font-size:13px;letter-spacing:-.015em}
.oasis-mhead strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-mtools{display:flex;align-items:center;gap:8px;padding:9px 15px;border-bottom:1px solid var(--oasis-border-soft);flex-wrap:wrap;background:color-mix(in srgb,var(--oasis-fg) 1.5%,transparent)}
.oasis-search{flex:1;min-width:160px;max-width:280px;padding:5px 10px;border-radius:var(--oasis-r-md,8px);border:1px solid var(--oasis-border);background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit;outline:none;transition:border-color 140ms ease,box-shadow 140ms ease}
.oasis-search:focus{border-color:var(--oasis-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--oasis-accent) 18%,transparent)}
.oasis-tab{border:1px solid var(--oasis-border);border-radius:var(--oasis-r-md,8px);padding:4px 10px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;cursor:pointer;flex-shrink:0;transition:background 140ms ease,border-color 140ms ease,color 140ms ease}
.oasis-tab:hover:not(:disabled){background:var(--oasis-ctrl-hover);border-color:color-mix(in srgb,var(--oasis-fg) 22%,transparent)}
.oasis-tab:disabled{opacity:.44;cursor:default;pointer-events:none}
.oasis-tab:focus-visible{outline:2px solid color-mix(in srgb,var(--oasis-accent) 64%,transparent);outline-offset:1px}
.oasis-tab[data-active="1"]{background:var(--oasis-accent);color:var(--oasis-accent-fg);border-color:transparent;font-weight:600}
.oasis-mbody{flex:1;overflow:auto;padding:13px 15px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--oasis-fg) 16%,transparent) transparent}
.oasis-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:11.5px}
.oasis-table th,.oasis-table td{padding:6px 9px;border:1px solid var(--oasis-border-soft);text-align:left;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-table th{position:sticky;top:0;background:var(--oasis-opaque-surface);font-weight:600;z-index:1;color:var(--oasis-fg)}
.oasis-table tbody tr:hover td{background:color-mix(in srgb,var(--oasis-fg) 3.5%,transparent)}
.oasis-empty-row{text-align:center!important;color:var(--oasis-muted);padding:18px 12px!important}
.oasis-doc{max-width:720px;margin:0 auto;line-height:1.7;display:flex;flex-direction:column;gap:9px}
.oasis-mfoot{display:flex;align-items:center;justify-content:space-between;padding:9px 15px;border-top:1px solid var(--oasis-border-soft);font-size:11px;color:var(--oasis-muted);background:color-mix(in srgb,var(--oasis-fg) 1.5%,transparent)}
@media (prefers-reduced-motion:reduce){.oasis-modal{animation:none}.oasis-tab,.oasis-search{transition:none}}
`;

function normalizeSheetNames(sheets: unknown): string[] {
  if (!Array.isArray(sheets)) return [];
  return sheets
    .map((sh) => (typeof sh === 'string' ? sh : typeof (sh as { name?: unknown })?.name === 'string' ? String((sh as { name: string }).name) : ''))
    .filter(Boolean);
}

export function normalizeOfficePreviewData(raw: OfficePreviewSheetData, fallbackName = 'Document'): OfficePreviewSheetData {
  const sheets = normalizeSheetNames(raw.sheets);
  return {
    ...raw,
    fileName: raw.fileName || raw.handleId || fallbackName,
    sheets,
    activeSheet: raw.activeSheet || sheets[0],
  };
}

function OfficePreviewView({
  data,
  query,
  doc,
  autoFocus,
  t,
  onBackdropDown,
  onBackdropClick,
  onQuery,
  onSelectSheet,
  onPage,
  onClose,
}: {
  data: OfficePreviewSheetData;
  query: string;
  doc: Document;
  autoFocus: boolean;
  t: StageRuntimeContext['t'];
  onBackdropDown: (isBackdrop: boolean) => void;
  onBackdropClick: (isBackdrop: boolean) => void;
  onQuery: (q: string) => void;
  onSelectSheet: (sheet: string) => void;
  onPage: (offset: number) => void;
  onClose: () => void;
}) {
  const offset = data.offset ?? 0;
  const limit = data.limit ?? 100;
  const total = data.totalRows ?? data.rows?.length ?? 0;
  const sheets = data.sheets ?? [];

  return (
    <div
      class="oasis-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('oasis.preview.previewAria', { name: data.fileName })}
      onPointerDown={(e) => onBackdropDown(e.target === e.currentTarget)}
      onClick={(e) => onBackdropClick(e.target === e.currentTarget)}
    >
      <div
        class="oasis-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { trapModalFocus(e, e.currentTarget as HTMLElement, doc); }}
      >
        <div class="oasis-mhead">
          <strong>{data.fileName}</strong>
          <button
            type="button"
            class="oasis-tab"
            ref={(el) => { if (autoFocus && data.kind !== 'spreadsheet' && el) el.focus(); }}
            onClick={onClose}
          >
            {t('oasis.action.close')}
          </button>
        </div>

        {data.kind === 'spreadsheet' && (
          <div class="oasis-mtools">
            <input
              type="search"
              class="oasis-search"
              placeholder={t('oasis.preview.filterRows')}
              value={query}
              ref={(el) => { if (autoFocus && el) el.focus(); }}
              onInput={(e) => onQuery(e.currentTarget.value)}
            />
            {sheets.map((sh) => (
              <button
                key={sh}
                type="button"
                class="oasis-tab"
                data-active={sh === data.activeSheet ? '1' : '0'}
                onClick={() => onSelectSheet(sh)}
              >
                {sh}
              </button>
            ))}
          </div>
        )}

        <div class="oasis-mbody">
          {data.kind === 'spreadsheet' ? (
            <table class="oasis-table">
              <thead>
                <tr>{(data.columns ?? []).map((col, idx) => <th key={idx}>{col}</th>)}</tr>
              </thead>
              <tbody>
                {(data.rows ?? []).length === 0 ? (
                  <tr>
                    <td class="oasis-empty-row" colSpan={Math.max(1, (data.columns ?? []).length)}>
                      {query ? t('oasis.power.noRowsMatched', { filter: query }) : t('oasis.power.noRows')}
                    </td>
                  </tr>
                ) : (data.rows ?? []).map((row, rIdx) => (
                  <tr key={rIdx}>{row.map((cell, cIdx) => <td key={cIdx} title={cell}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div class="oasis-doc">
              {(data.paragraphs ?? []).map((para, idx) => <p key={idx}>{para}</p>)}
            </div>
          )}
        </div>

        {data.kind === 'spreadsheet' && (
          <div class="oasis-mfoot">
            <span>{t('oasis.preview.rowsRange', { start: total > 0 ? offset + 1 : 0, end: Math.min(total, offset + limit), total })}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" class="oasis-tab" disabled={offset <= 0} onClick={() => onPage(Math.max(0, offset - limit))}>
                {t('oasis.action.prev')}
              </button>
              <button type="button" class="oasis-tab" disabled={offset + limit >= total} onClick={() => onPage(offset + limit)}>
                {t('oasis.action.next')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export class OfficePreviewModalController {
  private mountHandle: ShadowMountHandle | null = null;
  private unregFloating: (() => void) | null = null;
  private prevFocus: HTMLElement | null = null;
  private pointerDownOnBackdrop = false;
  private query = '';
  private queryTimer: ReturnType<typeof setTimeout> | null = null;
  private reqSeq = 0;
  private lastHandleId = '';

  sync(ctx: StageRuntimeContext): void {
    const raw = ctx.getState().officePreview;
    if (!raw) {
      if (this.mountHandle) ctx.floating.close('officePreviewModal');
      this.closeDom();
      return;
    }
    const data = normalizeOfficePreviewData(raw, ctx.t('oasis.preview.documentFallback'));
    if (data.handleId !== this.lastHandleId) {
      this.lastHandleId = data.handleId;
      this.query = '';
      if (this.queryTimer !== null) { clearTimeout(this.queryTimer); this.queryTimer = null; }
    }
    if (!this.unregFloating) {
      this.unregFloating = ctx.floating.register({
        id: 'officePreviewModal',
        isModal: true,
        getHost: () => this.mountHandle?.host ?? null,
        onClose: () => {
          this.closeDom();
          if (ctx.getState().officePreview) ctx.closeOfficePreview();
        },
      });
    }
    if (!ctx.doc.body) return;
    let justOpened = false;
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      if (this.mountHandle) { render(null, this.mountHandle.container); this.mountHandle.dispose(); }
      this.prevFocus = captureActiveFocus(ctx.doc);
      this.mountHandle = ctx.anchors.mountShadowHost('office-preview-modal', ctx.doc.body, { css: MODAL_CSS });
      ctx.floating.open('officePreviewModal');
      if (!ctx.floating.isOpen('officePreviewModal')) { this.closeDom(); return; }
      justOpened = true;
    }
    applyShadowScheme(this.mountHandle.host, ctx.isDark());
    render(
      <OfficePreviewView
        data={data}
        query={this.query}
        doc={ctx.doc}
        autoFocus={justOpened}
        t={ctx.t}
        onBackdropDown={(isBg) => { this.pointerDownOnBackdrop = isBg; }}
        onBackdropClick={(isBg) => {
          if (this.pointerDownOnBackdrop && isBg) ctx.floating.close('officePreviewModal');
          this.pointerDownOnBackdrop = false;
        }}
        onQuery={(q) => {
          this.query = q;
          if (this.queryTimer !== null) clearTimeout(this.queryTimer);
          this.queryTimer = setTimeout(() => {
            this.queryTimer = null;
            const latestRaw = ctx.getState().officePreview;
            if (!this.mountHandle || !latestRaw) return;
            const latest = normalizeOfficePreviewData(latestRaw, ctx.t('oasis.preview.documentFallback'));
            void this.requestPage(ctx, latest, latest.activeSheet, 0, q);
          }, 180);
        }}
        onSelectSheet={(sheet) => {
          if (this.queryTimer !== null) { clearTimeout(this.queryTimer); this.queryTimer = null; }
          void this.requestPage(ctx, data, sheet, 0, this.query);
        }}
        onPage={(offset) => {
          if (this.queryTimer !== null) { clearTimeout(this.queryTimer); this.queryTimer = null; }
          void this.requestPage(ctx, data, data.activeSheet, offset, this.query);
        }}
        onClose={() => ctx.floating.close('officePreviewModal')}
      />,
      this.mountHandle.container,
    );
  }

  dispose(): void {
    this.unregFloating?.();
    this.unregFloating = null;
    this.closeDom();
  }

  private closeDom(): void {
    if (this.queryTimer !== null) { clearTimeout(this.queryTimer); this.queryTimer = null; }
    this.reqSeq += 1;
    this.query = '';
    this.lastHandleId = '';
    this.pointerDownOnBackdrop = false;
    if (this.mountHandle) {
      render(null, this.mountHandle.container);
      this.mountHandle.dispose();
      this.mountHandle = null;
    }
    const prev = this.prevFocus;
    this.prevFocus = null;
    restoreFocus(prev);
  }

  private async requestPage(
    ctx: StageRuntimeContext,
    prev: OfficePreviewSheetData,
    sheet: string | undefined,
    offset: number,
    query: string,
  ): Promise<void> {
    if (!ctx.bridge.rpc) return;
    const seq = ++this.reqSeq;
    try {
      const next = await ctx.bridge.rpc<OfficePreviewSheetData>('preview.officePage', {
        handleId: prev.handleId,
        sheet,
        offset,
        limit: 100,
        query: query || undefined,
      });
      if (seq !== this.reqSeq || !this.mountHandle) return;
      if (next) {
        ctx.syncPartial({
          officePreview: normalizeOfficePreviewData({
            ...prev,
            ...next,
            fileName: next.fileName || prev.fileName,
            sheets: next.sheets?.length ? next.sheets : prev.sheets,
            activeSheet: next.activeSheet || sheet || prev.activeSheet,
          }, ctx.t('oasis.preview.documentFallback')),
        });
      }
    } catch {
      if (seq === this.reqSeq && this.mountHandle) ctx.toast(ctx.t('oasis.preview.loadPageFailed'), 'error');
    }
  }
}
