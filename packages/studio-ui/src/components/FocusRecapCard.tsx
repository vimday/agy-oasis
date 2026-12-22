import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { copyStudioText } from '../clipboard.js';
import type { StudioSnapshot } from '../types.js';
import { studioRecap } from './recap.js';

export function FocusRecapCard({ snapshot, t }: { snapshot: StudioSnapshot; t: TranslatorFn }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const [expanded, setExpanded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mountedRef = useRef(true);
  const markdown = useMemo(() => studioRecap(snapshot), [snapshot]);
  useEffect(() => () => { mountedRef.current = false; clearTimeout(timer.current); }, []);

  const copy = async () => {
    const ok = await copyStudioText(markdown);
    if (!mountedRef.current) return;
    setCopied(ok);
    clearTimeout(timer.current);
    if (!ok) setExpanded(true);
    else timer.current = setTimeout(() => { if (mountedRef.current) setCopied(null); }, 2000);
  };
  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.global.recapTitle')}</h3>
        <div class="oasis-row">
          <button type="button" class="oasis-btn ghost sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('oasis.recap.hide') : t('oasis.recap.preview')}
          </button>
          <button type="button" class="oasis-btn primary sm" onClick={() => void copy()}>
            {copied ? t('oasis.global.recapCopied') : t('oasis.global.copyRecap')}
          </button>
        </div>
      </div>
      {copied === false && <span role="status" class="oasis-muted">{t('oasis.studio.copyFailed')}</span>}
      {expanded && <pre class="oasis-recap-pre" tabIndex={0}>{markdown.trim()}</pre>}
    </section>
  );
}
