import type { StudioSnapshot } from '../types.js';
import { getV24Copy } from './v24-labels.js';

export interface MissionLaneItem {
  readonly id: string;
  readonly label: string;
  readonly badge: string;
  readonly status: 'attention' | 'running' | 'done';
  readonly detail?: string;
  readonly conversationId?: string;
}

export interface MissionLanesData {
  readonly attention: MissionLaneItem[];
  readonly running: MissionLaneItem[];
  readonly recentDone: MissionLaneItem[];
  readonly shouldShow: boolean;
}

export function buildMissionLanes(snapshot: StudioSnapshot): MissionLanesData {
  const attention: MissionLaneItem[] = [];
  const running: MissionLaneItem[] = [];
  const recentDone: MissionLaneItem[] = [];
  const seenWorkerIds = new Set<string>();

  for (const s of snapshot.sessions) {
    const title = s.title || s.conversationId.slice(0, 14);
    const badge = s.source.toUpperCase();
    const detail = s.model && s.model !== 'unknown' ? s.model : undefined;
    if (s.orbState === 'waiting') {
      attention.push({ id: `s:${s.conversationId}`, label: title, badge, status: 'attention', detail, conversationId: s.conversationId });
    } else if (s.orbState !== 'idle') {
      running.push({ id: `s:${s.conversationId}`, label: title, badge, status: 'running', detail, conversationId: s.conversationId });
    }
    for (const sub of s.subagents) {
      if (sub.id) seenWorkerIds.add(sub.id);
      const subBadge = sub.kind === 'internal' ? 'SUB' : sub.kind.toUpperCase();
      if (sub.status === 'waiting' || sub.status === 'error') {
        attention.push({
          id: `sub:${s.conversationId}:${sub.id}`,
          label: sub.label,
          badge: subBadge,
          status: 'attention',
          detail: sub.status,
          conversationId: s.conversationId,
        });
      } else if (sub.status === 'running') {
        running.push({
          id: `sub:${s.conversationId}:${sub.id}`,
          label: sub.label,
          badge: subBadge,
          status: 'running',
          detail: sub.model,
          conversationId: s.conversationId,
        });
      } else if (sub.status === 'done') {
        recentDone.push({
          id: `sub:${s.conversationId}:${sub.id}`,
          label: sub.label,
          badge: subBadge,
          status: 'done',
          detail: title,
          conversationId: s.conversationId,
        });
      }
    }
  }

  for (const w of snapshot.externalWorkers ?? []) {
    if (w.id && seenWorkerIds.has(w.id)) continue;
    const st = String(w.status ?? '').toLowerCase();
    const badge = w.kind.toUpperCase();
    const id = `w:${w.id || w.target}`;
    if (st === 'error' || st === 'failed' || st === 'waiting' || st === 'blocked' || st === 'queued') {
      attention.push({ id, label: w.target, badge, status: 'attention', detail: w.error || st });
    } else if (st === 'running' || st === 'active' || st === 'working' || w.activeCount > 0) {
      running.push({ id, label: w.target, badge, status: 'running', detail: w.summary || st });
    } else if (st === 'done' || st === 'completed' || st === 'succeeded') {
      recentDone.push({ id, label: w.target, badge, status: 'done', detail: w.summary || st });
    }
  }

  const shouldShow = attention.length + running.length + recentDone.length > 0;
  return { attention, running, recentDone, shouldShow };
}

export function MissionLanesCard({ snapshot, onSelectSession }: {
  snapshot: StudioSnapshot;
  onSelectSession: (conversationId: string) => void;
}) {
  const lanes = buildMissionLanes(snapshot);
  if (!lanes.shouldShow) return null;
  const v24 = getV24Copy(snapshot.language, snapshot.hostAppearance?.lang);
  const cols = [
    { id: 'attention', title: v24.laneAttention, items: lanes.attention, limit: 6, tone: 'warn' },
    { id: 'running', title: v24.laneRunning, items: lanes.running, limit: 6, tone: 'accent' },
    { id: 'done', title: v24.laneRecent, items: lanes.recentDone, limit: 4, tone: 'ok' },
  ] as const;

  return (
    <section class="oasis-card oasis-mission-lanes" aria-label={v24.lanesTitle}>
      <div class="oasis-card-head">
        <h3>{v24.lanesTitle}</h3>
        <span class="oasis-muted">
          {lanes.attention.length + lanes.running.length} {v24.tx('个活跃代理', 'active')}
        </span>
      </div>
      <div class="oasis-lanes-grid">
        {cols.map((col) => (
          <div key={col.id} class="oasis-lane-col" data-tone={col.tone}>
            <div class="oasis-lane-head">
              <span class="oasis-lane-dot" aria-hidden="true" />
              <span>{col.title}</span>
              <strong class="oasis-mono">{col.items.length > col.limit ? `${col.limit}/${col.items.length}` : col.items.length}</strong>
            </div>
            {col.items.length === 0
              ? <div class="oasis-lane-empty">{v24.laneEmpty}</div>
              : <div class="oasis-lane-items">
                  {col.items.slice(0, col.limit).map((item) => (
                    item.conversationId
                      ? <button key={item.id} type="button" class="oasis-lane-item" title={item.label}
                          onClick={() => onSelectSession(item.conversationId!)}>
                          <span class="oasis-pill">{item.badge}</span>
                          <span class="oasis-truncate">{item.label}</span>
                        </button>
                      : <div key={item.id} class="oasis-lane-item" title={item.label} data-static="true">
                          <span class="oasis-pill">{item.badge}</span>
                          <span class="oasis-truncate">{item.label}</span>
                        </div>
                  ))}
                </div>}
          </div>
        ))}
      </div>
    </section>
  );
}
