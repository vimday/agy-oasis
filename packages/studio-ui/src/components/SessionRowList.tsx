import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { SessionView } from './view-state.js';
import { formatCompactTokens, formatCurrency } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSessionItem, RequestLogItem } from '../types.js';
import { IconChart, IconChevronRight, IconDownload, IconExpand } from './Icons.js';

function SourceMark({ source }: Pick<StudioSessionItem, 'source'>) {
  return <span class="oasis-source" data-source={source}>
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {source === 'app' ? <path d="M2 2.5h12v9H2zM5 14h6m-3-2.5V14" /> :
        source === 'cli' ? <path d="m2 4 4 4-4 4m6 0h6" /> :
        <path d="M6 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM4 6v4m2 2a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8-8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-2 2c0 5-8 0-8 4" />}
    </svg>
    {source.toUpperCase()}
  </span>;
}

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
  const [openDoneIds, setOpenDoneIds] = useState<Record<string, boolean>>({});
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!view.reveal || !selected.current) return;
    selected.current.focus?.({ preventScroll: true });
    (selected.current.parentElement ?? selected.current).scrollIntoView?.({ block: 'nearest' });
    setView({ reveal: false });
  }, [view.reveal, expandedId]);
  const recent = new Set(requests.map((r) => r.conversationId));
  if (!sessions.length) {
    if (view.filter !== 'all') return <div class="oasis-empty" role="status">
      {t(view.filter === 'attention' ? 'oasis.studio.attentionEmpty' : 'oasis.studio.sessionEmpty')}
    </div>;
    return <div class="oasis-empty oasis-session-start">
      <svg width="96" height="48" viewBox="0 0 96 48" fill="none" stroke="currentColor"
        stroke-width="1.25" stroke-linecap="round" aria-hidden="true">
        <path d="M6 39H90" opacity=".28" />
        <path d="M18 39a30 30 0 0 1 60 0" opacity=".2" stroke-dasharray="2 4" />
        <path d="M29 39a19 19 0 0 1 38 0" opacity=".42" />
        <path d="M39 39a9 9 0 0 1 18 0" opacity=".72" />
        <path d="M48 11v5M24 39v-3M72 39v-3M48 39l13-13" opacity=".55" />
        <circle cx="48" cy="39" r="2.4" fill="currentColor" stroke="none" />
        <circle cx="61" cy="26" r="1.6" fill="currentColor" stroke="none" opacity=".75" />
      </svg>
      <span>{t('oasis.studio.noSessions')}</span>
    </div>;
  }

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
          <div key={sub.id} class="oasis-between oasis-muted" data-state={sub.status}>
            <span class="oasis-truncate">{sub.label} · {sub.kind}</span>
            <span>{localizeStatus(sub.status)}</span>
          </div>
        );

        return (
          <div class="oasis-session" key={id}>
            <button class="oasis-session-summary" ref={expanded ? selected : undefined} type="button" aria-expanded={expanded}
              onKeyDown={(e) => {
                if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                const row = e.currentTarget.parentElement;
                const target = e.key === 'ArrowDown' ? row?.nextElementSibling : e.key === 'ArrowUp' ? row?.previousElementSibling : null;
                const button = target?.querySelector<HTMLButtonElement>('.oasis-session-summary');
                if (button) { e.preventDefault(); button.focus(); }
              }}
              onClick={() => setView({ expandedId: expanded ? null : id, reveal: false })}>
              <SourceMark source={s.source} />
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
              <span class="oasis-chevron" data-open={String(expanded)} aria-hidden="true"><IconChevronRight size={13} /></span>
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
                {done.length > 0 && <details
                  onToggle={(e) => {
                    const isOpen = Boolean((e.currentTarget as HTMLDetailsElement).open);
                    setOpenDoneIds((prev) => (prev[id] === isOpen ? prev : { ...prev, [id]: isOpen }));
                  }}>
                  <summary class="oasis-muted">{s.doneSubagentCount ?? done.length} {t('oasis.session.doneSubagents')}</summary>
                  {openDoneIds[id] && done.map(renderSub)}
                </details>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
