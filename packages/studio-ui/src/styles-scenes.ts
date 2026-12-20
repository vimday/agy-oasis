export const SCENE_PICKER_STYLES = `
.oasis-scene-picker { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 7px; min-width: 0; }
.oasis-scene-picker button[data-scene] {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; cursor: pointer; border-radius: 10px; padding: 6px 3px 8px;
  font: 530 12px/1.2 var(--oasis-font,system-ui); color: var(--oasis-fg2);
  border: 1px solid var(--oasis-b1); background: var(--oasis-s1);
  transition: border-color .14s, background .14s;
}
.oasis-scene-picker svg { max-width: 100%; height: 29px; color: var(--oasis-fg3); }
.oasis-scene-picker button[data-scene]:enabled:hover { background: var(--oasis-s2); border-color: var(--oasis-b2); }
.oasis-scene-picker button[data-scene][aria-pressed="true"] {
  color: var(--oasis-fg); font-weight: 650; border-color: var(--oasis-accent);
  background: linear-gradient(160deg, var(--oasis-accent-soft), transparent),var(--oasis-s1);
}
.oasis-scene-picker button[aria-pressed="true"] svg { color: var(--oasis-accent); }
.oasis-scene-picker button[aria-pressed="true"]::after {
  content: ""; position: absolute; right: 7px; top: 7px; width: 5px; height: 5px;
  border-radius: 50%; background: var(--oasis-accent);
}
@media (forced-colors:active) { .oasis-scene-picker button[aria-pressed="true"] { outline: 2px solid Highlight; } }
`;
