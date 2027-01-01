import type { StageRuntimeContext } from '../types.js';

// This UI must work even if the Studio bundle never arrives.
export const STUDIO_LOAD_CSS = `
.oasis-load{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:10px;padding:20px;box-sizing:border-box}
.oasis-load span{color:var(--oasis-muted);margin-inline-end:8px}
.oasis-load button{font:inherit;border:1px solid var(--oasis-border);padding:6px 12px;border-radius:7px;cursor:pointer;color:inherit;background:var(--oasis-ctrl-bg)}
.oasis-load button:hover{background:var(--oasis-ctrl-hover)}
.oasis-load button:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:2px}
`;

export function loadNativeStudio(
  ctx: StageRuntimeContext, container: HTMLElement,
  ready: () => boolean, paint: () => void, close: () => void, onSettled?: () => void, onStart?: () => void,
): () => void {
  const doc = container.ownerDocument ?? ctx.doc;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let notice: HTMLElement | undefined;

  function show(failed: boolean) {
    notice?.remove();
    notice = doc.createElement('div');
    notice.setAttribute('class', 'oasis-load');
    const message = doc.createElement('span');
    message.setAttribute('role', failed ? 'alert' : 'status');
    message.appendChild(doc.createTextNode(ctx.t(failed ? 'oasis.error.renderTitle' : 'oasis.status.connecting')));
    notice.appendChild(message);
    const action = (key: string, onClick: () => void) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.appendChild(doc.createTextNode(ctx.t(key)));
      button.addEventListener('click', onClick);
      notice!.appendChild(button);
    };
    if (failed) action('oasis.action.refresh', () => start(true));
    action('oasis.action.close', close);
    container.appendChild(notice);
  }

  function start(retry: boolean) {
    const current = ++generation;
    onStart?.();
    if (ready()) { onSettled?.(); paint(); return; }
    if (retry) show(false);
    // Bound the wait even if the host vanishes mid-request. Never accumulate
    // automatic retries against a bridge that doesn't reply.
    let timedOut = false;
    timer = setTimeout(() => {
      timedOut = true;
      if (current !== generation) return;
      ++generation;
      if (ready()) { onSettled?.(); paint(); }
      else { onSettled?.(); show(true); }
    }, 12_000);
    const finish = () => {
      if (current !== generation) return;
      clearTimeout(timer);
      if (ready()) { onSettled?.(); paint(); }
      else if (retry && !timedOut) timer = setTimeout(() => start(false), 500);
      else { onSettled?.(); show(true); }
    };
    try {
      const task = ctx.bridge.rpc?.('stage.emit', { event: 'loadNativeStudio' });
      if (task) void task.then(finish, finish);
      else finish();
    } catch { finish(); }
  }

  start(true);
  return () => {
    ++generation;
    clearTimeout(timer);
    notice?.remove();
  };
}
