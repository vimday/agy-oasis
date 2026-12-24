import type { VectorCompanionId, VectorCompanionMood } from './companion-vector-ir.js';

export type DesktopPetStyleId = 'auto' | 'billboard' | 'rain' | 'noir' | 'domestic' | 'glitch';
export const JOI_STYLE_IDS: readonly DesktopPetStyleId[] = Object.freeze(['auto', 'billboard', 'rain', 'noir', 'domestic', 'glitch']);

export function defaultPoseForCompanion(id: VectorCompanionId): string {
  return id === 'joi' ? 'billboard' : 'idle';
}

/**
 * Resolves the canonical sprite pose key for a companion given its active mood,
 * optional style override (for Blade Runner 2049 Joi), and alternating frame flag.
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
    if (style && style !== 'auto') return style === 'glitch' ? 'error' : style;
    if (m === 'working' || m === 'waiting') return 'rain';
    if (m === 'reading') return 'noir';
    if (m === 'happy') return 'domestic';
    return 'billboard';
  }
  if (id === 'rocky') {
    if (m === 'working' || m === 'reading' || m === 'happy' || m === 'sleep' || m === 'error') return m;
    return 'idle';
  }
  if (m === 'working') return altFrame ? 'working_b' : 'working';
  if (m === 'happy' || m === 'sleep' || m === 'error') return m;
  return 'idle';
}

export function resolveJoiStyleLabel(style: DesktopPetStyleId, locale?: string): string {
  const isZh = typeof locale === 'string' && /^zh\b/i.test(locale.trim());
  const isTw = typeof locale === 'string' && /^zh-(tw|hk|mo)\b/i.test(locale.trim());
  if (style === 'auto') return isTw ? '自動換裝' : isZh ? '自动换装' : 'Auto';
  if (style === 'billboard') return isTw ? '巨幕全息' : isZh ? '巨幕全息' : 'Billboard';
  if (style === 'rain') return isTw ? '雨夜雨衣' : isZh ? '雨夜雨衣' : 'Rain';
  if (style === 'noir') return isTw ? '暗夜旗袍' : isZh ? '暗夜旗袍' : 'Noir';
  if (style === 'domestic') return isTw ? '暖金復古' : isZh ? '暖金复古' : '1950s';
  return isTw ? '信號裂隙' : isZh ? '信号裂隙' : 'Glitch';
}
