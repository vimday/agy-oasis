import type { ConversationMetrics, TelemetrySnapshot } from '@agy-oasis/protocol';
import { compileSeedToCss, getThemePreset, resolvePresetSeedForMode, typographyOptionsFromParams } from '@agy-oasis/theme-engine';
import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import {
  buildCommandPaletteItems,
  paletteResults,
  type CommandPaletteItem,
} from './command-palette-actions.js';
import { COMMAND_PALETTE_CSS, CommandPaletteView } from './command-palette-view.js';
import { captureActiveFocus, restoreFocus } from './modal-a11y.js';

// A toggle can keep its ID while the operation it offers has changed.
function sameAction(a: CommandPaletteItem, b: CommandPaletteItem) {
  return a.id === b.id && a.label === b.label && a.badge === b.badge && a.active === b.active &&
    a.targetConversation === b.targetConversation && a.disabled === b.disabled &&
    (a.id.startsWith('conv:') || a.subtitle === b.subtitle);
}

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
  // Undefined starts a new query. Null leaves Enter inactive until selection resumes.
  let selected: CommandPaletteItem | null | undefined;
  let recent: string[] = [];
  let sessions: readonly ConversationMetrics[] | undefined;
  let request: object | undefined;
  let inputEl: HTMLInputElement | null = null;
  let focusRaf: number | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let prevFocus: HTMLElement | null = null;
  let previewStyleEl: HTMLStyleElement | null = null;
  let previewPrevThemeAttr: string | null = null;
  let previewPrevSchemeAttr: string | null = null;
  let previewPrevCardsAttr: string | null = null;
  let previewAppliedTheme: string | null = null;
  let previewAppliedScheme: string | null = null;
  let previewBaseDark = false;
  let previewActive = false;

  const clearThemePreview = (resync = false) => {
    if (!previewActive) return;
    const clearedExternally = previewStyleEl?.isConnected === false;
    previewActive = false;
    previewStyleEl?.remove();
    previewStyleEl = null;
    const html = lastCtx?.doc?.documentElement;
    if (html) {
      html.removeAttribute('data-oasis-preview');
      if (!clearedExternally) {
        const themeOwned = html.getAttribute('data-oasis-theme') === previewAppliedTheme;
        if (themeOwned) {
          if (previewPrevThemeAttr !== null) html.setAttribute('data-oasis-theme', previewPrevThemeAttr);
          else html.removeAttribute('data-oasis-theme');
        }
        if (html.getAttribute('data-oasis-scheme') === previewAppliedScheme) {
          if (previewPrevSchemeAttr !== null) html.setAttribute('data-oasis-scheme', previewPrevSchemeAttr);
          else html.removeAttribute('data-oasis-scheme');
        }
        if (themeOwned) {
          if (previewPrevCardsAttr !== null) html.setAttribute('data-oasis-cards', previewPrevCardsAttr);
          else html.removeAttribute('data-oasis-cards');
        }
      }
    }
    if (mountHandle && lastCtx) applyShadowScheme(mountHandle.host, lastCtx.isDark());
    previewPrevThemeAttr = null;
    previewPrevSchemeAttr = null;
    previewPrevCardsAttr = null;
    previewAppliedTheme = null;
    previewAppliedScheme = null;
    if (resync && lastCtx) lastCtx.syncPartial({});
  };

  const previewThemeItem = (ctx: StageRuntimeContext, item: CommandPaletteItem | null | undefined) => {
    if (!item || !item.id.startsWith('theme:') || item.id === 'theme:native') { clearThemePreview(true); return; }
    const presetId = item.id.slice(6);
    const html = ctx.doc?.documentElement;
    if (!html || !ctx.doc?.head) return;
    if (!previewActive || previewStyleEl?.isConnected === false) {
      if (previewStyleEl?.isConnected === false) previewStyleEl = null;
      previewBaseDark = ctx.isDark();
      previewPrevThemeAttr = html.getAttribute('data-oasis-theme');
      previewPrevSchemeAttr = html.getAttribute('data-oasis-scheme');
      previewPrevCardsAttr = html.getAttribute('data-oasis-cards');
      previewActive = true;
    }
    const preset = getThemePreset(presetId);
    const seed = resolvePresetSeedForMode(presetId, previewBaseDark ? 'dark' : 'light');
    const curP = ctx.getState().config.theme.params;
    const surf = preset.flat ? 'flat' : 'layered';
    const compiled = compileSeedToCss(seed, {
      themeId: presetId, flatBorderless: surf === 'flat', surfaceStyle: surf,
      glassMaterial: curP.glassMaterial, ambientWash: curP.ambientWash, syntaxStyle: curP.syntaxStyle,
      composerFocusStyle: curP.composerFocusStyle, proseAccent: curP.proseAccent, surfaceGrain: curP.surfaceGrain,
      editorialHeadings: curP.editorialHeadings, compactLayout: curP.compactLayout,
      userBubbleTint: curP.userBubbleTint ? 0.28 : 0, userBubbleStyle: curP.userBubbleStyle ?? 'editorial', ...typographyOptionsFromParams(curP),
    });
    if (!previewStyleEl) {
      previewStyleEl = ctx.doc.createElement('style');
      previewStyleEl.id = 'oasis-cp-live-preview';
      ctx.doc.head.appendChild(previewStyleEl);
    }
    const hasHoistedFonts = Boolean(ctx.doc.querySelector?.('style[data-oasis-fonts="1"]'));
    previewStyleEl.textContent = hasHoistedFonts ? compiled.css.replace(/@font-face\s*\{[^}]*\}\s*/g, '') : compiled.css;
    previewAppliedTheme = presetId;
    previewAppliedScheme = compiled.tokens.mode;
    html.setAttribute('data-oasis-preview', '1');
    html.setAttribute('data-oasis-theme', presetId);
    html.setAttribute('data-oasis-scheme', compiled.tokens.mode);
    html.setAttribute('data-oasis-cards', '1');
    if (mountHandle) applyShadowScheme(mountHandle.host, compiled.tokens.mode === 'dark');
  };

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
    selected = undefined;
    inputEl = null;
    sessions = undefined;
    request = undefined;
    cancelFocusRaf();
    clearThemePreview(true);
    if (mountHandle) {
      render(null, mountHandle.container);
      mountHandle.dispose();
      mountHandle = null;
    }
    const restore = prevFocus;
    prevFocus = null;
    restoreFocus(restore);
    lastCtx?.refreshModule?.('sidebarNav');
  };

  const filterItems = (ctx: StageRuntimeContext) => paletteResults(
    buildCommandPaletteItems(ctx, ctx.getState().telemetry?.conversations ?? sessions),
    query, recent, ctx.t('oasis.palette.recent'),
  );

  const loadSessions = (ctx: StageRuntimeContext) => {
    const state = ctx.getState();
    if (!state.config.telemetry.enabled || state.telemetry?.conversations) {
      sessions = undefined;
      request = undefined;
      return;
    }
    if (request || !ctx.bridge.rpc) return;
    const token = {};
    request = token;
    void ctx.bridge.rpc<TelemetrySnapshot>('telemetry.getSnapshot', {}).then((result) => {
      if (token !== request || !lastCtx?.getState().config.telemetry.enabled || !result?.conversations) return;
      sessions = result.conversations;
      paint(lastCtx, Boolean(selected));
    }).catch(() => { /* Local commands remain available without a bridge. */ });
  };

  const paint = (ctx: StageRuntimeContext, reveal = false, current?: CommandPaletteItem[]) => {
    if (!open || !mountHandle) return;
    applyShadowScheme(mountHandle.host, previewActive && previewAppliedScheme ? previewAppliedScheme === 'dark' : ctx.isDark());
    loadSessions(ctx);
    const owner = mountHandle;
    const items = current ?? filterItems(ctx);
    const previous = selected;
    const selectedIdx = previous === undefined ? 0 : items.findIndex((item) => previous && sameAction(item, previous));
    selected = items[selectedIdx] ?? null;
    if (previewActive && (!selected || !selected.id.startsWith('theme:') || selected.id === 'theme:native')) {
      clearThemePreview(false);
      queueMicrotask(() => { if (!previewActive) lastCtx?.syncPartial({}); });
    }

    render(
      <CommandPaletteView
        query={query}
        items={items}
        selectedIdx={selectedIdx}
        ctx={ctx}
        inputRef={(el) => { inputEl = el; }}
        onQuery={(next) => { cancelFocusRaf(); clearThemePreview(true); query = next; selected = undefined; paint(ctx, true); }}
        onSelectIdx={(idx, scroll) => { selected = items[idx]; if (selected?.id.startsWith('theme:')) previewThemeItem(ctx, selected); else clearThemePreview(true); paint(ctx, scroll, items); }}
        onRun={(item) => {
          if (owner !== mountHandle || !lastCtx) return;
          const fresh = filterItems(lastCtx).find((other) => sameAction(item, other));
          if (!fresh) { selected = null; paint(lastCtx); return; }
          if (fresh.disabled) return;
          if (fresh.id.startsWith('tab:')) {
            recent = [fresh.id, ...recent.filter((id) => id !== fresh.id)].slice(0, 3);
          }
          clearThemePreview(!fresh.id.startsWith('theme:'));
          lastCtx.floating.close('commandPalette');
          fresh.run();
        }}
        onClose={() => ctx.floating.close('commandPalette')}
      />,
      mountHandle.container,
    );
    if (reveal) {
      mountHandle.container.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }
  };

  const toggle = (initialQuery?: string) => {
    if (!lastCtx || !lastCtx.doc.body) return;
    if (open && initialQuery === undefined) {
      lastCtx.floating.close('commandPalette');
      return;
    }
    if (!open) {
      if (lastCtx.floating.hasOpenModal()) return;
      lastCtx.floating.closeAll(false);
      open = true;
      prevFocus = captureActiveFocus(lastCtx.doc);
      mountHandle = lastCtx.anchors.mountShadowHost('command-palette', lastCtx.doc.body, {
        css: COMMAND_PALETTE_CSS,
      });
      lastCtx.floating.open('commandPalette');
    }
    clearThemePreview(true);
    query = initialQuery ?? '';
    selected = undefined;
    paint(lastCtx, true);
    lastCtx.refreshModule?.('sidebarNav');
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
      recent = [];
      registerCtrl(null);
      lastCtx = null;
    },
  };
}
