import { buildJoiScene } from './companion-joi.js';
import { buildPupScene } from './companion-pup.js';
import { buildRockyScene } from './companion-rocky.js';
import {
  type VectorCompanionId,
  type VectorCompanionMood,
  type VectorRenderCtx,
  type VectorScene,
  buildSvgFromScene,
  nextDefPrefix,
  serializeSceneToDataUri,
} from './companion-vector-ir.js';
import type { CompanionPose, MelodyChordNote } from './types.js';

export type { VectorCompanionId, VectorCompanionMood };
export type VectorCompanionQuipMood = VectorCompanionMood | 'poke';

export interface VectorCompanionMeta {
  readonly id: VectorCompanionId;
  readonly name: string;
  readonly zhName: string;
  readonly subtitle: string;
  readonly zhSubtitle: string;
  readonly accentHex: string;
  readonly emote: string;
}

export const VECTOR_COMPANION_IDS: readonly VectorCompanionId[] = Object.freeze(['pup', 'rocky', 'joi']);

export const VECTOR_COMPANION_META: Readonly<Record<VectorCompanionId, VectorCompanionMeta>> = Object.freeze({
  pup: { id: 'pup', name: 'Line Pup', zhName: '线条小狗', subtitle: 'Archival Ink', zhSubtitle: '简约线条', accentHex: '#E07A5F', emote: '♥' },
  rocky: { id: 'rocky', name: 'Rocky', zhName: '石头机器人', subtitle: 'Crystal Engineer', zhSubtitle: '石晶工程', accentHex: '#D4A86A', emote: '♪' },
  joi: { id: 'joi', name: 'Joi', zhName: '全息伴侣', subtitle: 'Hologram', zhSubtitle: '全息投影', accentHex: '#38BDF8', emote: '✦' },
});

export const isVectorCompanionId = (id: string): id is VectorCompanionId => id === 'pup' || id === 'rocky' || id === 'joi';

const MOODS = 'idle working reading waiting complete error sleep poke'.split(' ');
const QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: [
    'Tail ready.|Boop me!|Waiting for treats.|Good vibes only.;Paws typing!|Ship it!|Keyboard turbo!|Brewing code…;Sniffing bugs…|Head tilt!|Tracking clues…|Aha!;One ear up!|Ready for you?|Your turn!|Bark when ready.;All green!|Woof woof!|Good build!|Treat time!;Oops… bug!|Ears down…|Sniffing error…|We got this!;Loaf mode… zzz|Cozy nap.|Dreaming of builds…|Zzz…;*wag wag*|Boop received!|Tail overdrive!|Happy paws!|Good human!',
    '摇尾巴待命|快摸我！|等小零食|今天好心情;爪爪猛敲中！|马上交付！|键盘全速！|正在酿代码…;嗅探线索中…|歪头研究中|发现蛛丝马迹|找到了！;竖起耳朵！|等你确认？|轮到你啦！|随时出发;全绿通关！|汪汪！|构建漂亮！|奖励小饼干！;咦…有 Bug！|耳朵垂下…|定位报错中|别怕我来修;面包卷暖眠…|眯一会 zzz|梦到全绿了…|呼噜呼噜;摇尾巴～|摸摸头收到！|尾巴高速运转！|开心跺爪爪！|好喜欢你！',
  ],
  rocky: [
    'Tap tap.|Good good!|Eridian standby.|Ready to engineer.;Chords humming…|Fixing fast!|Tuning hull!|Math checks out!;Scanning…|Question?|Analyzing wave…|Interesting!;Knuckle bump?|Question for you!|Your turn, friend.|Awaiting signal.;Amaze!|Good good good!|Jazz hands! ♪|Celebration chord!;Bad bad!|Not amaze!|Check hull!|Recalibrating!;Stone cairn rest.|Dormant crystal.|Quiet hum…|Recharging.;Amaze!|Knuckle bump?|Good good good!|Jazz hands! ♪|Math checks out!',
    '笃笃待命|好极了！|石晶就绪|随时开工;和弦共振中…|火速抢修！|校准船体！|计算完全吻合！;声波扫描中…|问题？|解析频谱…|有意思！;碰个拳？|有个问题！|轮到你了朋友|等待指令;太棒了！|好极了好极了！|爵士手！♪|欢呼和弦！;糟糕糟糕！|非绝妙！|检查异常！|紧急校准中！;石堆静眠中|晶核休眠|低频微鸣…|充能中;太棒了！|碰个拳？|好极了好极了！|爵士手！♪|计算吻合！',
  ],
  joi: [
    'Signal clear.|Right here with you.|A good day to build.|Luminous.;Synced at light speed.|Weaving streams…|HUD aligned.|Flowing.;Scanning manuscript…|Tracing lines.|Reading closely.|Index locked.;Standing by.|Awaiting your cue.|Whenever you are ready.|Listening.;All systems luminous.|Gracefully done.|Phase complete.|Crystal clear.;Signal split.|Chromatic drift…|Recalibrating phase.|Holding steady.;Emanator standby.|Quiet glow.|Soft horizon.|Resting.;All systems luminous.|Right here with you.|Signal crystal clear.|A good day to build.|Hologram calibrated.',
    '信号澄明|一直陪在你身旁|今天适合写代码|微光在线;光速同频中|编织数据流…|面板已对齐|丝滑推进;扫描文稿中…|梳理脉络|细读上下文|索引锁定;静候指令|等你发出信号|随时准备就绪|聆听中;系统澄澈如新|优雅收官|相位归位|完美达成;信号出现微裂隙|色散偏移…|重同步光束|稳住别慌;投影盘静默待机|柔光低语|微光守候|休眠中;全息信号清晰|一直陪在你身旁|光束已校准|今天适合写代码|系统光洁如新',
  ],
};

