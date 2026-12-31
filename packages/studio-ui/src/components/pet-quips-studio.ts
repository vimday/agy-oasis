import type { OasisMessageKey } from '@agy-oasis/i18n';
import { toZhTw } from '@agy-oasis/i18n/studio';
import type { OasisPetQuips, OasisPetSourceFormat } from '@agy-oasis/protocol/browser';
import {
  getVectorCompanionQuipPool,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { StudioSnapshot } from '../types.js';
import { STUDIO_PET_QUIPS_EXTRA as EXTRA, type StudioExtraQuipKey } from './pet-quips-data.js';

export type StudioQuipCategory = VectorCompanionMood | 'poke1' | 'trick' | 'squeeze' | 'dizzy' | 'scroll' | StudioExtraQuipKey;

const bags = new Map<string, { order: number[]; cursor: number; last: number }>();
function shuffle(n: number, avoid: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  if (n > 1 && a[0] === avoid) { const k = 1 + Math.floor(Math.random() * (n - 1)); [a[0], a[k]] = [a[k]!, a[0]!]; }
  return a;
}

const CUSTOM_STUDIO_FALLBACK: Readonly<Record<'idle' | 'working' | 'waiting' | 'happy' | 'error' | 'click' | 'dance', readonly [string, string]>> = {
  idle: ['Right here beside you! ♥|Ready whenever you are.', '我就在你旁边陪着你！♥|随时待命出发～'],
  working: ['Working steadily!|In the flow right now!', '正在全力推进中！|进入高效心流状态啦！'],
  waiting: ['Your turn! Ready when you are.', '轮到你啦！等你确认信号～'],
  happy: ['All green! Nicely done! ♥|Awesome work!', '全绿通关！做得真棒！♥|漂亮收工！'],
  error: ['Oops—let’s check this error!', '哎呀发现小报错，咱们一起修！'],
  click: ['Hehe! Pat received! ♥|Always cheering for you!', '嘿嘿！摸摸收到啦！♥|一直都在为你加油哦！'],
  dance: ['Victory celebration dance! ♪', '欢庆胜利四拍舞！♪'],
};

function customStudioPool(category: StudioQuipCategory, isZh: boolean, quips?: OasisPetQuips): readonly string[] {
  const bucket: keyof typeof CUSTOM_STUDIO_FALLBACK = category === 'dance' ? 'dance'
    : (category === 'trick' || category === 'complete' || category === 'fastSpeed' || category === 'treat') ? 'happy'
    : category === 'waiting' ? 'waiting'
    : category === 'error' ? 'error'
    : (category === 'working' || category === 'reading' || category === 'multiAgent') ? 'working'
    : (category.startsWith('poke') || category === 'headPat' || category === 'bellyTickle' || category === 'rub' || category === 'squeeze') ? 'click'
    : 'idle';
  if (quips) {
    const mapped = bucket === 'dance' ? 'happy' : bucket;
    if (isZh) {
      const zhList = quips.zh?.[category] ?? quips.zh?.[bucket] ?? quips.zh?.[mapped];
      if (zhList?.length) return zhList;
    } else {
      const direct = (quips as Record<string, unknown>)[category];
      const bucketList = (quips as Record<string, unknown>)[bucket];
      const enList = Array.isArray(direct) && direct.length ? direct
        : Array.isArray(bucketList) && bucketList.length ? bucketList
        : quips[mapped as keyof Omit<OasisPetQuips, 'zh'>];
      if (Array.isArray(enList) && enList.length) return enList as readonly string[];
    }
  }
  return CUSTOM_STUDIO_FALLBACK[bucket][isZh ? 1 : 0].split('|');
}

export function pickStudioQuip(
  character: VectorCompanionId,
  category: StudioQuipCategory,
  isZh: boolean,
  opts?: { locale?: string; custom?: boolean; customQuips?: OasisPetQuips },
): string {
  const pool = (opts?.custom || opts?.customQuips)
    ? customStudioPool(category, isZh, opts.customQuips)
    : (() => {
        const extraEntry = (EXTRA[character] as Record<string, readonly [string, string] | undefined> | undefined)?.[category];
        return extraEntry
          ? extraEntry[isZh ? 1 : 0].split('|')
          : getVectorCompanionQuipPool(character, category === 'poke1' ? 'poke' : (category as VectorCompanionMood), isZh ? 'zh-CN' : 'en');
      })();
  const fmt = (s: string) => (opts?.locale === 'zh-TW' ? toZhTw(s) : s);
  if (pool.length <= 1) return fmt(pool[0] ?? '');
  const customTag = opts?.custom ? `custom:${opts.customQuips?.idle?.[0]?.slice(0, 12) ?? character}` : character;
  const key = `${customTag}:${isZh ? 'z' : 'e'}:${category}`;
  let b = bags.get(key);
  if (!b || b.order.length !== pool.length) { b = { order: shuffle(pool.length, -1), cursor: 0, last: -1 }; bags.set(key, b); }
  if (b.cursor >= b.order.length) { b.order = shuffle(pool.length, b.last); b.cursor = 0; }
  const idx = b.order[b.cursor++]!; b.last = idx;
  return fmt(pool[idx] ?? pool[0] ?? '');
}

export function formatSourceFormatLabel(fmt: OasisPetSourceFormat, locale: string): string {
  if (fmt === 'confirmo-8x7') return 'Confirmo 8×7';
  if (fmt === 'codex-8x9') return 'Codex 8×9';
  if (fmt === 'codex-8x11') return 'Codex 8×11';
  if (fmt === 'oasis-8x8') return 'Oasis 8×8';
  return locale === 'zh-TW' ? '自訂圖集' : locale === 'zh-CN' ? '自定义图集' : 'Custom Atlas';
}

export function resolvePokeTierCategory(streak: number): StudioQuipCategory {
  return streak >= 10 ? 'poke10' : streak >= 6 ? 'poke6' : streak >= 3 ? 'poke3' : 'poke1';
}

export const PET_PLAY_LABELS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['🦴 Fetch', '🦴 接骨头'],
  golden: ['🎾 Catch', '🎾 接网球'],
  whale: ['🫧 Feast', '🫧 泡泡干饭'],
  rocky: ['👊 Bump!', '👊 碰个拳'],
  joi: ['✦ Rain', '✦ 雨夜同行'],
  tars: ['◈ Humor', '◈ 幽默度'],
  claude: ['✳ Audit', '✳ 审 Diff'],
  gemini: ['✦ Prism', '✦ 星棱镜'],
  chatgpt: ['❖ Plan', '❖ 三步梳理'],
  grok: ['⚡ Roast', '⚡ 毒舌吐槽'],
};
export const PET_ZH_TW_SUBS: Readonly<Record<VectorCompanionId, string>> = {
  pup: '小白 · 官方畫風', golden: '小金毛 · 官方畫風', whale: 'DeepSeek · 藍色大肥魚', rocky: '挽救計畫·寫實石頭', joi: '銀翼殺手 2049', tars: '星際效應 · 鈦金矩陣',
  claude: '橙髮優等生 · 像素小蟹', gemini: '紫藍異瞳貓耳 · 哈基米', chatgpt: '銀髮白龍前輩 · 翡翠回紋', grok: '金髮雙馬尾 · 小紅熊貓',
};
const READING_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '阅读', 'zh-TW': '閱讀', ja: '読取', ko: '읽기', fr: 'Lecture', de: 'Lesen',
  es: 'Leyendo', ru: 'Чтение', 'pt-BR': 'Lendo', vi: 'Đọc', tr: 'Okuma', th: 'กำลังอ่าน',
};
const SLEEP_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '休眠', 'zh-TW': '休眠', ja: '休止', ko: '휴면', fr: 'Veille', de: 'Ruhe',
  es: 'Reposo', ru: 'Сон', 'pt-BR': 'Repouso', vi: 'Ngủ', tr: 'Uyku', th: 'พักผ่อน',
};
export function formatPetMoodLabel(mood: VectorCompanionMood, locale: string, t: (k: OasisMessageKey) => string): string {
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  if (mood === 'idle') return cap(t('oasis.status.idle'));
  if (mood === 'working') return cap(t('oasis.status.working'));
  if (mood === 'waiting') return cap(t('oasis.status.waiting'));
  if (mood === 'complete') return cap(t('oasis.session.doneSubagents'));
  if (mood === 'error') return cap(t('oasis.power.errorLabel'));
  return mood === 'reading' ? (READING_LABELS[locale] ?? 'Reading') : (SLEEP_LABELS[locale] ?? 'Sleep');
}

export function detectLiveStudioContext(snapshot: StudioSnapshot): StudioQuipCategory | null {
  const active = snapshot.sessions?.filter((s) => s.orbState === 'working' || s.orbState === 'searching' || s.orbState === 'solving' || s.orbState === 'composing') ?? [];
  const primary = active[0] ?? snapshot.sessions?.[0];
  if (primary && primary.contextKnown !== false && primary.ctxPercent >= 80) return 'highCtx';
  if (typeof snapshot.quota?.fiveHourRemaining === 'number' && snapshot.quota.fiveHourRemaining <= 0.2) return 'quotaLow';
  const runningSubs = (snapshot.sessions ?? []).reduce((n, s) => n + s.subagents.filter((a) => a.status === 'running').length, 0);
  if (active.length >= 2 || runningSubs >= 2) return 'multiAgent';
  if ((snapshot.requests?.[0]?.tps ?? 0) >= 100) return 'fastSpeed';
  const hr = new Date().getHours();
  return hr >= 23 || hr <= 4 ? 'lateNight' : hr >= 5 && hr <= 10 ? 'morning' : null;
}
