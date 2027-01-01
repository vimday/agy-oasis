import { MELODY_TRACK_KEYS } from './components/piano-playground-meta.js';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { PowerSectionId, StudioSectionId } from './types.js';

export type StudioPage = Exclude<StudioSectionId, 'more'>;
export const GROUP_LABELS = {
  work: 'oasis.studio.workbench', tools: 'oasis.studio.tools', connections: 'oasis.studio.connections', settings: 'oasis.tab.settings',
} as const satisfies Record<string, OasisMessageKey>;
interface Destination {
  group: keyof typeof GROUP_LABELS;
  id: StudioPage;
  labelKey: OasisMessageKey;
  keywords: string;
  terms: OasisMessageKey[];
}

const features = [
  { page: 'stage', key: 'oasis.atelier.pianoPlayground', aliases: ['melodyhop', '音符漫步', 'band', 'vibe band', '编程乐队', '乐队', 'pendulum', '单摆', '共振', 'chladni', '克拉尼', '沙图', 'cymatics', 'origami', '折纸', 'miura', 'caustic', '焦散', '光学焦散', 'prism', 'kintsugi', '金缮', 'gold', 'murmur', '椋鸟', 'flock', 'swifts', 'celestial', '星轨引力', '星轨', 'koi', '水墨锦鲤', '锦鲤', 'arcade', '霓虹街机', '街机', 'ferro', '磁流体', '示波器', 'duel', '群侠混战', '双人对决', 'cyberrun', 'runner', '跑酷', 'piano', 'keyboard', 'melody', '钢琴', '试奏', '曲目', ...Object.keys(MELODY_TRACK_KEYS)] },
  { page: 'stage', key: 'oasis.pet.title', aliases: ['pet', 'robot', 'desktop pet', 'pup', 'golden', 'whale', 'deepseek', 'rocky', 'joi', 'tars', 'interstellar', '桌宠', '机器人', '宠物', '线条小狗', '小白', '小金毛', '蓝鲸娘', '蓝色大肥鱼', '大肥鱼', '全息', '星际穿越', '柱形机甲'] },
  { page: 'live', key: 'oasis.studio.attention', aliases: ['attention', 'waiting', '待处理', '等回复'] },
  { page: 'stats', key: 'oasis.postcard.open', aliases: ['focus card', 'postcard', 'png', '专注卡', '专注卡片'] },
  { page: 'atelier', key: 'oasis.theme.compare', aliases: ['compare', 'compare themes', 'theme compare', '主题对比', '对比配色', '对比'] },
  { page: 'atelier', key: 'oasis.theme.craftDrawer', aliases: ['craft', 'atmosphere', 'craft & atmosphere', 'surface', 'glass', 'wash', 'prose', 'grain', '材质', '氛围', '精调', '浮层玻璃', '正文微彩', '哑光颗粒'] },
  { page: 'atelier', key: 'oasis.theme.userBubbleStyle', aliases: ['user bubble', 'bubble', 'chat bubble', 'editorial', 'rail', 'left rail', 'plinth', 'matte plinth', 'etched', 'etched glint', 'plain', 'classic', '用户气泡', '聊天气泡', '气泡', '气泡样式', '精排提示', '经典左轨', '左轨', '左边竖杠', '竖杠', '哑光浮台', '冷瓷微锋', '经典纯平', '纯平', '无修饰'] },
] as const;
export type SearchFeature = typeof features[number];

const TRACK_KEYS = new Set<string>(Object.keys(MELODY_TRACK_KEYS));
const PAGE_CORE_WORDS = new Set([
  'live', 'overview', 'companion', 'quota', 'focus', 'stats', 'usage', 'cost', 'cache', 'atelier', 'appearance', 'theme', 'themes', 'color', 'flat',
  'stage', 'mode', 'modes', 'settings', 'general', 'accounts', 'proxy', 'sync', 'ai', 'preview', 'packs', 'rules', 'health',
  '概览', '专注', '统计', '外观', '主题', '配色', '模式', '设置', '预览',
]);

export function matchFeature(query: string, t: (key: OasisMessageKey) => string) {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const exact = features.find(({ key, aliases }) => t(key).toLowerCase() === q || aliases.some((alias) => alias === q));
  if (exact || q.length < 3 || PAGE_CORE_WORDS.has(q)) return exact;
  return features.find(({ key, aliases }) =>
    t(key).toLowerCase().startsWith(q)
    || aliases.some((alias) => !TRACK_KEYS.has(alias) && alias.startsWith(q)),
  );
}

function destination(page: Destination): Destination {
  const matched = features.filter((f) => f.page === page.id);
  if (!matched.length) return page;
  return {
    ...page,
    keywords: [page.keywords, ...matched.flatMap((f) => f.aliases)].join(' '),
    terms: [...page.terms, ...matched.map((f) => f.key)],
  };
}

