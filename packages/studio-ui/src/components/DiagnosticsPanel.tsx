import { useEffect, useRef, useState } from 'preact/hooks';
import {
  formatLatencyMs,
  formatUptimeSeconds,
  type DiagnosticCategory,
  type DiagnosticsSnapshot,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';

interface DiagnosticsPanelProps {
  t: TranslatorFn;
}

const CATEGORIES: ReadonlyArray<'all' | DiagnosticCategory> = [
  'all', 'cdp', 'rpc', 'hook', 'audio', 'sse', 'daemon',
];

async function copyDiagnosticsJson(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function DiagnosticsPanel({ t }: DiagnosticsPanelProps) {
  const [category, setCategory] = useState<'all' | DiagnosticCategory>('all');
  const [snap, setSnap] = useState<DiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadSeqRef = useRef(0);

  const load = async (cat: 'all' | DiagnosticCategory) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await studioApi.getDiagnostics({
        limit: 50,
        ...(cat !== 'all' ? { category: cat } : {}),
      });
      if (seq === loadSeqRef.current) setSnap(res);
    } catch (err) {
      // Keep last known snapshot on transient error, but surface why it is stale.
      if (seq === loadSeqRef.current) setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load(category);
  }, [category]);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopy = async () => {
    if (!snap) return;
    const ok = await copyDiagnosticsJson(JSON.stringify(snap, null, 2));
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => { copyTimerRef.current = null; setCopied(false); }, 2000);
  };

  const events = snap ? [...snap.events].reverse() : [];
  const gaugeEntries = snap ? Object.entries(snap.gauges).slice(0, 6) : [];

  return (
    <div class="oasis-item box" style={{ gap: '8px' }}>
      <div class="oasis-between">
        <div class="oasis-row">
          <strong style={{ fontSize: '11.5px' }}>{t('oasis.diagnostics.title', 'Live Diagnostics')}</strong>
          {snap && (
            <span class="oasis-pill oasis-mono">
              {snap.events.length}/{snap.capacity} · {formatUptimeSeconds(snap.uptimeSec)}
            </span>
          )}
        </div>
        <div class="oasis-row" style={{ gap: '4px' }}>
          <select
            class="oasis-select"
            aria-label={t('oasis.diagnostics.categoryAria', 'Diagnostic category')}
            style={{ width: '94px', padding: '3px 6px', fontSize: '11px' }}
            value={category}
            onChange={(e) => setCategory((e.target as HTMLSelectElement).value as 'all' | DiagnosticCategory)}
          >
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
          <button type="button" class="oasis-btn sm" disabled={loading} onClick={() => void load(category)}>
            ↻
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

      {gaugeEntries.length > 0 && (
        <div class="oasis-row" style={{ gap: '4px' }}>
          {gaugeEntries.map(([k, v]) => (
            <span key={k} class="oasis-pill oasis-mono" style={{ fontSize: '10px' }}>
              {k}: {v}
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
        <div class="oasis-muted">{t('oasis.diagnostics.empty', 'No diagnostic events recorded.')}</div>
      ) : (
        <div class="oasis-col" style={{ maxHeight: '190px', overflowY: 'auto', gap: '4px' }}>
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
