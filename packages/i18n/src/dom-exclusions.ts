export const LOCALIZED_ATTRIBUTES = ['placeholder', 'title', 'aria-label'] as const;
export const ORIGINAL_ATTR_PREFIX = 'data-oasis-original-';

export const RESPONSE_BODY_SELECTOR =
  '[data-testid="planner-response-text"],[data-testid="agent-response"],[data-markdown-root]';
export const NATIVE_MENU_POPUP_SELECTOR =
  '[data-testid="context-menu-popup"],[data-testid="context-menu-submenu-popup"]';
export const MENU_ROLES_SELECTOR =
  '[role="menu"],[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]';

const CONVERSATION_ROWS_SELECTOR =
  '[data-testid="conversation-row-sidebar"],[data-testid="conversation-row-history"]';
const CONVERSATION_NAV_SELECTOR =
  'nav,aside,[role="navigation"],[data-testid="sidebar-navigation-items"],[data-testid*="sidebar"]';
const CONVERSATION_ROW_CONTROLS_SELECTOR =
  '[role="menu"],[role="menuitem"],[role="tooltip"],[role="img"],[data-testid*="subtitle"],[data-testid*="status"],[data-testid*="draft"],.text-muted-foreground';

export const HARD_CODE_AND_USER_EXCLUDED = [
  '[data-testid="user-input-step"]',
  '[data-testid="user-message-bubble"]',
  'pre',
  'code',
  'kbd',
  'samp',
  'script',
  'style',
  '.monaco-editor',
  '.monaco-diff-editor',
  '.view-lines',
  '.cm-editor',
  '.cm-content',
  '.xterm',
  '.code-block',
  '.font-mono',
  '.shiki',
  '.hljs',
  '[data-testid*="diff"]',
  '[data-testid*="code-viewer"]',
  '[data-testid*="file-viewer"]',
  '[data-testid*="file-content"]',
  '[data-testid*="editor-content"]',
  '.raw',
  '.raw-pre'
].join(',');

export const EDITABLE_TEXT_EXCLUDED = '[contenteditable],textarea,input';

const RESPONSE_MENU_LABELS = new Set<string>([
  'Copy Project Name',
  'Project Settings',
  'Reveal in Finder',
  'Show in File Explorer',
  'Show in File Manager',
  'Delete Project',
  'Open In',
  'Copy Link',
  'Built-in Browser',
  'External Browser',
  'Side Panel',
  'New Tab',
  'Settings',
  'Copy',
  'Fork Conversation',
  'Edit message',
  'Delete',
  'Rename',
  'Archive',
  'Unarchive'
]);

export function matchesSelector(el: Element | null | undefined, selector: string): boolean {
  if (!el || typeof el.matches !== 'function') return false;
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}

export function closestSelector(el: Element | null | undefined, selector: string): Element | null {
  if (!el || typeof el.closest !== 'function') return null;
  try {
    return el.closest(selector);
  } catch {
    return null;
  }
}

/**
 * Checks if a node sits inside an Oasis / Powertools / `translate="no"` root,
 * honoring explicit opt-in via `data-oasis-translate="true"`.
 */
export function isInSkippedOasisRoot(node: Node | null | undefined): boolean {
  let cur: Element | null =
    node && node.nodeType === 1
      ? (node as Element)
      : (node?.parentElement ?? null);
  while (cur) {
    if (cur.getAttribute?.('translate') === 'no') return true;
    if (cur.getAttribute?.('data-oasis-translate') === 'true') return false;
    if (
      cur.hasAttribute?.('data-oasis-root') ||
      cur.hasAttribute?.('data-agy-oasis-root') ||
      cur.hasAttribute?.('data-agy-powertools-root') ||
      cur.hasAttribute?.('data-agy-ext-root')
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

export function isSidebarConversationTitle(el: Element | null | undefined): boolean {
  if (!el) return false;
  if (closestSelector(el, CONVERSATION_ROW_CONTROLS_SELECTOR)) return false;
  if (closestSelector(el, '[data-testid*="conversation-title"]')) return true;
  const row = closestSelector(el, CONVERSATION_ROWS_SELECTOR);
  const link = closestSelector(el, 'a[href^="/c/"]');
  if (!row && !closestSelector(link, CONVERSATION_NAV_SELECTOR)) return false;
  if (link) return !closestSelector(el, 'button,[role="button"]');
  return Boolean(row && !closestSelector(el, 'button,[role="button"]'));
}

export function canTranslateResponseMenu(el: Element, source: string): boolean {
  if (closestSelector(el, HARD_CODE_AND_USER_EXCLUDED)) return false;
  const popup = closestSelector(el, NATIVE_MENU_POPUP_SELECTOR);
  if (!popup) return false;
  const body = closestSelector(el, RESPONSE_BODY_SELECTOR);
  if (body && body !== popup && !body.contains(popup)) return false;
  return Boolean(closestSelector(el, MENU_ROLES_SELECTOR) || RESPONSE_MENU_LABELS.has(source));
}
