import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import type { DesktopPetTemperament } from '@agy-oasis/protocol/browser';

export interface V24LocaleCopy {
  readonly isZh: boolean;
  readonly tx: (zhText: string, enText: string) => string;
  readonly temperamentLabel: string;
  readonly temperaments: ReadonlyArray<{ id: DesktopPetTemperament; label: string }>;
  readonly burnLasts: string;
  readonly burnEta: (etaText: string) => string;
  readonly advisorTitle: string;
  readonly advisorSubtitle: string;
  readonly topSessionsTitle: string;
  readonly lanesTitle: string;
  readonly laneAttention: string;
  readonly laneRunning: string;
  readonly laneRecent: string;
  readonly laneEmpty: string;
  readonly inspectSession: string;
}

export function formatBurnEtaMinutes(minutes: number | null | undefined, isZh: boolean, isZhTw: boolean): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) return '';
  const m = Math.round(minutes);
  if (m < 60) return isZh ? (isZhTw ? `約 ${m} 分` : `约 ${m} 分`) : `~${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h < 24) {
    if (isZh) {
      const s = rem > 0 ? `约 ${h} 小时 ${rem} 分` : `约 ${h} 小时`;
      return isZhTw ? toZhTw(s) : s;
    }
    return rem > 0 ? `~${h}h ${rem}m` : `~${h}h`;
  }
  const d = Math.floor(h / 24);
  const remH = h % 24;
  if (isZh) {
    const s = remH > 0 ? `约 ${d} 天 ${remH} 小时` : `约 ${d} 天`;
    return isZhTw ? toZhTw(s) : s;
  }
  return remH > 0 ? `~${d}d ${remH}h` : `~${d}d`;
}

export function getV24Copy(language?: string, hostLang?: string): V24LocaleCopy {
  const locale = resolveEffectiveLocale(language, hostLang);
  const isZhTw = locale === 'zh-TW';
  const isZh = locale === 'zh-CN' || isZhTw;
  const tx = (zhText: string, enText: string): string => (!isZh ? enText : isZhTw ? toZhTw(zhText) : zhText);
  return {
    isZh,
    tx,
    temperamentLabel: tx('陪伴克制度', 'Temperament'),
    temperaments: [
      { id: 'quiet', label: tx('安静', 'Quiet') },
      { id: 'calm', label: tx('温和', 'Calm') },
      { id: 'playful', label: tx('灵动', 'Playful') },
    ],
    burnLasts: tx('可持续至重置', 'Lasts to reset'),
    burnEta: (etaText: string) => tx(`预计耗尽 ${etaText}`, `ETA ${etaText}`),
    advisorTitle: tx('缓存与上下文建议', 'Cache & Context Advisor'),
    advisorSubtitle: tx('优先检查上下文占用高或缓存命中率下降的会话。', 'Spot context saturation and cache churn before quota spikes'),
    topSessionsTitle: tx('高消耗会话', 'Top sessions by cost'),
    lanesTitle: tx('代理活动', 'Agent activity'),
    laneAttention: tx('待处理', 'Needs Attention'),
    laneRunning: tx('执行中', 'Running'),
    laneRecent: tx('近期完成', 'Recently completed'),
    laneEmpty: tx('当前空闲', 'Clear'),
    inspectSession: tx('查看会话', 'Inspect'),
  };
}
