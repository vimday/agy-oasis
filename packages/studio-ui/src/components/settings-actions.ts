import { useEffect, useRef, useState } from 'preact/hooks';

// The host can reject an operation inside a successful HTTP/RPC response.
export function checkResult(result: unknown, fallback: string): void {
  if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== false) return;
  const reason = 'error' in result && typeof result.error === 'string' ? result.error : '';
  throw new Error(reason || fallback);
}

// Guard before the next paint as multiple input events can arrive in one turn.
export function usePendingAction() {
  const active = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { mounted.current = false; }, []);
  const run = async (action: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    try { await action(); }
    finally {
      active.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { busy, run };
}
