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
.oasis-quota-values { display: grid; min-width: 0; gap: clamp(8px, 3.5cqi, 18px); flex: 1; }
.oasis-quota-row {
  display: grid; grid-template-columns: 4px minmax(0, 1fr) auto; gap: 1px 7px;
  align-items: center; font-size: 12px; color: var(--oasis-fg2);
}
.oasis-quota-row i { height: 14px; border-radius: 4px; }
.oasis-quota-row strong {
  color: var(--oasis-fg); line-height: 1.1; font-size: clamp(18px, 6.4cqi, 28px);
  font-weight: 570; letter-spacing: -.04em; white-space: nowrap;
}
.oasis-quota time { color: var(--oasis-fg3); font-size: 11px; cursor: help; }
.oasis-quota-row time { grid-column: 2 / -1; }
.oasis-pace, .oasis-quota-extra {
  display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
  gap: 4px 8px; padding-top: 10px; border-top: 1px solid var(--oasis-b1);
  color: var(--oasis-fg2); font-size: 11.5px;
}
.oasis-pace span::before {
  content: ""; display: inline-block; vertical-align: 1px; margin-inline-end: 6px;
  width: 7px; height: 7px; border: 1.5px solid currentColor; border-radius: 50%;
}
.oasis-pace b, .oasis-pace strong { font-weight: 560; color: var(--oasis-fg); }
.oasis-pace strong { margin-inline-start: auto; color: var(--oasis-accent); }
.oasis-pace strong[data-below="true"] { color: var(--oasis-warn); }
.oasis-quota-extra { display: grid; grid-template-columns: minmax(0, 1fr); }
@container quota (max-width: 285px) {
  .oasis-quota-row { font-size: 11.5px; column-gap: 5px; }
  .oasis-pace { font-size: 11px; padding-top: 8px; column-gap: 4px; }
}
@container quota (max-width: 220px) {
  .oasis-gauge { width: 62px; }
  .oasis-quota-row strong { font-size: 16px; }
}
`;
