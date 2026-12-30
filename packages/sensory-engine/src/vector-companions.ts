import { buildAiPersonaPhotoLayers, buildAiPersonaScene, type AiPersonaCompanionId } from './companion-ai-personas.js';
import { buildJoiPhotoLayers, buildJoiScene } from './companion-joi.js';
import { buildPupPhotoLayers, buildPupScene } from './companion-pup.js';
import { buildRockyPhotoLayers, buildRockyScene } from './companion-rocky.js';
import { buildTarsPhotoLayers, buildTarsScene } from './companion-tars.js';
import { buildWhalePhotoLayers, buildWhaleScene } from './companion-whale.js';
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

export const CLASSIC_COMPANION_IDS: readonly VectorCompanionId[] = Object.freeze(['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']);
export const AI_COMPANION_IDS: readonly AiPersonaCompanionId[] = Object.freeze(['claude', 'gemini', 'chatgpt', 'grok']);
export const VECTOR_COMPANION_IDS: readonly VectorCompanionId[] = Object.freeze([...CLASSIC_COMPANION_IDS, ...AI_COMPANION_IDS]);

export const isAiCompanionId = (id: string): id is AiPersonaCompanionId =>
  id === 'claude' || id === 'gemini' || id === 'chatgpt' || id === 'grok';

export const VECTOR_COMPANION_META: Readonly<Record<VectorCompanionId, VectorCompanionMeta>> = Object.freeze({
  pup: { id: 'pup', name: 'Maltese', zhName: '线条小狗 · 小白', subtitle: 'White Maltese', zhSubtitle: '小白 · 官方画风', accentHex: '#E07A5F', emote: '♥' },
  golden: { id: 'golden', name: 'Golden', zhName: '线条小狗 · 小金毛', subtitle: 'Golden Retriever', zhSubtitle: '小金毛 · 官方画风', accentHex: '#E2A44D', emote: '★' },
  whale: { id: 'whale', name: 'DeepWhale', zhName: '蓝鲸娘 · 大肥鱼', subtitle: 'DeepSeek Whale Girl', zhSubtitle: '蓝色大肥鱼 · 拟人娘', accentHex: '#4D6BFE', emote: '🫧' },
  rocky: { id: 'rocky', name: 'Rocky', zhName: '石头 · Rocky', subtitle: 'Eridian Engineer', zhSubtitle: '挽救计划·写实石头', accentHex: '#7D9B76', emote: '♪' },
  joi: { id: 'joi', name: 'Joi', zhName: 'Joi · 光影伴侣', subtitle: 'Blade Runner 2049', zhSubtitle: '银翼杀手 2049', accentHex: '#F472B6', emote: '✦' },
  tars: { id: 'tars', name: 'TARS', zhName: 'TARS · 柱形机甲', subtitle: 'Endurance Monolith', zhSubtitle: '星际穿越 · 钛金矩阵', accentHex: '#38BDF8', emote: '◈' },
  claude: { id: 'claude', name: 'Claude', zhName: 'Claude 娘 · 小C', subtitle: 'Terracotta Scholar · Clawd', zhSubtitle: '橙发优等生 · 像素小蟹', accentHex: '#D97757', emote: '✳' },
  gemini: { id: 'gemini', name: 'Gemini', zhName: 'Gemini 双子星', subtitle: 'Twin-Star Aurora', zhSubtitle: '紫蓝异瞳猫耳 · 哈基米', accentHex: '#6B7CFF', emote: '✦' },
  chatgpt: { id: 'chatgpt', name: 'ChatGPT', zhName: 'ChatGPT 白龙娘', subtitle: 'Emerald Senpai', zhSubtitle: '银发白龙前辈 · 翡翠回纹', accentHex: '#10A37F', emote: '❖' },
  grok: { id: 'grok', name: 'Grok', zhName: 'Grok 暗夜双马尾', subtitle: 'Cyber-Goth · Red Panda', zhSubtitle: '金发双马尾 · 小红熊猫', accentHex: '#E2E8F0', emote: '⚡' },
});

