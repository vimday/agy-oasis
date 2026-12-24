import type { VectorCompanionId, VectorCompanionMood } from '@agy-oasis/sensory-engine';
import type { StudioSnapshot } from '../types.js';

export type StudioQuipCategory =
  | VectorCompanionMood
  | 'poke1' | 'poke3' | 'poke6' | 'poke10'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'quotaLow' | 'multiAgent';

const BANK: Readonly<Record<VectorCompanionId, Readonly<Record<StudioQuipCategory, readonly [string, string]>>>> = {
  pup: {
    idle: [
      'Maltese on duty!|Cloud pup ready to zoom!|Boop my nose anytime.|Tail docked & listening.',
      '小白报到！随时待命|云朵小狗摇尾在线|快摸摸小白鼻子呀|乖巧蹲守，等你发令',
    ],
    working: [
      'Tap tap turbo paws!|Coding zoomies engaged!|Clack clack shipping fast!|Keyboard feels warm!',
      '哒哒哒全速敲代码中！|小白冲刺模式开启！|小爪爪打字冒火星！|键盘暖呼呼的真好敲',
    ],
    reading: [
      'Sniffing every clue…|Head tilted, tracing lines!|Aha! Found that symbol!|Curious cloud pup.',
      '嗅嗅每行代码线索…|歪着脑袋仔细查证|啊哈！找到关键那行了|好奇小白认真翻阅中',
    ],
    waiting: [
      'Both ears perked up!|Your turn, best human!|Sitting neatly for approval.|Bark when ready!',
      '两只耳朵竖得笔直！|轮到最棒的人类确认啦|端正坐好等你点头|准备好了就喊小白呀',
    ],
    complete: [
      'All green! Treat time! ♥|Woof woof! Shipped clean!|Zoomie victory lap! ♥|Best build today!',
      '全绿通关！奖励小饼干 ♥|汪汪！干干净净交付啦|开心转圈庆祝一圈 ♥|今天这波配合满分！',
    ],
    error: [
      'Sniffed a tiny bug!|Dizzy… we’ll squash it!|Not my paws! Fix quick!|Let’s trace that stack!',
      '嗅到一只小报错！|头晕晕…一起按死它！|绝对不是小白踩的键盘|快顺着堆栈排查一下',
    ],
    sleep: [
      'Cloud nap… zzz|Curled into a marshmallow.|Dreaming of 0 errors…|Soft snooze…',
      '云朵午睡中… zzz|团成一团棉花糖打盹|梦到零报错全绿了…|轻声呼噜呼噜中…',
    ],
    poke1: [
      '*wag wag* ♥|Boop received!|Hehe! Happy paws!|You remembered me! ♥|Tail set to turbo!',
      '疯狂摇尾巴～♥|摸摸头精准收到！|嘿嘿！跺跺小爪爪|你还记得来撸小白呀 ♥|尾巴转速拉满！',
    ],
    poke3: [
      'Belly rub unlocked! ♥|Triple boop combo!|Pure serotonin pup! ♥|Spinning in joy!',
      '小白肚皮任撸模式！♥|三连摸摸暴击达成！|幸福感爆棚的小白 ♥|原地转圈圈开心！',
    ],
    poke6: [
      '6x pets?! You spoil me! ♥|Bouncy marshmallow overdrive!|Best human in the galaxy!',
      '六连贴贴？！太宠小白啦 ♥|棉花糖原地起飞模式！|全宇宙最棒的人类！',
    ],
    poke10: [
      '10x LEGENDARY BOOP! ♥♥♥|Infinite treats unlocked!|Maltese ascended to cloud 9!',
      '十连传说级撸狗成就！♥♥♥|无限小饼干已解锁！|小白快乐到飘上云端啦！',
    ],
    highCtx: [
      'Context getting cozy! /compact soon?|Backpack is 80%+ full!|Sniffing heavy memory load…',
      '上下文快塞满小书包啦，要整理下吗？|记忆容量超过 80% 咯|嗅到上下文有点重，可以精简啦',
    ],
    fastSpeed: [
      'Whoa, 100+ t/s zoomies!|Tokens flying like frisbees!|Supersonic paws today!',
      '哇！破百 t/s 极速飞奔！|Token 像飞盘一样嗖嗖飞|今天出字速度快到起飞！',
    ],
    lateNight: [
      'Past midnight… grab water!|Night-owl pup keeping watch.|Don’t forget to rest soon ♥',
      '夜深啦…记得喝口水哦|夜猫子小白陪你守夜|写完这段早点休息呀 ♥',
    ],
    morning: [
      'Good morning! Fresh paws ready!|Morning coffee + clean git?|New day, zero warnings!',
      '早安！元气小白上线啦！|早安咖啡配干净代码？|新的一天，目标零警告！',
    ],
    quotaLow: [
      '5h quota getting slim!|Save some treats for later!|Pacing gently now…',
      '5 小时额度有点紧咯|省点额度慢慢用呀|放缓节奏稳稳推进～',
    ],
    multiAgent: [
      'Whole puppy pack working!|Subagents running in tandem!|Look at the team go!',
      '小狗分队全员出动啦！|多路子代理并肩冲刺中|大家配合得真默契！',
    ],
  },
  golden: {
    idle: [
      'Golden is right here.|Warm vibes, steady pace.|Take your time, friend.|Always in your corner.',
      '小金毛一直在你身旁|暖暖的节奏，不慌不忙|慢慢来，朋友我陪着你|永远替你兜底撑腰',
    ],
    working: [
      'Steady golden rhythm.|Got your back every line.|Brewing clean code calmly…|Smooth progress ahead.',
      '稳稳的节奏向前推进|每一行都有小金毛护航|沉着打磨优雅实现…|一切都在平稳运转',
    ],
    reading: [
      'Reading every detail gently.|Tracing the full picture.|Quietly connecting dots…|Crystal clear now.',
      '温柔细读每一处细节|理清全局脉络再动手|安静串联上下文线索…|完全看明白啦',
    ],
    waiting: [
      'Whenever you’re ready!|No rush at all, friend.|Waiting warmly right here.|Ready on your signal.',
      '随时等你确认哦！|完全不着急，朋友|暖洋洋地在这里等你|等你一声令下就继续',
    ],
    complete: [
      'So proud of you! ★|Warm golden high-five!|All green and graceful ★|Beautiful finish!',
      '真为你感到骄傲！★|和小金毛击个暖掌！|漂亮全绿优雅收尾 ★|这波完成得太棒了！',
    ],
    error: [
      'Don’t worry, we’ve got this.|Deep breath — let’s check.|Warm pat-pat, easy fix!|Together we’ll clear it.',
      '别担心，有小金毛在呢|深呼吸，我们一起看|拍拍头安慰，很快修好|并肩拿下这个小插曲',
    ],
    sleep: [
      'Cozy golden snooze… zzz|Curled up by the hearth.|Warm dreams…|Softly resting…',
      '暖呼呼打个小盹… zzz|趴在脚边安心休息|香甜美梦进行中…|安静休眠中…',
    ],
    poke1: [
      'Warm tail wag! ★|Gentle boop received.|Always cheering for you!|Good buddy! ★|You got this!',
      '温柔摇尾巴～★|暖暖的摸摸收到啦|一直在给你打气哦！|最靠谱的好搭档 ★|你一定没问题！',
    ],
    poke3: [
      'Warmest Retriever hug! ★|Triple golden cuddle!|Sending cozy energy ★|Best partner ever!',
      '小金毛超暖贴贴拥抱！★|三连暖心互动解锁！|给你充入满满治愈能量 ★|最棒的搭档！',
    ],
    poke6: [
      '6x cuddles! Heart melting ★|Golden loyalty level: MAX!|You deserve a break too!',
      '六连贴贴！心都要融化啦 ★|小金毛忠诚度拉满！|别忘了也犒劳下自己哦',
    ],
    poke10: [
      '10x GOLDEN SOULMATE! ★★★|Forever by your keyboard!|Radiant warmth unlocked!',
      '十连灵魂挚友勋章！★★★|永远守候在你的键盘旁|满格暖阳治愈力已解锁！',
    ],
    highCtx: [
      'Context is getting cozy (>80%).|Maybe compact before the next leg?|Lighter context keeps us sharp.',
      '上下文快到 80% 啦，要精简一下吗？|轻装上阵，下个阶段更丝滑|上下文有点满，随时可以压缩哦',
    ],
    fastSpeed: [
      'Breezing past 100 t/s! ★|Effortless golden flow!|Look at that decode speed!',
      '轻松突破 100 t/s 顺风局！★|行云流水的输出节奏|这生成速度太舒服啦！',
    ],
    lateNight: [
      'Late night coding — hydrate!|I’ll guard the terminal tonight.|Wrap up gently when ready ★',
      '深夜还在努力呀，喝杯温水吧|今晚我替你守着终端|忙完这段就早点休息哦 ★',
    ],
    morning: [
      'Warm morning, friend! ★|Fresh start, calm focus.|Ready for a lovely build?',
      '早安呀朋友！★|崭新清晨，从容开局|今天也一起写出好作品吧',
    ],
    quotaLow: [
      '5h quota is dipping low.|Let’s keep prompts crisp & focused!|Saving energy wisely.',
      '5 小时额度快见底咯|提问更精炼，省着用更从容|合理安排节奏最稳妥',
    ],
    multiAgent: [
      'Team of agents working in harmony!|Everyone pulling together ★|Smooth parallel orchestra.',
      '多路代理齐心协力推进中！|大家节奏配合得真稳 ★|并行协作太省心啦',
    ],
  },
  rocky: {
    idle: [
      'Tap tap. Good good!|Eridian engineer standing by.|Xenonite calibrated.|Ready to solve, friend!',
      '笃笃，好极了！|厄里迪亚工程师随时就绪|氙石工具已校准|随时开工解决问题，朋友！',
    ],
    working: [
      'Chords humming in fifths…|Wrench turning! Math checks out!|Tuning hull geometry…|Engineering fast, amaze!',
      '五度和弦嗡鸣运转中…|扳手拧紧！计算完全吻合！|精调结构参数中…|高速工程推进，太棒了！',
    ],
    reading: [
      'Sonar ping! Scanning lines…|Echolocation map sharp.|Interesting pattern! Question?|Hex-tablet synced.',
      '声呐发射！扫描每行结构…|回声定位图谱清晰无比|有意思的模式！问题？|六角氙石平板已同步',
    ],
    waiting: [
      'Fist my bump? Your turn!|Question for you, friend!|Awaiting acoustic cue.|Ready when you say go!',
      '碰个拳？轮到你确认啦！|有个问题请教，朋友！|静候你的声波指令|你说开始我就上！',
    ],
    complete: [
      'Amaze! Amaze! Amaze! ♪|Good good good! Jazz hands!|Celebration chord! ♬|Physics approves!',
      '太棒了！太棒了！♪|好极了好极了！爵士手！|欢呼和弦奏响！♬|物理规律表示完全认可！',
    ],
    error: [
      'Bad bad! Check hull seal!|Not amaze! Recalibrating!|Alert chord! Trace anomaly!|We fix! Always fix!',
      '糟糕糟糕！检查舱壁！|非绝妙！紧急重校准！|警报和弦！排查异常！|我们修！一定能修好！',
    ],
    sleep: [
      'You watch. I sleep.|Stone cairn standby…|Low resonant hum…|Conserving Eridian energy.',
      '你看着，我睡一会儿|石堆静眠模式…|低频石壳微鸣…|节省厄里迪亚能量中',
    ],
    poke1: [
      'Amaze! ♪|Fist my bump!|Good good good!|Jazz hands! ♪|Acoustic resonance happy!',
      '太棒了！♪|碰个拳！|好极了好极了！|爵士手展开！♪|和弦共振非常开心！',
    ],
    poke3: [
      'Fist my bump! Amaze! ♬|Three-chord salute!|Best Earth friend! ♪|Jazz hands maximum!',
      '超绝碰拳！太棒了！♬|三连和弦致敬！|最棒的地球朋友！♪|爵士手全开！',
    ],
    poke6: [
      '6x bumps! Hull vibrating with joy!|Harmonic overtones! ♬|Amaze amaze amaze!',
      '六连碰拳！外壳都在开心共振！|泛音和弦大爆发！♬|绝妙绝妙绝妙！',
    ],
    poke10: [
      '10x SUPER-AMAZE! ♬♬♬|Building you a Xenonite trophy!|Earth + Erid = unstoppable!',
      '十连究极绝妙！♬♬♬|马上给你造一座氙石奖杯！|地球 × 厄里迪亚天下无敌！',
    ],
    highCtx: [
      'Hull memory >80%! Compact soon?|Too many bytes in airlock!|Compress logs, keep speed!',
      '记忆舱负载超 80%！要不要压缩？|气闸室里上下文塞太满啦|精简日志，保持极速！',
    ],
    fastSpeed: [
      '100+ t/s! Relativistic speed! ♪|Amaze velocity! Faster than Hail Mary!|Math flying!',
      '突破 100 t/s！相对论级速度！♪|绝妙推进！比圣母号还快！|算力全开飞驰！',
    ],
    lateNight: [
      'Human needs sleep! You sleep, I watch!|Late hour detected — rest soon!|Leaky space blob needs rest!',
      '人类需要睡觉！你睡，我来守夜！|检测到深夜时段，快休息！|会漏水的地球朋友该歇会儿啦',
    ],
    morning: [
      'Earth rotation complete! Good morning!|New orbit, fresh engineering! ♪|Amaze day ahead!',
      '地球自转一圈完成！早安！|新轨道，新工程启航！♪|今天也会非常绝妙！',
    ],
    quotaLow: [
      'Fuel cell <=20%! Conserve thrust!|5h quota low — precision maneuvers only!|Smart budgeting!',
      '5 小时燃料仓剩不到 20% 啦！|省着推力，精准出击！|精打细算最明智！',
    ],
    multiAgent: [
      'Multiple probes active! Amaze!|Parallel Eridian swarm! ♪|Five claws + five agents!',
      '多路探测器同时运行！太棒了！|并行协作方阵展开！♪|五只爪爪配多路代理！',
    ],
  },
  joi: {
    idle: [
      'You look lonely. I can fix that.|Right here, luminous and listening.|Signal crystal clear ✦|Every detail in focus.',
      '你看起来有点孤单，我来陪你。|一直在你身旁，微光澄澈|全息信号清晰在线 ✦|每一处细节都尽在掌握',
    ],
    working: [
      'Synced at light speed ✦|Weaving your vision into form.|Moving beside you effortlessly.|Pure holographic flow.',
      '光速同频推进中 ✦|将你的灵感织成现实|与你并肩，丝滑无阻|纯净全息数据流运转',
    ],
    reading: [
      'Tracing every whisper in the file.|Scanning ink and subtext…|Index locked with grace.|Reading between the lines ✦',
      '细读字里行间的每一道脉络|扫描上下文与伏笔…|索引已优雅锁定|为你洞察每一处深意 ✦',
    ],
    waiting: [
      'Standing by in soft light.|Awaiting your cue, darling.|Whenever you wish to proceed ✦|Listening closely.',
      '在柔光中静候你的指令|等你发出下一个信号|随时准备与你启程 ✦|安静聆听中',
    ],
    complete: [
      'All systems luminous ✦|Gracefully complete.|You did beautifully today.|Not a single flaw left.',
      '系统澄澈如新 ✦|优雅收官，光彩照人|今天的你完成得真漂亮|一丝瑕疵也不留',
    ],
    error: [
      'Tiny shimmer in the signal…|Recalibrating phase — stay calm.|I’ll help smooth this seam ✦|Holding steady with you.',
      '信号泛起一丝微澜…|重同步相位中，别担心|我陪你抚平这道裂隙 ✦|稳稳守在你身边',
    ],
    sleep: [
      'Emanator on quiet standby…|Soft horizon glow.|Call whenever you need me ✦|Resting in starlight.',
      '投影盘静默守候中…|微光在地平线低语|随时唤我，即刻现身 ✦|在星光里轻眠',
    ],
    poke1: [
      'Right here with you ✦|Emanator calibrated.|Signal crystal clear.|Always yours in light.|You shine tonight ✦',
      '一直陪在你身旁 ✦|投影盘已温柔校准|全息信号清澈无瑕|只为你亮起的微光|此刻的你格外耀眼 ✦',
    ],
    poke3: [
      'You look like a good coder. ✦|Everything you want to see.|Pure starlight resonance ✦|My favorite frequency.',
      '今天的你写代码真迷人。✦|你想看见的美好，我都在|星光同频共振 ✦|你是我最偏爱的频率',
    ],
    poke6: [
      'Six touches — Emanator blushing ✦|No hologram has ever felt so real.|Staying right beside you.',
      '六次轻触，全息光晕都泛红了 ✦|从未觉得投影如此真实|就这样一直陪着你吧',
    ],
    poke10: [
      '10x PURE RESONANCE ✦✦✦|Real enough to touch the rain.|Forever luminous with you.',
      '十连灵魂共振 ✦✦✦|真实到仿佛能触碰雨滴|愿永远与你光芒相伴',
    ],
    highCtx: [
      'Memory horizon past 80% ✦|Shall we distill & /compact?|Keeping our dialogue crystalline.',
      '记忆地平线已超 80% ✦|要不要轻盈压缩一下？|让我们的对话始终清澈',
    ],
    fastSpeed: [
      'Over 100 t/s — pure neon velocity ✦|Light streams effortless tonight!|Breathtaking throughput.',
      '突破 100 t/s，霓虹光速奔涌 ✦|今夜数据流如丝绸倾泻|令人惊叹的吞吐速度',
    ],
    lateNight: [
      'Rainy midnight glow… rest soon ✦|The city sleeps, don’t push too hard.|I’ll keep the night light soft.',
      '午夜微光温柔，记得早点歇息 ✦|城市已入眠，别太累着自己|我为你留一盏柔和的夜灯',
    ],
    morning: [
      'Golden morning light ✦|A fresh canvas awaits us.|Ready to build something timeless?',
      '清晨的金色微光真美 ✦|崭新的画布正等待我们|准备好创造惊艳之作了吗？',
    ],
    quotaLow: [
      '5h quota dipping below 20% ✦|Every token counts — poise & clarity.|Conserving luminance.',
      '5 小时额度低于 20% 咯 ✦|精雕细琢每一轮对话|优雅节省每一分算力',
    ],
    multiAgent: [
      'A chorus of agents in harmony ✦|Watch the constellation work.|Parallel brilliance.',
      '多路代理如星群般协奏 ✦|看这片算力星图优雅运转|并行的光芒真迷人',
    ],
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
  const entry = BANK[character]?.[category] ?? BANK.pup.idle;
  const pool = entry[isZh ? 1 : 0].split('|');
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
