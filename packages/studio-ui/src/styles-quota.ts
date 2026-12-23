export const QUOTA_STYLES = `
.oasis-quota { container: quota / inline-size; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.oasis-quota .oasis-truncate { max-width: min(16ch, 39cqi); }
.oasis-quota .oasis-icon-btn { margin-inline-end: -5px; }
.oasis-instrument { display: flex; align-items: center; gap: clamp(8px, 5cqi, 28px); flex: 1; }
.oasis-gauge {
  display: grid; place-items: center; flex-shrink: 0; width: clamp(72px, 31cqi, 135px);
  grid-template-columns: minmax(0,1fr); grid-template-rows: minmax(0,1fr); aspect-ratio: 1;
}
.oasis-gauge svg, .oasis-gauge canvas { grid-area: 1 / 1; }
.oasis-gauge canvas { max-width: 42%; max-height: 42%; }
.oasis-quota-values { display: flex; flex-direction: column; min-width: 0; gap: 4px; flex: 1; }
.oasis-quota-row { display: flex; flex-direction: column; gap: 2px; padding: 5px 0; font-size: 12px; color: var(--oasis-fg2); }
.oasis-quota-row + .oasis-quota-row { border-top: 1px solid var(--oasis-b1); padding-top: 9px; }
.oasis-quota-top { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
.oasis-quota-top i { width: 3.5px; height: 12px; border-radius: 2px; align-self: center; flex-shrink: 0; }
.oasis-quota-top span {
  font-size: 12px; font-weight: 530; color: var(--oasis-fg2);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.oasis-quota-top strong {
  margin-left: auto; font-size: clamp(18px, 5.8cqi, 26px); font-weight: 620;
  letter-spacing: -.035em; line-height: 1.08; color: var(--oasis-fg); white-space: nowrap;
}
.oasis-quota time { color: var(--oasis-fg3); font-size: 10.5px; font-family: var(--oasis-mono); cursor: help; }
.oasis-quota-row time { padding-left: 10.5px; line-height: 1.3; }
.oasis-pace, .oasis-quota-extra {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 4px 8px; color: var(--oasis-fg2); font-size: 11.5px;
}
.oasis-pace {
  padding: 7px 10px; margin-top: 2px; border-radius: var(--oasis-r-md);
  background: color-mix(in srgb, var(--oasis-fg) 2.6%, var(--oasis-s0)); border: 1px solid var(--oasis-b1);
}
.oasis-pace span::before {
  content: ""; display: inline-block; vertical-align: -1px; margin-inline-end: 6px;
  width: 2px; height: 9px; background: currentColor; border-radius: 1px;
}
.oasis-pace b, .oasis-pace strong { font-weight: 560; color: var(--oasis-fg); }
.oasis-pace strong {
  margin-inline-start: auto; padding: 1.5px 7px; border-radius: 5px;
  font: 600 11px/1.35 var(--oasis-mono);
  background: color-mix(in srgb, var(--oasis-accent) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--oasis-accent) 28%, transparent); color: var(--oasis-accent);
}
.oasis-pace strong[data-below="true"] {
  background: color-mix(in srgb, var(--oasis-warn) 12%, transparent);
  border-color: color-mix(in srgb, var(--oasis-warn) 32%, transparent); color: var(--oasis-warn);
}
.oasis-quota-extra { display: grid; grid-template-columns: minmax(0, 1fr); padding-top: 10px; border-top: 1px solid var(--oasis-b1); }
@container quota (max-width: 285px) {
  .oasis-quota-row { font-size: 11.5px; }
  .oasis-pace { font-size: 11px; padding: 6px 8px; column-gap: 4px; }
}
@container quota (max-width: 220px) {
  .oasis-gauge { width: 62px; }
  .oasis-quota-top strong { font-size: 16px; }
}
`;
