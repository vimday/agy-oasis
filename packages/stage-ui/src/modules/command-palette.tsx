import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import {
  buildCommandPaletteItems,
  scorePaletteQuery,
  type CommandPaletteItem,
} from './command-palette-actions.js';
import { COMMAND_PALETTE_CSS, CommandPaletteView } from './command-palette-view.js';
import { captureActiveFocus, restoreFocus } from './modal-a11y.js';

export interface CommandPaletteController {
  toggle: (initialQuery?: string) => void;
  isOpen: () => boolean;
}

/**
 * Global Quick Command Palette (`Alt+Shift+K` / `⌘K`):
 * - Registered with `FloatingLayerManager` as `'commandPalette'` (`isModal: true`)
 * - Strictly 0 DOM nodes, 0 listeners, and 0 timers when closed.
 */
export function createCommandPaletteModule(
  registerCtrl: (ctrl: CommandPaletteController | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let open = false;
  let query = '';
  let selectedIdx = 0;
  let inputEl: HTMLInputElement | null = null;
  let focusRaf: number | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let prevFocus: HTMLElement | null = null;

  const cancelFocusRaf = () => {
    if (focusRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(focusRaf);
    }
    focusRaf = null;
  };

  const closeDom = () => {
    if (!open) return;
    open = false;
    query = '';
    selectedIdx = 0;
    inputEl = null;
    cancelFocusRaf();
    if (mountHandle) {
      render(null, mountHandle.container);
      mountHandle.dispose();
      mountHandle = null;
    }
    const restore = prevFocus;
    prevFocus = null;
    restoreFocus(restore);
    if (lastCtx) lastCtx.syncPartial({});
  };

  const filterItems = (ctx: StageRuntimeContext, q: string): CommandPaletteItem[] => {
    const all = buildCommandPaletteItems(ctx);
    const trimmed = q.trim();
    if (!trimmed) return all.slice(0, 18);
    return all
      .map((item) => ({ item, score: scorePaletteQuery(trimmed, item) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 18)
      .map((r) => r.item);
  };

  const paint = (ctx: StageRuntimeContext) => {
    if (!open || !mountHandle) return;
    applyShadowScheme(mountHandle.host, ctx.isDark());
    const items = filterItems(ctx, query);
    if (selectedIdx >= items.length) selectedIdx = Math.max(0, items.length - 1);

    render(
      <CommandPaletteView
        query={query}
        items={items}
        selectedIdx={selectedIdx}
        ctx={ctx}
        inputRef={(el) => { inputEl = el; }}
        onQuery={(next) => { query = next; selectedIdx = 0; paint(ctx); }}
        onSelectIdx={(idx) => { selectedIdx = idx; paint(ctx); }}
        onRun={(item) => {
          ctx.floating.close('commandPalette');
          item.run();
        }}
        onClose={() => ctx.floating.close('commandPalette')}
      />,
      mountHandle.container,
    );
  };

  const toggle = (initialQuery?: string) => {
    if (!lastCtx || !lastCtx.doc.body) return;
    if (open && initialQuery === undefined) {
      lastCtx.floating.close('commandPalette');
      return;
    }
    query = initialQuery ?? '';
    selectedIdx = 0;
    if (!open) {
      open = true;
      prevFocus = captureActiveFocus(lastCtx.doc);
      mountHandle = lastCtx.anchors.mountShadowHost('command-palette', lastCtx.doc.body, {
        css: COMMAND_PALETTE_CSS,
      });
      lastCtx.floating.open('commandPalette');
    }
    paint(lastCtx);
    lastCtx.syncPartial({});
    cancelFocusRaf();
    if (typeof requestAnimationFrame === 'function') {
      focusRaf = requestAnimationFrame(() => {
        focusRaf = null;
        inputEl?.focus();
        inputEl?.select();
      });
    } else {
      inputEl?.focus();
    }
  };

  return {
    id: 'commandPalette',
    shouldEnable: () => true,
    mount(ctx) {
      lastCtx = ctx;
      unregFloating = ctx.floating.register({
        id: 'commandPalette',
        isModal: true,
        getHost: () => mountHandle?.host ?? null,
        onClose: closeDom,
      });
      registerCtrl({ toggle, isOpen: () => open });
    },
    update(ctx) {
      lastCtx = ctx;
      if (open) paint(ctx);
    },
    dispose() {
      unregFloating?.();
      unregFloating = null;
      closeDom();
      registerCtrl(null);
      lastCtx = null;
    },
  };
}
