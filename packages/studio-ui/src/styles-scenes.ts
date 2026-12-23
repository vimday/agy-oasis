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
  transition: border-color 140ms var(--oasis-ease, ease), background-color 140ms var(--oasis-ease, ease), box-shadow 140ms var(--oasis-ease, ease);
}
.oasis-mode-art {
  width: 100%; height: auto; display: block; aspect-ratio: 32 / 15; object-fit: cover;
  border-bottom: 1px solid var(--oasis-b1);
}
.oasis-mode-copy { padding: clamp(12px,1.7cqi,18px); display: grid; gap: 5px; align-content: start; }
.oasis-mode-label { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 3px 9px; font-weight: 500; }
.oasis-mode-label strong {
  display: inline-flex; gap: 6px; align-items: center;
  font: 600 clamp(15px,2.4cqi,22px)/1.15 var(--oasis-font,system-ui); letter-spacing: -.03em;
}
.oasis-scene-picker [data-scene="zen"] { --mode-ink: #0d6e5b; }
.oasis-scene-picker [data-scene="studio"] { --mode-ink: #22549c; }
.oasis-scene-picker [data-scene="stage"] { --mode-ink: #9d4528; }
[data-oasis-scheme="dark"] .oasis-scene-picker [data-scene="zen"] { --mode-ink: #6fd8b6; }
[data-oasis-scheme="dark"] .oasis-scene-picker [data-scene="studio"] { --mode-ink: #96bef7; }
[data-oasis-scheme="dark"] .oasis-scene-picker [data-scene="stage"] { --mode-ink: #f5ae82; }
.oasis-mode-label > span { color: var(--mode-ink, var(--oasis-fg2)); font-size: 11px; }
.oasis-mode-detail { color: var(--oasis-fg2); text-wrap: pretty; }
.oasis-mode-check {
  display: grid; place-items: center; border-radius: 50%; position: absolute; right: 10px; top: 10px;
  width: 18px; height: 18px; opacity: 0;
  border: 1px solid color-mix(in srgb, var(--oasis-fg) 22%, transparent);
  background: color-mix(in srgb, var(--oasis-s1) 72%, transparent);
  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  transition: opacity 140ms var(--oasis-ease, ease), background-color 140ms var(--oasis-ease, ease), border-color 140ms var(--oasis-ease, ease), box-shadow 140ms var(--oasis-ease, ease);
}
.oasis-scene-picker button[data-scene]:enabled:hover {
  border-color: color-mix(in srgb, var(--oasis-accent) 44%, var(--oasis-b2));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--oasis-fg) 8%, transparent), 0 3px 10px -4px rgba(0, 0, 0, 0.12);
}
.oasis-scene-picker button[data-scene]:enabled:is(:hover, :focus-visible) .oasis-mode-check {
  opacity: 1; border-color: color-mix(in srgb, var(--oasis-accent) 55%, var(--oasis-b2));
}
.oasis-scene-picker button[data-scene][aria-pressed="true"] {
  border-color: var(--oasis-accent);
  background: color-mix(in srgb, var(--oasis-accent) 5.5%, var(--oasis-s1));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--oasis-accent) 30%, transparent), inset 0 1px 0 color-mix(in srgb, var(--oasis-accent) 18%, transparent);
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-check {
  opacity: 1; width: 20px; height: 20px; background: var(--oasis-accent); color: var(--oasis-accent-fg);
  border-color: transparent; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-label strong { color: var(--oasis-accent); }
.oasis-scene-picker button[data-scene]:focus-visible,
.oasis-scene-picker button[data-scene]:enabled:focus-visible,
.oasis-scene-picker button[data-scene][aria-pressed="true"]:focus-visible {
  outline: none; border-color: var(--oasis-accent);
  box-shadow: var(--oasis-focus-ring, 0 0 0 1px var(--oasis-accent), 0 0 0 4px color-mix(in srgb, var(--oasis-accent) 16%, transparent));
}
@container modes (max-width: 570px) {
  .oasis-scene-picker button[data-scene] {
    grid-column: 1 / -1; grid-template-columns: clamp(58px,24cqi,122px) minmax(0,1fr) 18px; grid-template-rows: auto;
    align-items: center; padding: 7px 10px 7px 7px; gap: clamp(7px,3cqi,14px); border-radius: var(--oasis-r-lg, 9px);
  }
  .oasis-mode-art {
    border-radius: 6px; height: clamp(48px,14cqi,64px); aspect-ratio: auto;
    border: 1px solid var(--oasis-b1);
  }
  .oasis-mode-label { font-size: 11px; gap: 2px 7px; justify-content: flex-start; }
  .oasis-mode-label strong { font-size: 15px; letter-spacing: -.025em; }
  .oasis-mode-copy { padding: 0; gap: 4px; }
  .oasis-mode-detail { font-size: 12px; line-height: 1.4; }
  .oasis-mode-check { position: static; width: 16px; height: 16px; }
  .oasis-scene-picker [aria-pressed="true"] .oasis-mode-check { width: 17px; height: 17px; box-shadow: none; }
}
@container modes (max-width: 260px) {
  .oasis-scene-picker button[data-scene] { grid-template-columns: 48px minmax(0,1fr); }
  .oasis-mode-copy { gap: 3px; }
  .oasis-mode-art { height: 46px; }
  .oasis-mode-check { position: absolute; left: 40px; top: 6px; right: auto; }
  .oasis-scene-picker [aria-pressed="true"] .oasis-mode-check { box-shadow: 0 0 0 1px var(--oasis-s1); }
}
@media (forced-colors:active) { .oasis-scene-picker button[aria-pressed="true"] { outline: 2px solid Highlight; } }
`;
