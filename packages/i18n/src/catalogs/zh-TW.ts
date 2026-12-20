import { convertRecordToZhTw } from '../zh-tw.js';
import type { HostMessageKey, OasisMessageKey } from './keys.js';
import { ZH_CN_HOST, ZH_CN_OASIS } from './zh-CN.js';

export const ZH_TW_OASIS: Readonly<Record<OasisMessageKey, string>> = convertRecordToZhTw(
  ZH_CN_OASIS,
  {
    'oasis.brand': '綠洲',
    'oasis.studio.overview': '總覽',
    'oasis.studio.usage': '用量',
    'oasis.studio.appearance': '外觀',
    'oasis.studio.general': '一般',
    'oasis.studio.proxy': '代理伺服器',
    'oasis.studio.sync': '同步',
    'oasis.studio.ai': 'AI 助理',
    'oasis.studio.preview': '檔案預覽',
    'oasis.studio.packs': '擴充套件',
    'oasis.studio.rules': '自動化',
    'oasis.studio.health': '診斷',
    'oasis.studio.search': '搜尋功能…',
    'oasis.studio.noResults': '找不到符合的功能',
    'oasis.studio.all': '全部',
    'oasis.studio.sessions': '工作階段',
    'oasis.studio.focus': '今日專注',
    'oasis.studio.quota': '剩餘額度',
    'oasis.studio.quotaEmpty': '尚無額度資料',
    'oasis.studio.recent': '最近 {n} 筆請求',
    'oasis.studio.copyFailed': '複製失敗，請手動複製',
    'oasis.studio.customize': '自訂',
    'oasis.studio.noSessions': '在 App 或 CLI 開始對話後，就會在這裡看到該工作階段。',
    'oasis.studio.streak': '已連續 {n} 天',
    'oasis.studio.reconnecting': '正在重新連線',
    'oasis.studio.unavailable': '暫時無法使用',
    'oasis.theme.obsidian': '曜石暗夜',
    'oasis.theme.vesper': '暮藍夜曲'
  }
);

export const ZH_TW_HOST: Readonly<Record<HostMessageKey, string>> = convertRecordToZhTw(
  ZH_CN_HOST,
  {
    'Reveal in Finder': '在 Finder 中顯示',
    'Show in File Explorer': '在檔案總管中顯示'
  }
);
