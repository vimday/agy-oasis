// The popover, sidecar and full page use the same selector and keyboard model.
export const SCENE_PICKER_STYLES = `
.oasis-scene-picker {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(10px,1.5cqi,16px);
  min-width: 0; overflow-wrap: break-word; container: modes / inline-size;
}
.oasis-scene-picker button[data-scene] {
  min-width: 0; appearance: none; display: grid; grid-template-rows: auto 1fr; grid-template-columns: minmax(0,1fr);
  position: relative; cursor: pointer; border-radius: var(--oasis-r-xl, 14px); padding: 0; overflow: hidden; text-align: start;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s1); color: var(--oasis-fg);
  box-shadow: var(--oasis-card-shadow, inset 0 1px 0 rgba(255,255,255,0.045));
  font: 400 12px/1.45 var(--oasis-font,system-ui);
  transition: transform 150ms var(--oasis-ease, ease), border-color 150ms var(--oasis-ease, ease), background-color 150ms var(--oasis-ease, ease), box-shadow 150ms var(--oasis-ease, ease);
}
.oasis-mode-art {
  width: 100%; height: auto; display: block; aspect-ratio: 32 / 15; object-fit: cover;
  border-bottom: 1px solid var(--oasis-b1);
}
.oasis-mode-copy { padding: clamp(12px,1.7cqi,16px); display: flex; flex-direction: column; gap: 4px; }
.oasis-mode-label { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
.oasis-mode-title { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.oasis-mode-title svg { color: var(--oasis-fg3); opacity: .72; }
.oasis-mode-label strong {
  font: 600 clamp(14px,2.1cqi,18px)/1.2 var(--oasis-font,system-ui); letter-spacing: -.025em; color: var(--oasis-fg);
}
.oasis-mode-sub { font-size: 11.5px; font-weight: 500; color: var(--oasis-fg3); line-height: 1.3; }
.oasis-mode-detail { color: var(--oasis-fg2); font-size: 12px; line-height: 1.45; margin-top: 2px; text-wrap: pretty; }
.oasis-mode-check {
  display: inline-grid; place-items: center; flex-shrink: 0; border-radius: 50%;
  width: 16px; height: 16px; opacity: 0; color: var(--oasis-accent);
  border: 1px solid var(--oasis-b2); background: transparent;
  transition: opacity 140ms var(--oasis-ease, ease), background-color 140ms var(--oasis-ease, ease), border-color 140ms var(--oasis-ease, ease);
}
.oasis-scene-picker button[data-scene]:enabled:hover {
  transform: translateY(-1px);
  border-color: var(--oasis-b2);
  background: color-mix(in srgb, var(--oasis-fg) 2.2%, var(--oasis-s1));
}
.oasis-scene-picker button[data-scene]:enabled:is(:hover, :focus-visible) .oasis-mode-check {
  opacity: .55; border-color: var(--oasis-b2);
}
.oasis-scene-picker button[data-scene][aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--oasis-accent) 76%, transparent);
  background: color-mix(in srgb, var(--oasis-accent) 5%, var(--oasis-s1));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--oasis-accent) 26%, transparent), 0 0 0 1px color-mix(in srgb, var(--oasis-accent) 22%, transparent), 0 6px 18px -10px color-mix(in srgb, var(--oasis-accent) 32%, transparent);
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-check {
  opacity: 1; background: var(--oasis-accent); color: var(--oasis-accent-fg); border-color: transparent;
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-sub { color: var(--oasis-fg2); }
.oasis-scene-picker button[data-scene]:focus-visible,
.oasis-scene-picker button[data-scene]:enabled:focus-visible,
.oasis-scene-picker button[data-scene][aria-pressed="true"]:focus-visible {
  outline: none; border-color: var(--oasis-accent);
  box-shadow: var(--oasis-focus-ring, 0 0 0 1px var(--oasis-accent), 0 0 0 4px color-mix(in srgb, var(--oasis-accent) 16%, transparent));
}
@container modes (max-width: 570px) {
  .oasis-scene-picker button[data-scene] {
    grid-column: 1 / -1; grid-template-columns: clamp(64px,24cqi,124px) minmax(0,1fr); grid-template-rows: auto;
    align-items: center; padding: 8px 10px 8px 8px; gap: clamp(8px,3cqi,14px); border-radius: var(--oasis-r-lg, 12px);
  }
  .oasis-mode-art {
    border-radius: 7px; height: clamp(48px,14cqi,64px); aspect-ratio: auto;
    border: 1px solid var(--oasis-b1);
  }
  .oasis-mode-label strong { font-size: 14px; letter-spacing: -.02em; }
  .oasis-mode-copy { padding: 0; gap: 2px; }
  .oasis-mode-detail { font-size: 12px; line-height: 1.4; margin-top: 2px; }
}
@container modes (max-width: 260px) {
  .oasis-scene-picker button[data-scene] { grid-template-columns: 52px minmax(0,1fr); }
  .oasis-mode-art { height: 46px; }
}
@media (forced-colors:active) { .oasis-scene-picker button[aria-pressed="true"] { outline: 2px solid Highlight; } }
`;
