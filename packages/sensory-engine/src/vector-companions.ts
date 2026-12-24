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

export const VECTOR_COMPANION_IDS: readonly VectorCompanionId[] = Object.freeze(['pup', 'golden', 'rocky', 'joi']);

export const VECTOR_COMPANION_META: Readonly<Record<VectorCompanionId, VectorCompanionMeta>> = Object.freeze({
  pup: { id: 'pup', name: 'Maltese', zhName: '线条小狗 · 小白', subtitle: 'White Maltese', zhSubtitle: '小白 · 官方画风', accentHex: '#E07A5F', emote: '♥' },
  golden: { id: 'golden', name: 'Golden', zhName: '线条小狗 · 小金毛', subtitle: 'Golden Retriever', zhSubtitle: '小金毛 · 官方画风', accentHex: '#E2A44D', emote: '★' },
  rocky: { id: 'rocky', name: 'Rocky', zhName: '石头 · Rocky', subtitle: 'Eridian Engineer', zhSubtitle: '挽救计划·写实石头', accentHex: '#7D9B76', emote: '♪' },
  joi: { id: 'joi', name: 'Joi', zhName: 'Joi · 全息伴侣', subtitle: 'Blade Runner 2049', zhSubtitle: '银翼杀手 2049', accentHex: '#F472B6', emote: '✦' },
});

export const isVectorCompanionId = (id: string): id is VectorCompanionId =>
  id === 'pup' || id === 'golden' || id === 'rocky' || id === 'joi';

const MOODS = 'idle working reading waiting complete error sleep poke'.split(' ');
const QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: [
    'Maltese on duty!|Boop my nose!|Cloud pup ready.|Play with me!;Tap tap turbo!|Ship it fast!|Coding zoomies!|Working hard!;Sniffing clues!|Found a line!|Curious pup…|Aha!;Ear perked up!|Your turn!|Ready for you?|Bark when ready!;All green! ♥|Woof woof! ♥|Treat time!|Yay! ♥;Dizzy… halp!|Sniffing error…|Not my fault!|Fix it quick!;Cloud nap… zzz|Curled up cozy.|Dreaming…|Zzz…;*wag wag* ♥|Boop received!|Happy paws!|Hehe! ♥|Best human!',
    '小白报到！|快摸摸小白！|云朵小狗待命|快来陪我玩！;全速敲代码！|马上交付！|小白冲刺中！|咔哒咔哒忙！;嗅探线索中！|歪头看代码|发现蛛丝马迹|找到了！;竖耳朵等你！|轮到你啦！|快点确认呀？|随时出发！;全绿通关！♥|汪汪！♥|奖励小饼干！|贴贴庆祝！;头晕晕…救命！|嗅到小报错|不是小白干的！|快修好呀！;云朵午睡中…|团成一团 zzz|梦到全绿了…|呼噜呼噜;疯狂摇尾巴～♥|摸摸头收到！|跺爪爪！|嘿嘿！♥|最喜欢你！',
  ],
  golden: [
    'Golden is here!|Always by you.|Warm vibes.|Take your time.;Steady progress!|Got your back!|Brewing calmly…|Smooth pace.;Reading closely.|Tracing gently.|Quiet focus…|Got it!;Whenever ready!|No rush, friend.|Waiting calmly.|Right here.;So proud! ★|Warm high-five!|All green! ★|Well done!;Don’t worry!|I’ll help check.|We’ve got this.|Pat pat…;Cozy nap… zzz|Warm snooze.|Sweet dreams…|Zzz…;Warm tail wag!|Good buddy! ★|Gentle boop!|Always cheering!|You got this!',
    '小金毛一直在！|陪着你慢慢来|今天也很暖|随时都在哦;稳步推进中！|小金毛兜底！|不急，稳稳写|节奏刚刚好;认真阅读中…|仔细理清脉络|安静查阅…|看明白了！;随时等你哦！|不着急朋友|温柔等待中|我一直都在;为你骄傲！★|击个暖掌！|漂亮全绿！★|做得真棒！;别怕有我在！|一起排查错误|稳住能修好|摸摸头安慰;暖呼呼打盹…|安静趴睡 zzz|美梦进行中…|呼噜噜;温柔摇尾巴～|暖心好搭档！★|摸摸收到啦|给你加油！|你最棒啦！',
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
  pup: ['Belly rub unlocked! ♥', '小白肚皮任撸！♥'],
  golden: ['Warmest Retriever hug! ★', '小金毛超暖贴贴！★'],
  rocky: ['Fist my bump! Amaze! ♬', '超绝碰拳！太棒了！♬'],
  joi: ['You look like a good coder. ✦', '今天的你写代码真迷人。✦'],
};

const CHIME_MIDIS: Readonly<Record<VectorCompanionId, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5
  golden: [72, 76, 79],  // C5-E5-G5
  rocky: [76, 83, 90],   // E5-B5-F#6
  joi: [81, 88, 95],     // A5-E6-B6
};

const isZhLocale = (locale?: string): boolean => typeof locale === 'string' && /^zh\b/i.test(locale.trim());

export function getVectorCompanionQuipPool(
  id: VectorCompanionId,
  mood: VectorCompanionQuipMood,
  locale?: string,
): readonly string[] {
  const rows = (QUIPS[id] ?? QUIPS.pup)[isZhLocale(locale) ? 1 : 0].split(';');
  const i = MOODS.indexOf(mood);
  return (rows[i < 0 ? 0 : i] ?? rows[0] ?? '').split('|');
}

export function getVectorCompanionQuip(
  id: VectorCompanionId,
  mood: VectorCompanionQuipMood,
  locale?: string,
  seed = 0,
): string {
  const items = getVectorCompanionQuipPool(id, mood, locale);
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
    delayMs: id === 'rocky' && combo && i < 2 ? 0 : i * 48,
    durationMs: 240 + i * 30,
  }));
  if (combo) notes.push({ midi: midis[0]! + 12, vel: 0.64, delayMs: id === 'rocky' ? 96 : 150, durationMs: 360 });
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
  return id === 'rocky' ? buildRockyScene(ctx, artUri) : id === 'joi' ? buildJoiScene(ctx, artUri) : buildPupScene(ctx, artUri, id === 'golden');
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
  const layers = id === 'rocky' ? buildRockyPhotoLayers(ctx) : id === 'joi' ? buildJoiPhotoLayers(ctx) : buildPupPhotoLayers(ctx, id === 'golden');
  return { backUri: serializeSceneToDataUri(layers.back), frontUri: serializeSceneToDataUri(layers.front) };
};
