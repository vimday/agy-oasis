import type { ConversationMetrics, PianoMode, ScenePreset, ThemePresetId } from '@agy-oasis/protocol';
import { MELODY_TRACKS, MELODY_TRACK_IDS } from '@agy-oasis/sensory-engine';
import { STUDIO_DESTINATIONS } from '@agy-oasis/studio-ui';
import { navigateToConversation } from '../host-fiber.js';
import { buildPresetThemePatch } from '../state-helpers.js';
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
  if (q.includes(' ') && q.split(/\s+/).every((word) => hay.includes(word))) return 50;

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
  return qi === q.length ? Math.min(49, score) : -1;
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

export function buildCommandPaletteItems(
  ctx: StageRuntimeContext, sessions?: readonly ConversationMetrics[],
): CommandPaletteItem[] {
  const s = ctx.getState();
  const t = ctx.t;
  const items: CommandPaletteItem[] = [];

  items.push(
    {
      id: 'action:controls', group: t('oasis.brand'), label: t('oasis.stage.quickControls'),
      badge: 'Alt+Shift+O', keywords: 'quick scene controls quota 额度 快捷 场景',
      run: () => ctx.togglePopover(),
    },
    {
      id: 'audio:mute', group: t('oasis.stage.acoustics'),
      label: t(s.config.sensory.muted || s.config.sensory.acousticEngine === 'off' ? 'oasis.audio.unmute' : 'oasis.audio.mute'),
      badge: 'Alt+Shift+M', keywords: 'mute unmute sound audio volume 静音 声音',
      run: () => ctx.toggleMute(),
    },
    {
      id: 'action:sidecar', group: t('oasis.brand'), label: t('oasis.popover.openSidecar'),
      keywords: 'open sidecar panel 侧边 侧栏',
      run: () => { void ctx.openSidecarPane(); },
    },
  );
  if (s.config.telemetry.enabled) {
    items.push({
      id: 'action:recap', group: t('oasis.brand'), label: t('oasis.global.copyRecap'),
      keywords: 'copy daily focus recap markdown summary 日报 总结',
      run: () => { void copyDailyFocusRecap(ctx.getState(), null, ctx); },
    });
  }
  items.push(
    {
      id: 'action:compact', group: t('oasis.brand'), label: t('oasis.telemetry.compactNow'),
      badge: '/compact', keywords: 'compact conversation context 压缩 上下文', run: () => ctx.triggerCompact(),
    },
    {
      id: 'action:exportMd', group: t('oasis.brand'), label: t('oasis.session.exportMd'),
      badge: '.md', keywords: 'export markdown chat conversation 导出', run: () => { void ctx.exportActiveMarkdown(); },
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
    items.push({
      id: `scene:${sc}`, group: t('oasis.scene'), label: t(`oasis.scene.${sc}`),
      keywords: `scene preset ${sc} 场景`, active: s.config.scene === sc,
      run: () => { if (s.config.scene !== sc) ctx.setScene(sc); },
    });
  }

  items.push(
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
      subtitle: t('oasis.theme.applyToHost'),
      keywords: `theme preset oklch ${th} 主题 配色`,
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
