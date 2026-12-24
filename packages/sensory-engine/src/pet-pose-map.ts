import type { VectorCompanionId, VectorCompanionMood } from './companion-vector-ir.js';

export type DesktopPetStyleId =
  | 'auto' | 'billboard' | 'cyber' | 'rain' | 'noir' | 'domestic' | 'coat' | 'sync' | 'glitch'
  | 'royal' | 'knight' | 'holiday' | 'duo';

export const JOI_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'billboard', 'cyber', 'rain', 'noir', 'domestic', 'coat', 'sync', 'glitch']);
export const MOONLAB_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'royal', 'knight', 'holiday', 'duo']);

export function getStyleIdsForCompanion(id: VectorCompanionId): readonly DesktopPetStyleId[] {
  if (id === 'joi') return JOI_STYLE_IDS;
  if (id === 'pup' || id === 'golden') return MOONLAB_STYLE_IDS;
  return [];
}

export function defaultPoseForCompanion(id: VectorCompanionId): string {
  return id === 'joi' ? 'billboard' : 'idle';
}

/**
 * Resolves the canonical sprite pose key for a companion given its active mood,
 * optional style override (Joi 5 personas; Moonlab official costumes), and alternating frame flag.
 * Returns `''` when the sprite should dissolve cleanly (e.g., Joi Emanator standby sleep).
 */
export function resolveCompanionPoseKey(
  id: VectorCompanionId,
  mood: VectorCompanionMood | 'happy',
  style: DesktopPetStyleId = 'auto',
  altFrame = false,
): string {
  const m = mood === 'complete' ? 'happy' : mood;
  if (id === 'joi') {
    if (m === 'sleep') return '';
    if (m === 'error') return 'error';
    if (style && style !== 'auto' && JOI_STYLE_IDS.includes(style)) return style === 'glitch' ? 'error' : style;
    if (m === 'working') return 'rain';
    if (m === 'waiting') return 'coat';
    if (m === 'reading') return 'noir';
    if (m === 'happy') return 'domestic';
    return 'billboard';
  }
  if (id === 'rocky') {
    if (m === 'working' || m === 'reading' || m === 'happy' || m === 'sleep' || m === 'error') return m;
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

export function resolvePetStyleLabel(style: DesktopPetStyleId, locale?: string): string {
  const isZh = typeof locale === 'string' && /^zh\b/i.test(locale.trim());
  const isTw = typeof locale === 'string' && /^zh-(tw|hk|mo)\b/i.test(locale.trim());
  if (style === 'auto') return isTw ? '自動多態' : isZh ? '自动多态' : 'Auto';
  if (style === 'billboard') return isTw ? '巨幕全息' : isZh ? '巨幕全息' : 'Billboard';
  if (style === 'cyber') return isTw ? '霓虹幻夢' : isZh ? '棱镜幻梦' : 'Cyber';
  if (style === 'rain') return isTw ? '雨夜雨衣' : isZh ? '雨夜雨衣' : 'Rain';
  if (style === 'noir') return isTw ? '暗夜旗袍' : isZh ? '暗夜旗袍' : 'Noir';
  if (style === 'domestic') return isTw ? '暖金復古' : isZh ? '暖金复古' : '1950s';
  if (style === 'coat') return isTw ? '黑衣大衣' : isZh ? '黑衣风衣' : 'Coat';
  if (style === 'sync') return isTw ? '霓虹同頻' : isZh ? '霓虹同频' : 'Sync';
  if (style === 'glitch') return isTw ? '信號裂隙' : isZh ? '信号裂隙' : 'Glitch';
  if (style === 'royal') return isTw ? '國王王座' : isZh ? '国王王座' : 'Royal';
  if (style === 'knight') return isTw ? '勇敢騎士' : isZh ? '勇敢骑士' : 'Knight';
  if (style === 'holiday') return isTw ? '聖誕圍巾' : isZh ? '圣诞围巾' : 'Holiday';
  return isTw ? '雙狗貼貼' : isZh ? '双狗贴贴' : 'Duo';
}
