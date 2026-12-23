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
  }, [category]);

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
        <div class="oasis-row" style={{ gap: '6px' }}>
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
        <div class="oasis-row" style={{ gap: '8px 12px' }}>
          {gaugeEntries.map(([k, v]) => (
            <span key={k} class="oasis-muted oasis-mono" style={{ fontSize: '10.5px' }}>
              {k} <strong style={{ color: 'var(--oasis-fg2)', fontWeight: 560 }}>{v}</strong>
            </span>
          ))}
        </div>
      )}

      {errorMsg && (
        <div class="oasis-toast-bar" role="alert">
          <span class="oasis-truncate" title={errorMsg}>{errorMsg}</span>
        </div>
      )}
      {events.length === 0 ? (
        <div class="oasis-empty-box">{t('oasis.diagnostics.empty', 'No diagnostic events recorded.')}</div>
      ) : (
        <div class="oasis-diag-log">
          {events.map((ev) => (
            <div
              key={ev.seq}
              class="oasis-item"
              style={{ padding: '4px 2px', gap: '2px', fontSize: '10.5px' }}
            >
              <div class="oasis-between oasis-mono">
                <div class="oasis-row" style={{ gap: '4px' }}>
                  <span class={`oasis-pill ${ev.level === 'error' ? 'err' : ev.level === 'warn' ? 'warn' : 'ok'}`}>
                    {ev.level}
                  </span>
                  <span class="oasis-pill">{ev.category}</span>
                  <strong>{ev.code}</strong>
                </div>
                <span class="oasis-muted">
                  {ev.durationMs !== undefined ? `${formatLatencyMs(ev.durationMs)} · ` : ''}
                  {new Date(ev.tsMs).toLocaleTimeString()}
                </span>
              </div>
              <div class="oasis-muted oasis-truncate" title={ev.message}>{ev.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
