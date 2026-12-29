import type { LocaleId } from '../types.js';
import { EN_THEMES_V27, THEMES_V27_BY_LOCALE } from './themes-v27.js';
import { EN_TYPOGRAPHY_I18N, TYPOGRAPHY_I18N_BY_LOCALE } from './typography-i18n.js';
import { EN_V230_I18N, V230_I18N_BY_LOCALE } from './v230-i18n.js';

/** v2.26.0–v2.30.0 Architectural flagships, curated theme studio, typography & Wave 2 labels across all 13 locales. */
export const EN_THEMES_V26 = {
  'oasis.theme.monolith': 'Monolith',
  'oasis.theme.kanso': 'Kanso',
  'oasis.theme.groupFlagship': 'Dual-Polarity Flagships',
  'oasis.theme.groupLight': 'Light Editorial',
  'oasis.theme.groupFlatDark': 'Flat & Luxury Dark',
  'oasis.theme.groupClassicDark': 'Classic Dark',
  ...EN_THEMES_V27,
  ...EN_TYPOGRAPHY_I18N,
  ...EN_V230_I18N,
} as const;

type ThemeV26Record = Readonly<Record<keyof typeof EN_THEMES_V26, string>>;

const V26_ONLY: Readonly<Record<Exclude<LocaleId, 'en' | 'zh-TW'>, Record<string, string>>> = {
  'zh-CN': {
    'oasis.theme.monolith': '极简冷岩',
    'oasis.theme.kanso': '枯山石庭',
    'oasis.theme.groupFlagship': '双极高定旗舰',
    'oasis.theme.groupLight': '浅色书房',
    'oasis.theme.groupFlatDark': '扁平与黑金暗色',
    'oasis.theme.groupClassicDark': '经典暗色',
  },
  ja: {
    'oasis.theme.monolith': 'モノリス冷岩',
    'oasis.theme.kanso': '簡素・枯山水',
    'oasis.theme.groupFlagship': 'デュアル極性フラッグシップ',
    'oasis.theme.groupLight': 'ライトエディトリアル',
    'oasis.theme.groupFlatDark': 'フラット＆ラグジュアリー',
    'oasis.theme.groupClassicDark': 'クラシックダーク',
  },
  ko: {
    'oasis.theme.monolith': '모놀리스',
    'oasis.theme.kanso': '칸소 선원',
    'oasis.theme.groupFlagship': '듀얼 플래그십',
    'oasis.theme.groupLight': '라이트 에디토리얼',
    'oasis.theme.groupFlatDark': '플랫 & 럭셔리 다크',
    'oasis.theme.groupClassicDark': '클래식 다크',
  },
  fr: {
    'oasis.theme.monolith': 'Monolithe',
    'oasis.theme.kanso': 'Kanso Jardin',
    'oasis.theme.groupFlagship': 'Phares double polarité',
    'oasis.theme.groupLight': 'Éditorial clair',
    'oasis.theme.groupFlatDark': 'Plat & luxe sombre',
    'oasis.theme.groupClassicDark': 'Sombre classique',
  },
  de: {
    'oasis.theme.monolith': 'Monolith',
    'oasis.theme.kanso': 'Kanso Garten',
    'oasis.theme.groupFlagship': 'Dual-Flaggschiffe',
    'oasis.theme.groupLight': 'Helles Editorial',
    'oasis.theme.groupFlatDark': 'Flach & Luxus-Dunkel',
    'oasis.theme.groupClassicDark': 'Klassisches Dunkel',
  },
  es: {
    'oasis.theme.monolith': 'Monolito',
    'oasis.theme.kanso': 'Kanso Jardín',
    'oasis.theme.groupFlagship': 'Insignias duales',
    'oasis.theme.groupLight': 'Editorial claro',
    'oasis.theme.groupFlatDark': 'Plano y lujo oscuro',
    'oasis.theme.groupClassicDark': 'Oscuro clásico',
  },
  'pt-BR': {
    'oasis.theme.monolith': 'Monólito',
    'oasis.theme.kanso': 'Kanso Jardim',
    'oasis.theme.groupFlagship': 'Destaques duais',
    'oasis.theme.groupLight': 'Editorial claro',
    'oasis.theme.groupFlatDark': 'Plano e luxo escuro',
    'oasis.theme.groupClassicDark': 'Escuro clássico',
  },
  ru: {
    'oasis.theme.monolith': 'Монолит',
    'oasis.theme.kanso': 'Кансо',
    'oasis.theme.groupFlagship': 'Двойные флагманы',
    'oasis.theme.groupLight': 'Светлые журнальные',
    'oasis.theme.groupFlatDark': 'Плоские и премиум',
    'oasis.theme.groupClassicDark': 'Классические тёмные',
  },
  tr: {
    'oasis.theme.monolith': 'Monolit',
    'oasis.theme.kanso': 'Kanso Bahçe',
    'oasis.theme.groupFlagship': 'Çift Kutuplu Amiral',
    'oasis.theme.groupLight': 'Açık Editoryal',
    'oasis.theme.groupFlatDark': 'Düz & Lüks Koyu',
    'oasis.theme.groupClassicDark': 'Klasik Koyu',
  },
  vi: {
    'oasis.theme.monolith': 'Đơn Khối Lạnh',
    'oasis.theme.kanso': 'Kanso Thiền Viên',
    'oasis.theme.groupFlagship': 'Chủ lực Hai cực',
    'oasis.theme.groupLight': 'Sáng Biên tập',
    'oasis.theme.groupFlatDark': 'Phẳng & Tối Cao cấp',
    'oasis.theme.groupClassicDark': 'Tối Cổ điển',
  },
  th: {
    'oasis.theme.monolith': 'โมโนลิธ',
    'oasis.theme.kanso': 'คันโซสวนหิน',
    'oasis.theme.groupFlagship': 'เรือธงสองขั้ว',
    'oasis.theme.groupLight': 'สว่างเอดิทอเรียล',
    'oasis.theme.groupFlatDark': 'แฟลตและหรูหรามืด',
    'oasis.theme.groupClassicDark': 'มืดคลาสสิก',
  },
};

export const THEMES_V26_BY_LOCALE: Readonly<Record<Exclude<LocaleId, 'en' | 'zh-TW'>, ThemeV26Record>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(V26_ONLY) as Array<Exclude<LocaleId, 'en' | 'zh-TW'>>).map((loc) => [
      loc,
      Object.freeze({
        ...V26_ONLY[loc], ...THEMES_V27_BY_LOCALE[loc], ...TYPOGRAPHY_I18N_BY_LOCALE[loc], ...V230_I18N_BY_LOCALE[loc],
      }) as ThemeV26Record,
    ]),
  ) as Record<Exclude<LocaleId, 'en' | 'zh-TW'>, ThemeV26Record>,
);
