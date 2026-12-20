import { useLayoutEffect, useRef } from 'preact/hooks';
import type { SessionView } from './view-state.js';
import { formatCompactTokens, formatCurrency } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSessionItem, RequestLogItem } from '../types.js';
import { IconChart, IconDownload, IconExpand } from './Icons.js';

interface SessionRowListProps {
  sessions: StudioSessionItem[];
  requests: RequestLogItem[];
  view: SessionView;
  setView: (patch: Partial<SessionView>) => void;
  inspect: (id: string) => void;
  currency: string;
  fxRates: Record<string, number>;
  localizeStatus: (st: string) => string;
  hostActions?: StudioHostActions;
  t: TranslatorFn;
}

export function SessionRowList({ sessions, requests, view, setView, inspect, currency, fxRates, localizeStatus, hostActions, t }: SessionRowListProps) {
  const { expandedId } = view;
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!view.reveal || !selected.current) return;
    selected.current.focus?.({ preventScroll: true });
    selected.current.scrollIntoView?.({ block: 'nearest' });
    setView({ reveal: false });
  }, [view.reveal, expandedId]);
  const recent = new Set(requests.map((r) => r.conversationId));
  if (sessions.length === 0) return <div class="oasis-empty">{t(view.active ? 'oasis.studio.sessionEmpty' : 'oasis.studio.noSessions')}</div>;

  return (
    <div>
      {sessions.map((s) => {
        const id = s.conversationId;
        const expanded = expandedId === id;
        const hasContext = s.contextKnown !== false && Number.isFinite(s.ctxPercent);
        const tone = s.ctxPercent >= 80 ? 'var(--oasis-err)' : s.ctxPercent >= 60 ? 'var(--oasis-warn)' : 'var(--oasis-accent)';
        const cost = s.costStatus === 'unknown' ? '—' :
          (s.costStatus === 'partial' ? '≥ ' : '') + formatCurrency(s.costUsd, currency, fxRates);
        const running = s.subagents.filter((agent) => agent.status !== 'done');
        const done = s.subagents.filter((agent) => agent.status === 'done');
        const renderSub = (sub: StudioSessionItem['subagents'][number]) => (
          <div key={sub.id} class="oasis-between oasis-muted">
            <span class="oasis-truncate">{sub.label} · {sub.kind}</span>
            <span class={sub.status === 'error' ? 'oasis-error' : ''}>{localizeStatus(sub.status)}</span>
          </div>
        );

        return (
          <div class="oasis-session" key={id}>
            <button class="oasis-session-summary" ref={expanded ? selected : undefined} type="button" aria-expanded={expanded}
              onClick={() => setView({ expandedId: expanded ? null : id, reveal: false })}>
              <span class="oasis-source" data-source={s.source}>{s.source.toUpperCase()}</span>
              <span class="oasis-session-title">
                <strong class="oasis-truncate" title={s.title}>{s.title || id}</strong>
                <span class="oasis-muted oasis-truncate">{s.model} · {s.stepCount === 1 && t('oasis.time.turnsUnit') === 'turns' ? '1 turn' : `${s.stepCount} ${t('oasis.time.turnsUnit')}`}</span>
              </span>
              <span class="oasis-session-status" data-state={s.orbState}>
                <span class="oasis-led" />{localizeStatus(s.orbState)}
              </span>
              <span class="oasis-session-ctx">
                <span class="oasis-bar"><span style={{ width: `${!hasContext ? 0 : Math.max(0, Math.min(100, s.ctxPercent))}%`, background: tone }} /></span>
                <span>{t('oasis.hud.ctxShort')} {hasContext ? s.ctxPercent.toFixed(1) + '%' : '—'}</span>
              </span>
              <span class="oasis-session-cost">{formatCompactTokens(s.tokensTotal)} · {cost}</span>
              <span class="oasis-chevron" data-open={String(expanded)} aria-hidden="true">›</span>
            </button>
            {expanded && <div class="oasis-between oasis-item-detail">
              <span class="oasis-muted oasis-mono">{id} · {new Date(s.updatedAt).toLocaleString()}</span>
              <div class="oasis-row">
                {recent.has(id) && <button type="button" class="oasis-btn sm" onClick={() => inspect(id)}>
                  <IconChart size={13} />{t('oasis.studio.sessionUsage')}
                </button>}
                {s.source === 'app' && hostActions?.openConversation &&
                  <button type="button" class="oasis-btn sm" onClick={() => void hostActions.openConversation?.(id)}>
                    <IconExpand size={13} />{t('oasis.session.openConversation')}
                  </button>}
                {hostActions?.exportConversationMd &&
                  <button type="button" class="oasis-btn sm" onClick={() => void hostActions.exportConversationMd?.(id)}>
                    <IconDownload />{t('oasis.session.exportMdTitle')}
                  </button>}
              </div>
            </div>}
            {s.subagents.length > 0 && (
              <div class="oasis-session-agents">
                {running.map(renderSub)}
                {done.length > 0 && <details>
                  <summary class="oasis-muted">{done.length} {t('oasis.session.doneSubagents')}</summary>
                  {done.map(renderSub)}
                </details>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
