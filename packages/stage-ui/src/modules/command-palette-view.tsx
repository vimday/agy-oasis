import { IconMute, IconPane, IconSpark, IconVolume, sceneArt, STUDIO_PAGE_ICONS } from '@agy-oasis/studio-ui/chrome';
import { getPresetMeta } from '@agy-oasis/theme-engine';
import { FLOATING_Z_INDEX } from '../floating-layer.js';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';
import type { CommandPaletteItem } from './command-palette-actions.js';
import { isStageVisualSuppressed } from './composer-stage.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

export const COMMAND_PALETTE_CSS = `
:host{all:initial}
${SHADOW_POLARITY_CSS}
:host{font-family:var(--oasis-font)}
@keyframes oasisCpIn{from{opacity:.86;transform:translateY(-2px)}to{opacity:1;transform:none}}
.oasis-cp-backdrop{position:fixed;inset:0;z-index:${FLOATING_Z_INDEX.commandPalette};background:var(--oasis-scrim);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:flex;align-items:flex-start;justify-content:center;padding-top:12vh;box-sizing:border-box}
.oasis-cp-dialog{width:min(560px,calc(100vw - 24px));max-height:74vh;display:flex;flex-direction:column;border-radius:var(--oasis-r-xl,14px);background:var(--oasis-pop-bg);backdrop-filter:var(--oasis-pop-filter);-webkit-backdrop-filter:var(--oasis-pop-filter);color:var(--oasis-fg);border:1px solid var(--oasis-border);box-shadow:var(--oasis-hi-edge),var(--oasis-shadow);overflow:hidden;animation:oasisCpIn var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-cp-input-row,.oasis-cp-foot{display:flex;align-items:center;gap:10px;padding:14px 16px}
.oasis-cp-input-row{border-bottom:1px solid var(--oasis-border-soft)}
.oasis-cp-glyph{width:17px;height:17px;color:var(--oasis-accent)}
.oasis-cp-input{flex:1;min-width:0;border:0;background:transparent;color:var(--oasis-fg);font:inherit;font-size:14px;outline:none;caret-color:var(--oasis-accent)}
.oasis-cp-input::placeholder{color:var(--oasis-muted)}
.oasis-cp-clear{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:999px;background:var(--oasis-ctrl-bg);color:var(--oasis-muted);font:inherit;font-size:13px;line-height:1;cursor:pointer;transition:background var(--oasis-motion-press) var(--oasis-motion-ease),color var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-cp-clear:hover{background:var(--oasis-ctrl-hover);color:var(--oasis-fg)}
.oasis-cp-kbd{padding:2px 6px;border-radius:5px;border:1px solid var(--oasis-border);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);font-family:var(--oasis-mono);font-size:10.5px;font-weight:500;box-shadow:inset 0 -1px 0 var(--oasis-border)}
button.oasis-cp-kbd{cursor:pointer}
button.oasis-cp-kbd:hover{background:var(--oasis-ctrl-hover)}
.oasis-cp-list{overscroll-behavior:contain;overflow-y:auto;padding:6px 7px;scrollbar-width:thin;scroll-padding-top:30px}
.oasis-cp-group{font-size:11px;font-weight:500;letter-spacing:.01em;color:var(--oasis-muted);padding:10px 11px 5px}
.oasis-cp-item{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;min-height:36px;border-radius:8px;border:none;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:start;cursor:pointer;transition:background-color var(--oasis-motion-press) var(--oasis-motion-ease),box-shadow var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-cp-item[aria-disabled=true]{cursor:default;color:var(--oasis-muted)}
.oasis-cp-item[aria-selected=true]{background:color-mix(in srgb,var(--oasis-accent) 10%,color-mix(in srgb,var(--oasis-fg) 6%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--oasis-accent) 22%,var(--oasis-border-soft))}
.oasis-cp-icon{display:grid;place-items:center;flex:0 0 20px;color:var(--oasis-muted)}
[aria-selected=true] .oasis-cp-icon,.oasis-cp-check{color:var(--oasis-accent)}
.oasis-cp-chip{display:grid;place-items:center;width:18px;height:18px;border-radius:6px;box-shadow:inset 0 0 0 1px var(--oasis-border)}
.oasis-cp-chip:after{content:'';background:currentColor;width:8px;height:8px;border-radius:50%}
.oasis-cp-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.oasis-cp-sub{font-size:11.5px;color:var(--oasis-muted)}
.oasis-cp-item :is(.oasis-cp-sub,.oasis-cp-kbd){max-width:38%;overflow-wrap:anywhere;text-align:end}
.oasis-cp-item[data-mode-row]{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:2px 12px}
.oasis-cp-item[data-mode-row] .oasis-cp-icon{grid-area:1 / 1 / 3 / 2}
.oasis-cp-icon img{border-radius:6px;object-fit:cover}
.oasis-cp-item[data-mode-row] .oasis-cp-label{grid-area:1 / 2;font-weight:600}
.oasis-cp-item[data-mode-row] .oasis-cp-sub{grid-area:2 / 2;text-align:start;max-width:none}
.oasis-cp-item[data-mode-row] .oasis-cp-check{grid-area:1 / 3 / 3 / 4}
.oasis-cp-empty{padding:26px 14px;text-align:center;color:var(--oasis-muted);font-size:13px}
.oasis-cp-foot{justify-content:space-between;padding-block:9px;border-top:1px solid var(--oasis-border-soft);font-size:11px;color:var(--oasis-muted);font-variant-numeric:tabular-nums}
@media(max-width:430px){.oasis-cp-item{gap:6px;padding-inline:6px}.oasis-cp-item .oasis-cp-kbd{display:none}.oasis-cp-label{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.oasis-cp-foot{font-size:10.5px}.oasis-cp-input-row{padding:10px}}
@media(forced-colors:active){.oasis-cp-item[aria-selected=true]{outline:1px solid Highlight}}
@media(prefers-reduced-motion:reduce){.oasis-cp-dialog{animation:none}.oasis-cp-item,.oasis-cp-clear{transition:none}}
`;

