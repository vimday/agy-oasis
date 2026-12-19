import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { OfficePreviewSheetData, StageRuntimeContext } from '../types.js';

const MODAL_CSS = `
${SHADOW_POLARITY_CSS}
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-backdrop{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.officePreviewModal};background:rgba(0,0,0,.46);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:24px}
.oasis-modal{width:min(920px,92vw);max-height:84vh;border-radius:15px;background:var(--oasis-glass-bg);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);display:flex;flex-direction:column;overflow:hidden;font-size:12px}
.oasis-mhead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-bottom:1px solid var(--oasis-border-soft)}
.oasis-mtools{display:flex;align-items:center;gap:8px;padding:8px 14px;border-bottom:1px solid var(--oasis-border-soft);flex-wrap:wrap}
.oasis-search{flex:1;min-width:160px;max-width:280px;padding:5px 9px;border-radius:7px;border:1px solid var(--oasis-border);background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit}
.oasis-tab{border:1px solid var(--oasis-border);border-radius:7px;padding:4px 9px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;cursor:pointer}
.oasis-tab[data-active="1"]{background:var(--oasis-accent);color:var(--oasis-accent-fg);border-color:transparent;font-weight:600}
.oasis-mbody{flex:1;overflow:auto;padding:12px 14px}
.oasis-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:11.5px}
.oasis-table th,.oasis-table td{padding:5px 8px;border:1px solid var(--oasis-border-soft);text-align:left;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-table th{position:sticky;top:0;background:var(--oasis-opaque-surface);font-weight:650;z-index:1}
.oasis-doc{max-width:720px;margin:0 auto;line-height:1.65;display:flex;flex-direction:column;gap:8px}
.oasis-mfoot{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--oasis-border-soft);font-size:11px;color:var(--oasis-muted)}
`;

function normalizeSheetNames(sheets: unknown): string[] {
  if (!Array.isArray(sheets)) return [];
  return sheets
    .map((sh) => (typeof sh === 'string' ? sh : typeof (sh as { name?: unknown })?.name === 'string' ? String((sh as { name: string }).name) : ''))
    .filter(Boolean);
}

export function normalizeOfficePreviewData(raw: OfficePreviewSheetData): OfficePreviewSheetData {
  const sheets = normalizeSheetNames(raw.sheets);
  return {
    ...raw,
    fileName: raw.fileName || raw.handleId || 'Document',
    sheets,
    activeSheet: raw.activeSheet || sheets[0],
  };
}

function OfficePreviewView({
  data,
  query,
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
      aria-label={`Preview ${data.fileName}`}
      onPointerDown={(e) => onBackdropDown(e.target === e.currentTarget)}
      onClick={(e) => onBackdropClick(e.target === e.currentTarget)}
    >
      <div class="oasis-modal" onClick={(e) => e.stopPropagation()}>
        <div class="oasis-mhead">
          <strong>{data.fileName}</strong>
          <button type="button" class="oasis-tab" onClick={onClose}>{t('oasis.action.close')}</button>
        </div>

        {data.kind === 'spreadsheet' && (
          <div class="oasis-mtools">
            <input
              type="search"
              class="oasis-search"
              placeholder={t('oasis.preview.filterRows')}
              value={query}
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
                {(data.rows ?? []).map((row, rIdx) => (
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

  sync(ctx: StageRuntimeContext): void {
    const raw = ctx.getState().officePreview;
    if (!raw) {
      if (this.mountHandle) ctx.floating.close('officePreviewModal');
      this.closeDom();
      return;
    }
    const data = normalizeOfficePreviewData(raw);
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
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      this.prevFocus = (ctx.doc.activeElement as HTMLElement | null) ?? null;
      this.mountHandle = ctx.anchors.mountShadowHost('office-preview-modal', ctx.doc.body, { css: MODAL_CSS });
      ctx.floating.open('officePreviewModal');
    }
    applyShadowScheme(this.mountHandle.host, ctx.isDark());
    render(
      <OfficePreviewView
        data={data}
        query={this.query}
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
            if (this.mountHandle) void this.requestPage(ctx, data, data.activeSheet, 0, q);
          }, 180);
        }}
        onSelectSheet={(sheet) => { void this.requestPage(ctx, data, sheet, 0, this.query); }}
        onPage={(offset) => { void this.requestPage(ctx, data, data.activeSheet, offset, this.query); }}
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
    this.pointerDownOnBackdrop = false;
    if (this.mountHandle) {
      render(null, this.mountHandle.container);
      this.mountHandle.dispose();
      this.mountHandle = null;
    }
    const prev = this.prevFocus;
    this.prevFocus = null;
    if (prev?.isConnected) { try { prev.focus(); } catch {} }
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
          }),
        });
      }
    } catch {
      if (seq === this.reqSeq && this.mountHandle) ctx.toast('Failed to load spreadsheet page', 'error');
    }
  }
}
