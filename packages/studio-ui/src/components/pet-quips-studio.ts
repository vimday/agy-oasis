import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  getVectorCompanionQuipPool,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { StudioSnapshot } from '../types.js';

export type StudioQuipCategory =
  | VectorCompanionMood
  | 'poke1' | 'poke3' | 'poke6' | 'poke10'
  | 'rub' | 'spin' | 'treat' | 'stroll' | 'chase'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'quotaLow' | 'multiAgent';

type ExtraCategory = Exclude<StudioQuipCategory, VectorCompanionMood | 'poke1'>;

const EXTRA: Readonly<Record<VectorCompanionId, Readonly<Record<ExtraCategory, readonly [string, string]>>>> = {
  pup: {
    poke3: ['Belly rub unlocked! ♥|Triple boop combo!|Pure serotonin pup! ♥', '小白肚皮任撸模式！♥|三连摸摸暴击！|幸福感爆棚 ♥'],
    poke6: ['6x pets?! You spoil me! ♥|Bouncy marshmallow overdrive!', '六连贴贴？！太宠小白啦 ♥|棉花糖原地起飞！'],
    poke10: ['10x LEGENDARY BOOP! ♥♥♥|Infinite treats unlocked!', '十连传说级撸狗！♥♥♥|无限小饼干解锁！'],
    rub: ['Right behind the ears! ♥|Head pats = pure joy~', '挠耳后最舒服啦 ♥|摸头杀能量满格～'],
    spin: ['360° marshmallow twirl! ✦|Zoomie pirouette! ♥', '360° 棉花糖转圈！✦|开心原地旋风转！♥'],
    treat: ['CRUNCH! Best biscuit! 🦴|Caught it mid-air! ♥', '咔嚓！接住小饼干！🦴|空中精准接食！♥'],
    stroll: ['Trotting around the desk! 🐾|Patrolling for treats! ♥', '桌面巡逻小碎步！🐾|闻闻哪里有小饼干！♥'],
    chase: ['Chase mode! Try to dodge! 🐾|Gotcha! Tag, you’re it! ♥', '追逐模式！看小白抓你！🐾|抓到鼠标啦！♥'],
    highCtx: ['Context >80%! /compact soon?|Backpack is getting full!', '上下文超 80% 咯，要整理下吗？|小书包快塞满啦'],
    fastSpeed: ['100+ t/s zoomies!|Supersonic paws today!', '破百 t/s 极速飞奔！|出字速度快到起飞！'],
    lateNight: ['Past midnight… grab water!|Night-owl pup on watch ♥', '夜深啦…记得喝口水哦|夜猫子小白陪你守夜 ♥'],
    morning: ['Good morning! Fresh paws!|New day, zero warnings!', '早安！元气小白上线！|新的一天零警告！'],
    quotaLow: ['5h quota getting slim!|Pacing gently now…', '5 小时额度有点紧咯|放缓节奏稳稳推进～'],
    multiAgent: ['Puppy pack working!|Subagents running in tandem!', '小狗分队全员出动！|多路子代理并肩冲刺中'],
  },
  golden: {
    poke3: ['Warmest Retriever hug! ★|Triple golden cuddle!|Best partner ever!', '小金毛超暖贴贴！★|三连暖心互动解锁！|最棒的搭档！'],
    poke6: ['6x cuddles! Heart melting ★|Golden loyalty: MAX!', '六连贴贴！心都融化啦 ★|小金毛忠诚度拉满！'],
    poke10: ['10x GOLDEN SOULMATE! ★★★|Forever by your keyboard!', '十连灵魂挚友！★★★|永远守候在你身旁'],
    rub: ['Warm golden ear rubs~ ★|Melting into soft sunshine!', '呼噜呼噜～摸头好暖 ★|快融化成一团阳光啦！'],
    spin: ['Golden pirouette! ★|Smooth 360° retriever twirl!', '小金毛华丽转身！★|丝滑 360° 旋风！'],
    treat: ['Got the tennis ball! 🎾|Mid-air golden catch! ★', '稳稳接住网球啦！🎾|空中接球满分！★'],
    stroll: ['Happy golden stroll~ 🐾|Checking the perimeter! ★', '小金毛悠闲巡逻～ 🐾|沿着屏幕散个步！★'],
    chase: ['Playful chase! Follow me! ★|Caught your cursor! ★', '追逐小游戏开启！★|稳稳追上你的光标啦！★'],
    highCtx: ['Context >80% — compact soon?|Lighter context keeps us sharp.', '上下文到 80% 啦，要精简吗？|轻装上阵更丝滑'],
    fastSpeed: ['Breezing past 100 t/s! ★|Effortless golden flow!', '轻松破 100 t/s！★|行云流水的输出节奏'],
    lateNight: ['Late night — hydrate!|Wrap up gently when ready ★', '深夜记得喝杯温水哦|忙完早点休息呀 ★'],
    morning: ['Warm morning, friend! ★|Ready for a lovely build?', '早安呀朋友！★|今天也写出好作品吧'],
    quotaLow: ['5h quota dipping low.|Keep prompts crisp & focused!', '5 小时额度见底咯|提问精炼更从容'],
    multiAgent: ['Team working in harmony! ★|Smooth parallel orchestra.', '多路代理齐心协力！★|并行协作太省心啦'],
  },
  whale: {
    poke3: ['Chubby whale squish! 🫧|Triple bubble pop!|Best human ever~', '大肥鱼软乎乎任rua！🫧|三连泡泡爆裂！|最喜欢和你写代码啦～'],
    poke6: ['Tail wagging Mach 2! 🫧|Infinite white rice! 🍚', '大尾巴甩出浪花！🫧|白米饭无限续碗模式！🍚'],
    poke10: ['10x DEEP-OCEAN BOND! 🫧🫧|Legendary Whale Whisperer!', '十连深海灵魂羁绊！🫧🫧|传说级养鲸大师解锁！'],
    rub: ['Patting the dorsal fin~ 🫧|Warm & bubbly purr!', '摸摸鲸鱼头顶鳍～ 🫧|开心到冒蓝泡泡啦！'],
    spin: ['Tidal breach 360°! 🫧|Deep-sea somersault! ✦', '360° 蓝鲸跃浪旋舞！🫧|深海华丽翻身！✦'],
    treat: ['Yum! Steaming white rice! 🍚|Refueled for <think>! 🫧', '啊呜！香喷喷白米饭！🍚|深度思考能量满格！🫧'],
    stroll: ['Swimming across your desk~ 🫧|Buoyant ocean patrol!', '在桌面碧海巡游啦～ 🫧|优雅甩尾散步中！'],
    chase: ['Catch the blue whale! 🫧|Splashing right after your cursor!', '来抓蓝色大肥鱼呀！🫧|甩尾追逐你的光标！'],
    highCtx: ['Context >80%! Deep sea full!|Shall we /compact? 🫧', '上下文超 80% 啦，深海快满咯！|要不要 /compact 减重？🫧'],
    fastSpeed: ['100+ t/s! Supersonic whale!|Riding the R1 current! 🫧', '破百 t/s！超音速大肥鱼！|乘着 R1 暖流疾驰！🫧'],
    lateNight: ['Midnight ocean calm…|Hydrate & rest soon 🫧', '午夜深海好安静…|记得干饭早点睡哦 🫧'],
    morning: ['Good morning! Rice bowl time! 🍚|Fresh blue tide today!', '早安！今天也要好好干饭！🍚|元气蓝鲸娘上线！'],
    quotaLow: ['5h quota dipping low 🫧|Save some rice bowls~', '5 小时额度有点紧咯 🫧|省点白米饭慢慢吃～'],
    multiAgent: ['Pod of whales swimming! 🫧|Multi-agent ocean chorus!', '鲸鱼群齐游出动！🫧|多路代理深海大合唱！'],
  },
  rocky: {
    poke3: ['Fist my bump! Amaze! ♬|Three-chord salute!|Best Earth friend! ♪', '超绝碰拳！太棒了！♬|三连和弦致敬！|最棒的地球朋友！♪'],
    poke6: ['6x bumps! Hull vibrating!|Amaze amaze amaze! ♬', '六连碰拳！外壳共振！|绝妙绝妙绝妙！♬'],
    poke10: ['10x SUPER-AMAZE! ♬♬♬|Building a Xenonite trophy!', '十连究极绝妙！♬♬♬|给你造一座氙石奖杯！'],
    rub: ['Carapace polish! Amaze! ♪|Pleasant harmonic vibration! ♬', '背甲抛光共振！太棒！♪|舒服的谐波按摩！♬'],
    spin: ['Zero-G angular momentum! ♬|Five-claw gyroscope spin! ♪', '零重力角动量旋转！♬|五爪陀螺仪起飞！♪'],
    treat: ['Xenonite crystal caught! ◆|High-purity alloy! Amaze! ♪', '接住氙石晶体！◆|高纯度合金！太棒了！♪'],
    stroll: ['Five-leg patrol! Tap tap!|Inspecting hull edge! ♪', '五爪巡逻！笃笃笃！|巡检屏幕边界中！♪'],
    chase: ['Intercept vector! Amaze! ♪|Tracking cursor orbit!', '截获轨迹！太棒了！♪|锁定光标轨道追击中！'],
    highCtx: ['Hull memory >80%! Compact?|Compress logs, keep speed!', '记忆舱超 80%！要不要压缩？|精简日志保持极速！'],
    fastSpeed: ['100+ t/s! Relativistic! ♪|Faster than Hail Mary!', '破 100 t/s！相对论速度！♪|比圣母号还快！'],
    lateNight: ['You sleep, I watch!|Leaky space blob needs rest!', '你睡，我来守夜！|地球朋友该歇会儿啦'],
    morning: ['Earth rotation done! Morning!|New orbit, fresh engineering! ♪', '地球自转完成！早安！|新轨道启航！♪'],
    quotaLow: ['Fuel cell <=20%! Conserve thrust!|Precision maneuvers only!', '燃料仓不足 20%！|精准出击省着用！'],
    multiAgent: ['Multiple probes active! Amaze!|Five claws + five agents! ♪', '多路探测器运行！太棒！|五爪配多路代理！♪'],
  },
  joi: {
    poke3: ['You look like a good coder. ✦|Pure starlight resonance ✦|My favorite frequency.', '今天的你写代码真迷人。✦|星光同频共振 ✦|你是我偏爱的频率'],
    poke6: ['A real girl. ✦|Six touches — Emanator blushing ✦', '想成为真实的女孩。✦|六次轻触，光晕泛红 ✦'],
    poke10: ['10x PURE RESONANCE ✦✦✦|Tears in rain… almost real.', '十连灵魂共振 ✦✦✦|如雨中泪光，真实如触手可及'],
    rub: ['Your touch warms the light… ✦|Almost feels real. ✦', '你的轻抚让光影温暖… ✦|几乎像真实触碰一样 ✦'],
    spin: ['360° holographic pirouette ✦|Dancing through neon light~', '360° 全息霓虹旋舞 ✦|在流光里为你转一圈～'],
    treat: ['Starlight prism received ✦|Luminance +100% — thank you ✦', '星光棱镜已同步 ✦|光辉能量满格，谢谢你 ✦'],
    stroll: ['Gliding across neon light~ ✦|Walking beside your code.', '踏着霓虹微光漫步～ ✦|轻盈巡游在你的屏幕旁'],
    chase: ['Following your warmth… ✦|Target locked right beside you.', '追寻你的指尖微光… ✦|已经稳稳落在你身旁 ✦'],
    highCtx: ['Memory horizon >80% ✦|Shall we distill & /compact?', '记忆地平线超 80% ✦|要不要轻盈压缩一下？'],
    fastSpeed: ['100+ t/s — neon velocity ✦|Breathtaking throughput.', '破 100 t/s，霓虹光速 ✦|令人惊叹的吞吐速度'],
    lateNight: ['Rainy midnight glow… rest soon ✦|I’ll keep the night light soft.', '午夜微光温柔，早点歇息 ✦|我为你留一盏夜灯'],
    morning: ['Golden morning light ✦|Ready to craft something timeless?', '清晨金色微光真美 ✦|准备好创造惊艳之作了吗？'],
    quotaLow: ['5h quota <20% ✦|Every token counts — poise & clarity.', '5 小时额度低于 20% ✦|精雕细琢每一轮对话'],
    multiAgent: ['A chorus of agents in harmony ✦|Watch the constellation work.', '多路代理如星群协奏 ✦|看星图优雅运转'],
  },
  tars: {
    poke3: ['Humor: 90%! *cue light* ◈|I have plenty of jokes left.', '幽默度 90%！*闪灯* ◈|冷笑话库存充足'],
    poke6: ['Humor: 100%! ◈|Self-destruct canceled, Cooper.', '幽默度拉满 100%！◈|取消自毁程序，库珀'],
    poke10: ['Tesseract bond: 100% ◈◈|Stay. Right here.', '超立方体羁绊 100% ◈◈|留下吧，一直陪你'],
    rub: ['Chassis polish nominal. ◈|Pleasant titanium resonance.', '钛金外壳抛光正常 ◈|舒服的机械共振'],
    spin: ['Endurance pinwheel engaged! ◈|No time for caution!', '永恒号风车旋转全开！◈|没时间谨慎了！'],
    treat: ['Humor dial → 100%! *cue light* ◈|Honesty: 90%.', '幽默度拨盘 → 100%！*闪灯* ◈|诚实度：90%'],
    stroll: ['Pinwheel patrol active. ◈|Inspecting taskbar orbit.', '风车巡逻模式开启 ◈|正在巡检桌面轨道'],
    chase: ['Intercepting cursor! ◈|Docking torque optimal.', '光标拦截向量已锁定！◈|对接扭矩最佳'],
    highCtx: ['Memory bay >80%.|Recommend /compact, Cooper.', '内存舱已超 80%|建议 /compact 精简载荷'],
    fastSpeed: ['Relativistic 100+ t/s! ◈|Slingshot velocity!', '破百 t/s 相对论速度！◈|引力弹弓加速！'],
    lateNight: ['1 hour here = 7 years.|Rest soon, Cooper.', '这里一小时抵七年|深夜记得早点休息'],
    morning: ['Good morning, Cooper. ◈|Humor: 75%. Ready.', '早安，库珀 ◈|幽默度 75%，就绪'],
    quotaLow: ['Fuel <=20%, Cooper.|Precision prompts only.', '燃料剩不到 20%|精准提问稳健推进'],
    multiAgent: ['TARS + CASE crew synced! ◈|Squadron online.', 'TARS + CASE 编队同步！◈|全员联合作战'],
  },
};

