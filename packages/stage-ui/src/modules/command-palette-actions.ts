import type { PianoMode, ScenePreset, ThemePresetId } from '@agy-oasis/protocol';
import { MELODY_TRACKS, MELODY_TRACK_IDS } from '@agy-oasis/sensory-engine';
import { navigateToConversation } from '../host-fiber.js';
import { buildPresetThemePatch } from '../state-helpers.js';
import type { StageRuntimeContext } from '../types.js';
import type { NativeSectionId } from './native-page-search.js';
import { copyDailyFocusRecap, isRealSessionTitle } from './stage-recap-helpers.js';

export interface CommandPaletteItem {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly subtitle?: string;
  readonly keywords: string;
  readonly badge?: string;
  readonly active?: boolean;
  readonly run: () => void;
}

export function scorePaletteQuery(query: string, item: CommandPaletteItem): number {
  const q = query.trim().toLowerCase();
  if (!q) return 10;
  const lbl = item.label.toLowerCase();
  const hay = `${lbl} ${item.group.toLowerCase()} ${(item.subtitle || '').toLowerCase()} ${item.keywords.toLowerCase()}`;
  if (lbl === q) return 200;
  if (lbl.startsWith(q)) return 160;
  const idx = lbl.indexOf(q);
  if (idx >= 0) return 120 - Math.min(40, idx);
  const hIdx = hay.indexOf(q);
  if (hIdx >= 0) return 85 - Math.min(30, hIdx * 0.25);

  let qi = 0;
  let score = 0;
  let prev = -1;
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) {
      score += prev === i - 1 ? 4 : 2;
      prev = i;
      qi += 1;
    }
  }
  return qi === q.length ? score : -1;
}

const VIS_MODES: ReadonlyArray<{ id: PianoMode; key: string; kw: string }> = [
  { id: 'piano', key: 'oasis.stage.grandPiano35', kw: 'piano keys grand 钢琴' },
  { id: 'spacewalk', key: 'oasis.stage.spacewalk', kw: 'spacewalk starfield aurora 太空漫步 星空' },
  { id: 'cyberpunk', key: 'oasis.stage.cyberpunk', kw: 'cyberpunk neon synthwave 赛博朋克 霓虹' },
  { id: 'spectrum', key: 'oasis.stage.spectrum', kw: 'spectrum bars 频谱' },
  { id: 'pulse', key: 'oasis.stage.horizonPulse', kw: 'pulse line 脉冲' },
  { id: 'off', key: 'oasis.stage.visualizerOff', kw: 'off hide disable 关闭' },
];

