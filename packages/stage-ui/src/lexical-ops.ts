import { isOasisInternalNode } from './anchor-registry.js';
import { copyToClipboard } from './native-session-ops.js';

export const COMPOSER_OVERSIZED_THRESHOLD_BYTES = 20 * 1024 * 1024;

export type CompactTriggerStatus = 'triggered' | 'executed' | 'pill_selected' | 'menu_opened' | 'draft_preserved_copied' | 'copied';

export function focusLexicalEditor(editor: HTMLElement, win: Window = window, doc: Document = document): void {
  editor.focus();
  try {
    const paragraphs = editor.querySelectorAll('p');
    const target = paragraphs.length > 0 ? paragraphs[paragraphs.length - 1]! : editor;
    const range = doc.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    const sel = win.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  } catch {}
}

export function dispatchLexicalText(editor: HTMLElement, text: string, doc: Document = document): void {
  let ok = false;
  try {
    if (typeof doc.execCommand === 'function') {
      ok = Boolean(doc.execCommand('insertText', false, text));
    }
  } catch {}
  if (!ok && typeof InputEvent === 'function') {
    try {
      editor.dispatchEvent(
        new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: text }),
      );
    } catch {}
  }
}

export function replaceComposerDraft(editor: HTMLElement, nextText: string, doc: Document = document, win: Window = window): void {
  focusLexicalEditor(editor, win, doc);
  try {
    doc.execCommand('selectAll', false);
    doc.execCommand('delete', false);
  } catch {}
  dispatchLexicalText(editor, nextText, doc);
}

function findCompactSlashMenuOption(doc: Document): HTMLElement | null {
  const menus = doc.querySelectorAll(
    '[data-testid="slash-command-menu"], [data-testid*="slash"], [data-testid*="typeahead"], [data-testid="fastpick"], [data-lexical-typeahead-menu], [role="listbox"], [role="menu"]',
  );
  for (let m = 0; m < menus.length; m++) {
    const menu = menus[m];
    if (!(menu instanceof HTMLElement) || isOasisInternalNode(menu)) continue;
    if (menu.offsetParent === null && menu.getClientRects().length === 0) continue;
    const items = menu.querySelectorAll('[role="option"], [role="menuitem"], button, li');
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it instanceof HTMLElement && /^\/?compact(?:\b|\s|$)/i.test((it.textContent || '').trim())) {
        return it;
      }
    }
  }
  return null;
}

