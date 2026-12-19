import { mountStudioUi } from './mount.js';

export { mountStudioUi };

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountStudioUi(), { once: true });
  } else {
    mountStudioUi();
  }
}