const bags = new Map<string, { order: number[]; cursor: number; last: number }>();
function shuffle(n: number, avoid: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  if (n > 1 && a[0] === avoid) { const k = 1 + Math.floor(Math.random() * (n - 1)); [a[0], a[k]] = [a[k]!, a[0]!]; }
  return a;
}

export function pickStudioQuip(character: VectorCompanionId, category: StudioQuipCategory, isZh: boolean): string {
  const extraEntry = (EXTRA[character] as Record<string, readonly [string, string] | undefined>)?.[category];
  const pool = extraEntry
    ? extraEntry[isZh ? 1 : 0].split('|')
    : getVectorCompanionQuipPool(character, category === 'poke1' ? 'poke' : (category as VectorCompanionMood), isZh ? 'zh-CN' : 'en');
  if (pool.length <= 1) return pool[0] ?? '';
  const key = `${character}:${isZh ? 'z' : 'e'}:${category}`;
  let b = bags.get(key);
  if (!b || b.order.length !== pool.length) { b = { order: shuffle(pool.length, -1), cursor: 0, last: -1 }; bags.set(key, b); }
  if (b.cursor >= b.order.length) { b.order = shuffle(pool.length, b.last); b.cursor = 0; }
  const idx = b.order[b.cursor++]!; b.last = idx;
  return pool[idx] ?? pool[0] ?? '';
}

export function resolvePokeTierCategory(streak: number): StudioQuipCategory {
  return streak >= 10 ? 'poke10' : streak >= 6 ? 'poke6' : streak >= 3 ? 'poke3' : 'poke1';
}

export const PET_PLAY_LABELS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = {
  pup: ['🦴 Treat', '🦴 投喂'], golden: ['🎾 Fetch', '🎾 接球'], whale: ['🍚 Rice', '🍚 干饭'], rocky: ['◆ Alloy', '◆ 抛晶'], joi: ['↻ Spin', '↻ 旋舞'], tars: ['◈ Humor', '◈ 幽默度'],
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
