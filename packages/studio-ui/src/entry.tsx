import { render } from 'preact';
import { OasisEmbeddedApp, type OasisAppProps } from './App.js';
import { mountStudioUi, StudioErrorBoundary } from './mount.js';
import { STUDIO_CSS } from './styles.js';

export { mountStudioUi, OasisEmbeddedApp as OasisApp, STUDIO_CSS };

export function renderEmbeddedStudio(container: Element, props: OasisAppProps): void {
  render(<StudioErrorBoundary><OasisEmbeddedApp {...props} /></StudioErrorBoundary>, container);
}

export function unmountEmbeddedStudio(container: Element): void {
  render(null, container);
}

if (typeof document !== 'undefined' && typeof document.getElementById === 'function' && !(globalThis as Record<string, unknown>).__OasisStage) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountStudioUi(), { once: true });
  } else {
    mountStudioUi();
  }
}
