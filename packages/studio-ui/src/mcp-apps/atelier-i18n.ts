import type { McpAppLang } from './sdk-bridge.js';

export interface SwatchSet {
  s0: string;
  s1?: string;
  s2: string;
  fg: string;
  accent: string;
  border: string;
}

export interface CatalogPreset {
  id: string;
  name: string;
  zhName: string;
  zhTwName?: string;
  description: string;
  school: string;
  mode: 'light' | 'dark';
  adaptive: boolean;
  flat: boolean;
  preview: SwatchSet;
  previewDark?: SwatchSet;
}

export interface AtelierThemeState {
  preset: string;
  mode: 'auto' | 'light' | 'dark';
  applyToHost: boolean;
  surfaceStyle: 'layered' | 'hairline' | 'framed' | 'flat';
  flatBorderless: boolean;
  proseAccent: 'minimal' | 'balanced' | 'editorial';
  userBubbleStyle: 'editorial' | 'rail' | 'plinth' | 'etched' | 'plain';
  surfaceGrain: boolean;
  editorialHeadings: boolean;
  italicComments: boolean;
  fontThicken: boolean;
}

export const ATELIER_I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis Atelier', search: 'Search 42 OKLCH theme families…', attach: 'Attach Theme Spec',
    attached: 'Attached Oasis Atelier theme config.', attachFailed: 'Unable to attach theme spec.',
    saved: 'Saved to Oasis immediately.', saving: 'Saving…', readOnly: 'Read-only preview (host server tools unavailable).',
    loadFailed: 'Failed to load Atelier.', saveFailed: 'Failed to save theme settings.', dualTip: 'Light + Dark',
    all: 'All', flagship: 'Flagship', light: 'Light', flatDark: 'Flat Dark', classicDark: 'Classic Dark', schoolGroup: 'Theme school',
    craft: 'Craft & Optics', polarity: 'Polarity', surface: 'Surface', bubble: 'Chat Bubble', prose: 'Prose Optics',
    mode_auto: 'Auto', mode_dark: 'Dark', mode_light: 'Light',
    surf_flat: 'Flat', surf_layered: 'Layered', surf_hairline: 'Hairline', surf_framed: 'Framed',
    bub_editorial: 'Editorial', bub_rail: 'Rail', bub_plinth: 'Plinth', bub_etched: 'Etched', bub_plain: 'Plain',
    prose_minimal: 'Minimal', prose_balanced: 'Balanced', prose_editorial: 'Editorial',
    applyToHost: 'Host Theme', grain: 'Surface Grain', headings: 'Display Headings', cursive: 'Cursive Comments', thicken: 'Optical Thicken',
    loading: 'Loading 42 OKLCH theme families…', standalone: 'Standalone preview mode.',
    noMatch: 'No matching themes.', clearFilters: 'Clear filters',
    sampleThought: 'Worked for 18s ›',
    sampleUser: 'Refine typography optics & keep zero-seam dark canvas.',
    sampleAiPre: 'OKLCH surfaces calibrated in ', sampleAiPost: ' with calm editorial rhythm.',
  },
  'zh-CN': {
    title: 'Oasis 视觉工坊', search: '搜索 42 套 OKLCH 主题家族…', attach: '附加主题配置',
    attached: '已将当前主题配置附加到下一条消息。', attachFailed: '当前视图无法附加主题配置。',
    saved: '已即时保存并同步。', saving: '保存中…', readOnly: '只读预览模式（当前宿主未开启工具调用）。',
    loadFailed: '加载视觉工坊失败。', saveFailed: '保存主题设置失败。', dualTip: '浅色 + 暗色双极',
    all: '全部', flagship: '双极旗舰', light: '浅色人文', flatDark: '扁平暗色', classicDark: '经典暗色', schoolGroup: '主题流派',
    craft: '材质与排版精调', polarity: '明暗极性', surface: '界面材质', bubble: '聊天气泡', prose: '正文微彩',
    mode_auto: '自动', mode_dark: '暗色', mode_light: '浅色',
    surf_flat: '无界扁平', surf_layered: '层次卡片', surf_hairline: '极细发丝', surf_framed: '经典描边',
    bub_editorial: '出版书签', bub_rail: '左轨色条', bub_plinth: '哑光浮台', bub_etched: '蚀刻细框', bub_plain: '纯净素雅',
    prose_minimal: '素雅', prose_balanced: '均衡', prose_editorial: '杂志',
    applyToHost: '同步宿主主题', grain: '哑光微颗粒', headings: '展示体标题', cursive: '连体斜体注释', thicken: '光学增粗',
    loading: '正在加载 42 套 OKLCH 主题家族…', standalone: '独立预览模式。',
    noMatch: '未找到匹配的主题。', clearFilters: '清除筛选',
    sampleThought: 'Worked for 18s ›',
    sampleUser: '精调正文光学与零边框暗色画布质感。',
    sampleAiPre: 'OKLCH 表面阶梯已在 ', sampleAiPost: ' 完成校准，兼顾出版级对比度与柔和层次。',
  },
  'zh-TW': {
    title: 'Oasis 視覺工坊', search: '搜尋 42 套 OKLCH 主題家族…', attach: '附加主題設定',
    attached: '已將目前主題設定附加至下一則訊息。', attachFailed: '目前檢視無法附加主題設定。',
    saved: '已即時儲存並同步。', saving: '儲存中…', readOnly: '唯讀預覽模式（目前宿主未開啟工具呼叫）。',
    loadFailed: '載入視覺工坊失敗。', saveFailed: '儲存主題設定失敗。', dualTip: '淺色 + 暗色雙極',
    all: '全部', flagship: '雙極旗艦', light: '淺色人文', flatDark: '扁平暗色', classicDark: '經典暗色', schoolGroup: '主題流派',
    craft: '材質與排版精調', polarity: '明暗極性', surface: '介面材質', bubble: '聊天氣泡', prose: '正文微彩',
    mode_auto: '自動', mode_dark: '暗色', mode_light: '淺色',
    surf_flat: '無界扁平', surf_layered: '層次卡片', surf_hairline: '極細髮絲', surf_framed: '經典描邊',
    bub_editorial: '出版書籤', bub_rail: '左軌色條', bub_plinth: '霧面浮台', bub_etched: '蝕刻細框', bub_plain: '純淨素雅',
    prose_minimal: '素雅', prose_balanced: '均衡', prose_editorial: '雜誌',
    applyToHost: '同步宿主主題', grain: '霧面微顆粒', headings: '展示體標題', cursive: '連體斜體註解', thicken: '光學增粗',
    loading: '正在載入 42 套 OKLCH 主題家族…', standalone: '獨立預覽模式。',
    noMatch: '找不到符合的主題。', clearFilters: '清除篩選',
    sampleThought: 'Worked for 18s ›',
    sampleUser: '精調正文光學與零邊框暗色畫布質感。',
    sampleAiPre: 'OKLCH 表面階梯已在 ', sampleAiPost: ' 完成校準，兼顧出版級對比度與柔和層次。',
  },
};

