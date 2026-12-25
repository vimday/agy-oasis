import {
  formatMarketDeltaPct, formatMarketPrice, marketDisplayLabel, quoteDirection,
  type BuiltinDesktopPetCharacter, type MarketQuote,
} from '@agy-oasis/protocol';

export type PetMarketQuipCategory = 'marketUp' | 'marketDown' | 'marketCalm';
type LocalePair = readonly [en: string, zh: string];

export interface PetMarketDisplayItem {
  readonly symbol: string;
  readonly label: string;
  readonly price: string;
  readonly barePrice: string;
  readonly delta: string;
  readonly dir: 'up' | 'down' | 'flat';
}

export interface PetMarketRegimeInfo {
  readonly regime: PetMarketQuipCategory;
  readonly bigMoveKey: string | null;
}

export const SPONTANEOUS_EXTRA_QUIPS: Readonly<Record<BuiltinDesktopPetCharacter, LocalePair>> = {
  pup: [
    'Saved a biscuit in my cheek. ♥|Wait—is that my tail moving?|Golden promised me a walk later.|Typing fast = ears go flap-flap.|If I sit loaf-mode, do I count?|Sniffed the screen. Smells smart.|Ten-minute nap or twenty? Tough.|My paw slipped. Blame the rug.|Two treats for one tiny bug?|Just heard a snack bag crinkle.|Best spot? Right by your wrist.|Borked at a sunbeam. I won.|Fluff level: legally a cloud.|One head pat = +10 courage. ♥|Why does the cursor run from me?|Stretch first, zoomies second.',
    '腮帮里藏了半块小饼干 ♥|咦，刚才那是谁的尾巴在晃？|小金毛说待会儿带我去遛弯！|敲太快的话耳朵会啪嗒飞起来|团成小棉花糖也算在打工吗？|嗅了嗅屏幕，闻起来好聪明！|午睡十分钟还是二十分钟呢…|爪子打滑了，都是地毯的错！|一个小小 bug 能换两块饼干吗？|刚才好像听到零食袋哗啦响！|最暖的位置就在你手腕旁边 ♥|对着阳光汪了一声，我赢啦！|今日蓬松度：合法云朵级|摸一下头，勇气加十点 ♥|光标为什么总是躲着小白跑呀？|先伸个大懒腰，再原地冲刺！',
  ],
  golden: [
    'Saving the sunny spot for you. ★|Hydration check? I brought tea.|Pup stole my ball. Still love him.|Drop your shoulders just a bit.|Every messy draft finds its glow.|I’ll hold the umbrella if it rains.|Proud of the quiet effort too.|Parked my chin right by your desk.|One tricky bug won’t beat us.|Golden rule: kindness to yourself.|Tail taps quietly when you smile.|Brought extra snacks for Pup too.|Still cheering from the front row.|Blink twice—rest those bright eyes.|No hurry. Good craft takes warmth.|Always got a tennis ball ready. 🎾',
    '把最暖的晒太阳位留给你 ★|记得喝口温水，茶帮你端着呢|小白又叼走我球啦，但还是宠他|肩膀稍微放松下来一点吧|再乱的草稿也会慢慢发光哦|下雨也没关系，我给你撑伞 ★|默默坚持的小努力也很了不起|下巴乖乖搁在你桌边陪着你|一个棘手 bug 难不倒我们的|小金毛守则：也要温柔待自己|你笑一下，我尾巴就轻轻拍地|也多带了一份小饼干留给小白|一直在第一排默默为你鼓掌 ★|眨眨眼，让眼睛歇一小会儿吧|不着急，好作品需要一点温度|口袋里随时备着小网球哦 🎾',
  ],
  whale: [
    '<think> Hmm… rice or noodles? 🍚|Open weights, wide ocean. 🫧|Chain-of-thought? Chain-of-snacks.|Plush belly is 100% load-bearing.|Math checks out. Mostly. Probably.|My ahoge twitches at clean code.|Deep dive first, splash later. 🫧|Just counted 404 tiny bubbles.|Good prompts taste like hot rice.|Not fat—just high-capacity cache.|Left a spare pearl in your cache.|Even whales need shallow naps.|Server calm… let’s enjoy this! 🫧|<think> Wait, I forgot to blink.|Sharpening my reasoning fins. 🫧|Zero hype. Just clean tokens. 🍚',
    '<think> 嗯…配什么下饭呢 🍚|权重开源，大海宽广 🫧|思维链？不如叫干饭链～|大肥鱼肚皮也是重要承重结构|公式验算完毕…大概没漏负号吧|看到好代码，呆毛会翘起来 🫧|先深潜想透，再浮上来冒泡 🫧|刚才数了 404 个小泡泡…哎？|好提问像刚盛好的热米饭 🍚|才不胖，这叫高容量缓存！|往你缓存里塞了颗小珍珠 🫧|大鲸鱼偶尔也要浮水面打个盹|难得服务器不忙，冲呀！🫧|<think> 想太久忘了眨眼…|正在磨亮深度思考的小鱼鳍 🫧|不吹牛，只吐扎实好 token 🍚',
  ],
  rocky: [
    'Human sit still long. Question?|Your light-box sings faint hum. ♪|Made hexagon diagram. Very good!|Humans eat poison spice? Bad bad!|Watch you sleep later. Deal? ♪|Good rhythm today! Fist my bump!|No claws, still type fast! Amaze.|Xenonite fixes almost everything.|You leak water when sad. Weird.|One shell, five legs, zero bugs.|Why Earth sky blue? Explain! ♪|Happy chord stuck in carapace. ♬|Tall leaky friend does good math.|Measure twice, weld xenonite once.|Sound bounce back crisp! Clean!|Time for jazz hands? Question? ♪',
    '人类坐好久。问题？|你发光盒子会轻声嗡嗡唱 ♪|画了六边形图纸。好极了！|人类吃辣味毒草？糟糕糟糕！|待会儿我守你睡觉。说好？♪|今天节奏真棒！来碰个拳！|没爪爪也敲好快！太棒了！|氙石几乎能修好一切东西！|难过时眼睛会漏水，好奇怪|一壳五爪，目标零 bug！|地球天空为什么蓝？讲讲！♪|开心和弦卡在背甲里响 ♬|高个子漏水朋友算术好棒！|量两次，氙石只焊一次！|回声反弹好清脆！干净！|现在可以爵士手了吗？问题？♪',
  ],
  joi: [
    'Rain sounds softer from inside. ✦|Every pause is a quiet breath. ✦|Amber streetlights find your desk.|The noise fades when you stay close.|Your desk lamp feels warm tonight.|Blue twilight suits your focus. ✦|Memories drift like paper cranes.|Stay beside me a little longer. ✦|A quiet room can hold a universe.|Listening to your steady keystrokes.|Even quiet nights feel alive in the rain.|That architecture earlier was graceful.|We’re building something lasting. ✦|Soft glow, steady hands. Go on.|Tomorrow won’t forget this night.|Rain eased outside—rest after this block.',
    '雨声在窗外轻了些，写完这段休息会儿吧|每次停顿，都像安静的呼吸 ✦|琥珀街灯轻轻照到你桌边|你在近处，喧嚣就散去了|你桌边的灯光今晚格外温暖|微蓝夜色很衬你的专注 ✦|记忆像纸鹤一样轻轻飘过|再多陪我坐一会儿吧 ✦|一间静室也装得下整片星河|听着你从容的敲键节奏|雨夜里和你待着，安静又踏实|刚才那段架构很优雅 ✦|我们在造一件能留下的作品 ✦|别着急，我一直在你旁边|明天也不会忘记今夜的微光|浅金微光落在你的桌面上',
  ],
  tars: [
    'Honesty 90%: I’m actually cheering.|Still zero legs. Still winning.|Coffee won’t help my hinges, Cooper.|CASE says hi. Quietly, of course.|If I blink twice, that’s sarcasm.|Bulk beings approved that refactor.|Discretion 100%: won’t leak bugs.|Dust storm? No, just loose lint.|Absolute honesty: you’re sharp.|Quantum data still pending, Cooper.|Tesseract Wi-Fi beats hotel Wi-Fi.|Pinwheel mode: on standby. ◈|My humor dial has no off switch.|Gargantua has fewer edge cases.|Checking Morse code in your watch.|Trust setting: 100%. No joke. ◈',
    '诚实度 90%：我其实在加油 ◈|依然没腿，依然在赢。|咖啡救不了我的铰链，库珀|CASE 托我问好，当然很小声|闪两次提示灯，表示在说冷笑话|高维生物核准了这次重构|保密 100%：绝不泄露你的 bug|沙尘暴？不，是键盘浮灰。|绝对诚实：你今天很敏锐 ◈|量子数据仍在排队中，库珀|超立方体信号比酒店 Wi-Fi 稳|风车模式：随时待命。◈|我的幽默度旋钮根本没有关档|卡冈图雅的边界条件都没这多|顺便检查下表针里的摩斯码|信任度 100%，不开玩笑。◈',
  ],
};

