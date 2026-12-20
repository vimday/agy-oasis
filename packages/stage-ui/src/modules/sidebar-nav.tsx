import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
const PALETTE_SHORTCUT_LABEL = IS_MAC ? '⌥⇧K' : 'Alt+Shift+K';

const SIDEBAR_NAV_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:block;width:100%;font-family:inherit}
.oasis-nav-item{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:6px 10px;border:0;border-radius:var(--oasis-r-md,7px);background:transparent;color:var(--sidebar-foreground,var(--oasis-fg));font:inherit;font-size:13px;font-weight:500;cursor:pointer;text-align:left;transition:background .14s,color .14s}
.oasis-nav-item:hover{background:var(--sidebar-muted,var(--oasis-ctrl-bg));color:var(--oasis-fg)}
.oasis-nav-item[data-active="1"]{font-weight:600;background:linear-gradient(90deg,color-mix(in srgb,var(--oasis-accent) 16%,transparent),color-mix(in srgb,var(--oasis-accent) 4%,transparent) 78%);box-shadow:inset 2px 0 0 var(--oasis-accent)}
.oasis-nav-item:focus-visible{outline:2px solid color-mix(in srgb,var(--oasis-accent) 64%,transparent);outline-offset:-1px}
.oasis-nav-item:active{transform:scale(.995)}
.oasis-nav-orb{width:8px;height:8px;border-radius:50%;flex-shrink:0;background:var(--oasis-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--oasis-accent) 22%,transparent);transition:background .2s,box-shadow .2s}
.oasis-nav-orb[data-st="working"]{background:var(--success,#10b981);box-shadow:0 0 8px color-mix(in srgb,var(--success,#10b981) 65%,transparent)}
.oasis-nav-orb[data-st="waiting"]{background:var(--warning,#f59e0b);box-shadow:0 0 8px color-mix(in srgb,var(--warning,#f59e0b) 65%,transparent)}
.oasis-nav-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.oasis-nav-item,.oasis-nav-orb{transition:none}}
`;

const TITLEBAR_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:inline-flex;align-items:center;margin-right:4px}
.oasis-tb-kbd{display:flex;align-items:center;justify-content:center;height:26px;width:26px;padding:0;border-radius:6px;border:0;background:transparent;color:var(--oasis-muted);cursor:pointer}
.oasis-tb-kbd:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg)}
.oasis-tb-kbd[aria-expanded="true"]{background:var(--oasis-ctrl-bg);color:var(--oasis-accent)}
.oasis-tb-kbd:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
`;

function resolveAmbientStatus(s: StageState): 'idle' | 'working' | 'waiting' {
  const mode = s.overview?.orbMode ?? s.activeConversation?.orbMode;
  if (s.activeConversation?.isWaitingUser || mode === 'breathing') return 'waiting';
  if (mode === 'done' || mode === 'error' || mode === 'idle') return 'idle';
  return mode || s.activeConversation?.isActive ? 'working' : 'idle';
}

function findSidebarNavInsertion(doc: Document): { parent: Element; insertBefore: Node | null } | null {
  const customizations = doc.querySelector('a[href="/customizations"]');
  const nav =
    customizations?.closest('[data-testid="sidebar-navigation-items"]') ??
    doc.querySelector('[data-testid="sidebar-navigation-items"]');

  if (nav && customizations) {
    for (let el: Element | null = customizations; el?.parentElement; el = el.parentElement) {
      if (el.parentElement === nav) {
        return { parent: nav, insertBefore: el.nextSibling };
      }
    }
  }
  if (customizations?.parentElement) {
    return { parent: customizations.parentElement, insertBefore: customizations.nextSibling };
  }
  if (nav) return { parent: nav, insertBefore: null };
  return null;
}

export function createSidebarNavModule(): StageHostModule {
  let navMount: ShadowMountHandle | null = null;
  let commandMount: ShadowMountHandle | null = null;

  const paint = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const isDark = ctx.isDark();
    const status = resolveAmbientStatus(s);
    const active = ctx.isNativePageOpen();

    // 1. Native Left Sidebar Nav Entry right beneath a[href="/customizations"]
    const navTarget = findSidebarNavInsertion(ctx.doc);
    if (navTarget) {
      if (!navMount || !navMount.host.isConnected || navMount.host.parentElement !== navTarget.parent) {
        navMount?.dispose();
        navMount = ctx.anchors.mountShadowHost('sidebar-nav-oasis', navTarget.parent, {
          css: SIDEBAR_NAV_CSS,
          insertBefore: navTarget.insertBefore,
        });
      }
      applyShadowScheme(navMount.host, isDark);
      render(
        <button
          type="button"
          class="oasis-nav-item"
          data-active={active ? '1' : '0'}
          aria-current={active ? 'page' : undefined}
          title={`${ctx.t('oasis.brand')} · ${ctx.t(`oasis.scene.${s.config.scene}`)} · ${ctx.t(`oasis.status.${status}`)}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (ctx.isNativePageOpen()) ctx.closeNativePage();
            else ctx.openNativePage('overview');
          }}
        >
          <span class="oasis-nav-orb" data-st={status} aria-hidden="true" />
          <span class="oasis-nav-label">{ctx.t('oasis.brand')}</span>
        </button>,
        navMount.container,
      );
    } else if (navMount) {
      render(null, navMount.container);
      navMount.dispose();
      navMount = null;
    }

    // 2. A single command launcher next to [data-testid="toggle-overview-panel"]
    const toggleBtn = ctx.doc.querySelector('[data-testid="toggle-overview-panel"]') as HTMLElement | null;
    const tbParent = toggleBtn?.parentElement ?? null;
    if (tbParent && toggleBtn) {
      if (!commandMount || !commandMount.host.isConnected || commandMount.host.parentElement !== tbParent) {
        commandMount?.dispose();
        commandMount = ctx.anchors.mountShadowHost('titlebar-quick-pill', tbParent, {
          css: TITLEBAR_CSS,
          insertBefore: toggleBtn,
        });
      }
      applyShadowScheme(commandMount.host, isDark);
      render(
        <button
          type="button"
          class="oasis-tb-kbd"
          aria-expanded={ctx.isCommandPaletteOpen()}
          aria-haspopup="dialog"
          aria-keyshortcuts="Alt+Shift+K"
          aria-label={`${ctx.t('oasis.brand')} · ${ctx.t('oasis.palette.placeholder')}`}
          title={`${ctx.t('oasis.brand')} · ${ctx.t('oasis.palette.placeholder')} (${PALETTE_SHORTCUT_LABEL})`}
          onClick={(e) => { e.stopPropagation(); ctx.toggleCommandPalette(); }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
            <path d="m5 6 2 2-2 2m4 0h2" />
          </svg>
        </button>,
        commandMount.container,
      );
    } else if (commandMount) {
      render(null, commandMount.container);
      commandMount.dispose();
      commandMount = null;
    }
  };

  return {
    id: 'sidebarNav',
    shouldEnable: (s) => s.config.composer.showSidebarNavEntry !== false,
    mount: paint,
    update: paint,
    onRemountCheck: paint,
    dispose() {
      if (navMount) {
        render(null, navMount.container);
        navMount.dispose();
        navMount = null;
      }
      if (commandMount) {
        render(null, commandMount.container);
        commandMount.dispose();
        commandMount = null;
      }
    },
  };
}
