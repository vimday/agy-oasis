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
  timer: ReturnType<typeof setTimeout> | null;
  remainingMs: number;
  startedAt: number;
  exiting?: boolean;
}

const TOAST_CSS = `
:host{all:initial;position:fixed;right:18px;bottom:var(--oasis-toast-bottom,68px);z-index:${FLOATING_Z_INDEX.toast};pointer-events:none}
${SHADOW_POLARITY_CSS}
:host{font-family:var(--oasis-font)}
@keyframes oasisToastIn{from{opacity:0;transform:translateY(5px) scale(.985)}to{opacity:1;transform:none}}
@keyframes oasisToastOut{to{opacity:0;transform:translateY(4px) scale(.985)}}
.oasis-toast-wrap{display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.oasis-toast-stack{display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.oasis-toast-stack:empty{display:none}
.oasis-toast{pointer-events:auto;max-width:min(360px,calc(100vw - 36px));padding:9px 10px 9px 12px;border-radius:var(--oasis-r-lg,12px);background:var(--oasis-pop-bg);backdrop-filter:var(--oasis-pop-filter);-webkit-backdrop-filter:var(--oasis-pop-filter);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);font-size:12px;line-height:1.4;display:flex;align-items:center;gap:8px;cursor:pointer;animation:oasisToastIn var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-toast[data-exiting="1"]{animation:oasisToastOut 120ms var(--oasis-motion-ease) forwards;pointer-events:none}
.oasis-toast[data-tone="success"]{border-color:color-mix(in srgb,var(--oasis-ok-fg) 30%,var(--oasis-border))}
.oasis-toast[data-tone="warning"]{border-color:color-mix(in srgb,var(--oasis-warn-fg) 34%,var(--oasis-border))}
.oasis-toast[data-tone="error"]{border-color:color-mix(in srgb,var(--oasis-err-fg) 36%,var(--oasis-border))}
.oasis-toast-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.oasis-toast-dot[data-tone="info"]{background:var(--oasis-accent)}
.oasis-toast-dot[data-tone="success"]{background:var(--oasis-ok-fg)}
.oasis-toast-dot[data-tone="warning"]{background:var(--oasis-warn-fg)}
.oasis-toast-dot[data-tone="error"]{background:var(--oasis-err-fg)}
.oasis-toast-msg{flex:1;min-width:0;word-break:break-word}
.oasis-toast-act{border:1px solid var(--oasis-border);border-radius:var(--oasis-r-sm,7px);padding:3px 8px;background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:500;cursor:pointer;flex-shrink:0;transition:background var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-toast-act:hover{background:var(--oasis-ctrl-hover)}
.oasis-toast-act:focus-visible,.oasis-toast-x:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-toast-x{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--oasis-muted);font:inherit;font-size:14px;line-height:1;cursor:pointer;flex-shrink:0;transition:background var(--oasis-motion-press) var(--oasis-motion-ease),color var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-toast-x:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg)}
@media (prefers-reduced-motion:reduce){.oasis-toast,.oasis-toast[data-exiting="1"]{animation:none}.oasis-toast-act,.oasis-toast-x{transition:none}}
`;

/**
 * Shared Shadow DOM toast notification stack (`0 DOM / 0 Timer` when queue is empty).
 */