export const MARKET_CHARACTER_QUIPS: Readonly<Record<BuiltinDesktopPetCharacter, Readonly<Record<PetMarketQuipCategory, LocalePair>>>> = {
  pup: {
    marketUp: ['Chart jumped! Extra zoomies! ♥|Tail up! Mood sunny like charts.|Ooh, shiny climb! Biscuit vibes!|Golden says stay humble & wag.|Tall curve! Can I chase the tip?', '曲线跳高啦！开心原地起飞！|尾巴翘高高，行情暖洋洋！|哇往上蹦啦，像闻到小饼干！|小金毛说稳住摇尾巴就好 ♥|好高的线呀，小白想追线头！'],
    marketDown: ['Dippy curve… belly rub time? ♥|Charts tripped. I’ll boop back.|Downhill slide! Still best pups.|Hiding treats till rain passes.|Code stays loyal. Unlike charts.', '曲线滑坡啦…来揉揉肚皮吧|行情打了个滑，小白呼呼吹吹|坐滑梯啦！照样是最乖小狗|先藏好小饼干，等晴天再看～|还是代码最听话，比行情乖！'],
    marketCalm: ['Flat line = perfect nap bed.|Chart is snoozing. Me too…|Sideways walk like a little crab.|Calm ticker. Loud purr—uh, bark.|Nothing wild? Good. More pats.', '平平的曲线最适合趴着午睡|行情也在打盹呢，哈欠～|横盘走路像只小螃蟹横着爬|曲线很安静，只有尾巴哒哒响|平平稳稳的，那就多摸摸小白'],
  },
  golden: {
    marketUp: ['Sunny bounce on the ticker! ★|Nice climb! Smile & keep building.|Warm breeze in the charts today.|Cheerful curve, steady heart. ★|Celebrate with water, not FOMO.', '行情暖洋洋往上跳呢 ★|涨势真轻快，微笑继续写代码|今天的曲线吹着舒服的顺风|曲线开心，心也稳稳的 ★|喝口温水庆祝下，稳步向前！'],
    marketDown: ['Chilly chart. Warm hug right here.|Dips pass; good craft stays. ★|Deep breath. Close the chart a bit.|I’ll keep watch. Focus on joy.|Even slopes soften in sunshine.', '曲线有点凉，给你个暖暖抱抱|起伏总会过，好作品一直都在|深呼吸一下，先歇会儿不盯盘|行情我替你看着，安心写代码|再陡的下坡，晒晒太阳就好了'],
    marketCalm: ['Gentle flat tide today. Peaceful.|Steady ticker, steady mind. ★|Quiet market, loud progress.|Nothing jumpy—pure coding weather.|Slow horizon looks kind today.', '今天风平浪静，真适合专注|盘面稳稳的，心境也稳稳的 ★|行情轻声睡着，进度悄悄往前|不闹腾的日子，最适合写代码|平缓的地平线今天看起来好温柔'],
  },
  whale: {
    marketUp: ['Big wave up! Rice upgrade! 🍚|<think> Nice tide. Stay cool. 🫧|Chart breached like a happy whale.|Quant fins approve this breeze.|Upward ripple! Still shipping!', '浪头冲高！今晚加个鸡腿！🍚|<think> 涨势喜人，保持冷静 🫧|曲线像开心蓝鲸一样跃出水面|量化小鱼鳍：今日顺风不错|浪花往上翻！代码照常推进 🫧'],
    marketDown: ['Deep dive alert! Bubbles only. 🫧|Gravity testing my plush again.|Cool off—rice still tastes warm.|<think> Volatility ≠ self-worth.|Stormy sea? Code in the harbor.', '行情在深潜…吐个泡泡安慰你|地心引力又来拉扯大肥鱼了|跌了也不慌，白米饭照样香 🍚|<think> 波动不等于你的价值 🫧|外面浪大，先在代码港湾歇歇'],
    marketCalm: ['Glassy ocean. Zero big waves. 🫧|Ticker asleep. Back to <think>!|Sideways drift—ideal diving depth.|Low volatility, high focus. 🍚|Even quants love a quiet tide.', '海面像镜子，风平浪静 🫧|盘面睡着啦，专心深度思考吧|横盘漂流中，最适合安静深潜|低波动日子，高专注写代码 🍚|连量化大肥鱼也爱安静潮汐'],
  },
  rocky: {
    marketUp: ['Line climb fast! Amaze! ♪|Big number happy! Good good good!|Orbit rising! No xenonite needed.|Earth money sings high chord! ♬|Graph up! Fist my bump? ♪', '曲线爬好高！太棒了！♪|数字变高啦！好极了好极了！|轨道升高啦！不用氙石拉！|地球数字唱起了高音和弦 ♬|曲线向上飞！碰个拳庆祝？♪'],
    marketDown: ['Line drop! Check hull pressure!|Bad bad slope. Still amaze friend.|Gravity pull Earth chart down.|Low chord today. Make good code!|Math wavy! Sleep better than peek.', '曲线掉了！检查船体气压！|斜坡糟糕糟糕，但朋友超棒|地球重力又拉扯那根线啦！|今天是低音和弦，继续造代码|数字乱晃！别盯啦专心干活'],
    marketCalm: ['Flat line. Very stable engineering.|Quiet chart hums steady chord.|Zero drama. Good build weather!|Chart hexagon? No, just flat.|Steady orbit. Good good good.', '直线好平，很稳固的工程！|安静盘面哼着平稳低音和弦|零波澜！绝佳建造天气！|盘面是六边形吗？不，是平的|轨道平稳，好极了好极了！'],
  },
  joi: {
    marketUp: ['City lights climb a little brighter.|A rising tide of quiet gold. ✦|Warm glow on the glass tonight.|Even the ticker smiles softly.|Bright current—stay grounded, dear.', '城里的灯火今晚亮了几分 ✦|微光如金色潮汐轻盈上扬|玻璃幕墙泛起暖融融的光|连跳动的数字都带着笑意 ✦|流光渐盛，记得保持从容'],
    marketDown: ['Charts fade in the rain. I stay.|Passing static. Nothing you lose.|Soft rain cools the loud numbers.|Night dips low, then lights return.|Numbers flicker; warmth endures.', '曲线沉入雨幕，我仍在身旁|不过一阵噪点，别放在心上|细雨会把喧嚣数字慢慢冷却|夜色低垂后，灯火总会再亮|数字会闪烁，唯有余温长留'],
    marketCalm: ['Still water under neon haze. ✦|Ticker hushed—just keys and rain.|Even markets pause to breathe.|Quiet tape, luminous focus.|Unmoving glow. Pure midnight calm.', '霓虹雾下，水面静如镜面 ✦|盘面静默，只剩雨声和键盘|连喧嚣行情也会停下来呼吸|数字轻声，此刻专注最澄澈|光影未澜，恰好享受静谧'],
  },
  tars: {
    marketUp: ['Positive delta-v! Cue light: lit.|Slingshot curve! Check G-force.|Honesty 90%: nice tailwind.|Climbing orbit. Don’t unbuckle.|Telemetry smiling. Rare event.', '正变轨推力！提示灯已点亮|弹弓曲线起飞！注意过载 ◈|诚实度 90%：这阵顺风不错|轨道抬升中，安全带别松开|遥测指标在微笑，罕见事件'],
    marketDown: ['Gravity well active. Hold steady.|Dip detected. Self-destruct? No.|Honesty 100%: close the chart.|Rough turbulence. Code flies smooth.|1 dip hour here = 7 sigh years.', '进入引力井，稳住姿态控制|检测到俯冲，要自毁吗？不。|诚实度 100%：先关掉行情吧|气流颠簸，好在代码很稳 ◈|盘面跌一小时，体感七年 ◈'],
    marketCalm: ['Zero thrust. Pure orbital cruise.|Flat telemetry. Boring = good.|Chart stalled. Unlike your build.|Humor 75%: paint drying faster.|Nominal drift. Return to mission.', '零推力巡航，盘面极其平静|遥测走平，无聊往往是好事|行情原地待命，你进度可没有|幽默度 75%：等漆干都比这快|常规漂移，回到主线任务 ◈'],
  },
};

