import { Component, render, type ComponentChildren } from 'preact';
import { createStudioI18n, resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import { OasisStudioApp } from './sidecar-app.js';
import { copyStudioText } from './clipboard.js';

interface BoundaryState {
  error: Error | null;
  copied: boolean;
}

export class StudioErrorBoundary extends Component<{ children: ComponentChildren }, BoundaryState> {
  override state: BoundaryState = { error: null, copied: false };

  static override getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    const msg = this.state.error.stack || this.state.error.message || String(this.state.error);
    const docLang = typeof document !== 'undefined' ? document.documentElement?.lang || null : null;
    const i18n = createStudioI18n(resolveEffectiveLocale('auto', docLang));
    return (
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
        <strong>{i18n.tOasis('oasis.error.renderTitle')}</strong>
        <pre
          style={{
            margin: 0,
            padding: '8px',
            borderRadius: '6px',
            border: '1px solid var(--border, rgba(128,128,128,0.28))',
            overflow: 'auto',
            maxHeight: '180px',
            fontSize: '11px',
          }}
        >
          {msg}
        </pre>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            class="oasis-btn sm primary"
            onClick={() => this.setState({ error: null, copied: false })}
          >
            {i18n.tOasis('oasis.error.resetUi')}
          </button>
          <button
            type="button"
            class="oasis-btn sm"
            onClick={() => {
              void copyStudioText(msg).then((ok) => { if (ok) this.setState({ copied: true }); }).catch(() => {});
            }}
          >
            {this.state.copied ? i18n.tOasis('oasis.error.copied') : i18n.tOasis('oasis.error.copyError')}
          </button>
        </div>
      </div>
    );
  }
}

export function mountStudioUi(container?: HTMLElement | null): void {
  const target = container ?? document.getElementById('root') ?? document.body;
  if (!document.documentElement.getAttribute('data-oasis-scheme')) {
    const prefersDark = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-oasis-scheme', prefersDark ? 'dark' : 'light');
  }
  // Clear static boot skeleton nodes so Preact renders cleanly into an empty root.
  if (target && target !== document.body && !(target as unknown as { __k?: unknown }).__k) {
    target.textContent = '';
  }
  render(
    <StudioErrorBoundary>
      <OasisStudioApp />
    </StudioErrorBoundary>,
    target,
  );
  (window as unknown as Record<string, unknown>).__OASIS_STUDIO_MOUNTED__ = true;
}