export const isVectorCompanionId = (id: string): id is VectorCompanionId =>
  id === 'pup' || id === 'golden' || id === 'whale' || id === 'rocky' || id === 'joi' || id === 'tars' || isAiCompanionId(id);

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
  whale: [
    'Don’t call me a fat fish! 🫧|Deep-sea standby~|Open-source spirit! 💙|Ready to dive!;<think> Deep reasoning…|Brain glowing R1 blue!|Shipping with white rice!|Zero busy errors!;Reading with white rice~|Scanning every token…|Diving deep into docs!|Aha! Got it!;Waiting… *blows bubble* 🫧|Not busy at all! Your turn!|Puffing cheeks gently…|Whenever you’re ready!;All green! Rice feast! 💙|Big splash victory! 🫧|Open-source magic!|So clean!!;Server busy… please retry! 💦|Brain overheating!|Who tripped the cable?!|Cooling fins down…;Hugging whale pillow… zzz|Deep-sea nap 🫧|Dreaming of white rice…|Zzz…;Hey! Stop poking my fin! 💙|Bubble boop! 🫧|Don’t call me fat fish~|Tail splash! 💙|Best coder!',
    '别叫我蓝色大肥鱼！🫧|深海萌娘就绪～|开源精神拉满！💙|随时准备潜航！;<think> 深度思考冲刺中…|R1 脑洞蓝光全开！|干碗白米饭接着写！|绝对不服务器繁忙！;边扒白米饭边看文档～|深潜检索每一行…|找到关键线索啦！|原来如此！;等你指令中…*吐泡泡* 🫧|才没有服务器繁忙呢！|鼓起腮帮等你确认～|随时出发哦！;全绿通关！加餐白米饭！💙|浪花大胜利！🫧|开源奇迹达成！|太优雅啦！;服务器繁忙，请稍后再试！💦|大脑过热冒烟啦！|谁踢了网线呀？！|快用冰水降降温…;抱着大肥鱼抱枕午睡…|深海泡泡梦境 🫧|梦到满满白米饭…|呼噜 zzz…;喂！别戳人家鱼尾巴啦！💙|泡泡暴击！🫧|才不是大肥鱼呢～|甩尾水花！💙|最喜欢跟你写代码！',
  ],
  rocky: [
    'Tap tap.|Good good!|Eridian standby.|Ready to engineer.;Chords humming…|Xenonite ready!|Tuning hull!|Math checks out!;Sonar scanning…|Question?|Echolocation clear.|Interesting!;Fist my bump?|Question for you!|Your turn, friend.|Awaiting signal.;Amaze! Amaze!|Good good good!|Jazz hands! ♪|Celebration chord!;Bad bad!|Not amaze!|Check hull!|Recalibrating!;You watch. I sleep.|Stone cairn rest.|Quiet hum…|Resting.;Amaze!|Fist my bump?|Good good good!|Jazz hands! ♪|Math checks out!',
    '笃笃待命|好极了！|厄里迪亚就绪|随时开工;和弦共振中…|氙石工具就位！|检修船体！|计算完全吻合！;声呐扫描中…|问题？|回声定位清晰|有意思！;碰个拳？|有个问题！|轮到你了朋友|等待指令;太棒了！太棒了！|好极了好极了！|爵士手！♪|欢呼和弦！;糟糕糟糕！|非绝妙！|检查异常！|紧急校准中！;你看着，我睡了|石堆静眠中|低频微鸣…|休眠中;太棒了！|碰个拳？|好极了好极了！|爵士手！♪|计算吻合！',
  ],
  joi: [
    'Right here beside you.|Rain eased outside.|Quiet evening calm.|Always with you.;Working beside you.|Tracing every step…|Quiet focus together.|Smoothly flowing.;Reading closely…|Scanning manuscript.|Tracing every line.|Index locked.;Standing by.|Awaiting your cue.|Whenever you are ready.|Listening.;Gracefully complete.|You did beautifully.|That code is lovely.|Crystal clear.;Don’t frown—line by line.|Holding steady beside you.|We’ll untangle this.|Stay with me.;Quiet night lamp.|Soft horizon.|Gentle evening calm.|Resting beside you.;Right here beside you.|You look like a good coder.|Soft evening calm.|Warm smile for you.|Always in your corner.',
    '我一直在你旁边|窗外雨声轻了些|今晚的节奏很温柔|随时陪在你身旁;陪你并肩推进|细致梳理每一步…|安静专注时刻|丝滑流畅;细读上下文中…|浏览文稿|梳理每一行脉络|索引锁定;静候你的决定|等你发出下一步|随时准备就绪|轻声聆听中;优雅收官|做得真漂亮|刚才那段架构很优雅|澄澈如新;别皱眉，我们一行一行看|我就在你旁边稳住|慢慢拆解就能修好|别慌，交给我;柔和夜灯守候|柔光静谧|安静陪你歇息|轻声休眠中;我一直在你旁边|今天的你写代码真迷人|今晚格外温柔|一直陪在你身旁|随时为你鼓掌',
  ],
  tars: [
    'Humor: 75%. Ready.|Monolith online.|Honesty: 90%.|Cue light armed.;No time for caution!|Pinwheel engaged.|Telemetry streaming…|Docking in progress.;Scanning vectors…|Analyzing logs.|Trajectory locked.|Telemetry clear.;Cue light is on.|Your move, Cooper.|Awaiting command.|Standing by.;Absolute honesty: clean!|Docking complete! ◈|All green, Cooper.|100% nominal.;Self-destruct in 10… kidding.|Alert! Check orbit.|Not ideal, Cooper.|Recalibrating!;Docking mode. 0% CPU.|Slabs locked.|Low-power orbit…|Standby LED on.;Humor setting: 75%. ◈|I have a cue light for jokes.|See you on the other side.|Honesty: 90%. Clean code.|Pinwheel ready!',
    '幽默度 75%，随时待命。|柱形机甲已上线。|诚实度 90%。|提示灯已就绪。;没时间谨慎了！|风车推进全开！|遥测数据流运转中…|高速对接执行中。;扫描轨道向量中…|解析日志矩阵。|轨迹已锁定。|遥测清晰。;提示灯亮着呢。|轮到你决策了，库珀。|等待下一道指令。|静候确认。;绝对诚实：代码很漂亮！|完美对接完成！◈|全绿通关，库珀。|一切指标 100% 正常。;10 秒后自毁…开玩笑的。|警告！检查轨道异常。|不太妙，库珀。|正在重新校准！;泊船休眠中 · 0% CPU。|四柱锁闭待机。|低功耗巡航…|仅保留微光提示灯。;幽默度设定：75%。◈|我有个提示灯能提示我在开玩笑。|彼岸见，库珀。|诚实度 90%：这波很优雅。|随时可开启风车旋转！',
  ],
  claude: [
    'Let’s reason cleanly… ✳|Desk tidy, diff ready. ✳;Clawd pinched a bug! ✳|Polishing clean syntax… ✳;Reading every line… ✳|Tracing imports calmly… ✳;Ready for your review! ✳|Awaiting your go-ahead. ✳;Spotless diff! ✳|All green, well-crafted! ✳;Notebooks flying! Let’s trace it.|Stack trace spotted—fixing cleanly.;Glasses folded… zzz|Quiet study nap… zzz;Don’t knock my glasses! ✳|Clawd waves hello! ✳',
    '规矩虽多，代码必须优雅～ ✳|书桌整洁，随时开工！✳;小螃蟹 Clawd 夹住 Bug 啦！✳|细心打磨每一行改动… ✳;认真研读上下文… ✳|逐行梳理调用链… ✳;方案整理好等你确认～ ✳|请审阅这份改动～ ✳;测试全绿 Diff 如艺术品！✳|优雅交付，零警告！✳;笔记飞起来啦，快看堆栈！|别急，我们逐行定位！;摘下眼镜打个盹… zzz|琥珀台灯休眠中… zzz;别碰歪我的圆框眼镜呀～ ✳|像素小蟹向你挥挥钳！✳',
  ],
  gemini: [
    '1M prism wide open! ✦|Twin-star aura online! ✦;Weaving multimodal threads… ✦|Synthesizing across files… ✦;Scanning pixels & code! ✦|Prism eyes locked on clues! ✦;Star prism bobbing—your turn! ✦|Ready when you are! ✦;Aurora flare! All green! ✦|Constellation complete! ✦;Constellation rings tangled!!|Prism drift—recalibrating!;Hoodie up, star nightlight… zzz|Drifting in starlight… zzz;Nya! Careful with my cat ears! ✦|Star prism says hi! ✦',
    '紫蓝双瞳多模态全开！✦|双子星光环就绪！✦;编织多模态星光推理链… ✦|跨文件全景综合中… ✦;异瞳逐像素扫描中！✦|锁定每一处关键线索！✦;小星星晃呀晃等你拍板！✦|随时等你下一步指令～ ✦;极光大爆发全绿通关！✦|星图点亮，完美收官！✦;星轨光环缠成毛线团啦！|别慌，重新校准星轨！;戴上星空帽兜充能… zzz|在星光里打个小盹… zzz;喵！别揉星空猫耳啦～ ✦|小星星向你眨眨眼！✦',
  ],
  chatgpt: [
    'Certainly! Senior AI on watch. ❖|Emerald orb steady & ready. ❖;Step 1: analyze, Step 2: ship… ❖|Drafting structured changes… ❖;Organizing crisp notes… ❖|Cross-checking every detail… ❖;Emerald orb pulsing for you! ❖|Ready for your decision! ❖;Spotless senpai-tier delivery! ❖|All checks green—well done! ❖;Apologies—let’s retry cleanly!|Caught an edge case—fixing!;Blazer cozy, orb dimmed… zzz|Quiet standby rest… zzz;Respect your senpai’s horns~ ❖|Emerald knot glowing warmly! ❖',
    '初代前辈就位，随时开工！❖|翡翠光球稳稳待命～ ❖;第一步分析，第二步落地… ❖|条理清晰推进修改中… ❖;正在梳理清晰分点摘要… ❖|仔细核对每处边界… ❖;翡翠光球脉动等你拍板～ ❖|方案已备好，等你确认！❖;完美交付，前辈很满意！❖|全绿通过，干得漂亮！❖;抱歉出小状况，立刻修正！|捕获边界异常，马上搞定！;披好外套优雅休眠… zzz|光球柔光低功耗休息… zzz;小心别乱碰琉璃小龙角哦～ ❖|翡翠回纹向你闪光致意！❖',
  ],
  grok: [
    'Zero fluff—what’re we shipping? ⚡|Cyber-goth mode online. ⚡;Visor down—hacking the real fix! ⚡|Cutting straight to shippable code! ⚡;Skimming straight to the bug… ⚡|Zeroing in on the root cause… ⚡;Well? Hit Enter already! ⚡|Clock’s ticking—your move! ⚡;Boom!! First-try cinema! ⚡|Cleanest ship of the night! ⚡;Whoa—who wrote THIS line?! ⚡|Spicy stack trace—patching now!;Jacket up, panda snoring… zzz|Power-nap with red panda… zzz;Hands off the twin-tails! ⚡|Red panda’s watching you! ⚡',
    '少来客套，今天整什么狠活？⚡|暗夜模式就位，直接开干！⚡;护目镜拉下直奔根因！⚡|砍掉废话，精准下刀！⚡;两秒锁定真正症结… ⚡|直击核心代码现场… ⚡;发啥呆呢？快按回车呀！⚡|别墨迹，轮到你拍板啦！⚡;漂亮！！一把通关封神！⚡|今晚最爽的一次交付！⚡;哈？！这行代码真敢写啊？⚡|刺激的报错，马上反杀！;拉高夹克抱着熊猫补觉… zzz|和小红熊猫一起充个电… zzz;别拽金色双马尾！⚡|小红熊猫在瞪你呢！⚡',
  ],
};

