import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
const PALETTE_SHORTCUT_LABEL = IS_MAC ? '⌥⇧K' : 'Alt+Shift+K';

const SIDEBAR_NAV_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:block;width:100%;font-family:inherit}
.oasis-nav-item{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:6px 10px;border:0;border-radius:var(--oasis-r-md,7px);background:transparent;color:var(--sidebar-foreground,var(--oasis-fg));font:inherit;font-size:13.5px;font-weight:450;cursor:pointer;text-align:left;transition:background .14s,color .14s}
.oasis-nav-item:hover{background:var(--sidebar-muted,var(--oasis-ctrl-bg));color:var(--oasis-fg)}
.oasis-nav-item[data-active="1"]{font-weight:600;background:linear-gradient(90deg,color-mix(in srgb,var(--oasis-accent) 16%,transparent),color-mix(in srgb,var(--oasis-accent) 4%,transparent) 78%);box-shadow:inset 2px 0 0 var(--oasis-accent)}
.oasis-nav-item:focus-visible{outline:2px solid color-mix(in srgb,var(--oasis-accent) 64%,transparent);outline-offset:-1px}
.oasis-nav-item:active{transform:scale(.995)}
.oasis-nav-icon{width:16px;height:16px;flex-shrink:0;opacity:.96;filter:drop-shadow(0 0 2.5px rgba(56,189,248,.28));transition:filter .2s,transform .2s,opacity .2s}
.oasis-nav-item:hover .oasis-nav-icon{opacity:1;filter:drop-shadow(0 0 4.5px rgba(167,139,250,.48));transform:scale(1.04)}
.oasis-nav-item[data-active="1"] .oasis-nav-icon{opacity:1;filter:drop-shadow(0 0 5px rgba(56,189,248,.52))}
.oasis-nav-icon[data-st="working"]{opacity:1;filter:drop-shadow(0 0 4.5px rgba(56,189,248,.52)) brightness(1.05)}
.oasis-nav-icon[data-st="waiting"]{opacity:1;filter:drop-shadow(0 0 4.5px rgba(245,158,11,.5)) saturate(1.12)}
.oasis-nav-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.oasis-nav-item,.oasis-nav-icon{transition:none}}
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
        if (navMount) { render(null, navMount.container); navMount.dispose(); }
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
          <svg
            class="oasis-nav-icon"
            data-st={status}
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="oasis-sb-ring" x1="12%" y1="82%" x2="88%" y2="18%">
                <stop offset="0%" stop-color={isDark ? '#22D3EE' : '#0891B2'} />
                <stop offset="55%" stop-color={isDark ? '#60A5FA' : '#2563EB'} />
                <stop offset="100%" stop-color={isDark ? '#A78BFA' : '#7C3AED'} />
              </linearGradient>
            </defs>
            <path d="M19.8 10.2a8 8 0 1 1-4.8-5.6" stroke="url(#oasis-sb-ring)" stroke-width="1.95" />
            <path d="M4.2 15.6C7 16.5 11.4 15.3 15.2 13c2.5-1.5 4.2-3.2 4.9-4.5" stroke="url(#oasis-sb-ring)" stroke-width="1.85" />
            <circle cx="18.4" cy="5.6" r="1.5" fill={isDark ? '#67E8F9' : '#0891B2'} />
          </svg>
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
        if (commandMount) { render(null, commandMount.container); commandMount.dispose(); }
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

  const onRemountCheck = (ctx: StageRuntimeContext) => {
    const navTarget = findSidebarNavInsertion(ctx.doc);
    const navOk = navTarget
      ? Boolean(navMount?.host.isConnected && navMount.host.parentElement === navTarget.parent)
      : !navMount;
    const tbParent = (ctx.doc.querySelector('[data-testid="toggle-overview-panel"]') as HTMLElement | null)?.parentElement ?? null;
    const cmdOk = tbParent
      ? Boolean(commandMount?.host.isConnected && commandMount.host.parentElement === tbParent)
      : !commandMount;
    if (navOk && cmdOk) return;
    paint(ctx);
  };

  return {
    id: 'sidebarNav',
    shouldEnable: (s) => s.config.composer.showSidebarNavEntry !== false,
    mount: paint,
    update: paint,
    onRemountCheck,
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
