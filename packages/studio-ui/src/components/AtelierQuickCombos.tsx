import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import type { ThemeParams } from '../types.js';

export interface AtelierQuickComboPatch {
  proseAccent: 'balanced' | 'editorial';
  editorialHeadings: boolean;
  surfaceGrain: boolean;
}

export const VELVET_STANDARD_COMBO: AtelierQuickComboPatch = {
  proseAccent: 'balanced',
  editorialHeadings: false,
  surfaceGrain: false,
};

export const EDITORIAL_CRAFT_COMBO: AtelierQuickComboPatch = {
  proseAccent: 'editorial',
  editorialHeadings: true,
  surfaceGrain: true,
};

export function AtelierQuickCombos({
  theme,
  language,
  hostLang,
  disabled,
  onSelect,
}: {
  theme: ThemeParams;
  language?: string;
  hostLang?: string | null;
  disabled?: boolean;
  onSelect: (patch: AtelierQuickComboPatch) => void;
}) {
  const loc = resolveEffectiveLocale(language, hostLang ?? null);
  const isZh = loc.startsWith('zh');
  const fmt = (s: string) => (loc === 'zh-TW' ? toZhTw(s) : s);
  const isEditorial = theme.proseAccent === 'editorial' && Boolean(theme.editorialHeadings) && Boolean(theme.surfaceGrain);
  const isVelvet = (theme.proseAccent ?? 'balanced') === 'balanced' && !theme.editorialHeadings && !theme.surfaceGrain;

  return (
    <div class="oasis-quick-combos" role="group" aria-label={isZh ? fmt('一键阅读排版预设') : 'One-click editorial craft presets'}>
      <span class="oasis-quick-combos-label">{isZh ? fmt('排版质感') : 'Craft Preset'}</span>
      <button
        type="button"
        class="oasis-quick-combo-chip"
        data-combo="velvet"
        data-active={String(isVelvet)}
        aria-pressed={isVelvet}
        disabled={disabled}
        title={isZh ? fmt('均衡正文微彩 · 纯净哑光画布（日常默认）') : 'Balanced prose accents · clean matte canvas (daily default)'}
        onClick={() => { if (!isVelvet) onSelect(VELVET_STANDARD_COMBO); }}
      >
        <span>{isZh ? fmt('丝绒标准') : 'Velvet Standard'}</span>
      </button>
      <button
        type="button"
        class="oasis-quick-combo-chip"
        data-combo="editorial"
        data-active={String(isEditorial)}
        aria-pressed={isEditorial}
        disabled={disabled}
        title={isZh ? fmt('一键开启杂志双色微彩 + 展示体大标题 + 0-FPS 哑光微颗粒') : 'One-click Editorial prose accents + display headings + 0-FPS micro-grain'}
        onClick={() => { if (!isEditorial) onSelect(EDITORIAL_CRAFT_COMBO); }}
      >
        <span>{isZh ? fmt('✦ 杂志精排') : '✦ Editorial Craft'}</span>
      </button>
    </div>
  );
}
