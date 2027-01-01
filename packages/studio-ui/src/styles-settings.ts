export const SETTINGS_STYLES = `
.oasis-main:is(
  [data-section="general"], [data-section="accounts"], [data-section="proxy"],
  [data-section="sync"], [data-section="ai"], [data-section="packs"],
  [data-section="rules"], [data-section="health"]
) .oasis-page { max-width: 780px; }
.oasis-select.sm { min-height: 28px; padding: 3px 26px 3px 8px; font-size: 12px; background-position: right 7px center; }
.oasis-section-eyebrow {
  font: 500 11px/1.35 var(--oasis-font); letter-spacing: .01em; color: var(--oasis-fg3);
}
.oasis-pref-rows { display: flex; flex-direction: column; min-width: 0; }
.oasis-pref-row {
  display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 18px;
  padding: 15px 0; border-top: 1px solid color-mix(in srgb, var(--oasis-b1) 75%, transparent); min-width: 0;
  transition: opacity 140ms var(--oasis-ease), background-color 140ms var(--oasis-ease);
}
label.oasis-pref-row { cursor: pointer; margin-inline: -10px; padding-inline: 10px; border-radius: 10px; }
label.oasis-pref-row:hover:not([data-disabled="true"]):not(:has(input:disabled)) {
  background: color-mix(in srgb, var(--oasis-fg) 3.4%, transparent);
}
label.oasis-pref-row:has(input:disabled) { cursor: not-allowed; }
.oasis-pref-row:first-child { border-top: 0; padding-top: 2px; }
.oasis-pref-row:last-child { padding-bottom: 2px; }
.oasis-pref-row[data-disabled="true"] { opacity: .48; }
.oasis-pref-row[data-sub="true"] {
  margin-inline-start: 12px; margin-inline-end: -10px; padding-inline-start: 12px;
  border-radius: 0 10px 10px 0;
  border-top-style: dashed; border-left: 2px solid var(--oasis-b2);
}
.oasis-pref-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.oasis-pref-title { font-size: 13px; font-weight: 500; color: var(--oasis-fg); line-height: 1.35; }
.oasis-pref-desc { font-size: 12px; line-height: 1.4; color: var(--oasis-fg3); }
.oasis-pref-row .oasis-select { width: auto; min-width: min(100%, 248px); max-width: 100%; flex-shrink: 0; }
.oasis-pref-row .oasis-pref-currency { min-width: 116px; }
.oasis-switch-grid {
  display: grid; gap: 8px 18px; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
}
.oasis-switch-grid .oasis-switch { justify-content: space-between; padding: 4px 0; }
.oasis-empty-box {
  border: 1px dashed var(--oasis-b2); border-radius: var(--oasis-r-lg);
  background: color-mix(in srgb, var(--oasis-fg) 1.5%, var(--oasis-s0));
  padding: 18px 16px; text-align: center; color: var(--oasis-fg3); font-size: 12px; line-height: 1.45;
}
.oasis-empty-box.oasis-col { align-items: center; gap: 8px; }
.oasis-action-bar {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  border-top: 1px solid var(--oasis-b1); padding-top: 12px;
}
.oasis-action-bar-end { margin-inline-start: auto; }
.oasis-diag-gauges { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 11px; }
.oasis-diag-gauges strong { color: var(--oasis-fg2); font-weight: 500; }
.oasis-diag-log {
  display: flex; flex-direction: column; max-height: 220px; overflow-y: auto;
  padding: 6px 12px; border-radius: 10px;
  background: color-mix(in srgb, var(--oasis-fg) 2.8%, transparent); border: 0;
}
.oasis-diag-row { padding: 6px 0; gap: 3px; font-size: 11px; }
.oasis-diag-meta { display: flex; align-items: center; gap: 6px; min-width: 0; }
.oasis-diag-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: var(--oasis-ok); }
.oasis-diag-dot[data-level="warn"] { background: var(--oasis-warn); }
.oasis-diag-dot[data-level="error"] { background: var(--oasis-err); }
.oasis-diag-cat { color: var(--oasis-fg3); font-size: 11px; flex-shrink: 0; }
.oasis-diag-msg { font-size: 11px; }
.oasis-pack-thumb { padding: 4px; flex-shrink: 0; }
.oasis-pack-thumb img { image-rendering: pixelated; border-radius: 4px; display: block; }
.oasis-settings-group {
  display: flex; flex-direction: column; gap: 12px; min-width: 0;
  border: 0; margin: 0; padding: 0;
}
.oasis-settings-group.oasis-grid-2x2 { display: grid; }
.oasis-settings-group + .oasis-settings-group { border-top: 1px solid var(--oasis-b1); padding-top: 14px; }
.oasis-settings-group:disabled :is(input, select, button) { opacity: .62; cursor: wait; }
.oasis-settings-field { display: grid; gap: 5px; color: var(--oasis-fg2); font-size: 12px; font-weight: 500; }
.oasis-settings-field > .oasis-seg { display: flex; width: 100%; }
.oasis-settings-field > .oasis-seg > button { flex: 1; }
.oasis-sheet {
  overflow: auto; max-height: min(52dvh, 470px); border-radius: var(--oasis-r-md);
  border: 1px solid var(--oasis-b1); overscroll-behavior: contain;
}
.oasis-sheet table { border-spacing: 0; border-collapse: separate; }
.oasis-sheet thead th { position: sticky; top: 0; background: var(--oasis-s2); }
.oasis-sheet td, .oasis-sheet th { white-space: pre; overflow-wrap: normal; }
.oasis-sheet tr:hover td { background: var(--oasis-accent-soft); }
.oasis-sheet td, .oasis-sheet th { padding: 7px 10px; border-right: 1px solid var(--oasis-b1); }
.oasis-sheet .oasis-row-number { position: sticky; left: 0; background: var(--oasis-s2); text-align: end; color: var(--oasis-fg3); }
.oasis-sheet thead .oasis-row-number { z-index: 1; }
.oasis-sheet tr:hover .oasis-row-number { background: var(--oasis-s2); }
.oasis-sheet .oasis-row-number, .oasis-sheet th { font-family: var(--oasis-mono); }
.oasis-file-picker { flex: 1; min-width: min(100%, 150px); }
.oasis-file-picker + .oasis-btn { flex-shrink: 0; }
.oasis-recovery-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  padding: 12px 14px; border-radius: var(--oasis-r-lg);
  background: color-mix(in srgb, var(--oasis-warn) 8%, var(--oasis-s1));
  border: 1px solid color-mix(in srgb, var(--oasis-warn) 34%, var(--oasis-b1));
  border-inline-start: 3px solid var(--oasis-warn);
}
.oasis-recovery-meta { display: flex; flex-direction: column; gap: 3px; flex: 1 1 240px; min-width: 0; }
.oasis-recovery-title { font-size: 13px; font-weight: 600; color: var(--oasis-fg); line-height: 1.3; }
.oasis-recovery-desc { font-size: 12px; line-height: 1.45; color: var(--oasis-fg2); }
.oasis-recovery-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; flex-shrink: 0; }
.oasis-recovery-more { margin-inline-start: 8px; border: 0; cursor: pointer; font: 600 11px/1.2 var(--oasis-font); padding: 2px 7px; border-radius: 999px; background: color-mix(in srgb, var(--oasis-warn) 16%, transparent); color: var(--oasis-warn); }
@keyframes oasisSkelPulse { 0%, 100% { opacity: .45; } 50% { opacity: .82; } }
.oasis-boot-skeleton { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 16px; }
.oasis-skel-card { min-height: 152px; border-radius: var(--oasis-r-xl); border: 1px solid var(--oasis-card-border, var(--oasis-b1)); background: var(--oasis-s1); padding: 18px; display: flex; flex-direction: column; gap: 12px; }
.oasis-skel-bar { height: 12px; border-radius: 6px; background: color-mix(in srgb, var(--oasis-fg) 9%, transparent); animation: oasisSkelPulse 1.4s var(--oasis-ease) infinite; }
.oasis-skel-bar.lg { height: 28px; width: 52%; }
.oasis-skel-bar.sm { width: 38%; }
@media (prefers-reduced-motion: reduce) { .oasis-skel-bar { animation: none; opacity: .6; } }
@container content (max-width: 440px) {
  .oasis-recovery-banner { flex-direction: column; align-items: stretch; gap: 10px; }
  .oasis-recovery-actions { justify-content: flex-end; }
  .oasis-pref-row[data-stack="narrow"] { flex-direction: column; align-items: stretch; gap: 8px; }
  .oasis-pref-row .oasis-select { width: 100%; min-width: 0; }
}
@container content (max-width: 360px) {
  .oasis-settings-group .oasis-row > input.oasis-input { flex-basis: 100%; }
}
`;