export function bubbleStyleFor(
  style: AtelierThemeState['userBubbleStyle'],
  sw: SwatchSet,
  isDark = true,
): Record<string, string | undefined> {
  const s1 = sw.s1 ?? sw.s0;
  if (style === 'rail') {
    return {
      backgroundColor: `color-mix(in srgb, ${sw.accent} 7%, ${sw.s2})`,
      backgroundImage: `linear-gradient(180deg, color-mix(in srgb, ${sw.accent} 88%, transparent) 0%, color-mix(in srgb, ${sw.accent} 42%, transparent) 100%)`,
      backgroundSize: '2px 100%',
      backgroundPosition: 'left top',
      backgroundRepeat: 'no-repeat',
      borderRadius: '0 8px 8px 0',
    };
  }
  if (style === 'plinth') {
    return {
      backgroundColor: isDark ? `color-mix(in srgb, ${sw.accent} 4.2%, ${sw.s2})` : `color-mix(in srgb, ${sw.accent} 2.5%, #fff)`,
      border: `1px solid color-mix(in srgb, ${sw.accent} 16%, color-mix(in srgb, ${sw.fg} 9%, transparent))`,
      boxShadow: isDark
        ? 'inset 0 1px 0 rgba(255,255,255,0.07)'
        : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 1px 2px rgba(15,23,42,0.05)',
    };
  }
  if (style === 'etched') {
    return {
      backgroundColor: isDark ? `color-mix(in srgb, ${sw.fg} 4.2%, ${s1})` : `color-mix(in srgb, #fff 88%, ${s1})`,
      backgroundImage: `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${sw.accent} 74%, transparent) 55%, color-mix(in srgb, ${sw.accent} 22%, transparent) 100%)`,
      backgroundSize: '28% 1px',
      backgroundPosition: 'right 14px top 0',
      backgroundRepeat: 'no-repeat',
      boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${sw.fg} 8%, transparent)`,
    };
  }
  if (style === 'plain') {
    return { backgroundColor: sw.s2 };
  }
  // editorial (default — Zed × Ghostty): borderless quiet wash + fading 1px top drafting rule
  return {
    backgroundColor: `color-mix(in srgb, ${sw.accent} 2.8%, color-mix(in srgb, ${sw.fg} 2.8%, ${s1}))`,
    backgroundImage: `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${sw.accent} 46%, transparent) 20%, color-mix(in srgb, ${sw.fg} 12%, transparent) 62%, transparent 100%)`,
    backgroundSize: '100% 1px',
    backgroundPosition: 'top center',
    backgroundRepeat: 'no-repeat',
    borderRadius: '6px',
  };
}