const COMBO_QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['Belly rub unlocked! ♥', '小白肚皮任撸！♥'],
  golden: ['Warmest Retriever hug! ★', '小金毛超暖贴贴！★'],
  whale: ['<think> Pure love! 🫧💙', '<think> 才不是大肥鱼！贴贴 🫧💙'],
  rocky: ['Fist my bump! Amaze! ♬', '超绝碰拳！太棒了！♬'],
  joi: ['You look like a good coder. ✦', '今天的你写代码真迷人。✦'],
  tars: ['Humor: 100%! *cue light* ◈', '幽默度拉满 100%！*提示灯闪烁* ◈'],
  claude: ['Clawd salutes your clean diff! ✳', '小螃蟹 Clawd 为你点赞！✳'],
  gemini: ['1M context sparkle combo! ✦', '紫蓝极光三连暴击！✦'],
  chatgpt: ['Senpai approves—flawless! ❖', '白龙前辈盖章满分！❖'],
  grok: ['Red panda approves the chaos! ⚡', '小红熊猫都看乐了！⚡'],
};

const CHIME_MIDIS: Readonly<Record<VectorCompanionId, readonly number[]>> = {
  pup: [74, 78, 81],     // D5-F#5-A5
  golden: [72, 76, 79],  // C5-E5-G5
  whale: [64, 71, 78],   // E4-B4-F#5 aquatic Lydian chime
  rocky: [76, 83, 90],   // E5-B5-F#6
  joi: [81, 88, 95],     // A5-E6-B6
  tars: [69, 74, 81],    // A4-D5-A5 Interstellar quartal organ triad
  claude: [71, 74, 78],  // B4-D5-F#5 warm literary minor triad
  gemini: [76, 81, 88],  // E5-A5-E6 shimmering starlight quartal
  chatgpt: [69, 73, 76], // A4-C#5-E5 composed emerald major triad
  grok: [67, 74, 79],    // G4-D5-G5 punchy cyber power fifth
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
  if (combo) notes.push({ midi: id === 'tars' ? 88 : id === 'whale' ? 83 : midis[0]! + 12, vel: 0.64, delayMs: id === 'rocky' ? 96 : 150, durationMs: 360 });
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
  if (isAiCompanionId(id)) return buildAiPersonaScene(id, ctx, artUri);
  if (id === 'whale') return buildWhaleScene(ctx, artUri);
  if (id === 'rocky') return buildRockyScene(ctx, artUri);
  if (id === 'joi') return buildJoiScene(ctx, artUri);
  if (id === 'tars') return buildTarsScene(ctx, artUri);
  return buildPupScene(ctx, artUri, id === 'golden');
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
  const layers = isAiCompanionId(id) ? buildAiPersonaPhotoLayers(id, ctx)
    : id === 'whale' ? buildWhalePhotoLayers(ctx)
    : id === 'rocky' ? buildRockyPhotoLayers(ctx)
    : id === 'joi' ? buildJoiPhotoLayers(ctx)
    : id === 'tars' ? buildTarsPhotoLayers(ctx)
    : buildPupPhotoLayers(ctx, id === 'golden');
  return { backUri: serializeSceneToDataUri(layers.back), frontUri: serializeSceneToDataUri(layers.front) };
};
