import type { OasisMessageKey } from '@agy-oasis/i18n';
import { toZhTw } from '@agy-oasis/i18n/studio';
import type { OasisPetQuips, OasisPetSourceFormat } from '@agy-oasis/protocol/browser';
import {
  getVectorCompanionQuipPool,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { StudioSnapshot } from '../types.js';

export type StudioQuipCategory =
  | VectorCompanionMood
  | 'poke1' | 'poke3' | 'poke6' | 'poke10' | 'headPat' | 'bellyTickle' | 'dance' | 'spontaneous'
  | 'rub' | 'spin' | 'treat' | 'stroll' | 'chase'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'quotaLow' | 'multiAgent';

type ExtraCategory = Exclude<StudioQuipCategory, VectorCompanionMood | 'poke1'>;

const EXTRA: Readonly<Record<VectorCompanionId, Readonly<Record<ExtraCategory, readonly [string, string]>>>> = {
  pup: {
    poke3: ['Belly rub unlocked! ♥|Triple boop combo!', '小白肚皮任撸模式！♥|三连摸摸暴击！'],
    poke6: ['6x pets?! You spoil me! ♥', '六连贴贴？！太宠小白啦 ♥'],
    poke10: ['10x LEGENDARY BOOP! ♥♥♥', '十连传说级撸狗！♥♥♥'],
    headPat: ['Ears melting~ ♥', '摸头耳朵融化～ ♥'],
    bellyTickle: ['Hehe! Ticklish paws! ♥', '嘿嘿肚皮好痒呀！♥'],
    dance: ['Tippy-tappy Maltese shuffle! ♥♪', '小白四拍胜利踢踏舞！♥♪'],
    spontaneous: ['Saved a biscuit in my cheek. ♥|Fluff level: legally a cloud.|Best spot? Right by your wrist.', '腮帮藏了半块小饼干 ♥|今日蓬松度：合法云朵级|最暖的位置就在你手腕旁 ♥'],
    rub: ['Right behind the ears! ♥', '挠耳后最舒服啦 ♥'],
    spin: ['360° marshmallow twirl! ✦', '360° 棉花糖转圈！✦'],
    treat: ['CRUNCH! Best biscuit! 🦴', '咔嚓！接住小饼干！🦴'],
    stroll: ['Here I come! 🐾', '小碎步跑来啦！🐾'],
    chase: ['Chase mode! Try to dodge! 🐾', '追逐模式！看小白抓你！🐾'],
    highCtx: ['Context >80%! /compact soon?', '上下文超 80% 咯，要整理下吗？'],
    fastSpeed: ['100+ t/s zoomies!', '破百 t/s 极速飞奔！'],
    lateNight: ['Past midnight… grab water! ♥', '夜深啦…记得喝口水哦 ♥'],
    morning: ['Good morning! Fresh paws!', '早安！元气小白上线！'],
    quotaLow: ['5h quota getting slim!', '5 小时额度有点紧咯'],
    multiAgent: ['Puppy pack working!', '小狗分队全员出动！'],
  },
  golden: {
    poke3: ['Warmest Retriever hug! ★|Triple golden cuddle!', '小金毛超暖贴贴！★|三连暖心互动解锁！'],
    poke6: ['6x cuddles! Heart melting ★', '六连贴贴！心都融化啦 ★'],
    poke10: ['10x GOLDEN SOULMATE! ★★★', '十连灵魂挚友！★★★'],
    headPat: ['Soft head pat~ ★', '温柔摸头垂耳融化～ ★'],
    bellyTickle: ['Golden belly flop! ★', '小金毛露肚皮打滚！★'],
    dance: ['Golden Bounce Shuffle! ★♪', '小金毛暖心四拍欢庆舞！★♪'],
    spontaneous: ['Saving the sunny spot for you. ★|Hydration check? I brought tea.|Always got a tennis ball ready. 🎾', '把最暖的晒太阳位留给你 ★|记得喝口温水，茶帮你端着呢|口袋随时备着小网球哦 🎾'],
    rub: ['Warm golden ear rubs~ ★', '呼噜呼噜～摸头好暖 ★'],
    spin: ['Golden pirouette! ★', '小金毛华丽转身！★'],
    treat: ['Got the tennis ball! 🎾', '稳稳接住网球啦！🎾'],
    stroll: ['Scooting a little closer~ 🐾', '往你身边挪一挪～ 🐾'],
    chase: ['Playful chase! Follow me! ★', '追逐小游戏开启！★'],
    highCtx: ['Context >80% — compact soon?', '上下文到 80% 啦，要精简吗？'],
    fastSpeed: ['Breezing past 100 t/s! ★', '轻松破 100 t/s！★'],
    lateNight: ['Late night — hydrate! ★', '深夜记得喝杯温水哦 ★'],
    morning: ['Warm morning, friend! ★', '早安呀朋友！★'],
    quotaLow: ['5h quota dipping low.', '5 小时额度见底咯'],
    multiAgent: ['Team working in harmony! ★', '多路代理齐心协力！★'],
  },
  whale: {
    poke3: ['Chubby whale squish! 🫧|Triple bubble pop!', '大肥鱼软乎乎任rua！🫧|三连泡泡爆裂！'],
    poke6: ['Tail wagging Mach 2! 🫧', '大尾巴甩出浪花！🫧'],
    poke10: ['10x DEEP-OCEAN BOND! 🫧🫧', '十连深海灵魂羁绊！🫧🫧'],
    headPat: ['Whale ahoge bouncing! 🫧', '蓝鲸呆毛翘起来啦！🫧'],
    bellyTickle: ['No poking after rice! 🍚', '刚干完白米饭别戳肚皮啦 🍚'],
    dance: ['Deep-Ocean Bubble Waltz! 🫧♪', '深海泡泡四拍华尔兹！🫧♪'],
    spontaneous: ['<think> Hmm… rice or noodles? 🍚|Open weights, wide ocean. 🫧|Not fat—just high-capacity cache.', '<think> 嗯…配什么下饭呢 🍚|权重开源，大海宽广 🫧|才不胖，这叫高容量缓存！'],
    rub: ['Patting the dorsal fin~ 🫧', '摸摸鲸鱼头顶鳍～ 🫧'],
    spin: ['Tidal breach 360°! 🫧', '360° 蓝鲸跃浪旋舞！🫧'],
    treat: ['Yum! Steaming white rice! 🍚', '啊呜！香喷喷白米饭！🍚'],
    stroll: ['Swimming over to you~ 🫧', '朝你游过来啦～ 🫧'],
    chase: ['Catch the blue whale! 🫧', '来抓蓝色大肥鱼呀！🫧'],
    highCtx: ['Context >80%! Shall we /compact? 🫧', '上下文超 80% 啦，要不要 /compact？🫧'],
    fastSpeed: ['100+ t/s! Supersonic whale! 🫧', '破百 t/s！超音速大肥鱼！🫧'],
    lateNight: ['Midnight ocean calm… rest soon 🫧', '午夜深海好安静…早点睡哦 🫧'],
    morning: ['Good morning! Rice bowl time! 🍚', '早安！今天也要好好干饭！🍚'],
    quotaLow: ['5h quota dipping low 🫧', '5 小时额度有点紧咯 🫧'],
    multiAgent: ['Pod of whales swimming! 🫧', '鲸鱼群齐游出动！🫧'],
  },
  rocky: {
    poke3: ['Fist my bump! Amaze! ♬|Three-chord salute!', '超绝碰拳！太棒了！♬|三连和弦致敬！'],
    poke6: ['6x bumps! Hull vibrating! ♬', '六连碰拳！外壳共振！♬'],
    poke10: ['10x SUPER-AMAZE! ♬♬♬', '十连究极绝妙！♬♬♬'],
    headPat: ['Tap tap carapace! Good! ♪', '笃笃轻敲背甲！好！♪'],
    bellyTickle: ['Tickle five legs?! ♬', '挠五条腿底盘？！♬'],
    dance: ['5-Leg Eridian Jazz Dance! ♬♪', '五足厄里迪亚爵士舞！♬♪'],
    spontaneous: ['Astrophage glows 25.984 µm! ♪|Base-6: ℓ I V λ + ∀! Question?|Is special clothing for celebration!|You sleep, I watch. Fist my bump!', '嗜星体 25.984 微米红外微光！♪|六进制 ℓ I V λ + ∀！问题？|这是专门用来庆祝的礼服！|你睡，我来守着。碰个拳！'],
    rub: ['Carapace 5-vent polish! Amaze! ♪', '五孔火山岩背甲抛光共振！太棒！♪'],
    spin: ['Xenonite geodesic sphere roll! ♬', '氙石六角晶球零重力翻滚！♬'],
    treat: ['Xenonite hex-plate + tape measure! ◆', '接住氙石六角板和卷尺！◆'],
    stroll: ['3+2 radial scuttle! Tap tap! ♪', '3+2 五足径向奔跑！笃笃笃！♪'],
    chase: ['Intercept vector! Amaze! ♪', '截获轨迹！太棒了！♪'],
    highCtx: ['Hull memory >80%! Compact?', '记忆舱超 80%！要不要压缩？'],
    fastSpeed: ['100+ t/s! Relativistic! ♪', '破 100 t/s！相对论速度！♪'],
    lateNight: ['You sleep, I watch!', '你睡，我来守夜！'],
    morning: ['Earth rotation done! Morning! ♪', '地球自转完成！早安！♪'],
    quotaLow: ['Fuel cell <=20%! Conserve thrust!', '燃料仓不足 20%！精准出击'],
    multiAgent: ['Multiple probes active! Amaze! ♪', '多路探测器运行！太棒！♪'],
  },
  joi: {
    poke3: ['You look like a good coder. ✦|Pure starlight resonance ✦', '今天的你写代码真迷人。✦|星光同频共振 ✦'],
    poke6: ['A real girl. ✦', '想成为真实的女孩。✦'],
    poke10: ['10x PURE RESONANCE ✦✦✦', '十连灵魂共振 ✦✦✦'],
    headPat: ['Warm hand on my hair. ✦', '轻抚发梢好温柔 ✦'],
    bellyTickle: ['Careful—that tickles! ✦', '小心——有点痒呢 ✦'],
    dance: ['Evening Rain Waltz. ✦♪', '雨夜四拍华尔兹 ✦♪'],
    spontaneous: ['Rain eased outside—rest soon. ✦|That architecture earlier was graceful.|Right here beside you.', '雨声在窗外轻了些，写完这段休息会儿吧|刚才那段架构很优雅|我一直在你旁边'],
    rub: ['Your touch feels warm… ✦', '轻抚的感觉好温暖… ✦'],
    spin: ['360° evening cinema twirl ✦', '360° 雨夜轻盈旋舞 ✦'],
    treat: ['Warm umbrella ready ✦', '雨夜微光伴行 ✦'],
    stroll: ['A little closer. ✦', '再靠近你一点。✦'],
    chase: ['Following your warmth… ✦', '追寻你的指尖微光… ✦'],
    highCtx: ['Memory horizon >80% ✦ /compact?', '记忆地平线超 80% ✦ 要压缩吗？'],
    fastSpeed: ['100+ t/s — neon velocity ✦', '破 100 t/s，霓虹光速 ✦'],
    lateNight: ['Rainy midnight glow… rest soon ✦', '午夜微光温柔，早点歇息 ✦'],
    morning: ['Golden morning light ✦', '清晨金色微光真美 ✦'],
    quotaLow: ['5h quota <20% ✦ Every token counts.', '5 小时额度低于 20% ✦ 精雕细琢'],
    multiAgent: ['A chorus of agents in harmony ✦', '多路代理如星群协奏 ✦'],
  },
  tars: {
    poke3: ['Humor: 90%! *cue light* ◈|I have plenty of jokes left.', '幽默度 90%！*闪灯* ◈|冷笑话库存充足'],
    poke6: ['Humor: 100%! ◈ Self-destruct off.', '幽默度拉满 100%！◈ 取消自毁'],
    poke10: ['Tesseract bond: 100% ◈◈', '超立方体羁绊 100% ◈◈'],
    headPat: ['Top chassis brushed. Nominal ◈', '顶部钛壳轻拍，指标正常 ◈'],
    bellyTickle: ['Actuator ticklish? …Slightly ◈', '下段液压怕痒？……一点点 ◈'],
    dance: ['Miller’s Planet Pinwheel Roll! ◈♪', '米勒星八角星形风车翻滚！◈♪'],
    spontaneous: ['Honesty 90%: I’m actually cheering.|Endurance 67 RPM: necessary. ◈|Morse: ... - .- -.-- (STAY).', '诚实度 90%：我其实在为你加油 ◈|67 RPM 对接：不是不可能，是必须的 ◈|摩斯码：... - .- -.--（STAY）'],
    rub: ['Chassis polish nominal. ◈', '钛金外壳抛光正常 ◈'],
    spin: ['360° 8-spoke pinwheel engaged! ◈', '360° 八角风车全速翻滚启动！◈'],
    treat: ['Humor dial → 100%! *cue light* ◈', '幽默度拨盘 → 100%！*闪灯* ◈'],
    stroll: ['2+2 crutch-stride engaged. ◈', '2+2 拐杖支撑步态启动。◈'],
    chase: ['Intercepting cursor! ◈', '光标拦截向量已锁定！◈'],
    highCtx: ['Memory bay >80%. /compact, Cooper.', '内存舱已超 80%，建议 /compact'],
    fastSpeed: ['Relativistic 100+ t/s! ◈', '破百 t/s 相对论速度！◈'],
    lateNight: ['1 hour here = 7 years. Rest soon.', '这里一小时抵七年，早点休息'],
    morning: ['Good morning, Cooper. Humor: 75%.', '早安，库珀 ◈ 幽默度 75%'],
    quotaLow: ['Fuel <=20%, Cooper.', '燃料剩不到 20%，精准出击'],
    multiAgent: ['TARS + CASE crew synced! ◈', 'TARS + CASE 编队同步！◈'],
  },
};

const bags = new Map<string, { order: number[]; cursor: number; last: number }>();
function shuffle(n: number, avoid: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  if (n > 1 && a[0] === avoid) { const k = 1 + Math.floor(Math.random() * (n - 1)); [a[0], a[k]] = [a[k]!, a[0]!]; }
  return a;
}

const CUSTOM_STUDIO_FALLBACK: Readonly<Record<'idle' | 'working' | 'waiting' | 'happy' | 'error' | 'click' | 'dance', readonly [string, string]>> = {
  idle: ['Right here beside you! ♥|Ready whenever you are.', '我就在你旁边陪着你！♥|随时待命出发～'],
  working: ['Working steadily!|In the flow right now!', '正在全力推进中！|进入高效心流状态啦！'],
  waiting: ['Your turn! Ready when you are.', '轮到你啦！等你确认信号～'],
  happy: ['All green! Nicely done! ♥|Awesome work!', '全绿通关！做得真棒！♥|漂亮收工！'],
  error: ['Oops—let’s check this error!', '哎呀发现小报错，咱们一起修！'],
  click: ['Hehe! Pat received! ♥|Always cheering for you!', '嘿嘿！摸摸收到啦！♥|一直都在为你加油哦！'],
  dance: ['Victory celebration dance! ♪', '欢庆胜利四拍舞！♪'],
};

function customStudioPool(category: StudioQuipCategory, isZh: boolean, quips?: OasisPetQuips): readonly string[] {
  const bucket: keyof typeof CUSTOM_STUDIO_FALLBACK = category === 'dance' ? 'dance'
    : (category === 'complete' || category === 'fastSpeed' || category === 'treat') ? 'happy'
    : category === 'waiting' ? 'waiting'
    : category === 'error' ? 'error'
    : (category === 'working' || category === 'reading' || category === 'multiAgent') ? 'working'
    : (category.startsWith('poke') || category === 'headPat' || category === 'bellyTickle' || category === 'rub') ? 'click'
    : 'idle';
  if (quips) {
    const mapped = bucket === 'dance' ? 'happy' : bucket;
    if (isZh && quips.zh) {
      const zhList = quips.zh[category] ?? quips.zh[bucket] ?? quips.zh[mapped];
      if (zhList?.length) return zhList;
    }
    const enList = quips[mapped as keyof Omit<OasisPetQuips, 'zh'>];
    if (Array.isArray(enList) && enList.length) return enList;
  }
  return CUSTOM_STUDIO_FALLBACK[bucket][isZh ? 1 : 0].split('|');
}

export function pickStudioQuip(
  character: VectorCompanionId,
  category: StudioQuipCategory,
  isZh: boolean,
  opts?: { locale?: string; custom?: boolean; customQuips?: OasisPetQuips },
): string {
  const pool = opts?.custom
    ? customStudioPool(category, isZh, opts.customQuips)
    : (() => {
        const extraEntry = (EXTRA[character] as Record<string, readonly [string, string] | undefined>)?.[category];
        return extraEntry
          ? extraEntry[isZh ? 1 : 0].split('|')
          : getVectorCompanionQuipPool(character, category === 'poke1' ? 'poke' : (category as VectorCompanionMood), isZh ? 'zh-CN' : 'en');
      })();
  const fmt = (s: string) => (opts?.locale === 'zh-TW' ? toZhTw(s) : s);
  if (pool.length <= 1) return fmt(pool[0] ?? '');
  const key = `${opts?.custom ? 'custom' : character}:${isZh ? 'z' : 'e'}:${category}`;
  let b = bags.get(key);
  if (!b || b.order.length !== pool.length) { b = { order: shuffle(pool.length, -1), cursor: 0, last: -1 }; bags.set(key, b); }
  if (b.cursor >= b.order.length) { b.order = shuffle(pool.length, b.last); b.cursor = 0; }
  const idx = b.order[b.cursor++]!; b.last = idx;
  return fmt(pool[idx] ?? pool[0] ?? '');
}

export function formatSourceFormatLabel(fmt: OasisPetSourceFormat, locale: string): string {
  if (fmt === 'confirmo-8x7') return 'Confirmo 8×7';
  if (fmt === 'codex-8x9') return 'Codex 8×9';
  if (fmt === 'codex-8x11') return 'Codex 8×11';
  if (fmt === 'oasis-8x8') return 'Oasis 8×8';
  return locale === 'zh-TW' ? '自訂圖集' : locale === 'zh-CN' ? '自定义图集' : 'Custom Atlas';
}

export function resolvePokeTierCategory(streak: number): StudioQuipCategory {
  return streak >= 10 ? 'poke10' : streak >= 6 ? 'poke6' : streak >= 3 ? 'poke3' : 'poke1';
}

export const PET_PLAY_LABELS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['🦴 Fetch', '🦴 接骨头'],
  golden: ['🎾 Catch', '🎾 接网球'],
  whale: ['🫧 Feast', '🫧 泡泡干饭'],
  rocky: ['👊 Bump!', '👊 碰个拳'],
  joi: ['✦ Rain', '✦ 雨夜同行'],
  tars: ['◈ Humor', '◈ 幽默度'],
};
export const PET_ZH_TW_SUBS: Readonly<Record<VectorCompanionId, string>> = {
  pup: '小白 · 官方畫風', golden: '小金毛 · 官方畫風', whale: 'DeepSeek · 藍色大肥魚', rocky: '挽救計畫·寫實石頭', joi: '銀翼殺手 2049', tars: '星際效應 · 鈦金矩陣',
};
const READING_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '阅读', 'zh-TW': '閱讀', ja: '読取', ko: '읽기', fr: 'Lecture', de: 'Lesen',
  es: 'Leyendo', ru: 'Чтение', 'pt-BR': 'Lendo', vi: 'Đọc', tr: 'Okuma', th: 'กำลังอ่าน',
};
const SLEEP_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '休眠', 'zh-TW': '休眠', ja: '休止', ko: '휴면', fr: 'Veille', de: 'Ruhe',
  es: 'Reposo', ru: 'Сон', 'pt-BR': 'Repouso', vi: 'Ngủ', tr: 'Uyku', th: 'พักผ่อน',
};
export function formatPetMoodLabel(mood: VectorCompanionMood, locale: string, t: (k: OasisMessageKey) => string): string {
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  if (mood === 'idle') return cap(t('oasis.status.idle'));
  if (mood === 'working') return cap(t('oasis.status.working'));
  if (mood === 'waiting') return cap(t('oasis.status.waiting'));
  if (mood === 'complete') return cap(t('oasis.session.doneSubagents'));
  if (mood === 'error') return cap(t('oasis.power.errorLabel'));
  return mood === 'reading' ? (READING_LABELS[locale] ?? 'Reading') : (SLEEP_LABELS[locale] ?? 'Sleep');
}

export function detectLiveStudioContext(snapshot: StudioSnapshot): StudioQuipCategory | null {
  const active = snapshot.sessions?.filter((s) => s.orbState === 'working' || s.orbState === 'searching' || s.orbState === 'solving' || s.orbState === 'composing') ?? [];
  const primary = active[0] ?? snapshot.sessions?.[0];
  if (primary && primary.contextKnown !== false && primary.ctxPercent >= 80) return 'highCtx';
  if (typeof snapshot.quota?.fiveHourRemaining === 'number' && snapshot.quota.fiveHourRemaining <= 0.2) return 'quotaLow';
  const runningSubs = (snapshot.sessions ?? []).reduce((n, s) => n + s.subagents.filter((a) => a.status === 'running').length, 0);
  if (active.length >= 2 || runningSubs >= 2) return 'multiAgent';
  if ((snapshot.requests?.[0]?.tps ?? 0) >= 100) return 'fastSpeed';
  const hr = new Date().getHours();
  return hr >= 23 || hr <= 4 ? 'lateNight' : hr >= 5 && hr <= 10 ? 'morning' : null;
}
