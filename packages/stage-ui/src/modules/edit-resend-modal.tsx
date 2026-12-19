import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';

const EDIT_MODAL_CSS = `
${SHADOW_POLARITY_CSS}
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-edit-bg{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.editResendModal};background:rgba(0,0,0,.44);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:20px}
.oasis-edit-card{width:min(540px,92vw);border-radius:15px;padding:15px;background:var(--oasis-glass-bg);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);display:flex;flex-direction:column;gap:11px;font-size:12.5px}
.oasis-edit-head{display:flex;align-items:center;justify-content:space-between;font-weight:650;font-size:13.5px}
.oasis-edit-area{width:100%;min-height:112px;max-height:46vh;resize:vertical;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid var(--oasis-border);background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit;line-height:1.5;outline:none}
.oasis-edit-area:focus{border-color:var(--oasis-accent)}
.oasis-edit-err{padding:7px 10px;border-radius:8px;background:rgba(239,68,68,.14);border:1px solid rgba(239,68,68,.38);color:var(--oasis-err-fg);font-size:11.5px}
.oasis-edit-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-edit-hint{font-size:10.5px;color:var(--oasis-muted)}
.oasis-edit-actions{display:flex;gap:7px}
.oasis-edit-btn{border:1px solid var(--oasis-border);border-radius:8px;padding:6px 12px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:12px;font-weight:550;cursor:pointer}
.oasis-edit-btn:hover:not(:disabled){background:var(--oasis-ctrl-hover)}
.oasis-edit-btn:disabled{opacity:.48;cursor:default}
.oasis-edit-primary{background:var(--oasis-accent);color:var(--oasis-accent-fg);border-color:transparent}
`;

export interface EditResendOpenOptions {
  initialText: string;
  onConfirm: (editedText: string) => Promise<{ ok: boolean; error?: string }>;
}

export class EditResendModalController {
  private mountHandle: ShadowMountHandle | null = null;
  private unregFloating: (() => void) | null = null;
  private prevFocus: HTMLElement | null = null;
  private draft = '';
  private submitting = false;
  private errorMsg = '';
  private pointerDownOnBackdrop = false;
  private onConfirm: ((editedText: string) => Promise<{ ok: boolean; error?: string }>) | null = null;

  open(ctx: StageRuntimeContext, opts: EditResendOpenOptions): void {
    this.prevFocus = (ctx.doc.activeElement as HTMLElement | null) ?? null;
    this.draft = opts.initialText;
    this.submitting = false;
    this.errorMsg = '';
    this.onConfirm = opts.onConfirm;
    if (!this.unregFloating) {
      this.unregFloating = ctx.floating.register({
        id: 'editResendModal',
        isModal: true,
        getHost: () => this.mountHandle?.host ?? null,
        canClose: () => !this.submitting,
        onClose: () => { if (!this.submitting) this.closeDom(); },
      });
    }
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      this.mountHandle = ctx.anchors.mountShadowHost('edit-resend-modal', ctx.doc.body, { css: EDIT_MODAL_CSS });
    }
    ctx.floating.open('editResendModal');
    this.paint(ctx, true);
  }

  sync(ctx: StageRuntimeContext): void {
    if (!this.mountHandle) return;
    this.paint(ctx, false);
  }

  dispose(): void {
    this.unregFloating?.();
    this.unregFloating = null;
    this.closeDom();
  }

  private closeDom(): void {
    this.draft = '';
    this.submitting = false;
    this.errorMsg = '';
    this.onConfirm = null;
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

  private paint(ctx: StageRuntimeContext, autoFocus: boolean): void {
    if (!this.mountHandle) return;
    applyShadowScheme(this.mountHandle.host, ctx.isDark());
    const t = ctx.t;

    const requestClose = () => {
      if (this.submitting) return;
      ctx.floating.close('editResendModal');
    };

    const submit = async () => {
      const trimmed = this.draft.trim();
      const cb = this.onConfirm;
      if (!trimmed || !cb || this.submitting) return;
      this.submitting = true;
      this.errorMsg = '';
      this.paint(ctx, false);
      try {
        const res = await cb(trimmed);
        if (res.ok) {
          this.submitting = false;
          ctx.floating.close('editResendModal');
          ctx.toast('Edited & resent message', 'success');
        } else {
          this.submitting = false;
          this.errorMsg = res.error || 'Failed to edit & resend message';
          ctx.toast(this.errorMsg, 'error');
          this.paint(ctx, false);
        }
      } catch (err) {
        this.submitting = false;
        this.errorMsg = err instanceof Error ? err.message : String(err);
        ctx.toast(this.errorMsg, 'error');
        this.paint(ctx, false);
      }
    };

    render(
      <div
        class="oasis-edit-bg"
        role="dialog"
        aria-modal="true"
        aria-label={t('oasis.edit.title')}
        onPointerDown={(e) => { this.pointerDownOnBackdrop = e.target === e.currentTarget; }}
        onClick={(e) => {
          if (this.pointerDownOnBackdrop && e.target === e.currentTarget) requestClose();
          this.pointerDownOnBackdrop = false;
        }}
      >
        <div class="oasis-edit-card" onClick={(e) => e.stopPropagation()}>
          <div class="oasis-edit-head">
            <span>{t('oasis.edit.title')}</span>
            <button type="button" class="oasis-edit-btn" disabled={this.submitting} onClick={requestClose}>
              {t('oasis.action.close')}
            </button>
          </div>
          {this.errorMsg && <div class="oasis-edit-err" role="alert">{this.errorMsg}</div>}
          <textarea
            class="oasis-edit-area"
            placeholder={t('oasis.edit.placeholder')}
            value={this.draft}
            disabled={this.submitting}
            ref={(el) => {
              if (autoFocus && el) {
                el.focus();
                el.setSelectionRange(el.value.length, el.value.length);
              }
            }}
            onInput={(e) => {
              this.draft = e.currentTarget.value;
              this.paint(ctx, false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <div class="oasis-edit-foot">
            <span class="oasis-edit-hint">⌘/Ctrl + Enter</span>
            <div class="oasis-edit-actions">
              <button type="button" class="oasis-edit-btn" disabled={this.submitting} onClick={requestClose}>
                {t('oasis.edit.cancel')}
              </button>
              <button
                type="button"
                class="oasis-edit-btn oasis-edit-primary"
                disabled={this.submitting || !this.draft.trim()}
                onClick={() => void submit()}
              >
                {this.submitting ? t('oasis.edit.sending') : t('oasis.edit.send')}
              </button>
            </div>
          </div>
        </div>
      </div>,
      this.mountHandle.container,
    );
  }
}
