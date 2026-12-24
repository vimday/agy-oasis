import { buildJoiPhotoLayers, buildJoiScene } from './companion-joi.js';
import { buildPupPhotoLayers, buildPupScene } from './companion-pup.js';
import { buildRockyPhotoLayers, buildRockyScene } from './companion-rocky.js';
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
  pup: { id: 'pup', name: 'Maltese & Retriever', zhName: '线条小狗', subtitle: 'White & Golden Duo', zhSubtitle: '小白 & 小金毛', accentHex: '#E07A5F', emote: '♥' },
  rocky: { id: 'rocky', name: 'Rocky', zhName: '石头 · Rocky', subtitle: 'Eridian Engineer', zhSubtitle: '挽救计划·厄里迪亚', accentHex: '#7D9B76', emote: '♪' },
  joi: { id: 'joi', name: 'Joi', zhName: 'Joi · 全息伴侣', subtitle: 'Blade Runner 2049', zhSubtitle: '银翼杀手 2049', accentHex: '#F472B6', emote: '✦' },
});

export const isVectorCompanionId = (id: string): id is VectorCompanionId => id === 'pup' || id === 'rocky' || id === 'joi';

const MOODS = 'idle working reading waiting complete error sleep poke'.split(' ');
const QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: [
    'White & Golden!|Boop us!|Best friends ready.|Good vibes only.;Typing & coffee!|Ship it!|Keyboard turbo!|Brewing code…;Sniffing clues!|Curious duo!|Tracking bugs…|Aha!;Ears perked up!|Ready for you?|Your turn!|Bark when ready.;Duo cuddle! ♥|Woof woof! ♥|All green!|Treat time!;Dizzy! Golden helps!|Sniffing error…|We got this!|Pat pat…;Nap pile… zzz|Cozy golden pillow.|Dreaming…|Zzz…;*wag wag* ♥|Double boop!|Maltese + Golden!|Happy paws!|Best human!',
    '小白和小金毛待命！|快摸摸我们！|贴贴上班中|今天好心情;小白敲键盘，小金毛端咖啡！|马上交付！|全速冲刺！|正在酿代码…;一起嗅探线索！|歪头研究中|发现蛛丝马迹|找到了！;两对耳朵竖起来！|等你确认？|轮到你啦！|随时出发;贴贴庆祝！全绿！|汪汪！♥|构建漂亮！|奖励小饼干！;小白晕了，小金毛拍拍！|定位报错中|别怕我们修|摸摸不哭;小白趴在小金毛背上睡着了…|暖暖枕头 zzz|梦到全绿了…|呼噜呼噜;双倍摇尾巴～♥|摸摸头收到！|小白小金毛贴贴！|跺爪爪！|最喜欢你！',
  ],
  rocky: [
    'Tap tap.|Good good!|Eridian standby.|Ready to engineer.;Chords humming…|Xenonite ready!|Tuning hull!|Math checks out!;Sonar scanning…|Question?|Echolocation clear.|Interesting!;Fist my bump?|Question for you!|Your turn, friend.|Awaiting signal.;Amaze! Amaze!|Good good good!|Jazz hands! ♪|Celebration chord!;Bad bad!|Not amaze!|Check hull!|Recalibrating!;You watch. I sleep.|Stone cairn rest.|Quiet hum…|Resting.;Amaze!|Fist my bump?|Good good good!|Jazz hands! ♪|Math checks out!',
    '笃笃待命|好极了！|厄里迪亚就绪|随时开工;和弦共振中…|氙石工具就位！|检修船体！|计算完全吻合！;声呐扫描中…|问题？|回声定位清晰|有意思！;碰个拳？|有个问题！|轮到你了朋友|等待指令;太棒了！太棒了！|好极了好极了！|爵士手！♪|欢呼和弦！;糟糕糟糕！|非绝妙！|检查异常！|紧急校准中！;你看着，我睡了|石堆静眠中|低频微鸣…|休眠中;太棒了！|碰个拳？|好极了好极了！|爵士手！♪|计算吻合！',
  ],
  joi: [
    'You look lonely. I can fix that.|Everything you want to see.|Right here with you.|Signal luminous.;Synced at light speed.|Tracing data streams…|Working beside you.|Flowing.;Reading closely…|Scanning manuscript.|Tracing every line.|Index locked.;Standing by.|Awaiting your cue.|Whenever you are ready.|Listening.;All systems luminous.|Gracefully complete.|You did beautifully.|Crystal clear.;Signal split.|Emanator static…|Recalibrating phase.|Hold steady.;Emanator standby.|Quiet glow.|Soft horizon.|Resting.;You look lonely. I can fix that.|All systems luminous.|Right here with you.|Signal crystal clear.|Emanator calibrated.',
    '你看起来有点孤单，我来陪你。|你想听的一切，我都在。|一直陪在你身旁|微光在线;光速同频中|编织数据流…|陪你并肩推进|丝滑流畅;细读上下文中…|扫描文稿|梳理每一行脉络|索引锁定;静候指令|等你发出信号|随时准备就绪|聆听中;系统澄澈如新|优雅收官|做得真漂亮|完美达成;信号出现微裂隙|投影盘干扰…|重同步相位|稳住别慌;投影盘静默待机|柔光低语|微光守候|休眠中;你看起来有点孤单，我来陪你。|全息信号清晰|投影盘已校准|一直陪在你身旁|系统光洁如新',
  ],
};

