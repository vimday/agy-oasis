import { useState } from 'preact/hooks';
import { formatCompactTokens, formatCurrency } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSessionItem } from '../types.js';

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
  const [expandedDoneSubs, setExpandedDoneSubs] = useState<Record<string, boolean>>({});

  if (sessions.length === 0) {
    return (
      <div class="oasis-muted" style={{ padding: '4px 0' }}>
        {t('oasis.stage.orbIdleHint', 'Standing by · Ready for next turn')}
      </div>
    );
  }

  return (
    <div class="oasis-col" style={{ gap: '2px' }}>
      {sessions.map((s) => {
        const expanded = expandedId === s.conversationId;
        const ctxTone = s.ctxPercent >= 80 ? 'var(--oasis-err)' : s.ctxPercent >= 60 ? 'var(--oasis-warn)' : 'var(--oasis-accent)';
        const liveSubs = s.subagents.filter((sub) => sub.status !== 'done');
        const doneSubs = s.subagents.filter((sub) => sub.status === 'done');
        const showDone = Boolean(expandedDoneSubs[s.conversationId]);

        const renderSub = (sub: StudioSessionItem['subagents'][number]) => (
          <div key={sub.id} class="oasis-between oasis-muted" style={{ fontSize: '10.5px' }}>
            <span class="oasis-truncate">└ {sub.label} ({sub.kind})</span>
            <span class={`oasis-pill ${sub.status === 'running' ? 'ok' : sub.status === 'waiting' ? 'warn' : sub.status === 'error' ? 'err' : ''}`}>
              {localizeStatus(sub.status)}
            </span>
          </div>
        );

        return (
          <div
            key={s.conversationId}
            class="oasis-item interactive"
            role="button"
            tabIndex={0}
            aria-expanded={expanded}
            onClick={() => setExpandedId(expanded ? null : s.conversationId)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setExpandedId(expanded ? null : s.conversationId);
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
              <span class={`oasis-pill ${s.source === 'cli' ? 'accent' : ''}`} style={{ flexShrink: 0 }}>{s.source.toUpperCase()}</span>
              <strong class="oasis-truncate" style={{ fontSize: '12px', fontWeight: 560, flex: 1 }} title={s.title}>
                {s.title}
              </strong>
              {hostActions?.openConversation && (
                <button
                  type="button"
                  class="oasis-btn sm ghost"
                  style={{ padding: '1px 5px', fontSize: '10px', flexShrink: 0 }}
                  title={t('oasis.session.openConversation', 'Open conversation')}
                  onClick={(e) => { e.stopPropagation(); void hostActions.openConversation?.(s.conversationId); }}
                >
                  ↗
                </button>
              )}
              {hostActions?.exportConversationMd && (
                <button
                  type="button"
                  class="oasis-btn sm ghost"
                  style={{ padding: '1px 5px', fontSize: '10px', flexShrink: 0 }}
                  title={t('oasis.session.exportMdTitle', 'Export Markdown')}
                  onClick={(e) => { e.stopPropagation(); void hostActions.exportConversationMd?.(s.conversationId); }}
                >
                  MD
                </button>
              )}
              <span class={`oasis-pill ${s.orbState === 'idle' ? '' : 'ok'}`} style={{ flexShrink: 0 }}>{localizeStatus(s.orbState)}</span>
            </div>
            <div class="oasis-bar">
              <span style={{ width: `${Math.min(100, s.ctxPercent)}%`, background: ctxTone }} />
            </div>
            <div class="oasis-between oasis-muted oasis-mono" style={{ fontSize: '10.5px' }}>
              <span class="oasis-truncate">{s.model} · {t('oasis.hud.ctxShort', 'ctx')} {s.ctxPercent.toFixed(1)}% · {s.stepCount} {t('oasis.time.turnsUnit', 'turns')}</span>
              <span style={{ flexShrink: 0 }}>{formatCompactTokens(s.tokensTotal)} · {formatCurrency(s.costUsd, currency, fxRates)}</span>
            </div>
            {expanded && (
              <div style={{ paddingTop: '5px', borderTop: '1px solid var(--oasis-b1)', fontSize: '10.5px' }}>
                <div class="oasis-between oasis-muted oasis-mono">
                  <span class="oasis-truncate">{t('oasis.dashboard.idPrefix', 'ID')}: {s.conversationId}</span>
                  <span>{new Date(s.updatedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            )}
            {s.subagents.length > 0 && (
              <div style={{ paddingLeft: '10px', borderLeft: '2px solid var(--oasis-b2)', marginTop: '2px' }} class="oasis-col">
                {liveSubs.map(renderSub)}
                {doneSubs.length > 0 && (
                  <>
                    <button
                      type="button"
                      class="oasis-btn sm ghost"
                      style={{ alignSelf: 'flex-start', padding: '1px 5px', fontSize: '10px' }}
                      aria-expanded={showDone}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedDoneSubs((prev) => ({ ...prev, [s.conversationId]: !prev[s.conversationId] }));
                      }}
                      onKeyDown={(e) => { e.stopPropagation(); }}
                    >
                      {showDone ? '▾' : '▸'} {doneSubs.length} {t('oasis.session.doneSubagents', 'done')}
                    </button>
                    {showDone && doneSubs.map(renderSub)}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
