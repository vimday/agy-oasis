import type { VectorCompanionId, VectorCompanionMood } from './companion-vector-ir.js';
import { isAiCompanionId } from './vector-companions.js';

export type DesktopPetStyleId =
  | 'auto' | 'billboard' | 'cyber' | 'rain' | 'noir' | 'coat' | 'sync' | 'glitch' | 'hologram'
  | 'royal' | 'knight' | 'holiday' | 'duo'
  | 'sailor' | 'hoodie' | 'r1' | 'plush' | 'chibi'
  | 'basalt' | 'xenonite' | 'eva'
  | 'tars' | 'case' | 'endurance';

export const JOI_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'billboard', 'cyber', 'rain', 'noir', 'coat', 'sync', 'glitch', 'hologram']);
export const MOONLAB_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'royal', 'knight', 'holiday', 'duo']);
export const WHALE_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'sailor', 'hoodie', 'r1', 'plush', 'chibi']);
export const ROCKY_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'basalt', 'xenonite', 'eva']);
export const TARS_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'tars', 'case', 'endurance']);

export function getStyleIdsForCompanion(id: VectorCompanionId): readonly DesktopPetStyleId[] {
  if (id === 'joi') return JOI_STYLE_IDS;
  if (id === 'whale') return WHALE_STYLE_IDS;
  if (id === 'rocky') return ROCKY_STYLE_IDS;
  if (id === 'tars') return TARS_STYLE_IDS;
  if (id === 'pup' || id === 'golden') return MOONLAB_STYLE_IDS;
  return [];
}

// Zero-based [entry, exit) contacts for each independently recorded stride.
const AI_STRIDES = {
  claude: [20, 53], gemini: [3, 69], chatgpt: [22, 58], grok: [30, 61],
} as const;

// Camera offsets are calibrated on a 320-unit plane, independent of cell size. Legacy
// 4×3 and 6×6 sheets (including locally imported clips) retain their timing.
export function companionTake(id: string, width: number, height: number, pose?: string) {
  if (isAiCompanionId(id) && width === 3168 && height === 2816) {
    const [loopStart, loopEnd] = AI_STRIDES[id];
    return { cols: 9, rows: 8, loopStart, loopEnd, scale: 1.125, dx: 0, dy: 0 };
  }
  if (id === 'pup' && width === 2880 && height === 2560) return { cols: 9, rows: 8, loopStart: 14, loopEnd: 38, scale: 1.125, dx: 0, dy: 0 };
  if (id === 'pup' && width === 2560 && height === 1920) return { cols: 8, rows: 6, loopStart: 17, loopEnd: 37, scale: 1.02, dx: 0, dy: -3 };
  if (id === 'golden' && width === 2880 && height === 2560) return { cols: 9, rows: 8, loopStart: 22, loopEnd: 44, scale: 1.125, dx: 0, dy: 0 };
  if (id === 'whale' && width === 2880 && height === 2560) {
    return pose === 'chibi'
      ? { cols: 9, rows: 8, loopStart: 5, loopEnd: 63, scale: 1.125, dx: 0, dy: 0 }
      : { cols: 9, rows: 8, loopStart: 2, loopEnd: 70, scale: 1.125, dx: 0, dy: 0 };
  }
  if (id === 'joi' && width === 3168 && height === 2816) {
    if (pose === 'cyber') return { cols: 9, rows: 8, loopStart: 29, loopEnd: 59, scale: 1.125, dx: 0, dy: 0 };
    if (pose === 'billboard') return { cols: 9, rows: 8, loopStart: 4, loopEnd: 69, scale: 1.125, dx: 0, dy: 0 };
    return { cols: 9, rows: 8, loopStart: 4, loopEnd: 65, scale: 1.125, dx: 0, dy: 0 };
  }
  if (id === 'joi' && width === 3640 && height === 2520) return { cols: 13, rows: 9, loopStart: 46, loopEnd: 79, scale: 1.065, dx: -1, dy: -3 };
  if (id === 'joi' && width === 3200 && height === 2560) return { cols: 10, rows: 8, loopStart: 0, loopEnd: 80, scale: 1.065, dx: -1, dy: -3 };
  if (id === 'rocky' && width === 2880 && height === 2560) return { cols: 9, rows: 8, loopStart: 18, loopEnd: 54, scale: 1.125, dx: 0, dy: 0 };
}

export function defaultPoseForCompanion(id: VectorCompanionId): string {
  return id === 'joi' ? 'coat' : 'idle';
}

/**
 * Resolves the canonical sprite pose key for a companion given its active mood,
 * optional style override (Joi cinematic wardrobe; Moonlab official costumes), and alternating frame flag.
 */
