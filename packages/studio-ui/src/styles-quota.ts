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
.oasis-gauge canvas { width: 42% !important; height: 42% !important; max-width: 42%; max-height: 42%; }
.oasis-quota-values { display: flex; flex-direction: column; min-width: 0; gap: 4px; flex: 1; }
.oasis-quota-row { display: flex; flex-direction: column; gap: 2px; padding: 5px 0; font-size: 12px; color: var(--oasis-fg2); }
.oasis-quota-row + .oasis-quota-row { border-top: 1px solid var(--oasis-b1); padding-top: 9px; }
.oasis-quota-top { display: flex; align-items: baseline; gap: 7px; min-width: 0; }
.oasis-quota-top i { width: 3.5px; height: 12px; border-radius: 2px; align-self: center; flex-shrink: 0; }
.oasis-quota-top span {
  font-size: 12px; font-weight: 500; color: var(--oasis-fg2);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.oasis-quota-top strong {
  margin-left: auto; font-size: clamp(20px, 6cqi, 28px); font-weight: 600;
  letter-spacing: -.035em; line-height: 1.06; color: var(--oasis-fg); white-space: nowrap;
}
.oasis-quota time { color: var(--oasis-fg3); font-size: 11px; font-family: var(--oasis-mono); cursor: help; }
.oasis-quota-row time { padding-left: 10.5px; line-height: 1.3; }
.oasis-pace, .oasis-quota-extra {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 4px 8px; color: var(--oasis-fg2); font-size: 12px;
}
.oasis-pace {
  padding-top: 12px; margin-top: 2px; border-top: 1px solid var(--oasis-b1);
}
.oasis-pace b, .oasis-pace strong { font-weight: 600; color: var(--oasis-fg); }
.oasis-pace strong {
  margin-inline-start: auto; padding: 2px 8px; border-radius: 999px;
  font: 500 11.5px/1.4 var(--oasis-font);
  background: color-mix(in srgb, var(--oasis-accent) 13%, transparent);
  color: var(--oasis-accent);
}
.oasis-pace strong[data-below="true"] {
  background: color-mix(in srgb, var(--oasis-warn) 14%, transparent);
  color: var(--oasis-warn);
}
.oasis-quota-extra { display: grid; grid-template-columns: minmax(0, 1fr); padding-top: 10px; border-top: 1px solid var(--oasis-b1); }
@container quota (max-width: 285px) {
  .oasis-quota-row { font-size: 11px; }
  .oasis-pace { font-size: 11px; padding-top: 8px; column-gap: 4px; }
}
@container quota (max-width: 275px) {
  .oasis-instrument { gap: 9px; }
  .oasis-quota-top { gap: 4px; }
  .oasis-quota-top strong { font-size: 18px; }
  .oasis-quota-row time { font-size: 10.5px; padding-left: 8px; }
  .oasis-pace strong { font-size: 11px; padding-inline: 6px; }
}
@container quota (max-width: 222px) {
  .oasis-instrument { flex-direction: column; align-items: stretch; gap: 10px; }
  .oasis-gauge { width: 88px; margin-inline: auto; }
  .oasis-quota-top strong { font-size: 18px; }
}
`;
