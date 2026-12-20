import type { AnchorRegistry, ShadowMountHandle } from './anchor-registry.js';
import { FLOATING_Z_INDEX } from './floating-layer.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from './shadow-theme.js';

export type OasisToastTone = 'info' | 'success' | 'warning' | 'error';

export interface OasisToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  tone: OasisToastTone;
  action?: OasisToastAction;
  timer: ReturnType<typeof setTimeout>;
}

const TOAST_CSS = `
:host{all:initial;position:fixed;right:18px;bottom:64px;z-index:${FLOATING_Z_INDEX.toast};pointer-events:none;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisToastIn{from{opacity:0;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}
.oasis-toast-stack{display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.oasis-toast{pointer-events:auto;max-width:min(360px,calc(100vw - 36px));padding:9px 12px 9px 11px;border-radius:11px;background:linear-gradient(180deg,color-mix(in srgb,var(--oasis-fg) 3.5%,var(--oasis-glass-bg)),var(--oasis-glass-bg) 50%);backdrop-filter:blur(20px) saturate(1.45);-webkit-backdrop-filter:blur(20px) saturate(1.45);color:var(--oasis-fg);border:1px solid var(--oasis-border);border-left:2px solid var(--primary,var(--oasis-accent));box-shadow:var(--oasis-hi-edge),var(--oasis-shadow),0 16px 40px -24px rgba(0,0,0,.55);font-size:12px;line-height:1.4;display:flex;align-items:center;gap:8px;cursor:pointer;animation:oasisToastIn 180ms cubic-bezier(.2,.8,.2,1)}
.oasis-toast[data-tone="success"]{border-left-color:var(--success,#10b981)}
.oasis-toast[data-tone="warning"]{border-left-color:var(--warning,#f59e0b)}
.oasis-toast[data-tone="error"]{border-left-color:var(--error,#ef4444)}
.oasis-toast-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.oasis-toast-dot[data-tone="info"]{background:var(--oasis-accent);box-shadow:0 0 8px color-mix(in srgb,var(--oasis-accent) 60%,transparent)}
.oasis-toast-dot[data-tone="success"]{background:var(--success,#10b981);box-shadow:0 0 8px color-mix(in srgb,var(--success,#10b981) 60%,transparent)}
.oasis-toast-dot[data-tone="warning"]{background:var(--warning,#f59e0b);box-shadow:0 0 8px color-mix(in srgb,var(--warning,#f59e0b) 60%,transparent)}
.oasis-toast-dot[data-tone="error"]{background:var(--error,#ef4444);box-shadow:0 0 8px color-mix(in srgb,var(--error,#ef4444) 60%,transparent)}
.oasis-toast-msg{flex:1;min-width:0;word-break:break-word}
.oasis-toast-act{border:1px solid var(--oasis-border);border-radius:6px;padding:3px 7px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:550;cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.2,.8,.2,1)}
.oasis-toast-act:hover{background:var(--oasis-ctrl-hover)}
@media (prefers-reduced-motion:reduce){.oasis-toast{animation:none}}
`;

/**
 * Shared Shadow DOM toast notification stack (`0 DOM / 0 Timer` when queue is empty).
 */
export class OasisToastController {
  private readonly anchors: AnchorRegistry;
  private readonly doc: Document;
  private mountHandle: ShadowMountHandle | null = null;
  private items: ToastItem[] = [];
  private seq = 0;
  private dark = false;

  constructor(anchors: AnchorRegistry, doc: Document = document) {
    this.anchors = anchors;
    this.doc = doc;
  }

  setDark(isDark: boolean): void {
    this.dark = isDark;
    if (this.mountHandle) applyShadowScheme(this.mountHandle.host, isDark);
  }

  show(message: string, tone: OasisToastTone = 'info', durationMs = 3200, action?: OasisToastAction): void {
    const clean = message.trim();
    if (!clean || !this.doc.body) return;
    const id = ++this.seq;
    while (this.items.length >= 4) {
      const evicted = this.items.shift();
      if (evicted) clearTimeout(evicted.timer);
    }
    const timer = setTimeout(() => this.dismiss(id), Math.max(1200, durationMs));
    this.items = [...this.items, { id, message: clean, tone, action, timer }];
    this.paint();
  }

  dismiss(id: number): void {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx < 0) return;
    clearTimeout(this.items[idx].timer);
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === 0) this.unmountDom();
    else this.paint();
  }

  dispose(): void {
    for (const item of this.items) clearTimeout(item.timer);
    this.items = [];
    this.unmountDom();
  }

  private paint(): void {
    if (!this.doc.body) return;
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      this.mountHandle = this.anchors.mountShadowHost('oasis-toast', this.doc.body, { css: TOAST_CSS });
    }
    applyShadowScheme(this.mountHandle.host, this.dark);
    const stack = this.doc.createElement('div');
    stack.className = 'oasis-toast-stack';
    stack.setAttribute('role', 'status');
    stack.setAttribute('aria-live', 'polite');

    for (const item of this.items) {
      const card = this.doc.createElement('div');
      card.className = 'oasis-toast';
      card.setAttribute('data-tone', item.tone);
      card.addEventListener('click', () => this.dismiss(item.id));

      const dot = this.doc.createElement('span');
      dot.className = 'oasis-toast-dot';
      dot.setAttribute('data-tone', item.tone);
      dot.setAttribute('aria-hidden', 'true');

      const msg = this.doc.createElement('span');
      msg.className = 'oasis-toast-msg';
      msg.textContent = item.message;

      card.append(dot, msg);
      if (item.action) {
        const act = item.action;
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'oasis-toast-act';
        btn.textContent = act.label;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          act.onClick();
          this.dismiss(item.id);
        });
        card.appendChild(btn);
      }
      stack.appendChild(card);
    }
    this.mountHandle.container.replaceChildren(stack);
  }

  private unmountDom(): void {
    if (!this.mountHandle) return;
    this.mountHandle.dispose();
    this.mountHandle = null;
  }
}
