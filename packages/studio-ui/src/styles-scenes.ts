// The popover, sidecar and full page use the same selector and keyboard model.
export const SCENE_PICKER_STYLES = `
.oasis-scene-picker {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(10px,1.6cqi,18px);
  min-width: 0; overflow-wrap: anywhere; container: modes / inline-size;
}
.oasis-scene-picker button[data-scene] {
  min-width: 0; appearance: none; display: grid; grid-template-rows: auto 1fr; grid-template-columns: minmax(0,1fr);
  position: relative; cursor: pointer; border-radius: 14px; padding: 0; overflow: hidden; text-align: start;
  border: 1px solid var(--oasis-b1); background: var(--oasis-s1); color: var(--oasis-fg);
  font: 450 12px/1.45 var(--oasis-font,system-ui); transition: border-color 100ms, background-color 100ms;
}
.oasis-mode-art { width: 100%; height: auto; display: block; aspect-ratio: 32 / 15; object-fit: cover; transition: transform 160ms ease-out; }
.oasis-scene-picker button[data-scene]:enabled:hover .oasis-mode-art { transform: scale(1.018); }
.oasis-mode-copy { padding: clamp(12px,1.8cqi,20px); display: grid; gap: 6px; align-content: start; }
.oasis-mode-label { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 3px 9px; font-weight: 510; }
.oasis-mode-label strong { display:inline-flex; gap:6px; align-items:center; font: 640 clamp(17px,2.65cqi,24px)/1.15 var(--oasis-font,system-ui); letter-spacing: -.035em; }
[data-native="true"] [data-scene="zen"] { --mode-ink: #087158; }
[data-native="true"] [data-scene="studio"] { --mode-ink: #285ca1; }
[data-native="true"] [data-scene="stage"] { --mode-ink: #a34327; }
[data-native="true"][data-oasis-scheme="dark"] [data-scene="zen"] { --mode-ink: #76d6bb; }
[data-native="true"][data-oasis-scheme="dark"] [data-scene="studio"] { --mode-ink: #9fc6fb; }
[data-native="true"][data-oasis-scheme="dark"] [data-scene="stage"] { --mode-ink: #ffb588; }
.oasis-mode-label > span { color: var(--mode-ink, var(--oasis-fg2)); }
.oasis-mode-detail { color: var(--oasis-fg2); text-wrap: pretty; }
.oasis-mode-check { display: grid; place-items: center; border-radius: 50%; position: absolute; right: 11px; top: 11px; }
.oasis-scene-picker button[data-scene]:enabled:hover {
  border-color: color-mix(in srgb, var(--oasis-accent) 55%, var(--oasis-b1));
}
.oasis-scene-picker button[data-scene][aria-pressed="true"] {
  border-color: var(--oasis-accent);
  background: color-mix(in srgb, var(--oasis-accent) 8%, var(--oasis-s1));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--oasis-accent) 18%, transparent), 0 4px 14px -6px color-mix(in srgb, var(--oasis-accent) 34%, transparent);
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-check {
  width: 20px; height: 20px; background: var(--oasis-accent); color: var(--oasis-accent-fg); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.28);
}
.oasis-scene-picker [aria-pressed="true"] .oasis-mode-label strong { color: var(--oasis-accent); }
@container modes (max-width: 570px) {
  .oasis-scene-picker button[data-scene] {
    grid-column: 1 / -1; grid-template-columns: clamp(58px,24cqi,122px) minmax(0,1fr) 17px; grid-template-rows: auto;
    align-items: center; padding: 7px 10px 7px 7px; gap: clamp(7px,3cqi,14px); border-radius: 11px;
  }
  .oasis-mode-art { border-radius: 6px; height: clamp(48px,14cqi,64px); aspect-ratio: auto; }
  .oasis-mode-label { font-size: 11px; gap: 2px 7px; justify-content: flex-start; }
  .oasis-mode-label strong { font-size: 15px; letter-spacing: -.025em; }
  .oasis-mode-copy { padding: 0; gap: 4px; }
  .oasis-mode-detail { font-size: 11.5px; line-height: 1.4; }
  .oasis-mode-check { position: static; }
  .oasis-scene-picker [aria-pressed="true"] .oasis-mode-check { width: 17px; height: 17px; box-shadow: none; }
}
@container modes (max-width: 260px) {
  .oasis-scene-picker button[data-scene] { grid-template-columns: 48px minmax(0,1fr); }
  .oasis-mode-copy { gap: 3px; }
  .oasis-mode-art { height: 46px; }
  .oasis-mode-check { position: absolute; left: 42px; top: 6px; right: auto; }
  .oasis-scene-picker [aria-pressed="true"] .oasis-mode-check { box-shadow: 0 0 0 1px var(--oasis-s1); }
}
@media (prefers-reduced-motion:reduce) {
  .oasis-scene-picker button[data-scene]:enabled:hover .oasis-mode-art { transform:none; }
}
@media (forced-colors:active) { .oasis-scene-picker button[aria-pressed="true"] { outline: 2px solid Highlight; } }
`;