export function resolveCompanionPoseKey(
  id: VectorCompanionId,
  mood: VectorCompanionMood | 'happy',
  style: DesktopPetStyleId = 'auto',
  altFrame = false,
): string {
  const m = mood === 'complete' ? 'happy' : mood;
  if (id === 'joi') {
    if (m === 'sleep') return 'coat';
    if (m === 'error') return 'error';
    if (style === 'hologram') return 'coat';
    if ((style as string) === 'domestic') return 'sync';
    if (style && style !== 'auto' && JOI_STYLE_IDS.includes(style)) return style === 'glitch' ? 'error' : style;
    if (m === 'working') return 'rain';
    if (m === 'waiting') return 'coat';
    if (m === 'reading') return 'noir';
    if (m === 'happy') return 'sync';
    return 'coat';
  }
  if (id === 'whale') {
    if (m === 'sleep' || m === 'error') return m;
    if (style && style !== 'auto' && WHALE_STYLE_IDS.includes(style)) return style === 'sailor' ? 'idle' : style;
    if (m === 'working' || m === 'reading' || m === 'waiting' || m === 'happy') return m;
    return 'idle';
  }
  if (id === 'rocky') {
    if (m === 'sleep' || m === 'error') return m;
    if (style && style !== 'auto' && ROCKY_STYLE_IDS.includes(style)) return style === 'basalt' ? 'idle' : style;
    if (m === 'working' || m === 'reading' || m === 'waiting' || m === 'happy') return m;
    return 'idle';
  }
  if (id === 'tars') {
    if (m === 'sleep' || m === 'error') return m;
    if (style && style !== 'auto' && TARS_STYLE_IDS.includes(style)) return style === 'tars' ? 'idle' : style;
    if (m === 'working' || m === 'reading' || m === 'waiting' || m === 'happy') return m;
    return 'idle';
  }
  if (isAiCompanionId(id)) {
    if (m === 'reading') return 'working';
    if (m === 'working' || m === 'waiting' || m === 'happy' || m === 'sleep' || m === 'error') return m;
    return 'idle';
  }
  if (m === 'sleep') return 'sleep';
  if (m === 'error') return 'error';
  if (style && style !== 'auto' && MOONLAB_STYLE_IDS.includes(style)) return style;
  if (m === 'working') return altFrame ? 'working_b' : 'working';
  if (m === 'reading' || m === 'waiting' || m === 'happy') return m;
  return 'idle';
}

export function resolveJoiStyleLabel(style: DesktopPetStyleId, locale?: string): string {
  return resolvePetStyleLabel(style, locale);
}

const hologramLabels = new Map([
  ['zh', '全息投影'], ['ja', 'ホログラム'], ['ko', '홀로그램'], ['fr', 'Hologramme'],
  ['de', 'Hologramm'], ['es', 'Holograma'], ['ru', 'Голограмма'], ['vi', 'Ảnh ba chiều'],
  ['pt', 'Holograma'], ['tr', 'Hologram'], ['th', 'โฮโลแกรม'],
]);

export function resolvePetStyleLabel(style: DesktopPetStyleId, locale?: string): string {
  const isZh = typeof locale === 'string' && /^zh\b/i.test(locale.trim());
  const isTw = typeof locale === 'string' && /^zh-(tw|hk|mo)\b/i.test(locale.trim());
  if (style === 'auto') return isTw ? '自動多態' : isZh ? '自动多态' : 'Auto';
  if (style === 'billboard') return isTw ? '霓虹夜幕' : isZh ? '霓虹夜幕' : 'Billboard';
  if (style === 'cyber') return isTw ? '霓虹風衣' : isZh ? '霓虹风衣' : 'Cyber';
  if (style === 'rain') return isTw ? '雨夜雨衣' : isZh ? '雨夜雨衣' : 'Rain';
  if (style === 'noir') return isTw ? '暗夜旗袍' : isZh ? '暗夜旗袍' : 'Noir';
  if (style === 'coat') return isTw ? '黑衣風衣' : isZh ? '黑衣风衣' : 'Coat';
  if (style === 'sync') return isTw ? '暮色禮服' : isZh ? '暮色礼服' : 'Sync';
  if (style === 'glitch') return isTw ? '關切神態' : isZh ? '关切神态' : 'Concerned';
  if (style === 'hologram') return hologramLabels.get(locale?.trim().slice(0, 2).toLowerCase() ?? '') ?? 'Hologram';
  if (style === 'royal') return isTw ? '國王王座' : isZh ? '国王王座' : 'Royal';
  if (style === 'knight') return isTw ? '勇敢騎士' : isZh ? '勇敢骑士' : 'Knight';
  if (style === 'holiday') return isTw ? '聖誕圍巾' : isZh ? '圣诞围巾' : 'Holiday';
  if (style === 'duo') return isTw ? '雙狗貼貼' : isZh ? '双狗贴贴' : 'Duo';
  if (style === 'sailor') return isTw ? '深海制服' : isZh ? '深海制服' : 'Sailor';
  if (style === 'hoodie') return isTw ? '大肥魚衛衣' : isZh ? '大肥鱼卫衣' : 'Hoodie';
  if (style === 'r1') return isTw ? 'R1 星海裙' : isZh ? 'R1 星海裙' : 'R1 Star';
  if (style === 'plush') return isTw ? '純萌大肥魚' : isZh ? '纯萌大肥鱼' : 'Whale';
  if (style === 'chibi') return isTw ? 'Q 版藍鯨娘' : isZh ? 'Q 版蓝鲸娘' : 'Chibi Whale';
  if (style === 'basalt') return isTw ? '火山岩原版' : isZh ? '火山岩原版' : 'Basalt';
  if (style === 'xenonite') return isTw ? '氙石晶甲' : isZh ? '氙石晶甲' : 'Xenonite';
  if (style === 'eva') return isTw ? '深空航天服' : isZh ? '深空航天服' : 'EVA Suit';
  if (style === 'tars') return isTw ? '鈦金原版' : isZh ? '钛金原版' : 'Titanium';
  if (style === 'case') return isTw ? '暗夜 CASE' : isZh ? '暗夜 CASE' : 'CASE';
  return isTw ? '永恆號白金' : isZh ? '永恒号白金' : 'Endurance';
}