const paths: Record<string, string> = {
  recap: 'M5 4V2h8v10h-2M3 5h7v9H3z',
  compact: 'M2 2l4 4M2 6h4V2M14 14l-4-4m4 0h-4v4',
  exportMd: 'M8 2v8M5 7l3 3 3-3M2 11v3h12v-3',
  conv: 'M2 3h12v8H7l-4 3v-3H2z',
  track: 'M6 11V4l7-2v8M6 11a2.2 2 0 1 1-4.4 0 2.2 2 0 1 1 4.4 0M13 10a2.2 2 0 1 1-4.4 0 2.2 2 0 1 1 4.4 0',
  melody: 'M2 8a5 5 0 0 1 5-5h6l-2-2M14 8a5 5 0 0 1-5 5H3l2 2M11 5l2-2M5 11l-2 2',
  piano: 'M1.5 3.5h13v9h-13zM5.5 4v8M10.5 4v8',
  vis: 'M2 7v2m3-5v8m3-10v12m3-9v6m3-4v2',
};

function PaletteIcon({ id, unmuteAction, scheme, artTheme }: {
  id: string; unmuteAction: boolean; scheme: 'dark' | 'light';
  artTheme?: { bg0: string; bg1: string; well: string; ink: string; mut: string; ac: string };
}) {
  const [kind, name] = id.split(':');
  if (kind === 'scene' && (name === 'zen' || name === 'studio' || name === 'stage')) {
    return <img width="44" height="30" src={sceneArt(name, scheme, artTheme)} alt="" draggable={false} />;
  }
  if (kind === 'theme' && name !== 'native') {
    const meta = getPresetMeta(name);
    const preview = scheme === 'dark' && meta.previewDark ? meta.previewDark : meta.preview;
    return <span class="oasis-cp-chip" style={{ background: preview.s1, color: preview.primary }} />;
  }
  const Icon = kind === 'tab' ? STUDIO_PAGE_ICONS[name as keyof typeof STUDIO_PAGE_ICONS]
    : kind === 'audio' ? (unmuteAction ? IconVolume : IconMute)
    : id === 'action:controls' ? STUDIO_PAGE_ICONS.general
    : id === 'action:sidecar' ? IconPane : kind === 'theme' ? STUDIO_PAGE_ICONS.atelier : null;
  if (Icon) return <Icon size={16} />;
  const path = paths[kind === 'action' ? name : kind];
  return path ? (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">
      <path d={path} />
    </svg>
  ) : <IconSpark size={16} />;
}

