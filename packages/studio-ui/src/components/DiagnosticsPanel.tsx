import { copyStudioText } from '../clipboard.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  formatLatencyMs,
  formatUptimeSeconds,
  type DiagnosticCategory,
  type DiagnosticsSnapshot,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import { IconSync } from './Icons.js';

interface DiagnosticsPanelProps {
  t: TranslatorFn;
}

const CATEGORIES: ReadonlyArray<'all' | DiagnosticCategory> = [
  'all', 'cdp', 'rpc', 'hook', 'audio', 'sse', 'daemon',
];

export function DiagnosticsPanel({ t }: DiagnosticsPanelProps) {
  const studioApi = useStudioApi();
  const [category, setCategory] = useState<'all' | DiagnosticCategory>('all');
  const [snap, setSnap] = useState<DiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState<boolean | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const load = async (cat: 'all' | DiagnosticCategory) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await studioApi.getDiagnostics({
        limit: 50,
        ...(cat !== 'all' ? { category: cat } : {}),
      });
      if (mountedRef.current && seq === loadSeqRef.current) setSnap(res);
    } catch (err) {
      // Keep last known snapshot on transient error, but surface why it is stale.
      if (mountedRef.current && seq === loadSeqRef.current) setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load(category);
  }, [category, studioApi]);

  useEffect(() => () => {
    mountedRef.current = false;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopy = async () => {
    if (!snap) return;
    const ok = await copyStudioText(JSON.stringify(snap, null, 2));
    if (!mountedRef.current) return;
    if (!ok) { setCopied(false); return; }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopied(true);
    copyTimerRef.current = setTimeout(() => { copyTimerRef.current = null; if (mountedRef.current) setCopied(null); }, 2000);
  };

  const events = snap ? [...snap.events].reverse() : [];
  const gaugeEntries = snap ? Object.entries(snap.gauges).slice(0, 6) : [];

  return (
    <div class="oasis-subpanel">
      <div class="oasis-between">
        <div class="oasis-row">
          <strong style={{ fontSize: '12px' }}>{t('oasis.diagnostics.title', 'Live Diagnostics')}</strong>
          {snap && (
            <span class="oasis-muted oasis-mono">
              {snap.events.length}/{snap.capacity} · {formatUptimeSeconds(snap.uptimeSec)}
            </span>
          )}
        </div>
        <div class="oasis-row">
          <select
            class="oasis-select sm"
            aria-label={t('oasis.diagnostics.categoryAria', 'Diagnostic category')}
            style={{ width: 'auto', minWidth: '96px' }}
            value={category}
            onChange={(e) => setCategory((e.target as HTMLSelectElement).value as 'all' | DiagnosticCategory)}
          >
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
          <button type="button" class="oasis-btn sm" aria-label={t('oasis.action.refresh')} disabled={loading} onClick={() => void load(category)}>
            <IconSync size={12} class={loading ? 'oasis-spin' : undefined} />
          </button>
          <button
            type="button"
            class="oasis-btn sm"
            disabled={!snap}
            data-active={copied ? 'true' : undefined}
            onClick={() => void handleCopy()}
          >
            {copied ? '✓' : t('oasis.diagnostics.copyJson', 'Copy JSON')}
          </button>
        </div>
      </div>

      {copied === false && snap && <>
        <span role="status">{t('oasis.studio.copyFailed')}</span>
        <pre class="oasis-recap-pre" tabIndex={0}>{JSON.stringify(snap, null, 2)}</pre>
      </>}
      {gaugeEntries.length > 0 && (
        <div class="oasis-diag-gauges oasis-mono">
          {gaugeEntries.map(([k, v]) => (
            <span key={k} class="oasis-muted">
              {k} <strong>{v}</strong>
            </span>
          ))}
        </div>
      )}

      {errorMsg && (
        <div class="oasis-callout err" role="alert">
          <div class="oasis-between">
            <span>{errorMsg}</span>
            <button type="button" class="oasis-btn sm" disabled={loading} onClick={() => void load(category)}>
              {t('oasis.action.refresh')}
            </button>
          </div>
        </div>
      )}
      {events.length === 0 ? (
        <div class="oasis-empty-box">{t('oasis.diagnostics.empty', 'No diagnostic events recorded.')}</div>
      ) : (
        <div class="oasis-diag-log">
          {events.map((ev) => (
            <div key={ev.seq} class="oasis-item oasis-diag-row">
              <div class="oasis-between oasis-mono">
                <div class="oasis-diag-meta">
                  <span class="oasis-diag-dot" data-level={ev.level} title={ev.level} aria-label={ev.level} />
                  <span class="oasis-diag-cat">{ev.category}</span>
                  <strong class="oasis-truncate">{ev.code}</strong>
                </div>
                <span class="oasis-muted">
                  {ev.durationMs !== undefined ? `${formatLatencyMs(ev.durationMs)} · ` : ''}
                  {new Date(ev.tsMs).toLocaleTimeString()}
                </span>
              </div>
              <div class="oasis-muted oasis-diag-msg oasis-truncate" title={ev.message}>{ev.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
