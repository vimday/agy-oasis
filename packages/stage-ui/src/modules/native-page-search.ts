export type NativeSectionId = 'overview' | 'dashboard' | 'atelier' | 'sensory' | 'power' | 'health';

export interface NativeKeywordEntry {
  readonly section: NativeSectionId;
  readonly labelKey: string;
  readonly keywords: readonly string[];
}

export interface NativeKeywordHit {
  readonly section: NativeSectionId;
  readonly label: string;
  readonly matched: string;
}

export const NATIVE_SECTION_KEYWORDS: readonly NativeKeywordEntry[] = Object.freeze([
  {
    section: 'overview',
    labelKey: 'oasis.brand',
    keywords: [
      'overview', 'global', 'command', 'scene', 'zen', 'studio', 'stage', 'quota', 'heatmap',
      'recap', 'focus', 'session', 'sessions', 'spacewalk', 'cyberpunk', 'vibe', 'now playing',
      '总览', '全局', '场景', '额度', '配额', '热力图', '日报', '总结', '专注', '会话', '太空漫步', '赛博朋克',
    ],
  },
  {
    section: 'dashboard',
    labelKey: 'oasis.tab.dashboard',
    keywords: [
      'dashboard', 'usage', 'tokens', 'cost', 'model', 'models', 'cache', 'speed', 'requests',
      'export', 'today', '7d', '30d', 'all', 'recap',
      '统计', '用量', '费用', '模型', '缓存', '速度', '请求', '导出', '今天',
    ],
  },
  {
    section: 'atelier',
    labelKey: 'oasis.tab.atelier',
    keywords: [
      'atelier', 'theme', 'themes', 'oklch', 'color', 'hue', 'warmth', 'contrast', 'compact',
      'css', 'custom css', 'mist', 'alabaster', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk',
      'native', 'dark', 'light',
      '主题', '配色', '色彩', '暖度', '对比度', '紧凑', '自定义', '太空漫步', '赛博朋克', '深色', '浅色',
    ],
  },
  {
    section: 'sensory',
    labelKey: 'oasis.stage.livingStage',
    keywords: [
      'sensory', 'piano', 'melody', 'track', 'tracks', 'music', 'sound', 'audio', 'mute', 'acoustics',
      'felt', 'kalimba', 'tactile', 'rain', 'coreaudio', 'scale', 'harmonic', 'queue', 'loop', 'repeat',
      'nocturne', 'antigravity', 'clair', 'gymnopedie', 'canon', 'fur elise', 'moonlight', 'minuet',
      'prelude', 'gnossienne', 'spectrum', 'pulse', 'spacewalk', 'cyberpunk', 'visualizer',
      'companion', 'pet', 'prismpet', 'origami', 'cat', 'crane', 'fox', 'orb', 'pack', 'packs',
      '钢琴', '旋律', '曲目', '音乐', '声音', '音效', '静音', '夜曲', '月光', '卡农', '前奏曲', '玄秘曲',
      '星空', '霓虹', '频谱', '太空漫步', '赛博朋克', '伙伴', '宠物', '折纸', '扩展包', '队列', '循环',
    ],
  },
  {
    section: 'power',
    labelKey: 'oasis.tab.powerSettings',
    keywords: [
      'power', 'settings', 'language', 'locale', 'i18n', 'translate', 'host', 'export', 'account',
      'accounts', 'switch', 'sync', 'webdav', 'proxy', 'ssh',
      '设置', '语言', '中文', '英文', '翻译', '导出', '账号', '账户', '切换', '同步', '代理',
    ],
  },
  {
    section: 'health',
    labelKey: 'oasis.power.systemHealth',
    keywords: [
      'health', 'diagnostics', 'fps', 'idle', 'proxy', 'status', 'packs', 'accounts', 'clock',
      '健康', '诊断', '帧率', '空闲', '代理', '状态',
    ],
  },
]);

export function searchNativePageKeywords(
  query: string,
  t: (key: string) => string,
): NativeKeywordHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: NativeKeywordHit[] = [];
  for (const entry of NATIVE_SECTION_KEYWORDS) {
    const label = t(entry.labelKey);
    const labelHit = label.toLowerCase().includes(q) || entry.section.includes(q);
    const kwHit = entry.keywords.find((kw) => kw.includes(q) || q.includes(kw));
    if (labelHit || kwHit) {
      hits.push({
        section: entry.section,
        label,
        matched: kwHit ?? label,
      });
    }
  }
  return hits;
}
