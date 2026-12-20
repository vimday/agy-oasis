export const SETTINGS_STYLES = `
.oasis-settings-group {
  display: flex; flex-direction: column; gap: 12px; min-width: 0;
  border: 0; margin: 0; padding: 0;
}
.oasis-settings-group.oasis-grid-2x2 { display: grid; }
.oasis-settings-group + .oasis-settings-group { border-top: 1px solid var(--oasis-b1); padding-top: 14px; }
.oasis-settings-group:disabled :is(input, select, button) { opacity: .62; cursor: wait; }
.oasis-settings-field { display: grid; gap: 5px; color: var(--oasis-fg2); font-size: 12px; }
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
@container content (max-width: 360px) {
  .oasis-settings-group .oasis-row > input.oasis-input { flex-basis: 100%; }
}
`;