export function CommandPaletteView({
  query, items, selectedIdx, ctx, inputRef, onQuery, onSelectIdx, onRun, onClose,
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
  const state = ctx.getState();
  const tok = state.config.theme.applyToHost ? state.compiledTheme?.tokens : undefined;
  const artTheme = tok ? { bg0: tok.surfaces.s2, bg1: tok.surfaces.s1, well: tok.surfaces.s0, ink: tok.inks.foreground, mut: tok.inks.mutedForeground, ac: tok.accent.primary } : undefined;
  const unmuteAction = !isStageVisualSuppressed(state) && (state.config.sensory.muted || state.config.sensory.acousticEngine === 'off');
  const current = items[selectedIdx];
  const sections: { title: string; start: number; rows: CommandPaletteItem[] }[] = [];
  items.forEach((item, index) => {
    if (sections.at(-1)?.title !== item.group) sections.push({ title: item.group, start: index, rows: [] });
    sections.at(-1)!.rows.push(item);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229 || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!['Escape', 'ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && current && !current.disabled && !e.repeat && !e.shiftKey) onRun(current);
    if (items.length && e.key === 'ArrowDown') onSelectIdx(current ? (selectedIdx + 1) % items.length : 0, true);
    if (items.length && e.key === 'ArrowUp') onSelectIdx((current && selectedIdx > 0 ? selectedIdx : items.length) - 1, true);
  };

  return (
    <div class="oasis-cp-backdrop" onKeyDown={onKeyDown}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="oasis-cp-dialog" role="dialog" aria-modal="true" aria-label={t('oasis.brand')}
        onMouseDown={(e) => { if ((e.target as Element | null)?.tagName !== 'INPUT') e.preventDefault(); }}>
        <div class="oasis-cp-input-row">
          <svg class="oasis-cp-glyph" viewBox="0 0 16 16" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.5">
            <circle cx="7" cy="7" r="4.6" /><path d="M10.5 10.5L14 14" stroke-linecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            class="oasis-cp-input"
            role="combobox"
            aria-expanded={items.length > 0 ? 'true' : 'false'}
            aria-controls={items.length > 0 ? 'oasis-cp-listbox' : undefined}
            aria-describedby="oasis-cp-hint"
            aria-label={t('oasis.palette.placeholder')}
            aria-autocomplete="list"
            autoComplete="off"
            spellcheck={false}
            aria-activedescendant={current ? `oasis-cp-opt-${selectedIdx}` : undefined}
            placeholder={t('oasis.palette.placeholder')}
            value={query}
            onInput={(e) => onQuery(e.currentTarget.value)}
          />
          {query && (
            <button class="oasis-cp-clear" type="button" aria-label={t('oasis.action.clear') || t('oasis.action.close')}
              tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => onQuery('')}>×</button>
          )}
          <button class="oasis-cp-kbd" type="button" aria-label={t('oasis.action.close')} aria-keyshortcuts="Escape"
            tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={onClose}>Esc</button>
        </div>

        {items.length > 0 && (
        <div id="oasis-cp-listbox" class="oasis-cp-list" role="listbox" aria-label={t('oasis.brand')} onMouseDown={(e) => e.preventDefault()}>
          {sections.map(({ title, start, rows }) => (
            <div key={title} role="group" aria-label={title}>
              <div class="oasis-cp-group" aria-hidden="true">{title}</div>
              {rows.map((item, offset) => {
                const idx = start + offset;
                return (
                  <button key={item.id} id={`oasis-cp-opt-${idx}`} type="button" role="option" tabIndex={-1}
                    class="oasis-cp-item" data-mode-row={item.id.startsWith('scene:') || undefined} aria-selected={idx === selectedIdx} aria-current={item.active || undefined}
                    title={item.label} aria-disabled={item.disabled || undefined}
                    onMouseMove={(e) => { if (idx !== selectedIdx && (e.movementX || e.movementY)) onSelectIdx(idx); }}
                    onClick={() => { if (!item.disabled) onRun(item); }}>
                    <span class="oasis-cp-icon" aria-hidden="true"><PaletteIcon id={item.id} unmuteAction={unmuteAction} scheme={ctx.isDark() ? 'dark' : 'light'} artTheme={artTheme} /></span>
                    <span class="oasis-cp-label">{item.label}</span>
                    {item.active && <span class="oasis-cp-check" aria-hidden="true">✓</span>}
                    {item.subtitle && <span class="oasis-cp-sub">{item.subtitle}</span>}
                    {item.badge && <span class="oasis-cp-kbd">{IS_MAC ? item.badge.replace('Alt+Shift+', '⌥⇧') : item.badge}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        )}
        {!items.length && <div role="status" class="oasis-cp-empty">{t('oasis.palette.empty')}</div>}
        <div class="oasis-cp-foot">
          <span id="oasis-cp-hint">{t('oasis.palette.hint')}</span>
          {!!items.length && <span aria-hidden="true">{current ? selectedIdx + 1 : '–'} / {items.length}</span>}
        </div>
      </div>
    </div>
  );
}
