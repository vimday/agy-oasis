import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';
import { captureActiveFocus, restoreFocus, trapModalFocus } from './modal-a11y.js';

const EDIT_MODAL_CSS = `
:host{all:initial}
${SHADOW_POLARITY_CSS}
:host{font-family:var(--oasis-font)}
@keyframes oasisEditIn{from{opacity:0;transform:translateY(5px) scale(.988)}to{opacity:1;transform:none}}
.oasis-edit-bg{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.editResendModal};background:var(--oasis-scrim);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px}
.oasis-edit-card{width:min(540px,92vw);border-radius:var(--oasis-r-xl,14px);padding:16px;background:var(--oasis-pop-bg);backdrop-filter:var(--oasis-pop-filter);-webkit-backdrop-filter:var(--oasis-pop-filter);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);display:flex;flex-direction:column;gap:12px;font-size:12.5px;animation:oasisEditIn var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-edit-head{display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:13.5px;letter-spacing:-.015em}
.oasis-edit-area{width:100%;min-height:112px;max-height:46vh;resize:vertical;box-sizing:border-box;padding:10px 12px;border-radius:var(--oasis-r-md,10px);border:1px solid var(--oasis-border);background:var(--oasis-glass-raised);color:var(--oasis-fg);font:inherit;line-height:1.55;outline:none;transition:border-color 140ms ease,box-shadow 140ms ease}
.oasis-edit-area:focus{border-color:var(--oasis-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--oasis-accent) 18%,transparent)}
.oasis-edit-err{padding:7px 10px;border-radius:var(--oasis-r-sm,8px);background:color-mix(in srgb,var(--oasis-err-fg) 12%,transparent);border:1px solid color-mix(in srgb,var(--oasis-err-fg) 34%,transparent);color:var(--oasis-err-fg);font-size:11.5px}
.oasis-edit-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.oasis-edit-hint{font-size:10.5px;color:var(--oasis-muted);padding:2px 6px;border-radius:5px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);font-family:var(--oasis-mono)}
.oasis-edit-actions{display:flex;gap:7px}
.oasis-edit-btn{border:1px solid var(--oasis-border);border-radius:var(--oasis-r-md,8px);padding:6px 12px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background 140ms cubic-bezier(.22,1,.36,1),border-color 140ms cubic-bezier(.22,1,.36,1),transform 90ms ease}
.oasis-edit-btn:hover:not(:disabled){background:var(--oasis-ctrl-hover);border-color:color-mix(in srgb,var(--oasis-fg) 22%,transparent)}
.oasis-edit-btn:active:not(:disabled){transform:scale(.98)}
.oasis-edit-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--oasis-accent) 64%,transparent);outline-offset:1px}
.oasis-edit-btn:disabled{opacity:.48;cursor:default}
.oasis-edit-primary{background:var(--oasis-accent);color:var(--oasis-accent-fg);border-color:transparent;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}
.oasis-edit-primary:hover:not(:disabled){background:var(--oasis-accent);filter:brightness(1.06)}
@media (prefers-reduced-motion:reduce){.oasis-edit-card{animation:none}.oasis-edit-btn,.oasis-edit-area{transition:none}}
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
  private submitSeq = 0;
  private errorMsg = '';
  private pointerDownOnBackdrop = false;
  private onConfirm: ((editedText: string) => Promise<{ ok: boolean; error?: string }>) | null = null;

  open(ctx: StageRuntimeContext, opts: EditResendOpenOptions): void {
    if (!ctx.doc.body || this.submitting) return;
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      this.prevFocus = captureActiveFocus(ctx.doc);
    }
    this.submitSeq += 1;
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
      if (this.mountHandle) { render(null, this.mountHandle.container); this.mountHandle.dispose(); }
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
    this.submitting = false;
    this.unregFloating?.();
    this.unregFloating = null;
    this.closeDom();
  }

  private closeDom(): void {
    this.submitSeq += 1;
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
    restoreFocus(prev);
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
      const seq = ++this.submitSeq;
      this.submitting = true;
      this.errorMsg = '';
      this.paint(ctx, false);
      try {
        const res = await cb(trimmed);
        if (!this.mountHandle || seq !== this.submitSeq) return;
        if (res.ok) {
          this.submitting = false;
          ctx.floating.close('editResendModal');
          ctx.toast(ctx.t('oasis.toast.editedResent'), 'success');
        } else {
          this.submitting = false;
          this.errorMsg = res.error || ctx.t('oasis.toast.editResendFailed');
          ctx.toast(this.errorMsg, 'error');
          this.paint(ctx, true);
        }
      } catch (err) {
        if (!this.mountHandle || seq !== this.submitSeq) return;
        this.submitting = false;
        this.errorMsg = err instanceof Error ? err.message : String(err);
        ctx.toast(this.errorMsg, 'error');
        this.paint(ctx, true);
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
        <div
          class="oasis-edit-card"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => { trapModalFocus(e, e.currentTarget as HTMLElement, ctx.doc); }}
        >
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
              if (!e.isComposing && e.keyCode !== 229 && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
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
