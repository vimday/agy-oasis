import { isOasisInternalNode } from '../anchor-registry.js';

const EXCLUDED_SELECTOR = [
  '[data-oasis-root]',
  '[data-testid="agent-response"]',
  '[data-testid="planner-response-text"]',
  '[data-markdown-root]',
  'pre',
  'code',
  '[contenteditable]',
  '.monaco-editor',
  '.xterm',
].join(',');

const PERMANENT_RULE_RE =
  /(?:\b(?:permanently|globally|forever|all\s+conversations|all\s+projects|all\s+workspaces|global\s+rule)\b|永久|全局|所有会话|所有會話)/i;

const DESTRUCTIVE_ACTION_RE =
  /(?:\b(?:delete|uninstall|remove|erase|wipe|destroy|revoke|sign\s*out|log\s*out|quit|cannot\s+be\s+undone)\b|删除|刪除|永久删除|卸载|卸載|退出登录|退出登入|注销|关闭窗口)/i;

const ONCE_ALLOW_RE =
  /^(?:yes,\s*allow(?:\s+(?:this\s+time|once))?|allow\s+(?:once|this\s+time)|allow|是[，,]\s*(?:仅本次允许|僅本次允許|允许|允許)|允许一次|允許一次|仅本次允许|僅本次允許)$/i;

const SESSION_ALLOW_RE =
  /^(?:yes,\s*(?:and\s+always\s+)?allow\b.*\b(?:in|for)\s+this\s+(?:conversation|session)\b|allow\b.*\b(?:in|for)\s+this\s+(?:conversation|session)\b|是[，,]\s*(?:并在本会话中始终允许|在本会话中允许).*)$/i;

const PERMISSION_CONTEXT_RE =
  /(?:\b(?:permission|approve|approval|authorize|allow\s+(?:agent|subagent|command|tool|run|access|mcp|read|write|execute)|sandbox|command|tool\s+call)\b|权限|權限|审批|審批|授权|授權|允许.*(?:运行|执行|访问|命令|工具))/i;

export interface AutoAllowAuditEvent {
  action: 'approved' | 'skipped';
  reason: string;
  buttonLabel: string;
  tsMs: number;
}

export interface AutoAllowOptions {
  enabled: boolean;
  scope: 'once' | 'session';
  turboOnly: boolean;
  onAudit?: (evt: AutoAllowAuditEvent) => void;
}

function normalizeLabel(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/[\r\n\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isDestructiveOrPermanentCard(cardText: string, buttonLabel: string, promptText = cardText): boolean {
  if (PERMANENT_RULE_RE.test(buttonLabel) || PERMANENT_RULE_RE.test(promptText)) return true;
  if (DESTRUCTIVE_ACTION_RE.test(buttonLabel) || DESTRUCTIVE_ACTION_RE.test(cardText)) return true;
  return false;
}

/**
 * Safe Opt-In Auto-Allow Guard:
 * Strictly scans Antigravity permission takeover cards, rejects ALL permanent/global rules
 * and destructive modals, and audits every approved/skipped decision.
 */
export class AutoAllowGuard {
  private readonly doc: Document;
  private readonly handledCards = new WeakSet<Element>();
  private opts: AutoAllowOptions;

  constructor(doc: Document, opts: AutoAllowOptions) {
    this.doc = doc;
    this.opts = opts;
  }

  updateOptions(next: AutoAllowOptions): void {
    this.opts = next;
  }

  scan(): AutoAllowAuditEvent | null {
    if (!this.opts.enabled) return null;
    if (this.opts.turboOnly && !this.isTurboActive()) return null;

    const cards = this.doc.querySelectorAll('[data-testid="interaction-takeover-card"]');
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (!(card instanceof HTMLElement) || this.handledCards.has(card) || isOasisInternalNode(card)) continue;
      if (card.closest(EXCLUDED_SELECTOR)) continue;

      const cardText = normalizeLabel(card.textContent);
      if (!PERMISSION_CONTEXT_RE.test(cardText)) continue;

      const promptClone = card.cloneNode(true) as HTMLElement;
      promptClone.querySelectorAll('button, [role="button"], [role="option"]').forEach((el) => el.remove());
      const promptText = normalizeLabel(promptClone.textContent);

      const buttons = card.querySelectorAll('button, [role="button"], [role="option"]');
      let chosen: HTMLElement | null = null;
      let chosenLabel = '';
      let blockedLabel = '';
      if (DESTRUCTIVE_ACTION_RE.test(cardText) || PERMANENT_RULE_RE.test(promptText)) {
        const firstLbl = normalizeLabel(buttons[0]?.textContent);
        this.handledCards.add(card);
        const evt: AutoAllowAuditEvent = {
          action: 'skipped', reason: 'destructive-or-permanent-blocked', buttonLabel: firstLbl, tsMs: Date.now(),
        };
        this.opts.onAudit?.(evt);
        return evt;
      }
      for (let b = 0; b < buttons.length; b++) {
        const btn = buttons[b];
        if (!(btn instanceof HTMLElement) || (btn as HTMLButtonElement).disabled) continue;
        const lbl = normalizeLabel(btn.textContent);
        if (!lbl) continue;
        if (isDestructiveOrPermanentCard(cardText, lbl, promptText)) {
          if (!blockedLabel) blockedLabel = lbl;
          continue;
        }
        const matches =
          this.opts.scope === 'session'
            ? SESSION_ALLOW_RE.test(lbl) || ONCE_ALLOW_RE.test(lbl)
            : ONCE_ALLOW_RE.test(lbl);
        if (matches) {
          chosen = btn;
          chosenLabel = lbl;
          break;
        }
      }
      if (!chosen && blockedLabel) {
        this.handledCards.add(card);
        const evt: AutoAllowAuditEvent = {
          action: 'skipped', reason: 'destructive-or-permanent-blocked', buttonLabel: blockedLabel, tsMs: Date.now(),
        };
        this.opts.onAudit?.(evt);
        return evt;
      }

      if (chosen) {
        this.handledCards.add(card);
        chosen.click();
        const evt: AutoAllowAuditEvent = {
          action: 'approved',
          reason: `scope:${this.opts.scope}`,
          buttonLabel: chosenLabel,
          tsMs: Date.now(),
        };
        this.opts.onAudit?.(evt);
        return evt;
      }
    }
    return null;
  }

  private isTurboActive(): boolean {
    const trigger = this.doc.querySelector('[data-testid="permissions-selector-trigger"]');
    return Boolean(trigger && /^turbo(?:\b|$)/i.test(normalizeLabel(trigger.textContent)));
  }
}
