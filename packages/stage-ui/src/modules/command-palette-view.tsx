import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';
import type { CommandPaletteItem } from './command-palette-actions.js';

export const COMMAND_PALETTE_CSS = `
:host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
${SHADOW_POLARITY_CSS}
.oasis-cp-backdrop{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.commandPalette};background:rgba(6,8,14,.38);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:flex;align-items:flex-start;justify-content:center;padding-top:13vh;box-sizing:border-box}
.oasis-cp-dialog{width:min(560px,calc(100vw - 24px));max-height:70vh;display:flex;flex-direction:column;border-radius:14px;background:var(--oasis-glass-bg);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);overflow:hidden}
.oasis-cp-input-row{display:flex;align-items:center;gap:8px;padding:11px 14px;border-bottom:1px solid var(--oasis-border-soft)}
.oasis-cp-input{flex:1;min-width:0;border:0;background:transparent;color:var(--oasis-fg);font:inherit;font-size:13.5px;outline:none}
.oasis-cp-input::placeholder{color:var(--oasis-muted)}
.oasis-cp-kbd{padding:2px 6px;border-radius:5px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);font-size:10.5px;font-weight:600}
.oasis-cp-list{flex:1;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:2px}
.oasis-cp-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--oasis-fg);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;transition:background 100ms ease,border-color 100ms ease,color 100ms ease}
.oasis-cp-item[data-selected="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 16%,transparent);color:var(--primary,var(--oasis-accent));border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 34%,transparent)}
.oasis-cp-item-main{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
.oasis-cp-item-lbl{font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-cp-item-sub{font-size:11px;color:var(--oasis-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-cp-meta{display:inline-flex;align-items:center;gap:5px;flex-shrink:0}
.oasis-cp-grp{font-size:10.5px;color:var(--oasis-muted);padding:1px 6px;border-radius:999px;background:var(--oasis-ctrl-bg)}
.oasis-cp-dot{width:6px;height:6px;border-radius:50%;background:var(--primary,var(--oasis-accent))}
.oasis-cp-empty{padding:22px 14px;text-align:center;color:var(--oasis-muted);font-size:12px}
.oasis-cp-foot{display:flex;align-items:center;justify-content:space-between;padding:7px 14px;border-top:1px solid var(--oasis-border-soft);font-size:10.5px;color:var(--oasis-muted)}
@media (prefers-reduced-motion:reduce){.oasis-cp-dialog *{transition:none!important}}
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
  onSelectIdx: (idx: number) => void;
  onRun: (item: CommandPaletteItem) => void;
  onClose: () => void;
}) {
  const t = ctx.t;
  const clamped = items.length > 0 ? Math.max(0, Math.min(items.length - 1, selectedIdx)) : -1;
  const activeId = clamped >= 0 ? `oasis-cp-opt-${clamped}` : undefined;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown' && items.length > 0) {
      e.preventDefault();
      onSelectIdx((clamped + 1) % items.length);
    } else if (e.key === 'ArrowUp' && items.length > 0) {
      e.preventDefault();
      onSelectIdx((clamped - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' && clamped >= 0 && items[clamped]) {
      e.preventDefault();
      onRun(items[clamped]);
    }
  };

  return (
    <div
      class="oasis-cp-backdrop"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div class="oasis-cp-dialog" role="dialog" aria-modal="true" aria-label={t('oasis.brand')}>
        <div class="oasis-cp-input-row">
          <input
            ref={inputRef}
            type="text"
            class="oasis-cp-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="oasis-cp-listbox"
            aria-activedescendant={activeId}
            placeholder={t('oasis.palette.placeholder')}
            value={query}
            onInput={(e) => onQuery(e.currentTarget.value)}
            onKeyDown={onKeyDown}
          />
          <span class="oasis-cp-kbd">Esc</span>
        </div>

        <div id="oasis-cp-listbox" class="oasis-cp-list" role="listbox">
          {items.length === 0 ? (
            <div class="oasis-cp-empty">{t('oasis.palette.empty')}</div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                id={`oasis-cp-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={idx === clamped ? 'true' : 'false'}
                class="oasis-cp-item"
                data-selected={idx === clamped ? '1' : '0'}
                onMouseEnter={() => { if (idx !== clamped) onSelectIdx(idx); }}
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
          <span>Alt+Shift+K</span>
        </div>
      </div>
    </div>
  );
}
