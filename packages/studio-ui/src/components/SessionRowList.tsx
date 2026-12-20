import { useState } from 'preact/hooks';
import { formatCompactTokens, formatCurrency } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSessionItem } from '../types.js';
import { IconDownload, IconExpand } from './Icons.js';

interface SessionRowListProps {
  sessions: StudioSessionItem[];
  currency: string;
  fxRates: Record<string, number>;
  localizeStatus: (st: string) => string;
  hostActions?: StudioHostActions;
  t: TranslatorFn;
}

export function SessionRowList({ sessions, currency, fxRates, localizeStatus, hostActions, t }: SessionRowListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (sessions.length === 0) return <div class="oasis-empty">{t('oasis.studio.noSessions')}</div>;

  return (
    <div>
      {sessions.map((s) => {
        const id = s.conversationId;
        const expanded = expandedId === id;
        const tone = s.ctxPercent >= 80 ? 'var(--oasis-err)' : s.ctxPercent >= 60 ? 'var(--oasis-warn)' : 'var(--oasis-accent)';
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
            <button class="oasis-session-summary" type="button" aria-expanded={expanded}
              onClick={() => setExpandedId(expanded ? null : id)}>
              <span class="oasis-source">{s.source.toUpperCase()}</span>
              <span class="oasis-session-title">
                <strong class="oasis-truncate" title={s.title}>{s.title || id}</strong>
                <span class="oasis-muted oasis-truncate">{s.model} · {s.stepCount === 1 && t('oasis.time.turnsUnit') === 'turns' ? '1 turn' : `${s.stepCount} ${t('oasis.time.turnsUnit')}`}</span>
              </span>
              <span class="oasis-session-status" data-state={s.orbState}>
                <span class="oasis-led" />{localizeStatus(s.orbState)}
              </span>
              <span class="oasis-session-ctx">
                <span class="oasis-bar"><span style={{ width: `${Math.max(0, Math.min(100, s.ctxPercent))}%`, background: tone }} /></span>
                <span>{t('oasis.hud.ctxShort')} {s.ctxPercent.toFixed(1)}%</span>
              </span>
              <span class="oasis-session-cost">{formatCompactTokens(s.tokensTotal)} · {formatCurrency(s.costUsd, currency, fxRates)}</span>
              <span class="oasis-chevron" data-open={String(expanded)} aria-hidden="true">›</span>
            </button>
            {expanded && <div class="oasis-between oasis-item-detail">
              <span class="oasis-muted oasis-mono">{id} · {new Date(s.updatedAt).toLocaleString()}</span>
              <div class="oasis-row">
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
