import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';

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
.oasis-nav-badge{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:1px 5px;border-radius:999px;background:var(--oasis-ctrl-bg);color:var(--oasis-muted)}
`;

const TITLEBAR_PILL_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:inline-flex;align-items:center;margin-right:4px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-tb-group{display:inline-flex;align-items:center;gap:3px}
.oasis-tb-pill{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px;border-radius:999px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;font-weight:550;font-variant-numeric:tabular-nums;cursor:pointer;white-space:nowrap;transition:background 120ms ease,border-color 120ms ease,color 120ms ease}
.oasis-tb-pill:hover{background:var(--oasis-ctrl-hover);border-color:var(--oasis-border)}
.oasis-tb-pill[data-open="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent)}
.oasis-tb-pill:focus-visible,.oasis-tb-kbd:focus-visible{outline:2px solid color-mix(in srgb,var(--primary,var(--oasis-accent)) 64%,transparent);outline-offset:1px}
.oasis-tb-kbd{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 6px;border-radius:999px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);font:inherit;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background 120ms ease,color 120ms ease,border-color 120ms ease}
.oasis-tb-kbd:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg);border-color:var(--oasis-border)}
.oasis-tb-kbd[data-open="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent)}
.oasis-tb-dot{width:6px;height:6px;border-radius:50%;background:var(--oasis-accent);flex-shrink:0}
.oasis-tb-dot[data-st="working"]{background:var(--success,#10b981)}
.oasis-tb-dot[data-st="waiting"]{background:var(--warning,#f59e0b)}
`;

function resolveAmbientStatus(s: StageState): 'idle' | 'working' | 'waiting' {
  if (s.activeConversation?.isWaitingUser || s.overview?.orbMode === 'breathing') return 'waiting';
  if (s.activeConversation?.isActive || (s.overview?.orbMode && s.overview.orbMode !== 'idle' && s.overview.orbMode !== 'done')) {
    return 'working';
  }
  return 'idle';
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
  let pillMount: ShadowMountHandle | null = null;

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
          title={ctx.t('oasis.tagline')}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (ctx.isNativePageOpen()) ctx.closeNativePage();
            else ctx.openNativePage('overview');
          }}
        >
          <span class="oasis-nav-orb" data-st={status} aria-hidden="true" />
          <span class="oasis-nav-label">{ctx.t('oasis.brand')}</span>
          <span class="oasis-nav-badge">{ctx.t(`oasis.scene.${s.config.scene}`)}</span>
        </button>,
        navMount.container,
      );
    } else if (navMount) {
      render(null, navMount.container);
      navMount.dispose();
      navMount = null;
    }

    // 2. Compact Titlebar Quick Pill right next to [data-testid="toggle-overview-panel"]
    const toggleBtn = ctx.doc.querySelector('[data-testid="toggle-overview-panel"]') as HTMLElement | null;
    const tbParent = toggleBtn?.parentElement ?? null;
    if (tbParent && toggleBtn) {
      if (!pillMount || !pillMount.host.isConnected || pillMount.host.parentElement !== tbParent) {
        pillMount?.dispose();
        pillMount = ctx.anchors.mountShadowHost('titlebar-quick-pill', tbParent, {
          css: TITLEBAR_PILL_CSS,
          insertBefore: toggleBtn,
        });
      }
      applyShadowScheme(pillMount.host, isDark);
      render(
        <div class="oasis-tb-group">
          <button
            type="button"
            class="oasis-tb-pill"
            data-open={ctx.isPopoverOpen() || active ? '1' : '0'}
            title={`${ctx.t('oasis.stage.quickControls')} · Shift+Click: ${ctx.t('oasis.brand')}`}
            onClick={(e) => {
              e.stopPropagation();
              if (e.shiftKey) ctx.openNativePage('overview');
              else ctx.togglePopover(pillMount?.host ?? null);
            }}
          >
            <span class="oasis-tb-dot" data-st={status} aria-hidden="true" />
            <span>{ctx.t(`oasis.scene.${s.config.scene}`)}</span>
          </button>
          <button
            type="button"
            class="oasis-tb-kbd"
            data-open={ctx.isCommandPaletteOpen() ? '1' : '0'}
            title={`${ctx.t('oasis.palette.placeholder')} (Alt+Shift+K)`}
            onClick={(e) => { e.stopPropagation(); ctx.toggleCommandPalette(); }}
          >
            ⌘K
          </button>
        </div>,
        pillMount.container,
      );
    } else if (pillMount) {
      render(null, pillMount.container);
      pillMount.dispose();
      pillMount = null;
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
      if (pillMount) {
        render(null, pillMount.container);
        pillMount.dispose();
        pillMount = null;
      }
    },
  };
}
