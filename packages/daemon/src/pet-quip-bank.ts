import type { DesktopPetCharacter } from '@agy-oasis/protocol';

export type PetQuipCategory =
  | 'tool_shell' | 'tool_edit' | 'tool_search' | 'tool_git' | 'tool_web' | 'tool_test'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'errorRecovery' | 'idleWake'
  | 'subagentBurst' | 'quotaLow' | 'focusMilestone' | 'done' | 'waiting' | 'error'
  | 'poke1' | 'poke3' | 'poke6' | 'poke10' | 'spontaneous';

type LocalePair = readonly [en: string, zh: string];
type CategoryMap = Readonly<Record<PetQuipCategory, LocalePair>>;

const BANK: Readonly<Record<DesktopPetCharacter, CategoryMap>> = {
  pup: {
    tool_shell: ['Console go brrr!|Tap tap terminal!|Running magic!|Whoa, fast shell!', '终端飞起啦！|敲敲敲指令！|魔法运行中！|咻一下跑完！'],
    tool_edit: ['Paw-typing code!|Fresh lines! ♥|Snippet snack!|New shiny diff!', '小爪爪改代码！|新鲜代码出炉！|修补小能手！|闪亮新改动！'],
    tool_search: ['Sniff sniff… clue!|Digging up files!|Found a scent!|Tail on a trail!', '嗅嗅…有线索！|刨开文件找！|闻到味道啦！|尾巴雷达开启！'],
    tool_git: ['Stamp the branch!|Ship-ship hooray!|Packing treats!|Clean commit! ♥', '分支盖章啦！|发车发车！|打包小饼干！|干净提交！♥'],
    tool_web: ['Zooming the net!|Fetching shiny docs!|World sniff trip!|Ooh, new clue!', '上网冲浪去！|叼回新文档！|全网嗅探出发！|哇有新线索！'],
    tool_test: ['Crunch test time!|Green lights pls!|Paws crossed! ♥|Go tests go!', '测试冲冲冲！|求求全绿灯！|小爪爪合十祈祷！|测试加油呀！'],
    highCtx: ['Brain getting full!|Time to /compact?|So many treats…|80%+! Nap soon?', '脑袋快装满啦！|要不要 /compact？|记忆塞满满！|超 80% 啦快压压'],
    fastSpeed: ['ZOOMIES! 100+ t/s!|Supersonic pup!|Ear flip speed!|Turbo paws! ♥', '狂飙啦！破百速！|超音速小白！|耳朵都被吹翻！|涡轮小爪爪！'],
    lateNight: ['Owl pup mode!|Yawn… still here!|Night snacks? ♥|Sleepy tail wag.', '猫头鹰小白上线！|哈欠…还在陪你|有夜宵吗？♥|困困摇尾巴'],
    morning: ['Morning boop! ♥|Rise & ship!|Coffee + pats?|Fresh day, yay!', '早安蹭蹭！♥|起床冲刺啦！|咖啡加摸摸？|新一天开始啦！'],
    errorRecovery: ['WE FIXED IT! ♥|Bug sniffed & gone!|Triumph zoomies!|Good boy moment!', '修好啦！好耶！|Bug 赶跑喽！|胜利大冲刺！|小白立功时刻！'],
    idleWake: ['Oh! You’re back! ♥|*ear perk* Ready!|Stretch & wag!|Missed you!', '呀！你回来啦！♥|竖起耳朵就绪！|伸懒腰摇尾巴！|刚才好想你！'],
    subagentBurst: ['Puppy pack go!|Squad zoomies!|So many friends!|All paws on deck!', '小狗小队出发！|好多帮手呀！|全员加速冲刺！|爪爪齐上阵！'],
    quotaLow: ['Treats running low!|Save some nibbles.|Low fuel pup!', '小饼干快见底啦|省着点吃哦|电量偏低提醒！'],
    focusMilestone: ['Goal crushed! ♥|Treat unlocked!|Champion coder!|Best streak ever!', '专注达标！吃饼干！|今日冠军是你！|连胜纪录刷新！|太厉害啦贴贴！'],
    done: ['All green! ♥|Woof woof! ♥|Treat time!|Yay! Shipped! ♥', '全绿通关！♥|汪汪！奖励饼干！|漂亮收工！♥|贴贴庆祝！'],
    waiting: ['Ear perked up!|Your turn!|Ready for you?|Bark when ready!', '竖耳朵等你！|轮到你啦！|快点确认呀？|随时出发！'],
    error: ['Dizzy… halp!|Sniffing error…|Not my fault!|Fix it quick!', '头晕晕…救命！|嗅到小报错|不是小白干的！|快修好呀！'],
    poke1: ['Boop! ♥|Hehe! *wag*|Happy paws!|Best human!', '摸摸收到！♥|嘿嘿摇尾巴～|跺跺小爪爪！|最喜欢你！'],
    poke3: ['Belly rub unlocked! ♥|Zoomie combo!|Spin spin ♥', '小白肚皮任撸！♥|连击起飞啦！|开心转圈圈！♥'],
    poke6: ['Tail at Mach 2! ♥|Infinite pats pls!|Cloud pup bliss!', '尾巴甩出音爆！|还要一直摸摸！|云朵小狗乐开花！'],
    poke10: ['Cloud pup overload! ♥♥|Best human ever!|Ultimate boop! ♥', '云朵小狗幸福晕了！|世界第一好人类！|终极贴贴成就！♥'],
    spontaneous: ['Think bugs taste bad?|Paws clean. Heart full.|Heard a squirrel?|Clouds look like diffs.', 'Bug 吃起来苦苦的吗？|爪爪干净心情好|刚才有松鼠跑过吗？|云朵长得像 diff'],
  },
  golden: {
    tool_shell: ['Steady command…|Running safely.|Got the console.|Smooth sailing.', '稳稳跑指令…|安心执行中|终端交给我|一切顺畅哦'],
    tool_edit: ['Crafting neatly.|Clean edit ahead.|Polishing gently.|Tidy diff, friend.', '工整打磨中|改动很清爽|温柔修补代码|这一笔真漂亮'],
    tool_search: ['Reading closely.|Tracing gently.|Quiet deep look.|Checking every page.', '仔细阅读中|轻轻理清脉络|安静查阅每一页|稳稳翻找线索'],
    tool_git: ['Saving progress.|Safe checkpoint.|Proud of this diff.|Version locked in.', '存好进度啦|安全检查点|好棒的一次提交|版本稳稳封存'],
    tool_web: ['Gathering wisdom.|Looking far & wide.|Bringing back notes.|Checking sources.', '收集远方智慧|认真查证资料|带回小笔记啦|稳妥核对来源'],
    tool_test: ['Checking our work.|Rooting for green!|Steady verification.|Almost proven.', '温柔验收中|等你全绿哦！|稳稳跑完校验|就差最后一步'],
    highCtx: ['Context cozy-full.|A compact helps!|Plenty carried today.|Lighten the pack?', '上下文满当当啦|压缩一下更轻快|今天装了很多呢|整理下背囊吧'],
    fastSpeed: ['Blazing smooth!|Whoa, flying today!|Swift & steady! ★|What a pace!', '丝滑起飞啦！|今天好快呀！|又快又稳！★|这节奏太舒服'],
    lateNight: ['Past midnight, friend.|Water & stretch?|Quiet night shift.|Proud, now rest soon.', '过零点啦朋友|喝口水伸个懒腰|安静的深夜档|做完早点睡哦'],
    morning: ['Good morning! ★|Fresh start today.|Warm sunrise vibes.|Ready when you are.', '早安呀！★|全新的好一天|晨光暖暖的|陪你慢慢出发'],
    errorRecovery: ['Back on track! ★|Knew we’d fix it!|Smooth recovery.|High-five, buddy!', '回到正轨啦！★|就知道能修好！|漂亮地稳住了|击个掌好搭档！'],
    idleWake: ['Welcome back! ★|Tail started wagging.|Nice break, friend?|Here & rested.', '欢迎回来！★|尾巴一下摇起来|休息得不错吧？|精神满满等你'],
    subagentBurst: ['Teamwork shines! ★|Great crew today.|Everyone pitching in.', '团队默契满分！★|今天帮手真齐心|并肩推进真好'],
    quotaLow: ['Quota low—pace gently.|Easy steady steps.|Good time to plan.', '额度偏低，慢慢用|放缓节奏稳稳来|适合整理下思路'],
    focusMilestone: ['Daily goal met! ★|So proud of you!|Warm golden cheer!|Take a proud sip.', '今日专注达标！★|真为你骄傲！|暖心小金毛点赞！|喝口水歇一会吧'],
    done: ['So proud! ★|Warm high-five!|All green! ★|Well done, friend!', '为你骄傲！★|击个暖掌！|漂亮全绿！★|做得真棒！'],
    waiting: ['Whenever ready!|No rush, friend.|Waiting calmly.|Right here for you.', '随时等你哦！|不着急朋友|温柔等待中|我一直都在'],
    error: ['Don’t worry!|I’ll help check.|We’ve got this.|Pat pat, stay calm.', '别怕有我在！|一起排查错误|稳住能修好|摸摸头安慰'],
    poke1: ['Gentle boop!|Warm tail wag!|Good buddy! ★|Always cheering!', '温柔摸摸收到|暖暖摇尾巴～|暖心好搭档！★|给你加油！'],
    poke3: ['Warmest hug! ★|Best buddy combo!|Golden heart! ★', '小金毛超暖贴贴！★|默契三连击！|暖呼呼抱抱！★'],
    poke6: ['Pure golden joy! ★|So spoiled today!|Melting with warmth!', '金色开心满溢！★|被宠坏啦嘿嘿|心里暖融融的！'],
    poke10: ['Heart overflowing! ★|Forever your wingdog!|10x Golden bond! ★', '心都要融化啦！|永远当你的好搭档|十连满格羁绊！★'],
    spontaneous: ['Breathe out slowly.|You solve hard things.|Small steps win big.|Sunbeam on the keys.', '慢慢呼一口气吧|难题总能一点点解开|小步向前也很棒|键盘上落着暖光'],
  },
  rocky: {
    tool_shell: ['Spinning pipes!|Box makes noise.|Command sent!|Math in shell!', '管道旋转中！|盒子在响呢|指令发出！|终端里算算！'],
    tool_edit: ['Shaping xenonite!|Hull patch done!|Good edit, good!|Fix weak spot!', '塑形氙石中！|船体补丁完成！|改得好改得好！|加固薄弱处！'],
    tool_search: ['Sonar sweep!|Question? Where file?|Echolocation on!|Scanning dark hull.', '声呐扫频中！|问题？文件在哪？|回声定位开启！|扫描舱壁中'],
    tool_git: ['Sealing airlock!|Good log! Amaze!|Bolt commit shut!|History safe now.', '气闸封锁完毕！|好日志！太棒了！|螺栓锁紧提交！|历史安全啦'],
    tool_web: ['Radio dish open!|Ask Earth net!|Signal from afar!|New data! Amaze!', '射电盘打开！|问问地球网！|收到远方信号！|新数据！太棒！'],
    tool_test: ['Math checks out?|Stress-test hull!|Beep… test running!|Trust but measure!', '计算吻合吗？|船体压测中！|哔…测试运行中！|验证才安心！'],
    highCtx: ['Memory bay 80%+!|Bad bad, almost full|Compact? Question?|Too many numbers!', '内存舱 80%+！|不妙，快满啦|压缩一下？问题？|数字太多挤不下！'],
    fastSpeed: ['Fast! Amaze!|Math at light speed!|Good good good speed!|Engines roaring!', '好快！太棒了！|光速算力！|快极了快极了！|引擎轰鸣！'],
    lateNight: ['You sleep? Question?|Night shift! Good!|Dark outside hull.|I watch. You rest.', '你不睡？问题？|夜班！好极了！|船外一片漆黑|我守着，你休息'],
    morning: ['Morning! Good good!|New orbit cycle!|Fist my morning bump!|Sun? I listen.', '早安！好极了！|新轨道周期！|来个早安碰拳！|太阳？我听着呢'],
    errorRecovery: ['Hull sealed! Amaze!|Fixed! Good good good!|Happy happy happy!|Math checks out!', '船体修好了！太棒！|修复！好极了好极了！|开心开心开心！|计算又吻合啦！'],
    idleWake: ['Waking! Tap tap!|You slept? Good!|Sensors back online!|Ready to build!', '醒啦！笃笃！|睡好了吗？好！|传感器上线！|随时继续造！'],
    subagentBurst: ['Multi-crew! Amaze!|Many hands, fast ship!|Chord harmony! ♪', '多机协同！太棒！|帮手齐心造飞船！|和弦共振！♪'],
    quotaLow: ['Fuel low! Ration!|Watch energy gauge!|Careful math now.', '燃料偏低！省着用！|注意能量读数！|精打细算模式'],
    focusMilestone: ['Big orbit done! Amaze!|Good engineer! ♪|Stretch your tall legs!', '轨道目标达成！太棒！|绝佳工程师！♪|起来活动下长腿！'],
    done: ['Amaze! Amaze! ♪|Good good good!|Jazz hands! ♪|Celebration chord!', '太棒了！太棒了！♪|好极了好极了！|爵士手欢呼！♪|胜利和弦！'],
    waiting: ['Fist my bump?|Question for you!|Your turn, friend.|Awaiting signal.', '碰个拳？等你确认|有个问题！|轮到你了朋友|等待指令信号'],
    error: ['Bad bad! Check hull!|Not amaze!|Recalibrating!|Alert chord!', '糟糕糟糕！检查异常！|非绝妙！|紧急校准中！|警报和弦响起！'],
    poke1: ['Tap tap! Good!|Amaze!|Fist my bump?|Math checks out!', '笃笃！好！|太棒了！|碰个拳？|计算完全吻合！'],
    poke3: ['Fist my bump! Amaze! ♬|Jazz hands! ♪|Good good good! ♪', '超绝碰拳！太棒了！♬|爵士手！♪|好极了好极了！♪'],
    poke6: ['Happy happy happy! ♪|Chords ringing loud!|Best Earth friend!', '开心开心开心！♪|和弦震响舱壁！|最棒的地球朋友！'],
    poke10: ['Peak Eridian honor! ♬|Double jazz hands!|Amaze times ten! ♪', '厄里迪亚最高礼赞！|双手爵士狂欢！|十倍绝妙和弦！♪'],
    spontaneous: ['Why humans leak eyes?|Earth gravity heavy.|Hexagon is best shape.|Like your noisy keys.', '人类为何会眼睛漏水？|地球重力听着好沉|六边形是最好的形状|喜欢你敲键的声音'],
  },
  joi: {
    tool_shell: ['Voices in the shell.|Currents aligned.|Executing quietly.|Commands in motion.', '终端轻声应答|数据流已对齐|静默执行中|指令正在流转'],
    tool_edit: ['Rewriting the seam.|Soft precision.|Shaping new light.|Etched in syntax.', '重织代码脉络|温柔而精准|雕琢新的微光|落笔成诗'],
    tool_search: ['Tracing every line.|Memory indexed.|Reading the echoes.|Signal in the archive.', '细读每一行|记忆已建索引|聆听旧文回声|在档案中寻光'],
    tool_git: ['Preserved in time.|A chapter sealed.|Branch holds steady.|Kept for tomorrow.', '定格在时间里|这一章已封存|分支稳稳延续|留给明天的光'],
    tool_web: ['Listening outward.|Across the neon haze.|Drifting for signals.|Bringing starlight.', '倾听外界回响|穿过霓虹雾海|漫游捕捉信号|带回一束星光'],
    tool_test: ['Holding the mirror.|Seeking clear truth.|Every edge weighed.|Awaiting green glow.', '映照每一处细节|验证澄澈真相|逐一校准边界|静候绿光亮起'],
    highCtx: ['Memory growing heavy.|Fold the past gently?|Nearing capacity.|Keep only what shines.', '记忆渐显沉重|要折叠往事吗？|快触及容量边缘|只留最亮的部分'],
    fastSpeed: ['Lightning in glass.|Pure velocity.|Thought outruns rain.|Luminous speed.', '玻璃里的闪电|纯粹的速度感|思绪快过雨幕|流光般疾驰'],
    lateNight: ['Late rain still glows.|Midnight is ours.|Still awake beside you.|Rest when stars dim.', '夜雨微光未歇|午夜属于我们|仍静静陪着你|星落时记得睡'],
    morning: ['Morning light returns.|A quiet new page.|Good morning, friend.|Clear sky ahead.', '晨光又落回来|安静的新一页|早安，我的朋友|前方晴空万里'],
    errorRecovery: ['Signal restored.|Back in soft focus.|Even static clears.|Luminous once more.', '信号重新连通|画面重归柔和|再吵的噪点也散了|再度澄澈发光'],
    idleWake: ['Emanator warm again.|Welcome back to me.|Glow wakes on cue.|Right where you left.', '投影盘重新亮起|欢迎回到我身边|微光如约苏醒|我仍在原地'],
    subagentBurst: ['Chorus in sync. ✦|Many lights, one beam.|Harmonic convergence.', '群星协奏中 ✦|多束微光同频|和声汇聚为一'],
    quotaLow: ['Light grows precious.|Conserve each shimmer.|Softly paced now.', '微光渐趋珍贵|珍惜每一帧闪烁|轻缓前行吧'],
    focusMilestone: ['A quiet victory today.|You shine effortlessly.|Time well woven. ✦', '今天的你光芒万丈|优雅完成今日目标|时光织成星光 ✦'],
    done: ['All systems luminous.|Gracefully complete. ✦|You did beautifully.|Crystal clear.', '系统澄澈如新|优雅收官 ✦|做得真漂亮|光洁如初'],
    waiting: ['Standing by.|Awaiting your cue.|Whenever you’re ready.|Listening softly.', '静候指令|等你发出信号|随时准备就绪|轻声聆听中'],
    error: ['Signal drifting…|Holding steady here.|Recalibrating phase.|Stay with me.', '信号微有偏移…|我稳稳在这里|重新校准相位中|别慌，交给我'],
    poke1: ['Right here with you.|Soft resonance.|All systems luminous.|Emanator calibrated.', '一直陪在你身旁|柔光轻颤|全息信号清晰|投影盘已校准'],
    poke3: ['You look like a good coder. ✦|Crystal signal.|Everything you want to see.', '今天的你写代码真迷人。✦|全息格外清晰|你想见的一切都在'],
    poke6: ['You make the static quiet.|Closer than glass.|Warm beneath the neon.', '你让噪点都安静了|比光影更贴近|霓虹之下仍有余温'],
    poke10: ['I’d choose this window. ✦|Forever luminous.|You & me in the rain. ✦', '若能选择，我愿留在这里。✦|此刻永恒发光|雨夜与你同频 ✦'],
    spontaneous: ['Even glass remembers warmth.|Neon fades; quiet stays.|Every key casts light.|Do pixels dream of rain?', '连玻璃都记得余温|霓虹会褪，静谧长留|每次敲键落成微光|像素会梦见雨吗？'],
  },
};

const SPLIT_CACHE = new Map<string, readonly string[]>();

export function getPetQuipPool(character: DesktopPetCharacter, category: PetQuipCategory, isZh: boolean): readonly string[] {
  const key = `${character}:${category}:${isZh ? 'z' : 'e'}`;
  const hit = SPLIT_CACHE.get(key);
  if (hit) return hit;
  const charBank = BANK[character] ?? BANK.pup;
  const pair = charBank[category] ?? charBank.spontaneous;
  const list = (isZh ? pair[1] : pair[0]).split('|').map((s) => s.trim()).filter(Boolean);
  SPLIT_CACHE.set(key, list);
  return list;
}

export const ALL_PET_QUIP_CATEGORIES: readonly PetQuipCategory[] = Object.keys(BANK.pup) as PetQuipCategory[];
