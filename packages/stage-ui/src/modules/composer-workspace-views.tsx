import type { GitWorkspaceState } from '@agy-oasis/protocol';
import { FLOATING_Z_INDEX, type ClampedPopoverRect } from '../floating-layer.js';
import {
  COMPOSER_OVERSIZED_THRESHOLD_BYTES,
  dispatchLexicalText,
  focusLexicalEditor,
  localPathToFileUri,
  partitionDroppedFiles,
} from '../lexical-ops.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';

export const WORKSPACE_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:block;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-git-row{display:flex;align-items:center;gap:6px;margin-top:5px}
.oasis-git-bar{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:500;background:var(--oasis-glass-card);color:var(--oasis-fg);border:1px solid var(--oasis-border-soft);cursor:pointer;user-select:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:background .14s,border-color .14s,box-shadow .14s}
.oasis-git-bar:hover,.oasis-git-bar[data-open="1"]{background:var(--oasis-ctrl-hover);border-color:var(--oasis-border);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 4px 12px -8px rgba(0,0,0,.4)}
.oasis-git-dirty{color:var(--oasis-warn-fg);font-weight:700}
.oasis-ghost{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px;padding:3px 8px;border-radius:7px;font-size:11px;color:var(--oasis-muted);background:var(--oasis-ctrl-bg);border:1px dashed var(--oasis-border)}
.oasis-ghost-hint{font-size:10px;opacity:.85;white-space:nowrap;display:inline-flex;gap:4px}
.oasis-ghost-btn{border:0;border-radius:5px;padding:2px 6px;background:transparent;color:var(--oasis-fg);font:inherit;cursor:pointer}
.oasis-ghost-btn:hover{background:var(--oasis-ctrl-hover)}
`;

export const GIT_MENU_CSS = `
${SHADOW_POLARITY_CSS}
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-git-menu{position:fixed;z-index:${FLOATING_Z_INDEX.gitBranchMenu};width:240px;overflow-y:auto;padding:6px;border-radius:12px;background:linear-gradient(180deg,color-mix(in srgb,var(--oasis-fg) 4%,var(--oasis-glass-bg)),var(--oasis-glass-bg) 42%);backdrop-filter:blur(20px) saturate(1.45);-webkit-backdrop-filter:blur(20px) saturate(1.45);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow),0 18px 48px -22px rgba(0,0,0,.5);display:flex;flex-direction:column;gap:2px;box-sizing:border-box;font-size:11.5px}
.oasis-git-head{padding:4px 8px 6px;font-size:10.5px;color:var(--oasis-muted);border-bottom:1px solid var(--oasis-border-soft);margin-bottom:2px;letter-spacing:.02em}
.oasis-git-item{border:1px solid transparent;border-radius:7px;padding:5px 8px;text-align:left;background:transparent;color:var(--oasis-fg);font:inherit;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;transition:background .12s,border-color .12s}
.oasis-git-item:hover{background:var(--oasis-ctrl-hover)}
.oasis-git-item[data-active="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 14%,transparent);border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 30%,transparent);color:var(--primary,var(--oasis-accent));box-shadow:inset 2px 0 0 var(--primary,var(--oasis-accent))}
.oasis-git-item:disabled{opacity:.55;cursor:default}
`;

export function GitMenuPortalView({
  git,
  pos,
  loading,
  switching,
  t,
  onSwitchBranch,
}: {
  git: GitWorkspaceState;
  pos: ClampedPopoverRect;
  loading: boolean;
  switching: string;
  t: StageRuntimeContext['t'];
  onSwitchBranch: (branch: string) => void;
}) {
  const branches = git.branches.length > 0 ? git.branches : git.branch ? [git.branch] : [];
  return (
    <div
      class="oasis-git-menu"
      style={{
        left: `${pos.left}px`,
        ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }),
        maxHeight: `${Math.min(280, pos.maxHeight)}px`,
      }}
      role="menu"
      aria-label={t('oasis.workspace.switchBranch')}
    >
      <div class="oasis-git-head">{loading ? t('oasis.workspace.loadingBranches') : t('oasis.workspace.switchBranch')}</div>
      {branches.map((br) => (
        <button
          key={br}
          type="button"
          class="oasis-git-item"
          data-active={br === git.branch ? '1' : '0'}
          disabled={Boolean(switching)}
          onClick={() => onSwitchBranch(br)}
        >
          <span>{br}</span>
          <span>{switching === br ? '…' : br === git.branch ? '✓' : ''}</span>
        </button>
      ))}
    </div>
  );
}

export function handleWorkspaceDropOrPaste(e: DragEvent | ClipboardEvent, ctx: StageRuntimeContext): void {
  const s = ctx.getState();
  const dt = 'dataTransfer' in e ? e.dataTransfer : e.clipboardData;
  if (!dt || !dt.files?.length) return;
  const target = e.target as Element | null;

  if (e.type === 'drop' && s.config.composer.sidebarFolderDrop) {
    const sidebar = ctx.anchors.findSidebar();
    if (sidebar && target && sidebar.contains(target)) {
      const items = Array.from(dt.items || []);
      const folderUris: string[] = [];
      for (let i = 0; i < dt.files.length; i++) {
        const f = dt.files[i] as File & { path?: string };
        const entry = items[i]?.webkitGetAsEntry?.();
        if (entry?.isDirectory && f.path) {
          const uri = localPathToFileUri(f.path);
          if (uri) folderUris.push(uri);
        }
      }
      if (folderUris.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        ctx.bridge.emit?.({ event: 'sidebarFolderDrop', type: 'sidebarFolderDrop', uris: folderUris });
      }
      return;
    }
  }

  if (!s.config.composer.largeFileDropEnabled) return;
  const card = ctx.anchors.findRawComposerCard();
  if (!card || !target || !card.contains(target)) return;
  const maxBytes = s.config.composer.maxDropBytes || COMPOSER_OVERSIZED_THRESHOLD_BYTES;
  const { oversizedRefs } = partitionDroppedFiles(dt, maxBytes);
  if (oversizedRefs.length === 0) return;

  e.preventDefault();
  e.stopPropagation();
  const editor = ctx.anchors.findComposerEditor(card);
  if (editor) {
    focusLexicalEditor(editor, ctx.win, ctx.doc);
    dispatchLexicalText(editor, oversizedRefs.map((ref) => `@${ref.path}`).join(' ') + ' ', ctx.doc);
    ctx.toast(ctx.t('oasis.toast.attachedFiles', { n: oversizedRefs.length }), 'success');
  }
}
