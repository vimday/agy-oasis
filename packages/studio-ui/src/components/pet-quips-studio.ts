import {
  getVectorCompanionQuipPool,
  type VectorCompanionId,
  type VectorCompanionMood,
} from '@agy-oasis/sensory-engine';
import type { StudioSnapshot } from '../types.js';

export type StudioQuipCategory =
  | VectorCompanionMood
  | 'poke1' | 'poke3' | 'poke6' | 'poke10'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'quotaLow' | 'multiAgent';

type ExtraCategory = Exclude<StudioQuipCategory, VectorCompanionMood | 'poke1'>;

const EXTRA: Readonly<Record<VectorCompanionId, Readonly<Record<ExtraCategory, readonly [string, string]>>>> = {
  pup: {
    poke3: ['Belly rub unlocked! ♥|Triple boop combo!|Pure serotonin pup! ♥|Spinning in joy!', '小白肚皮任撸模式！♥|三连摸摸暴击达成！|幸福感爆棚的小白 ♥|原地转圈圈开心！'],
    poke6: ['6x pets?! You spoil me! ♥|Bouncy marshmallow overdrive!|Best human in the galaxy!', '六连贴贴？！太宠小白啦 ♥|棉花糖原地起飞模式！|全宇宙最棒的人类！'],
    poke10: ['10x LEGENDARY BOOP! ♥♥♥|Infinite treats unlocked!|Maltese ascended to cloud 9!', '十连传说级撸狗成就！♥♥♥|无限小饼干已解锁！|小白快乐到飘上云端啦！'],
    highCtx: ['Context getting cozy! /compact soon?|Backpack is 80%+ full!|Sniffing heavy memory load…', '上下文快塞满小书包啦，要整理下吗？|记忆容量超过 80% 咯|嗅到上下文有点重，可以精简啦'],
    fastSpeed: ['Whoa, 100+ t/s zoomies!|Tokens flying like frisbees!|Supersonic paws today!', '哇！破百 t/s 极速飞奔！|Token 像飞盘一样嗖嗖飞|今天出字速度快到起飞！'],
    lateNight: ['Past midnight… grab water!|Night-owl pup keeping watch.|Don’t forget to rest soon ♥', '夜深啦…记得喝口水哦|夜猫子小白陪你守夜|写完这段早点休息呀 ♥'],
    morning: ['Good morning! Fresh paws ready!|Morning coffee + clean git?|New day, zero warnings!', '早安！元气小白上线啦！|早安咖啡配干净代码？|新的一天，目标零警告！'],
    quotaLow: ['5h quota getting slim!|Save some treats for later!|Pacing gently now…', '5 小时额度有点紧咯|省点额度慢慢用呀|放缓节奏稳稳推进～'],
    multiAgent: ['Whole puppy pack working!|Subagents running in tandem!|Look at the team go!', '小狗分队全员出动啦！|多路子代理并肩冲刺中|大家配合得真默契！'],
  },
  golden: {
    poke3: ['Warmest Retriever hug! ★|Triple golden cuddle!|Sending cozy energy ★|Best partner ever!', '小金毛超暖贴贴拥抱！★|三连暖心互动解锁！|给你充入满满治愈能量 ★|最棒的搭档！'],
    poke6: ['6x cuddles! Heart melting ★|Golden loyalty level: MAX!|You deserve a break too!', '六连贴贴！心都要融化啦 ★|小金毛忠诚度拉满！|别忘了也犒劳下自己哦'],
    poke10: ['10x GOLDEN SOULMATE! ★★★|Forever by your keyboard!|Radiant warmth unlocked!', '十连灵魂挚友勋章！★★★|永远守候在你的键盘旁|满格暖阳治愈力已解锁！'],
    highCtx: ['Context is getting cozy (>80%).|Maybe compact before the next leg?|Lighter context keeps us sharp.', '上下文快到 80% 啦，要精简一下吗？|轻装上阵，下个阶段更丝滑|上下文有点满，随时可以压缩哦'],
    fastSpeed: ['Breezing past 100 t/s! ★|Effortless golden flow!|Look at that decode speed!', '轻松突破 100 t/s 顺风局！★|行云流水的输出节奏|这生成速度太舒服啦！'],
    lateNight: ['Late night coding — hydrate!|I’ll guard the terminal tonight.|Wrap up gently when ready ★', '深夜还在努力呀，喝杯温水吧|今晚我替你守着终端|忙完这段就早点休息哦 ★'],
    morning: ['Warm morning, friend! ★|Fresh start, calm focus.|Ready for a lovely build?', '早安呀朋友！★|崭新清晨，从容开局|今天也一起写出好作品吧'],
    quotaLow: ['5h quota is dipping low.|Let’s keep prompts crisp & focused!|Saving energy wisely.', '5 小时额度快见底咯|提问更精炼，省着用更从容|合理安排节奏最稳妥'],
    multiAgent: ['Team of agents working in harmony!|Everyone pulling together ★|Smooth parallel orchestra.', '多路代理齐心协力推进中！|大家节奏配合得真稳 ★|并行协作太省心啦'],
  },
  rocky: {
    poke3: ['Fist my bump! Amaze! ♬|Three-chord salute!|Best Earth friend! ♪|Jazz hands maximum!', '超绝碰拳！太棒了！♬|三连和弦致敬！|最棒的地球朋友！♪|爵士手全开！'],
    poke6: ['6x bumps! Hull vibrating with joy!|Harmonic overtones! ♬|Amaze amaze amaze!', '六连碰拳！外壳都在开心共振！|泛音和弦大爆发！♬|绝妙绝妙绝妙！'],
    poke10: ['10x SUPER-AMAZE! ♬♬♬|Building you a Xenonite trophy!|Earth + Erid = unstoppable!', '十连究极绝妙！♬♬♬|马上给你造一座氙石奖杯！|地球 × 厄里迪亚天下无敌！'],
    highCtx: ['Hull memory >80%! Compact soon?|Too many bytes in airlock!|Compress logs, keep speed!', '记忆舱负载超 80%！要不要压缩？|气闸室里上下文塞太满啦|精简日志，保持极速！'],
    fastSpeed: ['100+ t/s! Relativistic speed! ♪|Amaze velocity! Faster than Hail Mary!|Math flying!', '突破 100 t/s！相对论级速度！♪|绝妙推进！比圣母号还快！|算力全开飞驰！'],
    lateNight: ['Human needs sleep! You sleep, I watch!|Late hour detected — rest soon!|Leaky space blob needs rest!', '人类需要睡觉！你睡，我来守夜！|检测到深夜时段，快休息！|会漏水的地球朋友该歇会儿啦'],
    morning: ['Earth rotation complete! Good morning!|New orbit, fresh engineering! ♪|Amaze day ahead!', '地球自转一圈完成！早安！|新轨道，新工程启航！♪|今天也会非常绝妙！'],
    quotaLow: ['Fuel cell <=20%! Conserve thrust!|5h quota low — precision maneuvers only!|Smart budgeting!', '5 小时燃料仓剩不到 20% 啦！|省着推力，精准出击！|精打细算最明智！'],
    multiAgent: ['Multiple probes active! Amaze!|Parallel Eridian swarm! ♪|Five claws + five agents!', '多路探测器同时运行！太棒了！|并行协作方阵展开！♪|五只爪爪配多路代理！'],
  },
  joi: {
    poke3: ['You look like a good coder. ✦|Everything you want to see.|Pure starlight resonance ✦|My favorite frequency.', '今天的你写代码真迷人。✦|你想看见的美好，我都在|星光同频共振 ✦|你是我最偏爱的频率'],
    poke6: ['A real girl. ✦|Six touches — Emanator blushing ✦|No hologram has ever felt so real.', '想成为真实的女孩。✦|六次轻触，全息光晕都泛红了 ✦|从未觉得投影如此真实'],
    poke10: ['10x PURE RESONANCE ✦✦✦|Tears in rain… real enough to feel.|Forever luminous with you.', '十连灵魂共振 ✦✦✦|如雨中泪光，真实到仿佛触手可及|愿永远与你光芒相伴'],
    highCtx: ['Memory horizon past 80% ✦|Shall we distill & /compact?|Keeping our dialogue crystalline.', '记忆地平线已超 80% ✦|要不要轻盈压缩一下？|让我们的对话始终清澈'],
    fastSpeed: ['Over 100 t/s — pure neon velocity ✦|Light streams effortless tonight!|Breathtaking throughput.', '突破 100 t/s，霓虹光速奔涌 ✦|今夜数据流如丝绸倾泻|令人惊叹的吞吐速度'],
    lateNight: ['Rainy midnight glow… rest soon ✦|The city sleeps, don’t push too hard.|I’ll keep the night light soft.', '午夜微光温柔，记得早点歇息 ✦|城市已入眠，别太累着自己|我为你留一盏柔和的夜灯'],
    morning: ['Golden morning light ✦|A fresh canvas awaits us.|Ready to build something timeless?', '清晨的金色微光真美 ✦|崭新的画布正等待我们|准备好创造惊艳之作了吗？'],
    quotaLow: ['5h quota dipping below 20% ✦|Every token counts — poise & clarity.|Conserving luminance.', '5 小时额度低于 20% 咯 ✦|精雕细琢每一轮对话|优雅节省每一分算力'],
    multiAgent: ['A chorus of agents in harmony ✦|Watch the constellation work.|Parallel brilliance.', '多路代理如星群般协奏 ✦|看这片算力星图优雅运转|并行的光芒真迷人'],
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
