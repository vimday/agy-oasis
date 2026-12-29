import {
  AMBIENT_SOUNDSCAPES, isAudioSuppressed,
  type AmbientSoundscape, type ConversationMetrics, type PianoMode, type ScenePreset,
} from '@agy-oasis/protocol';
import { THEME_PRESETS } from '@agy-oasis/theme-engine';
import { MELODY_TRACKS, MELODY_TRACK_IDS } from '@agy-oasis/sensory-engine';
import { STUDIO_DESTINATIONS } from '@agy-oasis/studio-ui/chrome';
import { isStageVisualSuppressed } from './composer-stage.js';
import { navigateToConversation } from '../host-fiber.js';
import { awaitingSound, buildPresetThemePatch } from '../state-helpers.js';
import type { StageRuntimeContext } from '../types.js';
import { copyDailyFocusRecap, isRealSessionTitle } from './stage-recap-helpers.js';

export interface CommandPaletteItem {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly subtitle?: string;
  readonly keywords: string;
  readonly badge?: string;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly targetConversation?: string;
  readonly run: () => void;
}

export function scorePaletteQuery(query: string, item: CommandPaletteItem): number {
  const q = query.trim().normalize('NFKC').toLowerCase();
  if (!q) return 10;
  const lbl = item.label.normalize('NFKC').toLowerCase();
  const hay = `${lbl} ${item.group.toLowerCase()} ${(item.subtitle || '').toLowerCase()} ${item.keywords.toLowerCase()}`;
  if (lbl === q) return 200;
  if (!item.id.startsWith('conv:') && item.id.split(':')[1]?.toLowerCase() === q) return 180;
  if (lbl.startsWith(q)) return 160;
  const idx = lbl.indexOf(q);
  if (idx >= 0) return 120 - Math.min(40, idx);
  const hIdx = hay.indexOf(q);
  if (hIdx >= 0) return 85 - Math.min(30, hIdx * 0.25);
  if (q.includes(' ') && q.split(/\s+/).every((word) => hay.includes(word))) return 50;

  // Match abbreviations against the visible label, never across unrelated aliases.
  let qi = 0;
  let score = 0;
  let prev = -1;
  for (let i = 0; i < lbl.length && qi < q.length; i++) {
    if (lbl[i] === q[qi]) {
      score += prev === i - 1 ? 4 : 2;
      prev = i;
      qi += 1;
    }
  }
  return qi === q.length ? Math.min(49, score) : -1;
}

const VIS_MODES: ReadonlyArray<{ id: PianoMode; key: string; kw: string }> = [
  { id: 'melodyhop', key: 'oasis.stage.melodyhop', kw: 'melodyhop hop music notes chime calm game 音符 漫步 音乐 慢节奏 小游戏' },
  { id: 'band', key: 'oasis.stage.band', kw: 'band vibe coding concert guitar drums bass synth 乐队 编程 演出 吉他 架子鼓 音乐' },
  { id: 'pendulum', key: 'oasis.stage.pendulum', kw: 'pendulum wave mach harmonic bob resonance 共振单摆 单摆 共振 节拍 谐波' },
  { id: 'chladni', key: 'oasis.stage.chladni', kw: 'chladni sand cymatics standing wave nodal plate 克拉尼沙图 克拉尼 沙图 声波 驻波' },
  { id: 'origami', key: 'oasis.stage.origami', kw: 'origami miura fold paper tessellation kinetic 折纸波纹 折纸 波纹 立体 几何' },
  { id: 'caustic', key: 'oasis.stage.caustic', kw: 'caustic prism optics refraction light beam lens 焦散 棱镜 光学 折射 织机' },
  { id: 'kintsugi', key: 'oasis.stage.kintsugi', kw: 'kintsugi gold seam ceramic crack wabi sabi 金缮 流金 裂纹 陶瓷 器物' },
  { id: 'murmur', key: 'oasis.stage.murmur', kw: 'murmur starling flock swifts birds wind ribbon 椋鸟 群舞 飞鸟 掠风 暮光' },
  { id: 'celestial', key: 'oasis.stage.celestial', kw: 'celestial orrery orbit planet gravity comet star 星轨 引力 行星 彗星 宇宙' },
  { id: 'koi', key: 'oasis.stage.koi', kw: 'koi pond ink zen fish ripple sakura 锦鲤 水墨 涟漪 樱花 禅意' },
  { id: 'arcade', key: 'oasis.stage.arcade', kw: 'arcade shooter laser combo retro neon game 街机 射击 激光 打砖块 霓虹 小游戏' },
  { id: 'ferro', key: 'oasis.stage.ferro', kw: 'ferro ferrofluid wave magnetic lissajous oscilloscope 磁流体 声波 示波器 雕塑' },
  { id: 'duel', key: 'oasis.stage.duel', kw: 'duel brawl fight sword samurai martial arts squad game 群侠 混战 对决 对打 武侠 小游戏' },
  { id: 'cyberrun', key: 'oasis.stage.cyberrun', kw: 'cyberrun runner wireframe cyberpunk game 霓虹 线框 跑酷 小游戏' },
  { id: 'piano', key: 'oasis.stage.grandPiano35', kw: 'piano keys grand 钢琴' },
  { id: 'spacewalk', key: 'oasis.stage.spacewalk', kw: 'spacewalk starfield aurora 太空漫步 星空' },
  { id: 'cyberpunk', key: 'oasis.stage.cyberpunk', kw: 'cyberpunk neon synthwave 赛博朋克 霓虹' },
  { id: 'spectrum', key: 'oasis.stage.spectrum', kw: 'spectrum bars 频谱' },
  { id: 'pulse', key: 'oasis.stage.horizonPulse', kw: 'pulse line 脉冲' },
  { id: 'off', key: 'oasis.stage.visualizerOff', kw: 'off hide disable 关闭' },
];

