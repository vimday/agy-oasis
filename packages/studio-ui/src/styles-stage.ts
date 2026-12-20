/** Measure the actual content column, including when the host rail or side panel is open. */
export const STAGE_STYLES = `
.oasis-stage-controls {
  container: oasis-stage / inline-size;
  gap: 14px;
}
.oasis-stage-controls .oasis-seg { flex-wrap: wrap; }
.oasis-stage-controls .oasis-seg button {
  flex: 1 1 auto; min-height: 28px; min-width: 0;
  overflow-wrap: anywhere; white-space: normal;
}
.oasis-stage-scene .oasis-seg { margin-inline-end: auto; }
.oasis-stage-scene .oasis-seg button { padding-inline: 15px; }
.oasis-stage-scene .oasis-seg button[data-active="true"] { color: var(--oasis-accent); }
.oasis-stage-controls .oasis-stage-error {
  position: sticky; top: 6px; z-index: 2;
  background: var(--oasis-s1); color: var(--oasis-err);
  border-color: color-mix(in srgb, var(--oasis-err) 40%, transparent);
  overflow-wrap: anywhere;
}
.oasis-stage-strip { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.oasis-stage-strip > label { flex: 1 1 180px; min-width: 0; }
.oasis-stage-strip > .oasis-stage-track { flex: 3 1 230px; }
.oasis-stage-strip .oasis-stage-listen { min-height: 32px; }
.oasis-stage-strip .oasis-field-label { text-transform: none; letter-spacing: 0; }
.oasis-stage-strip .oasis-select { min-height: 32px; }
.oasis-stage-strip .oasis-stage-range {
  display: flex; align-items: center; gap: 8px; min-height: 32px;
}
.oasis-stage-range input { min-width: 0; flex: 1; margin: 0; }
.oasis-stage-range .oasis-mono { width: 4ch; font-size: 12px; text-align: end; }
.oasis-stage-controls .oasis-piano-stage {
  min-width: 0; display: grid; align-items: center;
  background: linear-gradient(180deg, var(--oasis-s2), var(--oasis-s0));
  cursor: auto; touch-action: auto;
}
.oasis-piano-stage canvas { display: block; max-width: 100%; }
.oasis-piano-stage[data-keyboard="true"] canvas { cursor: pointer; touch-action: none; }
.oasis-stage-keys {
  display: grid; grid-template-columns: repeat(14, minmax(0, 1fr));
  gap: 2px; padding: 5px;
}
.oasis-stage-keys button {
  display: flex; align-items: end; justify-content: center;
  padding: 0 0 5px; border: 0; border-radius: 2px 2px 5px 5px;
  background: linear-gradient(#dedfdf, #fff 35%, #eff1f2); color: #303337;
  font: 11px var(--oasis-mono); min-height: 45px; cursor: pointer;
  box-shadow: 0 2px 0 #afb5b9; touch-action: manipulation;
}
.oasis-stage-keys button:focus-visible { outline: 2px solid var(--oasis-accent); outline-offset: -2px; }
.oasis-stage-keys button[data-struck="true"], .oasis-stage-keys button:active {
  background: var(--oasis-accent); color: var(--oasis-accent-fg);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.24); transform: translateY(1px);
}
.oasis-stage-performance {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px;
}
.oasis-stage-meter { text-align: end; min-width: 13ch; gap: 5px; color: var(--oasis-fg2); font-size: 11px; }
.oasis-stage-meter .oasis-bar { height: 3px; }
.oasis-stage-output, .oasis-stage-switches {
  padding-top: 12px; border-top: 1px solid var(--oasis-b1);
}
.oasis-stage-switches { gap: 10px 22px; }
.oasis-stage-companions {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(98px, 100%), 1fr)); gap: 8px;
}
.oasis-stage-companions button {
  align-items: center; padding: 10px 5px; text-align: center;
  font: 550 12px var(--oasis-font); min-width: 0; overflow-wrap: anywhere;
}
.oasis-stage-companions img { display: block; image-rendering: pixelated; }
@container oasis-stage (max-width: 540px) {
  .oasis-stage-scene .oasis-seg { order: 1; width: 100%; }
  .oasis-stage-scene .oasis-seg button { padding-inline: 8px; }
  .oasis-stage-strip > .oasis-stage-track { flex-basis: 100%; }
  .oasis-stage-strip > .oasis-stage-loop { flex: 1 1 100px; }
  .oasis-stage-switches { display: grid; grid-template-columns: 1fr; }
  .oasis-stage-controls .oasis-stage-switches label { flex-direction: row-reverse; justify-content: space-between; min-height: 24px; }
  .oasis-stage-companions { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container oasis-stage (max-width: 440px) {
  .oasis-stage-keys { grid-template-columns: repeat(7, minmax(0, 1fr)); row-gap: 5px; }
  .oasis-stage-controls .oasis-card-head .oasis-seg { width: 100%; }
  .oasis-stage-scene .oasis-seg button { padding-inline: 4px; }
}
`;