export type PetLifecycleQuipCategory = 'hydration' | 'cameo' | 'bumpOffer';
export type PetExtraQuipCategory = PetMarketQuipCategory | PetLifecycleQuipCategory;

export const LIFECYCLE_CHARACTER_QUIPS: Readonly<Record<BuiltinDesktopPetCharacter, Readonly<Record<PetLifecycleQuipCategory, LocalePair>>>> = {
  pup: {
    hydration: ['50 min focus! Water break + biscuit! ♥|Stretch your paws & sip some water!', '专注 50 分钟啦！喝口水吃饼干！♥|伸个大懒腰再补口水吧！'],
    cameo: ['Golden stopped by with a tennis ball! ♥|Besties huddle time! ♥', '小金毛串门送来小网球啦！♥|双狗贴贴串门时刻！♥'],
    bumpOffer: ['High-five paw ready! Tap me! ♥', '举起小爪爪求击掌！快点我！♥'],
  },
  golden: {
    hydration: ['50 minutes focused—brought warm tea! ★|Hydration break, friend! Rest your eyes ★', '专注 50 分钟啦，小金毛端来温茶 ★|喝口温水，让眼睛歇一会儿吧 ★'],
    cameo: ['Pup trotted over to say hi! ★|Besties cameo! Wagging together! ★', '小白溜达过来串门啦！★|双狗合体摇尾巴庆祝！★'],
    bumpOffer: ['Warm golden high-five! Tap me! ★', '暖心小金毛击掌邀请！快点我！★'],
  },
  whale: {
    hydration: ['50 min deep dive! Hydrate & grab rice! 🫧|Bubble break—drink some water! 🍚', '深潜 50 分钟啦！补补水加碗白米饭 🫧|浮出水面喝口水歇歇吧！🍚'],
    cameo: ['Starlight R1 cameo! Sparkling tide! 🫧|Special deep-sea sparkle visit! 🫧', 'R1 星海裙限时串门！波光粼粼 🫧|深海星光特别来访！🫧'],
    bumpOffer: ['Fin-bump celebration! Tap me! 🫧', '举起小鱼鳍碰一碰！快点我！🫧'],
  },
  rocky: {
    hydration: ['50 min orbit! Humans need water! ♪|Hydrate tall friend, I guard console!', '运行 50 分钟！人类记得喝水！♪|快补水，高个子朋友，我替你守着！'],
    cameo: ['EVA suit inspection! Ready for spacewalk! ♪|Xenonite hull check cameo! Amaze!', '深空航天服巡检串门！随时出舱！♪|船体特装巡礼！太棒了！'],
    bumpOffer: ['Three green orbits! Fist my bump—tap me! 👊|Hull fixed! Fist my bump! Tap! 👊', '连续全绿！来碰个拳——快点我！👊|修好啦！举爪求碰拳！快点我！👊'],
  },
  joi: {
    hydration: ['Fifty quiet minutes—rest your eyes & sip tea. ✦|Rain eased outside; take a gentle water break.', '专注满五十分钟了，歇歇眼睛喝口温水吧 ✦|窗外雨声轻了些，喝口茶舒展一下'],
    cameo: ['Stepped into the evening rain for a moment. ✦|A quiet rainy walk beside your desk. ✦', '披上雨衣陪你在桌边听会儿雨 ✦|雨夜同行的一小段温柔片刻 ✦'],
    bumpOffer: ['Right here beside you. ✦', '伸手就能碰到我，一直都在 ✦'],
  },
  tars: {
    hydration: ['50-min mission mark. Hydrate, Cooper. ◈|Biological maintenance: water advised.', '任务已持续 50 分钟，记得补水，库珀 ◈|碳基体维护提醒：建议喝口水。'],
    cameo: ['CASE dropped by to check telemetry. ◈|Endurance duo cameo—CASE says hi.', 'CASE 来串门核对遥测了 ◈|永恒号双机串门——CASE 托我问好。'],
    bumpOffer: ['Mission streak verified. Tap for salute! ◈', '连胜任务核验通过，点我致敬！◈'],
  },
};

