export const STUDIO_FULL_LAYOUT_STYLES = `
.oasis-shell[data-layout="full"],
.oasis-shell[data-layout="full"] *,
.oasis-shell[data-layout="full"] *::before,
.oasis-shell[data-layout="full"] *::after {
  box-sizing: border-box;
}

.oasis-shell[data-layout="full"] {
  display: flex;
  flex-direction: row;
  min-height: 100%;
  height: 100%;
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  background: var(--oasis-s0);
  color: var(--oasis-fg);
}

.oasis-rail {
  width: 204px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 10px;
  background: var(--oasis-s1);
  border-right: 1px solid var(--oasis-b1);
  position: sticky;
  top: 0;
  align-self: flex-start;
  min-height: 100%;
}

.oasis-rail-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 8px 10px;
  border-bottom: 1px solid var(--oasis-b1);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: -0.01em;
}

.oasis-rail-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.oasis-rail-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 7px 9px;
  border-radius: var(--oasis-r-md);
  border: 1px solid transparent;
  background: transparent;
  color: var(--oasis-fg2);
  cursor: pointer;
  font: 520 12px/1.2 var(--oasis-font);
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}

.oasis-rail-item:hover {
  background: var(--oasis-s2);
  color: var(--oasis-fg);
}

.oasis-rail-item[data-active="true"] {
  background: var(--oasis-accent-soft);
  color: var(--oasis-accent);
  border-color: color-mix(in srgb, var(--oasis-accent) 32%, transparent);
}

.oasis-rail-foot {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--oasis-b1);
}

.oasis-full-content {
  flex: 1;
  min-width: 0;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}

.oasis-full-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 10px 20px;
  background: color-mix(in srgb, var(--oasis-s0) 92%, transparent);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--oasis-b1);
}

.oasis-full-main {
  flex: 1;
  width: 100%;
  max-width: min(1520px, 100%);
  margin: 0 auto;
  padding: 16px 20px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.oasis-bento-12 {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 12px;
}

.oasis-span-4 { grid-column: span 4; }
.oasis-span-5 { grid-column: span 5; }
.oasis-span-6 { grid-column: span 6; }
.oasis-span-7 { grid-column: span 7; }
.oasis-span-8 { grid-column: span 8; }
.oasis-span-12 { grid-column: span 12; }

.oasis-toast-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--oasis-r-sm);
  font-size: 11px;
  background: var(--oasis-s2);
  border: 1px solid var(--oasis-b2);
  color: var(--oasis-fg);
}

.oasis-spin {
  display: inline-block;
  animation: oasis-rotate 0.8s linear infinite;
}

@keyframes oasis-rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@media (max-width: 920px) {
  .oasis-shell[data-layout="full"] {
    flex-direction: column;
  }
  .oasis-rail {
    width: 100%;
    position: static;
    min-height: auto;
    border-right: 0;
    border-bottom: 1px solid var(--oasis-b1);
    padding: 8px 12px;
  }
  .oasis-rail-nav {
    flex-direction: row;
    flex-wrap: wrap;
  }
  .oasis-rail-item {
    width: auto;
  }
  .oasis-bento-12 > * {
    grid-column: span 12;
  }
}
`;
