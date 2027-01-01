import type { McpAppLang } from './sdk-bridge.js';

export const SURFACE_GRAIN_URI =
  'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'%3E%3Cfilter id=\'g\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.82\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'120\' height=\'120\' filter=\'url(%23g)\' opacity=\'0.65\'/%3E%3C/svg%3E")';

export function OasisMark() {
  return (
    <svg class="brand-mark" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19.8 10.2a8 8 0 1 1-4.8-5.6" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" />
      <path d="M4.2 15.6C7 16.5 11.4 15.3 15.2 13c2.5-1.5 4.2-3.2 4.9-4.5" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" />
      <circle cx="18.4" cy="5.6" r="1.65" fill="currentColor" />
    </svg>
  );
}

export function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      {muted ? (
        <>
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
        </>
      )}
    </svg>
  );
}

const OWNER_LABELS: Record<McpAppLang, Record<string, string>> = {
  en: { sidecar: 'Sidecar', cli: 'CLI' },
  'zh-CN': { sidecar: '守护进程', cli: '命令行' },
  'zh-TW': { sidecar: '背景服務', cli: '命令列' },
};

const SOURCE_LABELS: Record<McpAppLang, Record<string, string>> = {
  en: { app: 'App', cli: 'CLI', acp: 'ACP' },
  'zh-CN': { app: '桌面端', cli: 'CLI', acp: 'ACP' },
  'zh-TW': { app: '桌面端', cli: 'CLI', acp: 'ACP' },
};

const STATUS_LABELS: Record<McpAppLang, Record<string, string>> = {
  en: {
    idle: 'Idle', solving: 'Solving', searching: 'Searching', working: 'Working',
    composing: 'Composing', connecting: 'Connecting', thinking: 'Thinking', tool: 'Tool',
    waiting: 'Waiting', breathing: 'Waiting', done: 'Done', completed: 'Completed',
    error: 'Error', failed: 'Failed', aborted: 'Aborted', paused: 'Paused', running: 'Running',
    queued: 'Queued', pending: 'Pending', timeout: 'Timed out', stale: 'Stale',
    canceled: 'Canceled', cancelled: 'Canceled',
  },
  'zh-CN': {
    idle: '空闲', solving: '求解中', searching: '检索中', working: '执行中',
    composing: '生成中', connecting: '连接中', thinking: '思考中', tool: '调用工具',
    waiting: '待回复', breathing: '待回复', done: '已完成', completed: '已完成',
    error: '异常', failed: '失败', aborted: '已中止', paused: '已暂停', running: '运行中',
    queued: '排队中', pending: '等待中', timeout: '已超时', stale: '已过期',
    canceled: '已取消', cancelled: '已取消',
  },
  'zh-TW': {
    idle: '閒置', solving: '求解中', searching: '檢索中', working: '執行中',
    composing: '生成中', connecting: '連線中', thinking: '思考中', tool: '呼叫工具',
    waiting: '待回覆', breathing: '待回覆', done: '已完成', completed: '已完成',
    error: '異常', failed: '失敗', aborted: '已中止', paused: '已暫停', running: '執行中',
    queued: '排隊中', pending: '等待中', timeout: '已逾時', stale: '已過期',
    canceled: '已取消', cancelled: '已取消',
  },
};

export function localizeOwner(owner: string, lang: McpAppLang): string {
  return OWNER_LABELS[lang][owner] ?? owner;
}

export function localizeSource(source: string, lang: McpAppLang): string {
  return SOURCE_LABELS[lang][source] ?? source;
}

export function localizeStatus(status: string, lang: McpAppLang): string {
  return STATUS_LABELS[lang][status] ?? status;
}

export function formatMinutes(mins: number, lang: McpAppLang): string {
  const n = Math.round(mins);
  return lang === 'en' ? `${n}m` : lang === 'zh-TW' ? `${n} 分鐘` : `${n} 分钟`;
}

export function formatDays(days: number, lang: McpAppLang): string {
  const n = Math.round(days);
  return lang === 'en' ? `${n}d` : `${n} 天`;
}

export function formatStage(stage: number, lang: McpAppLang): string {
  const n = Math.round(stage);
  return lang === 'en' ? `Stage ${n}` : lang === 'zh-TW' ? `第 ${n} 階` : `第 ${n} 阶`;
}

export function formatStep(step: number, lang: McpAppLang): string {
  const n = Math.round(step);
  return lang === 'en' ? `step ${n}` : `第 ${n} 步`;
}

export function dotTone(modeOrStatus: string): string {
  if (modeOrStatus === 'error' || modeOrStatus === 'failed' || modeOrStatus === 'timeout') return 'err';
  if (modeOrStatus === 'breathing' || modeOrStatus === 'waiting' || modeOrStatus === 'queued' || modeOrStatus === 'pending') return 'warn';
  if (modeOrStatus === 'idle' || modeOrStatus === 'done' || modeOrStatus === 'completed' || modeOrStatus === 'stale' || modeOrStatus === 'aborted' || modeOrStatus === 'canceled' || modeOrStatus === 'cancelled' || modeOrStatus === 'paused') return 'idle';
  return '';
}