/** Group by the best hit in each category. Keep each command in a single section. */
export function paletteResults(
  all: readonly CommandPaletteItem[], query: string, recent: readonly string[], recentLabel: string,
): CommandPaletteItem[] {
  const q = query.trim();
  const byId = new Map(all.map((item) => [item.id, item]));
  const groups = new Map<string, CommandPaletteItem[]>();
  const add = (item: CommandPaletteItem) => {
    const group = groups.get(item.group);
    if (group) group.push(item);
    else groups.set(item.group, [item]);
  };
  if (!q) {
    for (const id of recent) {
      const item = byId.get(id);
      if (!item || !id.startsWith('tab:')) continue;
      add({ ...item, group: recentLabel });
      byId.delete(id);
    }
  }
  const rest = [...byId.values()];
  let sessions = 0;
  const scored = q ? rest
    .map((item) => ({ item, score: scorePaletteQuery(q, item) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score) : [];
  const cap = scored.some((r) => r.item.id.startsWith('theme:')) ? 42 : 18;
  const hits = q
    ? scored.slice(0, cap).map((r) => r.item)
    : rest.filter((item) => !item.id.startsWith('conv:') || ++sessions <= 4);
  hits.forEach(add);
  return [...groups.values()].flat();
}

const SCENES: readonly ScenePreset[] = ['zen', 'studio', 'stage'];

export function buildCommandPaletteItems(
  ctx: StageRuntimeContext, sessions?: readonly ConversationMetrics[],
): CommandPaletteItem[] {
  const s = ctx.getState();
  const t = ctx.t;
  const items: CommandPaletteItem[] = [];
  const suppressed = isStageVisualSuppressed(s);
  const silent = s.config.sensory.muted || s.config.sensory.acousticEngine === 'off';

  items.push(
    {
      id: 'action:controls', group: t('oasis.brand'), label: t('oasis.stage.quickControls'),
      badge: 'Alt+Shift+O', keywords: 'quick scene controls quota 额度 快捷 场景',
      run: () => ctx.togglePopover(),
    },
    {
      id: 'audio:mute', group: t('oasis.brand'), disabled: suppressed,
      label: t(suppressed ? 'oasis.pill.autoZen' : silent ? 'oasis.audio.unmute' : 'oasis.audio.mute'),
      badge: suppressed ? undefined : 'Alt+Shift+M', keywords: 'mute unmute sound audio volume 静音 声音',
      run: () => { if (!isStageVisualSuppressed(ctx.getState())) ctx.toggleMute(); },
    },
    {
      id: 'action:sidecar', group: t('oasis.brand'), label: t('oasis.popover.openSidecar'),
      keywords: 'open sidecar panel 侧边 侧栏',
      run: () => { void ctx.openSidecarPane(); },
    },
  );
  if (s.config.telemetry.enabled && s.config.telemetry.focusChronometer) {
    items.push({
      id: 'action:recap', group: t('oasis.brand'), label: t('oasis.global.copyRecap'),
      keywords: 'copy daily focus recap markdown summary 日报 总结',
      run: () => { void copyDailyFocusRecap(ctx.getState(), null, ctx); },
    });
  }
  items.push(
    {
      id: 'action:compact', group: t('oasis.brand'), label: t('oasis.telemetry.compactNow'),
      targetConversation: s.activeConversation?.conversationId,
      badge: '/compact', keywords: 'compact conversation context 压缩 上下文', run: () => ctx.triggerCompact(),
    },
    {
      id: 'action:exportMd', group: t('oasis.brand'), label: t('oasis.session.exportMd'),
      targetConversation: s.activeConversation?.conversationId,
      badge: '.md', keywords: 'export markdown chat conversation 导出', run: () => { void ctx.exportActiveMarkdown(); },
    },
    {
      id: 'action:autoAllowGuard', group: t('oasis.brand'),
      label: t('oasis.composer.autoAllowGuard'),
      badge: s.config.composer.autoAllowGuard ? t('oasis.state.on') : t('oasis.state.off'),
      active: Boolean(s.config.composer.autoAllowGuard),
      keywords: 'auto allow guard approval approve terminal permission 自动放行 审批 权限',
      run: () => ctx.patchConfig({ composer: { autoAllowGuard: !ctx.getState().config.composer.autoAllowGuard } }),
    },
  );

  for (const { id, labelKey, keywords, terms } of STUDIO_DESTINATIONS) {
    items.push({
      id: `tab:${id}`, group: t('oasis.nav.studio'), label: t(labelKey),
      keywords: `oasis tab page ${id} ${keywords} ${terms.map((key) => t(key)).join(' ')}`,
      run: () => ctx.openNativePage(id),
    });
  }

  for (const sc of SCENES) {
    const current = s.config.scene === sc;
    const status = suppressed ? 'oasis.pill.autoZen' : silent ? 'oasis.stage.muted' : 'oasis.stage.soundOn';
    items.push({
      id: `scene:${sc}`, group: t('oasis.scene'), label: t(`oasis.scene.${sc}`),
      subtitle: current ? t(`oasis.mode.${sc}`) + ' · ' + t(status) : t(`oasis.mode.${sc}Hint`),
      keywords: `scene mode preset ${sc} ${t(`oasis.mode.${sc}`)} 场景 ${sc === 'zen' ? '静谧' : sc === 'studio' ? '工作台' : '舞台'}`, active: current,
      run: () => { if (ctx.getState().config.scene !== sc) ctx.setScene(sc); },
    });
  }

  items.push(
    {
      id: 'vibe:melodyhop', group: t('oasis.stage.visualizer'), label: t('oasis.stage.vibeMelodyhop'),
      subtitle: `${t('oasis.stage.melodyhop')} · ${t('oasis.piano.track.nocturne')}`,
      keywords: 'melodyhop vibe music notes chime calm game 音符 漫步 音乐 旋律',
      active: s.config.sensory.pianoMode === 'melodyhop' && s.config.sensory.pianoMelodyTrack === 'nocturne' && s.config.sensory.pianoTypingMode === 'melody',
      run: () => ctx.patchConfig({ sensory: { pianoMode: 'melodyhop', pianoMelodyTrack: 'nocturne', pianoTypingMode: 'melody' } }),
    },
    {
      id: 'vibe:cyberrun', group: t('oasis.stage.visualizer'), label: t('oasis.stage.vibeCyberrun'),
      subtitle: `${t('oasis.stage.cyberrun')} · ${t('oasis.piano.track.nocturne')}`,
      keywords: 'cyberrun vibe runner wireframe cyberpunk game 霓虹 线框 跑酷 小游戏',
      active: s.config.sensory.pianoMode === 'cyberrun' && s.config.sensory.pianoMelodyTrack === 'nocturne' && s.config.sensory.pianoTypingMode === 'melody',
      run: () => ctx.patchConfig({ sensory: { pianoMode: 'cyberrun', pianoMelodyTrack: 'nocturne', pianoTypingMode: 'melody' } }),
    },
    {
      id: 'vibe:spacewalk', group: t('oasis.stage.visualizer'), label: t('oasis.stage.vibeSpacewalk'),
      subtitle: `${t('oasis.stage.spacewalk')} · ${t('oasis.piano.track.antigravity')}`,
      keywords: 'spacewalk vibe orbital starfield antigravity 太空漫步 星空',
      active: s.config.sensory.pianoMode === 'spacewalk' && s.config.sensory.pianoMelodyTrack === 'antigravity' && s.config.sensory.pianoTypingMode === 'melody',
      run: () => ctx.patchConfig({ sensory: { pianoMode: 'spacewalk', pianoMelodyTrack: 'antigravity', pianoTypingMode: 'melody' } }),
    },
  );

  for (const vm of VIS_MODES) {
    items.push({
      id: `vis:${vm.id}`, group: t('oasis.stage.visualizer'), label: t(vm.key),
      keywords: `visualizer ${vm.id} ${vm.kw}`, active: s.config.sensory.pianoMode === vm.id,
      run: () => ctx.patchConfig({ sensory: { pianoMode: vm.id } }),
    });
  }

  const canPreview = (state: typeof s) => !awaitingSound(ctx) && !isAudioSuppressed(state.config.sensory, state.isScreenMirrored);
  for (const id of MELODY_TRACK_IDS) {
    const def = MELODY_TRACKS[id];
    items.push({
      id: `track:${id}`, group: t('oasis.piano.melodyTrack'), label: t(def.i18nKey),
      subtitle: canPreview(s) ? `▶ ${t('oasis.piano.preview')}` : t('oasis.stage.muted'), keywords: `melody music piano song track ${id} 旋律 曲目 钢琴`,
      active: s.config.sensory.pianoMelodyTrack === id,
      run: () => {
        if (ctx.isMelodyPreviewing?.()) ctx.stopMelodyPreview();
        ctx.patchConfig({ sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: id } });
        if (canPreview(ctx.getState())) ctx.previewMelodyTrack(id);
      },
    });
  }

  const ambientKeys: Record<AmbientSoundscape, string> = {
    off: 'oasis.ambient.off',
    'brown-noise': 'oasis.ambient.brownNoise',
    'rain-window': 'oasis.ambient.rainWindow',
    'lofi-warmth': 'oasis.ambient.lofiWarmth',
  };
  for (const amb of AMBIENT_SOUNDSCAPES) {
    items.push({
      id: `ambient:${amb}`, group: t('oasis.stage.acoustics'),
      label: `${t('oasis.ambient.label')}: ${t(ambientKeys[amb])}`,
      keywords: `ambient soundscape focus brown noise rain lofi 氛围 白噪音 雨声 专注`,
      active: (s.config.sensory.ambientSoundscape ?? 'off') === amb,
      run: () => ctx.patchConfig({ sensory: { ambientSoundscape: amb, ...(amb !== 'off' ? { muted: false } : {}) } }),
    });
  }
  const nextLoop = (s.config.sensory.pianoMelodyLoop ?? 'repeat') === 'queue' ? 'repeat' : 'queue';
  const nextTyping = (s.config.sensory.pianoTypingMode ?? 'melody') === 'melody' ? 'keymap' : 'melody';
  items.push(
    {
      id: 'melody:loop', group: t('oasis.stage.acoustics'),
      label: `${t('oasis.piano.loopRepeat')} ↔ ${t('oasis.piano.loopQueue')}`,
      badge: (s.config.sensory.pianoMelodyLoop ?? 'repeat') === 'queue' ? t('oasis.piano.loopQueue') : t('oasis.piano.loopRepeat'),
      keywords: 'loop repeat queue concert playback 循环 队列',
      run: () => ctx.patchConfig({ sensory: { pianoMelodyLoop: nextLoop } }),
    },
    {
      id: 'piano:typingMode', group: t('oasis.stage.acoustics'),
      label: `${t('oasis.piano.typingMode')}: ${t(nextTyping === 'melody' ? 'oasis.piano.modeMelody' : 'oasis.piano.modeKeymap')}`,
      keywords: 'typing mode melody keymap 打字 键位 旋律',
      run: () => { if (nextTyping !== 'melody') ctx.stopMelodyPreview(); ctx.patchConfig({ sensory: { pianoTypingMode: nextTyping } }); },
    },
    {
      id: 'theme:native', group: t('oasis.theme'), label: t('oasis.theme.followNative'),
      keywords: 'theme native reset default 原生 跟随', active: !s.config.theme.applyToHost,
      run: () => ctx.patchConfig({ theme: { resetToNative: true } }),
    },
  );

  for (const { id: th, name, zhName } of THEME_PRESETS) {
    items.push({
      id: `theme:${th}`, group: t('oasis.theme'), label: t(`oasis.theme.${th}`),
      subtitle: t('oasis.theme.applyToHost'),
      keywords: `theme preset oklch ${th} ${name} ${zhName} 主题 配色`,
      active: Boolean(s.config.theme.applyToHost && s.config.theme.preset === th),
      run: () => { const patch = buildPresetThemePatch(th); ctx.patchConfig({ ...patch, theme: { ...patch.theme, applyToHost: true } }); },
    });
  }

  if (!s.config.telemetry.enabled) return items;
  const seen = new Set<string>();
  const convs = sessions ?? s.telemetry?.conversations ?? (s.activeConversation ? [s.activeConversation] : []);
  for (const c of convs) {
    if (c.source !== 'app' || !c.conversationId || seen.has(c.conversationId) || !isRealSessionTitle(c.title)) continue;
    seen.add(c.conversationId);
    items.push({
      id: `conv:${c.conversationId}`, group: t('oasis.overview.recentSessions'), label: c.title.trim(),
      subtitle: c.context?.totalTokens > 0 ? `App · ${Math.round(c.context.usagePct)}%` : 'App',
      keywords: `session chat conversation ${c.source} ${c.model} 会话`,
      run: () => { ctx.closeNativePage(false); navigateToConversation(c.conversationId, ctx.doc, ctx.win); },
    });
  }

  return items;
}