// The host palette, full window and sidecar share these destinations and aliases.
export const STUDIO_DESTINATIONS: readonly Destination[] = [
  destination({ id: 'live', group: 'work', labelKey: 'oasis.studio.overview', keywords: 'live overview companion orb quota pace reset sessions focus 概览 配额 额度 会话 专注 重置 匀速',
    terms: ['oasis.studio.quota', 'oasis.studio.sessions', 'oasis.studio.focus', 'oasis.telemetry.terrarium'] }),
  destination({ id: 'stats', group: 'work', labelKey: 'oasis.studio.usage', keywords: 'stats dashboard usage cost request tps token cache heatmap calendar anomalies recap markdown export csv json 统计 费用 消耗 日报 总结 导出 日历 热力图',
    terms: ['oasis.dashboard.requests', 'oasis.telemetry.cost', 'oasis.dashboard.heatmap', 'oasis.global.recapTitle', 'oasis.dashboard.anomalies', 'oasis.telemetry.cacheHit', 'oasis.usage.exportCsv', 'oasis.usage.exportJson'] }),
  destination({ id: 'atelier', group: 'work', labelKey: 'oasis.studio.appearance', keywords: 'atelier theme spacewalk cyberpunk 太空漫步 赛博朋克 oklch color preset contrast css flat borderless 外观 主题 配色 扁平 无边框',
    terms: ['oasis.theme', 'oasis.theme.flatBorderless', 'oasis.theme.customCss', 'oasis.atelier.hue', 'oasis.theme.contrast'] }),
  destination({ id: 'stage', group: 'work', labelKey: 'oasis.tab.stage', keywords: 'melodyhop 音符漫步 band 编程乐队 乐队 pendulum 共振单摆 单摆 共振 chladni 克拉尼沙图 克拉尼 沙图 cymatics origami 折纸波纹 折纸 miura caustic 光学焦散织机 焦散 prism kintsugi 金缮流金裂纹 金缮 gold murmur 暮光椋鸟群舞 椋鸟 flock swifts celestial 星轨引力 koi 水墨锦鲤 arcade 霓虹街机 ferro 磁流体 duel 群侠混战 双人对决 cyberrun runner 跑酷 spacewalk cyberpunk 太空漫步 赛博朋克 stage sensory piano sound mute melody voice scene zen studio mode visualizer companion 钢琴 静音 音量 场景 伙伴 音效 舞台 静谧 工作台 模式',
    terms: ['oasis.scene', 'oasis.mode.zen', 'oasis.mode.studio', 'oasis.mode.stage', 'oasis.mode.details', 'oasis.atelier.volume', 'oasis.stage.companion', 'oasis.stage.visualizer', 'oasis.stage.melodyhop', 'oasis.stage.band', 'oasis.stage.pendulum', 'oasis.stage.chladni', 'oasis.stage.origami', 'oasis.stage.caustic', 'oasis.stage.kintsugi', 'oasis.stage.murmur', 'oasis.stage.celestial', 'oasis.stage.koi', 'oasis.stage.arcade', 'oasis.stage.ferro', 'oasis.stage.duel', 'oasis.stage.cyberrun', 'oasis.stage.borderBeam', ...Object.values(MELODY_TRACK_KEYS).map(({ key }) => key)] }),
  { id: 'general', group: 'settings', labelKey: 'oasis.studio.general', keywords: 'general more settings language i18n locale translate hud footer currency json import export 设置 语言 翻译 币种 导出 导入',
    terms: ['oasis.tab.settings', 'oasis.settings.language', 'oasis.i18n.translateHost', 'oasis.dashboard.currency', 'oasis.hud.compactToggle', 'oasis.action.import'] },
  { id: 'accounts', group: 'connections', labelKey: 'oasis.tab.accounts', keywords: 'accounts vault credential switch multi 账号 账户', terms: ['oasis.power.accounts', 'oasis.power.autoSwitchBelow'] },
  { id: 'proxy', group: 'connections', labelKey: 'oasis.studio.proxy', keywords: 'proxy http socks bypass probe 代理', terms: ['oasis.power.proxy', 'oasis.power.proxyProbe'] },
  { id: 'sync', group: 'connections', labelKey: 'oasis.studio.sync', keywords: 'sync ssh wsl webdav usage remote restore 同步 远程', terms: ['oasis.power.remoteSync', 'oasis.power.pullRestore'] },
  { id: 'ai', group: 'connections', labelKey: 'oasis.studio.ai', keywords: 'ai provider codex claude gemini external subagent llm 助手 智能体 服务商', terms: ['oasis.power.aiAssist', 'oasis.power.externalAgents'] },
  { id: 'preview', group: 'tools', labelKey: 'oasis.studio.preview', keywords: 'office xlsx csv docx html preview 预览 文件', terms: ['oasis.power.officePreview'] },
  { id: 'packs', group: 'tools', labelKey: 'oasis.studio.packs', keywords: 'packs extensions entity 扩展包', terms: [] },
  { id: 'rules', group: 'tools', labelKey: 'oasis.studio.rules', keywords: 'automation rules hooks 规则 自动化', terms: ['oasis.atelier.rulesTitle'] },
  { id: 'health', group: 'settings', labelKey: 'oasis.studio.health', keywords: 'health diagnostics system cdp sqlite logs relaunch auto-relaunch auto-recover upgrade 系统 健康 诊断 日志 重启 自动恢复 升级', terms: ['oasis.power.systemHealth', 'oasis.power.versionDiag'] },
];

const aliases: ReadonlyMap<string, StudioSectionId> = new Map([
  ['overview', 'live'], ['companion', 'live'], ['usage', 'stats'], ['dashboard', 'stats'],
  ['appearance', 'atelier'], ['sensory', 'stage'], ['modes', 'stage'], ['mode', 'stage'],
  ['power', 'more'], ['settings', 'more'], ['more', 'more'],
]);

export function normalizeStudioSection(raw = ''): StudioSectionId {
  return aliases.get(raw) ?? STUDIO_DESTINATIONS.find((page) => page.id === raw)?.id ?? 'live';
}

export function resolvePage(raw?: string): StudioPage {
  const section = normalizeStudioSection(raw);
  return section === 'more' ? 'general' : section;
}

export function isSetting(id: StudioPage): id is PowerSectionId {
  return id !== 'live' && id !== 'stats' && id !== 'atelier' && id !== 'stage';
}

export function findPages(query: string, translate: (key: OasisMessageKey) => string) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return STUDIO_DESTINATIONS.filter(({ id, labelKey, keywords, terms }) => {
    const text = [id, translate(labelKey), keywords, ...terms.map((key) => translate(key))].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