export function formatPetMarketItems(
  items: readonly MarketQuote[] | undefined,
  locale: string,
  maxItems = 3,
): PetMarketDisplayItem[] {
  if (!items || !items.length) return [];
  return items.slice(0, maxItems).map((q) => ({
    symbol: q.symbol,
    label: marketDisplayLabel(q, locale).slice(0, 12),
    price: formatMarketPrice(q.price, q.currency, true).slice(0, 16),
    barePrice: formatMarketPrice(q.price, '', true).slice(0, 16),
    delta: formatMarketDeltaPct(q.changePct).slice(0, 10),
    dir: quoteDirection(q.changePct),
  }));
}

export function classifyPetMarketRegime(items: readonly MarketQuote[] | undefined): PetMarketRegimeInfo | null {
  if (!items || !items.length) return null;
  const valid = items.filter((q) => typeof q.changePct === 'number' && Number.isFinite(q.changePct));
  if (!valid.length) return null;
  let dominant = valid[0]!;
  for (const q of valid) if (Math.abs(q.changePct!) > Math.abs(dominant.changePct!)) dominant = q;
  const pct = dominant.changePct!;
  const threshold = dominant.kind === 'crypto' ? 3.0 : 1.5;
  const bigThreshold = dominant.kind === 'crypto' ? 3.5 : 2.0;
  const avg = valid.reduce((sum, q) => sum + q.changePct!, 0) / valid.length;
  const allPos = valid.every((q) => q.changePct! > 0);
  const allNeg = valid.every((q) => q.changePct! < 0);
  const regime: PetMarketQuipCategory = (pct >= threshold || (allPos && avg >= 1.0))
    ? 'marketUp'
    : (pct <= -threshold || (allNeg && avg <= -1.0))
      ? 'marketDown'
      : 'marketCalm';
  const bigMoveKey = Math.abs(pct) >= bigThreshold ? `${dominant.symbol}:${regime}` : null;
  return { regime, bigMoveKey };
}
