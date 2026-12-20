import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';
import type { CommandPaletteItem } from './command-palette-actions.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
const PALETTE_SHORTCUT_LABEL = IS_MAC ? '⌥⇧K' : 'Alt+Shift+K';

export const COMMAND_PALETTE_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
@keyframes oasisCpBackdrop{from{opacity:0}to{opacity:1}}
@keyframes oasisCpIn{from{opacity:0;transform:translateY(-6px) scale(.985)}to{opacity:1;transform:none}}
.oasis-cp-backdrop{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.commandPalette};background:radial-gradient(120% 80% at 50% 0%,rgba(6,8,14,.28),rgba(6,8,14,.5));backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-start;justify-content:center;padding-top:13vh;box-sizing:border-box;animation:oasisCpBackdrop 140ms ease}
.oasis-cp-dialog{width:min(560px,calc(100vw - 24px));max-height:70vh;display:flex;flex-direction:column;border-radius:15px;background:linear-gradient(180deg,color-mix(in srgb,var(--oasis-fg) 4%,var(--oasis-glass-bg)),var(--oasis-glass-bg) 42%);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow),0 28px 80px -30px rgba(0,0,0,.6);overflow:hidden;animation:oasisCpIn 160ms cubic-bezier(.2,.8,.2,1)}
.oasis-cp-input-row{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--oasis-border-soft)}
.oasis-cp-glyph{width:15px;height:15px;color:var(--oasis-muted);flex-shrink:0;opacity:.85}
.oasis-cp-input{flex:1;min-width:0;border:0;background:transparent;color:var(--oasis-fg);font:inherit;font-size:13.5px;outline:none;letter-spacing:-.005em}
.oasis-cp-input::placeholder{color:var(--oasis-muted)}
.oasis-cp-kbd{display:inline-flex;align-items:center;padding:2px 6px;border-radius:5px;border:1px solid var(--oasis-border-soft);border-bottom-color:var(--oasis-border);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);font-size:10.5px;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.oasis-cp-list{flex:1;overscroll-behavior:contain;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:2px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--oasis-fg) 16%,transparent) transparent}
.oasis-cp-list::-webkit-scrollbar{width:7px}
.oasis-cp-list::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--oasis-fg) 16%,transparent);border-radius:999px;border:2px solid transparent;background-clip:content-box}
.oasis-cp-item{flex:none;position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;padding:8px 10px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--oasis-fg);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;transition:background 100ms ease,border-color 100ms ease,color 100ms ease}
.oasis-cp-item[data-selected="1"],.oasis-cp-item:focus-visible{background:color-mix(in srgb,var(--oasis-accent) 12%,transparent);color:var(--oasis-fg);box-shadow:inset 2px 0 0 var(--oasis-accent);outline:none}
.oasis-cp-item-main{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
.oasis-cp-item-lbl{font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-cp-item-sub{font-size:11px;color:var(--oasis-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-cp-meta{display:inline-flex;max-width:54%;align-items:center;gap:5px;flex-shrink:0}
.oasis-cp-grp{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10.5px;color:var(--oasis-muted);padding:1px 7px;border-radius:999px;background:var(--oasis-ctrl-bg);border:1px solid var(--oasis-border-soft)}
.oasis-cp-dot{width:6px;height:6px;border-radius:50%;background:var(--primary,var(--oasis-accent));box-shadow:0 0 8px color-mix(in srgb,var(--primary,var(--oasis-accent)) 70%,transparent)}
.oasis-cp-empty{padding:26px 14px;text-align:center;color:var(--oasis-muted);font-size:12px}
.oasis-cp-foot{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--oasis-border-soft);font-size:10.5px;color:var(--oasis-muted);background:color-mix(in srgb,var(--oasis-fg) 1.5%,transparent)}
@media (max-width:430px){.oasis-cp-kbd+.oasis-cp-grp,.oasis-cp-foot span+span{display:none}}
@media (forced-colors:active){.oasis-cp-item[data-selected="1"]{outline:1px solid Highlight}}
@media (prefers-reduced-motion:reduce){.oasis-cp-backdrop,.oasis-cp-dialog,.oasis-cp-dialog *{transition:none!important;animation:none!important}}
`;

export function CommandPaletteView({
  query,
  items,
  selectedIdx,
  ctx,
  inputRef,
  onQuery,
  onSelectIdx,
  onRun,
  onClose,
}: {
  query: string;
  items: readonly CommandPaletteItem[];
  selectedIdx: number;
  ctx: StageRuntimeContext;
  inputRef: (el: HTMLInputElement | null) => void;
  onQuery: (next: string) => void;
  onSelectIdx: (idx: number, reveal?: boolean) => void;
  onRun: (item: CommandPaletteItem) => void;
  onClose: () => void;
}) {
  const t = ctx.t;
  const clamped = items.length > 0 ? Math.max(0, Math.min(items.length - 1, selectedIdx)) : -1;
  const activeId = clamped >= 0 ? `oasis-cp-opt-${clamped}` : undefined;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown' && items.length > 0) {
      e.preventDefault();
      onSelectIdx((clamped + 1) % items.length, true);
    } else if (e.key === 'ArrowUp' && items.length > 0) {
      e.preventDefault();
      onSelectIdx((clamped - 1 + items.length) % items.length, true);
    } else if (e.key === 'Enter' && clamped >= 0 && items[clamped]) {
      e.preventDefault();
      onRun(items[clamped]);
    } else if (e.key === 'Tab') {
      // The combobox owns the focus and points to the selected option.
      e.preventDefault();
    }
  };

  return (
    <div
      class="oasis-cp-backdrop"
      onKeyDown={onKeyDown}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div class="oasis-cp-dialog" role="dialog" aria-modal="true" aria-label={t('oasis.brand')}>
        <div class="oasis-cp-input-row">
          <svg class="oasis-cp-glyph" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.6" stroke="currentColor" stroke-width="1.5" /><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
          <input
            ref={inputRef}
            type="text"
            class="oasis-cp-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="oasis-cp-listbox"
            aria-label={t('oasis.palette.placeholder')}
            aria-autocomplete="list"
            autoComplete="off"
            spellcheck={false}
            aria-activedescendant={activeId}
            placeholder={t('oasis.palette.placeholder')}
            value={query}
            onInput={(e) => onQuery(e.currentTarget.value)}
          />
          <span class="oasis-cp-kbd">Esc</span>
        </div>

        <div id="oasis-cp-listbox" class="oasis-cp-list" role="listbox" aria-label={t('oasis.brand')}>
          {items.length === 0 ? (
            <div class="oasis-cp-empty">{t('oasis.palette.empty')}</div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                id={`oasis-cp-opt-${idx}`}
                type="button"
                role="option"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                aria-selected={idx === clamped ? 'true' : 'false'}
                class="oasis-cp-item"
                data-selected={idx === clamped ? '1' : '0'}
                onMouseMove={() => { if (idx !== clamped) onSelectIdx(idx); }}
                onClick={() => onRun(item)}
              >
                <span class="oasis-cp-item-main">
                  <span class="oasis-cp-item-lbl">{item.label}</span>
                  {item.subtitle && <span class="oasis-cp-item-sub">{item.subtitle}</span>}
                </span>
                <span class="oasis-cp-meta">
                  {item.active && <span class="oasis-cp-dot" aria-hidden="true" />}
                  {item.badge && <span class="oasis-cp-kbd">{item.badge}</span>}
                  <span class="oasis-cp-grp">{item.group}</span>
                </span>
              </button>
            ))
          )}
        </div>

        <div class="oasis-cp-foot">
          <span>{t('oasis.palette.hint')}</span>
          <span>{PALETTE_SHORTCUT_LABEL}</span>
        </div>
      </div>
    </div>
  );
}
