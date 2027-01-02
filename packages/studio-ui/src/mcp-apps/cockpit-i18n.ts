import type { McpAppLang } from './sdk-bridge.js';

export interface CockpitSession {
  conversationId: string;
  source: string;
  model: string;
  orbMode: string;
  lastToolName: string | null;
  stepCount: number;
  updatedAt: number;
}

export interface CockpitWorker {
  workerId: string;
  backend: string;
  status: string;
  model?: string;
}

export interface CockpitData {
  owner?: string;
  version?: string;
  scene?: string;
  muted?: boolean;
  locale?: string;
  activeSessions?: number;
  sessions?: CockpitSession[];
  packCount?: number;
  quota?: { quota5hRemainingPct: number | null; quota7dRemainingPct: number | null; summaryText: string | null };
  focus?: { enabled: boolean; todayMinutes: number; dailyGoalMinutes: number; streakDays: number; turnsToday: number; terrariumStage: number };
  usage7d?: {
    totalRequests: number; unpricedRequests: number; totalTokens: number; cacheHitPct: number;
    totalCostUsd: number; currency: string;
    topModels?: Array<{ model: string; requests: number; tokens: number; costUsd: number }>;
  } | null;
  externalWorkers?: { enabled: boolean; runningCount: number; items: CockpitWorker[] };
  summary?: string;
}

export const COCKPIT_I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis Cockpit', sceneGroup: 'Workspace scene', refresh: 'Refresh', attach: 'Attach Briefing', attached: 'Cockpit briefing attached.',
    attachFailed: 'Unable to attach briefing in this view.', sceneFailed: 'Failed to update Oasis scene.', loadFailed: 'Failed to load Cockpit.',
    zen: 'Zen', studio: 'Studio', stage: 'Stage', muted: 'Muted', soundOn: 'Sound On',
    quotaFocus: 'Quota & Focus', q5h: '5h Window', q7d: '7d Window', focus: 'Focus Today', streak: 'Streak',
    sessions: 'Live Sessions', noSessions: 'No active App or CLI sessions right now.',
    usage: 'Last 7 Days', reqs: 'Requests', tokens: 'Tokens', cache: 'Cache Hit', cost: 'Est. Cost',
    topModels: 'Top Models', reqUnit: 'req',
    workers: 'External Workers', noWorkers: 'No recent external worker sessions.',
    loading: 'Loading live Cockpit telemetry…', standalone: 'Standalone preview mode.', off: 'Off',
  },
  'zh-CN': {
    title: 'Oasis 驾驶舱', sceneGroup: '工作区场景', refresh: '刷新', attach: '附加简报', attached: '已将驾驶舱简报附加到下一条消息。',
    attachFailed: '当前视图无法附加简报。', sceneFailed: '切换 Oasis 场景失败。', loadFailed: '加载驾驶舱数据失败。',
    zen: '禅静', studio: '工作室', stage: '舞台', muted: '已静音', soundOn: '声音已开',
    quotaFocus: '配额与专注', q5h: '5 小时配额', q7d: '7 日配额', focus: '今日专注', streak: '连续与微景',
    sessions: '实时会话', noSessions: '当前暂无活跃的 App 或 CLI 会话。',
    usage: '近 7 日用量', reqs: '请求数', tokens: 'Token 总量', cache: '缓存命中', cost: '预估费用',
    topModels: '主力模型', reqUnit: '次',
    workers: '外部代理 Worker', noWorkers: '暂无近期外部 Worker 记录。',
    loading: '正在同步实时遥测…', standalone: '独立预览模式。', off: '已关闭',
  },
  'zh-TW': {
    title: 'Oasis 駕駛艙', sceneGroup: '工作區場景', refresh: '重新整理', attach: '附加簡報', attached: '已將駕駛艙簡報附加至下一則訊息。',
    attachFailed: '目前檢視無法附加簡報。', sceneFailed: '切換 Oasis 場景失敗。', loadFailed: '載入駕駛艙資料失敗。',
    zen: '禪靜', studio: '工作室', stage: '舞台', muted: '已靜音', soundOn: '聲音已開',
    quotaFocus: '配額與專注', q5h: '5 小時配額', q7d: '7 日配額', focus: '今日專注', streak: '連續與微景',
    sessions: '即時工作階段', noSessions: '目前尚無活躍的 App 或 CLI 工作階段。',
    usage: '近 7 日用量', reqs: '請求數', tokens: 'Token 總量', cache: '快取命中', cost: '預估費用',
    topModels: '主力模型', reqUnit: '次',
    workers: '外部代理 Worker', noWorkers: '尚無近期外部 Worker 紀錄。',
    loading: '正在同步即時遙測…', standalone: '獨立預覽模式。', off: '已關閉',
  },
};

export function barTone(pct: number | null): string {
  if (pct == null) return '';
  if (pct < 15) return 'danger';
  if (pct < 40) return 'warn';
  return '';
}