const THEMES: readonly ThemePresetId[] = ['mist', 'alabaster', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk'];
const SCENES: readonly ScenePreset[] = ['zen', 'studio', 'stage'];
const TABS: ReadonlyArray<{ id: NativeSectionId; key: string; kw: string }> = [
  { id: 'overview', key: 'oasis.brand', kw: 'overview home global 总览' },
  { id: 'dashboard', key: 'oasis.tab.dashboard', kw: 'dashboard usage tokens 统计' },
  { id: 'atelier', key: 'oasis.tab.atelier', kw: 'atelier theme css 主题' },
  { id: 'sensory', key: 'oasis.stage.livingStage', kw: 'sensory piano companion 舞台' },
  { id: 'power', key: 'oasis.tab.powerSettings', kw: 'power settings accounts language 设置' },
  { id: 'health', key: 'oasis.power.systemHealth', kw: 'health diagnostics fps 健康' },
];

export function buildCommandPaletteItems(ctx: StageRuntimeContext): CommandPaletteItem[] {
  const s = ctx.getState();
  const t = ctx.t;
  const items: CommandPaletteItem[] = [];

  for (const sc of SCENES) {
    items.push({
      id: `scene:${sc}`, group: t('oasis.scene'), label: t(`oasis.scene.${sc}`),
      keywords: `scene preset ${sc} 场景`, active: s.config.scene === sc, run: () => ctx.setScene(sc),
    });
  }

  items.push(
    {
      id: 'vibe:spacewalk', group: t('oasis.stage.visualizer'), label: t('oasis.stage.vibeSpacewalk'),
      subtitle: `${t('oasis.stage.spacewalk')} · ${t('oasis.piano.track.antigravity')}`,
      keywords: 'spacewalk vibe orbital starfield antigravity 太空漫步 星空',
      active: s.config.sensory.pianoMode === 'spacewalk',
      run: () => ctx.patchConfig({ sensory: { pianoMode: 'spacewalk', pianoMelodyTrack: 'antigravity', pianoTypingMode: 'melody' } }),
    },
    {
      id: 'vibe:cyberpunk', group: t('oasis.stage.visualizer'), label: t('oasis.stage.vibeCyberpunk'),
      subtitle: t('oasis.stage.cyberpunk'), keywords: 'cyberpunk vibe neon synthwave grid 赛博朋克 霓虹',
      active: s.config.sensory.pianoMode === 'cyberpunk',
      run: () => ctx.patchConfig({ sensory: { pianoMode: 'cyberpunk' } }),
    },
  );

  for (const vm of VIS_MODES) {
    items.push({
      id: `vis:${vm.id}`, group: t('oasis.stage.visualizer'), label: t(vm.key),
      keywords: `visualizer ${vm.id} ${vm.kw}`, active: s.config.sensory.pianoMode === vm.id,
      run: () => ctx.patchConfig({ sensory: { pianoMode: vm.id } }),
    });
  }

  for (const id of MELODY_TRACK_IDS) {
    const def = MELODY_TRACKS[id];
    items.push({
      id: `track:${id}`, group: t('oasis.piano.melodyTrack'), label: t(def.i18nKey),
      subtitle: `▶ ${t('oasis.piano.preview')}`, keywords: `melody music piano song track ${id} 旋律 曲目 钢琴`,
      active: s.config.sensory.pianoMelodyTrack === id,
      run: () => {
        const engine = s.config.sensory.acousticEngine === 'off' ? 'felt' : s.config.sensory.acousticEngine;
        ctx.patchConfig({ sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: id, acousticEngine: engine, muted: false } });
        ctx.previewMelodyTrack(id);
      },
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
      id: 'audio:mute', group: t('oasis.stage.acoustics'),
      label: s.config.sensory.muted ? t('oasis.stage.soundOn') : t('oasis.stage.muted'),
      badge: 'Alt+Shift+M', keywords: 'mute unmute sound audio volume 静音 声音',
      run: () => ctx.toggleMute(),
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

  for (const th of THEMES) {
    items.push({
      id: `theme:${th}`, group: t('oasis.theme'), label: `${t('oasis.theme')}: ${t(`oasis.theme.${th}`)}`,
      keywords: `theme preset oklch ${th} 主题 配色`,
      active: Boolean(s.config.theme.applyToHost && s.config.theme.preset === th),
      run: () => { const patch = buildPresetThemePatch(th); ctx.patchConfig({ ...patch, theme: { ...patch.theme, applyToHost: true } }); },
    });
  }

  for (const tb of TABS) {
    items.push({
      id: `tab:${tb.id}`, group: t('oasis.nav.studio'), label: `${t('oasis.brand')} · ${t(tb.key)}`,
      keywords: `oasis tab page ${tb.id} ${tb.kw}`, run: () => ctx.openNativePage(tb.id),
    });
  }

  items.push(
    {
      id: 'action:recap', group: t('oasis.global.subtitle'), label: t('oasis.global.copyRecap'),
      keywords: 'copy daily focus recap markdown summary 日报 总结',
      run: () => { void copyDailyFocusRecap(ctx.getState(), null, ctx); },
    },
    {
      id: 'action:compact', group: t('oasis.global.subtitle'), label: t('oasis.telemetry.compactNow'),
      badge: '/compact', keywords: 'compact conversation context 压缩 上下文', run: () => ctx.triggerCompact(),
    },
    {
      id: 'action:exportMd', group: t('oasis.global.subtitle'), label: t('oasis.session.exportMd'),
      badge: '.md', keywords: 'export markdown chat conversation 导出', run: () => { void ctx.exportActiveMarkdown(); },
    },
  );

  const convs = (s.telemetry?.conversations ?? []).filter((c) => isRealSessionTitle(c.title)).slice(0, 8);
  for (const c of convs) {
    items.push({
      id: `conv:${c.conversationId}`, group: t('oasis.overview.recentSessions'), label: c.title.trim(),
      subtitle: `${c.source.toUpperCase()} · ${Math.round(c.context?.usagePct ?? 0)}%`,
      keywords: `session chat conversation ${c.source} ${c.model} 会话`,
      run: () => { ctx.closeNativePage(); navigateToConversation(c.conversationId, ctx.doc, ctx.win); },
    });
  }

  return items;
}