const COMBO_QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['Belly rub unlocked! ♥', '肚皮任撸模式解锁！♥'],
  rocky: ['Fist my bump! ♬', '超绝石晶碰拳！♬'],
  joi: ["You're a good coder. ✦", '今天的你代码写得真美。✦'],
};

const CHIME_MIDIS: Readonly<Record<VectorCompanionId, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5
  rocky: [76, 83, 90],   // E5-B5-F#6
  joi: [81, 88, 95],     // A5-E6-B6
};

const isZhLocale = (locale?: string): boolean => typeof locale === 'string' && /^zh\b/i.test(locale.trim());

export function getVectorCompanionQuip(
  id: VectorCompanionId,
  mood: VectorCompanionQuipMood,
  locale?: string,
  seed = 0,
): string {
  const rows = (QUIPS[id] ?? QUIPS.pup)[isZhLocale(locale) ? 1 : 0].split(';');
  const i = MOODS.indexOf(mood);
  const items = (rows[i < 0 ? 0 : i] ?? rows[0] ?? '').split('|');
  return items[Math.abs(Math.trunc(seed)) % items.length] ?? '';
}

export function getVectorCompanionComboQuip(id: VectorCompanionId, locale?: string): string {
  return (COMBO_QUIPS[id] ?? COMBO_QUIPS.pup)[isZhLocale(locale) ? 1 : 0];
}

export function getVectorCompanionEmote(id: VectorCompanionId): string {
  return (VECTOR_COMPANION_META[id] ?? VECTOR_COMPANION_META.pup).emote;
}

export function getVectorCompanionChime(id: VectorCompanionId, combo = false): MelodyChordNote[] {
  const midis = CHIME_MIDIS[id] ?? CHIME_MIDIS.pup;
  const notes: MelodyChordNote[] = midis.map((midi, i) => ({
    midi,
    vel: Math.max(0.28, 0.56 - i * 0.06),
    delayMs: i * 48,
    durationMs: 240 + i * 30,
  }));
  if (combo) notes.push({ midi: midis[0]! + 12, vel: 0.64, delayMs: 150, durationMs: 360 });
  return notes;
}

export interface BuildVectorCompanionSvgOptions {
  readonly id: VectorCompanionId;
  readonly mood: VectorCompanionMood;
  readonly pose?: CompanionPose;
  readonly sizePx: number;
  readonly isDark: boolean;
  readonly accentHex?: string;
  readonly gazeX?: number;
  readonly blinking?: boolean;
  readonly phase?: number;
}

const scene = (
  id: VectorCompanionId,
  mood: VectorCompanionMood,
  dk: boolean,
  pfx: string,
  pose?: CompanionPose,
  gazeX = 0,
  bl = false,
  ph = 0,
): VectorScene => {
  const raw = MOODS.indexOf(mood);
  const base = raw < 0 || raw > 6 ? 0 : raw;
  const typingActive = pose === 'working' && (base === 0 || base === 3 || base === 4);
  const ctx: VectorRenderCtx = {
    mi: pose === 'sleep' ? 6 : typingActive ? 1 : base,
    dg: pose === 'dragged',
    wk: pose === 'walk',
    dk,
    gx: gazeX < -1 ? -1 : gazeX > 1 ? 1 : gazeX,
    bl,
    ph,
    pfx,
  };
  return id === 'rocky' ? buildRockyScene(ctx) : id === 'joi' ? buildJoiScene(ctx) : buildPupScene(ctx);
};

export const buildVectorCompanionSvg = (doc: Document, o: BuildVectorCompanionSvgOptions): SVGSVGElement =>
  buildSvgFromScene(doc, scene(o.id, o.mood, o.isDark, nextDefPrefix(), o.pose, o.gazeX, Boolean(o.blinking), o.phase), o.sizePx, o.id, o.mood);

export const renderVectorCompanionDataUri = (
  id: VectorCompanionId,
  mood: VectorCompanionMood = 'idle',
  isDark = false,
  _accentHex?: string,
  phase = 0,
): string => serializeSceneToDataUri(scene(id, mood, isDark, 'v_', undefined, 0, false, phase));