export class OasisToastController {
  private readonly anchors: AnchorRegistry;
  private readonly doc: Document;
  private mountHandle: ShadowMountHandle | null = null;
  private statusStackEl: HTMLElement | null = null;
  private alertStackEl: HTMLElement | null = null;
  private cardEls = new Map<number, HTMLElement>();
  private exitTimers = new Map<number, ReturnType<typeof setTimeout>>();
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
      if (evicted?.timer) clearTimeout(evicted.timer);
      if (evicted) {
        const et = this.exitTimers.get(evicted.id);
        if (et) { clearTimeout(et); this.exitTimers.delete(evicted.id); }
      }
    }
    const ms = Math.max(1200, durationMs);
    const item: ToastItem = {
      id, message: clean, tone, action, remainingMs: ms, startedAt: Date.now(),
      timer: setTimeout(() => this.dismiss(id), ms),
    };
    this.items = [...this.items, item];
    this.paint();
  }

  dismiss(id: number, immediate = false): void {
    const item = this.items.find((it) => it.id === id);
    if (!item) return;
    if (item.timer) { clearTimeout(item.timer); item.timer = null; }
    if (!immediate && item.exiting) return;
    const card = this.cardEls.get(id);
    const reduce = Boolean(this.doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (!immediate && card && !item.exiting && !reduce) {
      item.exiting = true;
      card.setAttribute('data-exiting', '1');
      const et = setTimeout(() => { this.exitTimers.delete(id); this.removeItem(id); }, 120);
      this.exitTimers.set(id, et);
      return;
    }
    this.removeItem(id);
  }

  private removeItem(id: number): void {
    const et = this.exitTimers.get(id);
    if (et) { clearTimeout(et); this.exitTimers.delete(id); }
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === 0) this.unmountDom();
    else this.paint();
  }

  private pauseItem(id: number): void {
    const item = this.items.find((it) => it.id === id);
    if (!item || item.exiting || !item.timer) return;
    clearTimeout(item.timer);
    item.timer = null;
    item.remainingMs = Math.max(600, item.remainingMs - (Date.now() - item.startedAt));
  }

  private resumeItem(id: number): void {
    const item = this.items.find((it) => it.id === id);
    if (!item || item.exiting || item.timer) return;
    item.startedAt = Date.now();
    item.timer = setTimeout(() => this.dismiss(id), item.remainingMs);
  }

  private computeBottomOffset(): number {
    try {
      const card = this.anchors.findOuterComposerCard?.() ?? this.anchors.findComposerCard?.();
      const vh = this.doc.defaultView?.innerHeight ?? 0;
      if (card && vh > 0) {
        const rect = card.getBoundingClientRect();
        if (rect.height > 0 && rect.top > 0 && rect.top < vh) {
          const needed = Math.round(vh - rect.top + 14);
          return Math.max(68, Math.min(Math.round(vh * 0.42), needed));
        }
      }
    } catch {}
    return 68;
  }

  dispose(): void {
    for (const item of this.items) if (item.timer) clearTimeout(item.timer);
    for (const et of this.exitTimers.values()) clearTimeout(et);
    this.exitTimers.clear();
    this.items = [];
    this.unmountDom();
  }

  private paint(): void {
    if (!this.doc.body) return;
    if (!this.mountHandle || !this.mountHandle.host.isConnected) {
      this.cardEls.clear();
      this.statusStackEl = null;
      this.alertStackEl = null;
      this.mountHandle = this.anchors.mountShadowHost('oasis-toast', this.doc.body, { css: TOAST_CSS });
    }
    this.mountHandle.host.style.setProperty('--oasis-toast-bottom', `${this.computeBottomOffset()}px`);
    applyShadowScheme(this.mountHandle.host, this.dark);
    if (!this.statusStackEl || !this.statusStackEl.isConnected || !this.alertStackEl || !this.alertStackEl.isConnected) {
      const wrap = this.doc.createElement('div');
      wrap.className = 'oasis-toast-wrap';
      this.alertStackEl = this.doc.createElement('div');
      this.alertStackEl.className = 'oasis-toast-stack';
      this.alertStackEl.setAttribute('role', 'alert');
      this.alertStackEl.setAttribute('aria-live', 'assertive');
      this.statusStackEl = this.doc.createElement('div');
      this.statusStackEl.className = 'oasis-toast-stack';
      this.statusStackEl.setAttribute('role', 'status');
      this.statusStackEl.setAttribute('aria-live', 'polite');
      wrap.append(this.alertStackEl, this.statusStackEl);
      this.mountHandle.container.replaceChildren(wrap);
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
      card.addEventListener('mouseenter', () => this.pauseItem(item.id));
      card.addEventListener('mouseleave', () => this.resumeItem(item.id));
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
      const closeBtn = this.doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'oasis-toast-x';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', (e) => { e.stopPropagation(); this.dismiss(item.id); });
      card.appendChild(closeBtn);
      this.cardEls.set(item.id, card);
      (item.tone === 'error' ? this.alertStackEl : this.statusStackEl).appendChild(card);
    }
  }

  private unmountDom(): void {
    this.cardEls.clear();
    this.statusStackEl = null;
    this.alertStackEl = null;
    if (!this.mountHandle) return;
    this.mountHandle.dispose();
    this.mountHandle = null;
  }
}