function triggerOptionSelect(el: HTMLElement, win: Window): void {
  const opts = { bubbles: true, cancelable: true, view: win };
  try { if (typeof PointerEvent === 'function') el.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch {}
  try { el.dispatchEvent(new MouseEvent('mousedown', opts)); } catch {}
  try { if (typeof PointerEvent === 'function') el.dispatchEvent(new PointerEvent('pointerup', opts)); } catch {}
  try { el.dispatchEvent(new MouseEvent('mouseup', opts)); } catch {}
  try { el.click(); } catch {}
}

const compactInFlightEditors = new WeakSet<HTMLElement>();

/**
 * Draft-protected Lexical 1-click `/compact` trigger.
 * Never overwrites an unsent user draft or active attachment; falls back to copying `/compact`.
 */
export function insertCompactToComposer(
  editor: HTMLElement | null,
  card: HTMLElement | null,
  onResolved?: (status: CompactTriggerStatus) => void,
  doc: Document = document,
  win: Window = window,
): CompactTriggerStatus {
  const copyFallback = (status: 'draft_preserved_copied' | 'copied'): CompactTriggerStatus => {
    void copyToClipboard('/compact', doc, win);
    onResolved?.(status);
    return status;
  };

  if (!editor) return copyFallback('copied');
  if (compactInFlightEditors.has(editor)) return 'triggered';
  const existing = (editor.textContent || '').trim();
  const hasAttachments = Boolean(card?.querySelector('[data-testid="input-attachment"], [data-testid="attached-context-pill"]'));
  if ((existing.length > 0 && existing !== '/compact' && existing !== '/') || hasAttachments) {
    return copyFallback('draft_preserved_copied');
  }

  compactInFlightEditors.add(editor);
  const finish = (status?: CompactTriggerStatus) => {
    compactInFlightEditors.delete(editor);
    if (status) onResolved?.(status);
  };
  const editorStillFocused = () => {
    const ae = doc.activeElement;
    return !ae || ae === editor || editor.contains(ae);
  };

  try {
    focusLexicalEditor(editor, win, doc);
    if (existing === '/compact' || existing === '/') {
      try {
        doc.execCommand('selectAll', false);
        doc.execCommand('delete', false);
      } catch {}
    }

    setTimeout(() => {
      try {
        if (!editor.isConnected) { finish(); return; }
        focusLexicalEditor(editor, win, doc);
        dispatchLexicalText(editor, '/', doc);
        setTimeout(() => {
          try {
            if (!editor.isConnected || !editorStillFocused()) { finish(); return; }
            const curText = (editor.textContent || '').trim();
            if (curText !== '' && curText !== '/') { finish(); return; }
            dispatchLexicalText(editor, 'compact', doc);
            let attempts = 0;
            const tryPick = () => {
              try {
                if (!editor.isConnected) { finish(); return; }
                attempts += 1;
                const opt = findCompactSlashMenuOption(doc);
                if (opt && opt.isConnected) {
                  triggerOptionSelect(opt, win);
                  setTimeout(() => {
                    try {
                      if (!editor.isConnected) { finish(); return; }
                      const after = (editor.textContent || '').trim();
                      const hasPill = Boolean(editor.querySelector('[data-testid="entity-pill"], [data-lexical-decorator="true"]'));
                      finish(after.length === 0 && !hasPill ? 'executed' : 'pill_selected');
                    } catch { finish(); }
                  }, 36);
                  return;
                }
                if (attempts < 3) setTimeout(tryPick, 45);
                else finish('menu_opened');
              } catch { finish(); }
            };
            setTimeout(tryPick, 40);
          } catch { finish(); }
        }, 24);
      } catch { finish(); }
    }, 16);
  } catch { finish(); }

  return 'triggered';
}

export function localPathToFileUri(rawPath: string): string {
  const input = String(rawPath || '').trim();
  if (!input || /[\x00-\x1f\x7f]/.test(input) || /^(?:\\\\|\/\/)[?.][\\/]/.test(input)) return '';
  if (/^file:\/\//i.test(input)) {
    const clean = input.split('#')[0].split('?')[0];
    try {
      const u = new URL(clean);
      const host = (u.hostname || '').toLowerCase() === 'localhost' ? '' : (u.hostname || '').toLowerCase();
      let decoded = u.pathname || '/';
      try { decoded = decodeURIComponent(decoded); } catch {}
      const segs = decoded.replace(/^\/([A-Za-z]):(?=\/|$)/, (_, d: string) => `/${d.toLowerCase()}:`).split('/').filter(Boolean);
      if (!segs.length) return '';
      if (/^[a-z]:$/i.test(segs[0])) {
        const rest = segs.slice(1).map(encodeURIComponent);
        return rest.length ? `file:///${segs[0][0].toLowerCase()}%3A/${rest.join('/')}` : '';
      }
      return `file://${host ? encodeURIComponent(host) : ''}/${segs.map(encodeURIComponent).join('/')}`;
    } catch {
      return '';
    }
  }
  if (/^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+/.test(input)) {
    const norm = input.replace(/\\/g, '/').replace(/^\/+/, '');
    const slash = norm.indexOf('/');
    const host = slash === -1 ? norm : norm.slice(0, slash);
    const segs = (slash === -1 ? '' : norm.slice(slash + 1)).split('/').filter(Boolean).map(encodeURIComponent);
    return host && segs.length ? `file://${encodeURIComponent(host.toLowerCase())}/${segs.join('/')}` : '';
  }
  if (input.startsWith('//')) return '';
  const winDrive = /^([A-Za-z]):[\\/](.*)$/.exec(input);
  if (winDrive) {
    const segs = winDrive[2].replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${winDrive[1].toLowerCase()}%3A/${segs.join('/')}` : '';
  }
  if (input.startsWith('/')) {
    const segs = input.split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${segs.join('/')}` : '';
  }
  return '';
}

export interface DroppedFileRef {
  name: string;
  path: string;
  uri: string;
  sizeBytes: number;
}

export function partitionDroppedFiles(
  dataTransfer: DataTransfer,
  maxBytes = COMPOSER_OVERSIZED_THRESHOLD_BYTES,
  getPathForFile?: (file: File) => string,
): { oversizedRefs: DroppedFileRef[]; normalFiles: File[] } {
  const oversizedRefs: DroppedFileRef[] = [];
  const normalFiles: File[] = [];
  const files = Array.from(dataTransfer.files || []);
  const seen = new Set<string>();
  for (const file of files) {
    if (file.size >= maxBytes) {
      const rawPath = getPathForFile?.(file) || (file as File & { path?: string }).path || '';
      const uri = localPathToFileUri(rawPath);
      if (uri && !seen.has(uri)) {
        seen.add(uri);
        oversizedRefs.push({ name: file.name, path: rawPath, uri, sizeBytes: file.size });
      }
    } else {
      normalFiles.push(file);
    }
  }
  return { oversizedRefs, normalFiles };
}