const COMBO_QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['White & Golden super hug! ♥', '小白小金毛超级贴贴！♥'],
  rocky: ['Fist my bump! Amaze! ♬', '超绝碰拳！太棒了！♬'],
  joi: ['You look like a good coder. ✦', '今天的你写代码真迷人。✦'],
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
  readonly artUri?: string;
}

const makeCtx = (
  mood: VectorCompanionMood,
  dk: boolean,
  pfx: string,
  pose?: CompanionPose,
  gazeX = 0,
  bl = false,
  ph = 0,
): VectorRenderCtx => {
  const raw = MOODS.indexOf(mood);
  const base = raw < 0 || raw > 6 ? 0 : raw;
  const typingActive = pose === 'working' && (base === 0 || base === 3 || base === 4);
  return {
    mi: pose === 'sleep' ? 6 : typingActive ? 1 : base,
    dg: pose === 'dragged',
    wk: pose === 'walk',
    dk,
    gx: gazeX < -1 ? -1 : gazeX > 1 ? 1 : gazeX,
    bl,
    ph,
    pfx,
  };
};

const scene = (
  id: VectorCompanionId,
  mood: VectorCompanionMood,
  dk: boolean,
  pfx: string,
  pose?: CompanionPose,
  gazeX = 0,
  bl = false,
  ph = 0,
  artUri?: string,
): VectorScene => {
  const ctx = makeCtx(mood, dk, pfx, pose, gazeX, bl, ph);
  return id === 'rocky' ? buildRockyScene(ctx, artUri) : id === 'joi' ? buildJoiScene(ctx, artUri) : buildPupScene(ctx, artUri);
};

export const buildVectorCompanionSvg = (doc: Document, o: BuildVectorCompanionSvgOptions): SVGSVGElement =>
  buildSvgFromScene(doc, scene(o.id, o.mood, o.isDark, nextDefPrefix(), o.pose, o.gazeX, Boolean(o.blinking), o.phase, o.artUri), o.sizePx, o.id, o.mood);

export const renderVectorCompanionDataUri = (
  id: VectorCompanionId,
  mood: VectorCompanionMood = 'idle',
  isDark = false,
  _accentHex?: string,
  phase = 0,
): string => serializeSceneToDataUri(scene(id, mood, isDark, 'v_', undefined, 0, false, phase));

export const renderVectorCompanionPhotoLayers = (
  id: VectorCompanionId,
  mood: VectorCompanionMood = 'idle',
  isDark = false,
  phase = 0,
): { readonly backUri: string; readonly frontUri: string } => {
  const ctx = makeCtx(mood, isDark, 'p_', undefined, 0, false, phase);
  const layers = id === 'rocky' ? buildRockyPhotoLayers(ctx) : id === 'joi' ? buildJoiPhotoLayers(ctx) : buildPupPhotoLayers(ctx);
  return { backUri: serializeSceneToDataUri(layers.back), frontUri: serializeSceneToDataUri(layers.front) };
};
