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
:host{all:initial;position:fixed;right:18px;bottom:64px;z-index:${FLOATING_Z_INDEX.toast};pointer-events:none}
${SHADOW_POLARITY_CSS}
:host{font-family:var(--oasis-font)}
@keyframes oasisToastIn{from{opacity:0;transform:translateY(5px) scale(.985)}to{opacity:1;transform:none}}
.oasis-toast-stack{display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.oasis-toast{pointer-events:auto;max-width:min(360px,calc(100vw - 36px));padding:9px 12px;border-radius:var(--oasis-r-lg,12px);background:var(--oasis-glass-surface);backdrop-filter:blur(20px) saturate(150%);-webkit-backdrop-filter:blur(20px) saturate(150%);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);font-size:12px;line-height:1.4;display:flex;align-items:center;gap:8px;cursor:pointer;animation:oasisToastIn 160ms cubic-bezier(.22,1,.36,1)}
.oasis-toast[data-tone="success"]{border-color:color-mix(in srgb,var(--oasis-ok-fg) 30%,var(--oasis-border))}
.oasis-toast[data-tone="warning"]{border-color:color-mix(in srgb,var(--oasis-warn-fg) 34%,var(--oasis-border))}
.oasis-toast[data-tone="error"]{border-color:color-mix(in srgb,var(--oasis-err-fg) 36%,var(--oasis-border))}
.oasis-toast-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.oasis-toast-dot[data-tone="info"]{background:var(--oasis-accent)}
.oasis-toast-dot[data-tone="success"]{background:var(--oasis-ok-fg)}
.oasis-toast-dot[data-tone="warning"]{background:var(--oasis-warn-fg)}
.oasis-toast-dot[data-tone="error"]{background:var(--oasis-err-fg)}
.oasis-toast-msg{flex:1;min-width:0;word-break:break-word}
.oasis-toast-act{border:1px solid var(--oasis-border);border-radius:var(--oasis-r-sm,7px);padding:3px 8px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:500;cursor:pointer;flex-shrink:0;transition:background 140ms cubic-bezier(.22,1,.36,1)}
.oasis-toast-act:hover{background:var(--oasis-ctrl-hover)}
.oasis-toast-act:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
@media (prefers-reduced-motion:reduce){.oasis-toast{animation:none}.oasis-toast-act{transition:none}}
`;

/**
 * Shared Shadow DOM toast notification stack (`0 DOM / 0 Timer` when queue is empty).
 */
export class OasisToastController {
  private readonly anchors: AnchorRegistry;
  private readonly doc: Document;
  private mountHandle: ShadowMountHandle | null = null;
  private stackEl: HTMLElement | null = null;
  private cardEls = new Map<number, HTMLElement>();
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
      this.cardEls.clear();
      this.stackEl = null;
      this.mountHandle = this.anchors.mountShadowHost('oasis-toast', this.doc.body, { css: TOAST_CSS });
    }
    applyShadowScheme(this.mountHandle.host, this.dark);
    if (!this.stackEl || !this.stackEl.isConnected) {
      this.stackEl = this.doc.createElement('div');
      this.stackEl.className = 'oasis-toast-stack';
      this.stackEl.setAttribute('role', 'status');
      this.stackEl.setAttribute('aria-live', 'polite');
      this.mountHandle.container.replaceChildren(this.stackEl);
    }
    const activeIds = new Set(this.items.map((item) => item.id));
    for (const [id, el] of this.cardEls) {
      if (!activeIds.has(id)) { el.remove(); this.cardEls.delete(id); }
    }
    for (const item of this.items) {
      if (this.cardEls.has(item.id)) continue;
      const card = this.doc.createElement('div');
      card.className = 'oasis-toast';
      card.setAttribute('data-tone', item.tone);
      if (item.tone === 'error') card.setAttribute('role', 'alert');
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
      this.cardEls.set(item.id, card);
      this.stackEl.appendChild(card);
    }
  }

  private unmountDom(): void {
    this.cardEls.clear();
    this.stackEl = null;
    if (!this.mountHandle) return;
    this.mountHandle.dispose();
    this.mountHandle = null;
  }
}
