import {
  isBuiltinDesktopPetCharacter,
  type BuiltinDesktopPetCharacter, type DesktopPetCharacter, type OasisPetQuips,
} from '@agy-oasis/protocol';
import {
  LIFECYCLE_CHARACTER_QUIPS, MARKET_CHARACTER_QUIPS, SPONTANEOUS_EXTRA_QUIPS,
  type PetExtraQuipCategory,
} from './pet-quip-spontaneous.js';
import { getMicroZoneQuipPool, isMicroQuipCategory, type PetMicroQuipCategory } from './pet-quip-micro.js';
import { loadBundledCompanionQuips } from './pet-catalog.js';
import { getTarsHumorQuipPool, resolveTarsHumorTier } from './pet-quip-tars.js';

export type PetQuipCategory =
  | 'tool_shell' | 'tool_edit' | 'tool_search' | 'tool_git' | 'tool_web' | 'tool_test'
  | 'highCtx' | 'fastSpeed' | 'lateNight' | 'morning' | 'errorRecovery' | 'idleWake'
  | 'subagentBurst' | 'quotaLow' | 'focusMilestone' | 'done' | 'waiting' | 'error'
  | 'poke1' | 'poke3' | 'poke6' | 'poke10' | 'headPat' | 'bellyTickle' | 'dance' | 'bondUp'
  | 'spontaneous' | 'streak' | 'codingFlow' | PetExtraQuipCategory | PetMicroQuipCategory;

type CoreCategory = Exclude<PetQuipCategory, PetExtraQuipCategory | PetMicroQuipCategory>;
type LocalePair = readonly [en: string, zh: string];
type CategoryMap = Readonly<Record<CoreCategory, LocalePair>>;

const BANK: Readonly<Partial<Record<BuiltinDesktopPetCharacter, CategoryMap>>> = {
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
    headPat: ['Ears melting~ ♥|Good boy pats!|Right behind the ears!|Fluffy cloud sigh ♥', '摸摸头耳朵融化啦～ ♥|乖乖小白最爱摸头！|就是耳后这里超舒服！|云朵小狗幸福眯眼 ♥'],
    bellyTickle: ['Hehe! Ticklish paws!|Belly rub = zoomies!|Leg kicking reflex! ♥|Squishy tummy!', '嘿嘿！肚皮好痒呀！|挠肚肚触发小腿狂蹬！|软乎乎肚皮任你揉 ♥|咯咯笑翻滚中！'],
    dance: ['Tippy-tappy Victory Dance! ♥|4-beat Maltese shuffle!|Tail propeller engaged! ♪', '小白四拍胜利踢踏舞！♥|哒哒哒小爪爪起舞！|尾巴螺旋桨全速转动 ♪'],
    bondUp: ['Bond Lv.Up! Besties! ♥|Cloud pup trusts you 100%!|New cuddle tier unlocked! ♥', '羁绊升级！最铁好朋友！♥|小白好感度爆表啦！|解锁全新贴贴默契等级 ♥'],
    spontaneous: ['Think bugs taste bad?|Paws clean. Heart full.|Heard a squirrel?|Clouds look like diffs.', 'Bug 吃起来苦苦的吗？|爪爪干净心情好|刚才有松鼠跑过吗？|云朵长得像 diff'],
    streak: ['Combo streak! Treats! ♥|Unstoppable pup! ♥|3+ wins in a row!', '连胜达成！奖励饼干！♥|势不可挡的小白！♥|连续通关太棒啦！'],
    codingFlow: ['Super flow state!|Paws flying nonstop!|Zone locked in! ♥', '心流全开啦！|小爪爪飞舞不停！|丝滑高频推进中！♥'],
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
    headPat: ['Soft head pat~ ★|Warmest golden lean.|Floppy ears happy!|Never stop patting ★', '温柔摸摸头～ ★|小金毛贴着你手心蹭蹭|垂耳晃呀晃超满足！|被顺毛太幸福啦 ★'],
    bellyTickle: ['Golden belly flop! ★|Hehe, tickles!|Warmest tummy rubs!|Rolling over for you ★', '小金毛露肚皮翻滚！★|嘿嘿好痒呀～|暖呼呼金毛肚肚任撸！|开心扭成小麻花 ★'],
    dance: ['Golden Bounce Shuffle! ★|Happy paws boogie! ♪|Besties celebration spin!', '小金毛暖心四拍舞！★|元气拍爪欢庆时刻 ♪|和搭档一起旋转庆祝！'],
    bondUp: ['Golden Bond Lv.Up! ★|Wingdog loyalty +100!|Unbreakable team! ★', '暖心羁绊升级啦！★|小金毛默契再进一步！|永远并肩的最佳拍档 ★'],
    spontaneous: ['Breathe out slowly.|You solve hard things.|Small steps win big.|Sunbeam on the keys.', '慢慢呼一口气吧|难题总能一点点解开|小步向前也很棒|键盘上落着暖光'],
    streak: ['Golden winning streak! ★|Smooth combo flow! ★|Crushing tasks gently!', '金色连胜纪录！★|行云流水的连击！★|稳稳连续通关真棒！'],
    codingFlow: ['Deep steady flow ★|Tools humming in sync.|Great momentum!', '沉稳心流推进中 ★|工具链配合默契|势头太舒服啦！'],
  },
  whale: {
    tool_shell: ['Diving into shell! 🫧|Running deep command~|Bubbles rising!|Splash goes terminal!', '潜入终端深海！🫧|深潜执行指令中～|咕噜咕噜冒泡中！|浪花一朵朵跑起来！'],
    tool_edit: ['Polishing clean diff~|Crafting fresh code!|Tail-swish refactor!|Crisp & open-source!', '细细打磨代码中～|写出清爽新改动！|甩尾丝滑重构！|干净利落超好读！'],
    tool_search: ['<think> Scanning files…|Deep-ocean radar on!|Sifting through coral~|Found a shiny clue!', '<think> 深潜检索中…|深海声呐全开！|翻找代码珊瑚礁～|找到关键线索啦！'],
    tool_git: ['Branch sealed tight!|Shipping open weights!|Clean commit saved! 🫧|Tide locked in~', '分支稳稳封存啦！|开源精神满满提交！|干净存档完成！🫧|浪潮版本已锁定～'],
    tool_web: ['Surfing the blue web!|Fetching fresh docs~|Diving for wisdom!|New wave incoming!', '去蓝海冲浪查资料！|叼回最新文档啦～|深潜打捞知识！|新情报上岸咯！'],
    tool_test: ['<think> Verifying math…|Testing every edge!|Rooting for all green!|Check check splash!', '<think> 深度校验中…|逐项跑完测试！|祈祷全绿通关！|稳稳验算每一个边界！'],
    highCtx: ['Context >80%! Deep sea full!|Time to /compact? 🫧|Too many tokens to eat!', '上下文超 80% 啦，深海快满咯！|要不要 /compact 减减重？🫧|大肥鱼快吃撑啦！'],
    fastSpeed: ['100+ t/s! Supersonic whale!|Riding the R1 jetstream!|Zooming through the deep!', '破百 t/s！超音速大肥鱼！|乘着 R1 暖流起飞！|深海喷射加速中！'],
    lateNight: ['Midnight ocean calm…|Don’t forget dinner & sleep!|Quiet blue night watch 🫧', '午夜深海好安静…|记得干饭早点睡哦！|蓝鲸娘陪你守夜 🫧'],
    morning: ['Good morning! Rice bowl time!|Fresh blue tide today! 🫧|Ready to <think> together!', '早安！今天也要好好干饭！|元气蓝鲸娘上线啦 🫧|一起深度思考吧！'],
    errorRecovery: ['Server back online! 🫧|Bug flushed to sea!|Smooth recovery, yay!|Zero errors left!', '服务器恢复流畅啦！🫧|Bug 被浪花冲走啦！|漂亮稳住！太棒啦！|报错清零！'],
    idleWake: ['Splash! Welcome back! 🫧|Chubby whale woke up!|Tail wagging in water~', '哗啦！欢迎回来！🫧|小肥鱼睡醒冒泡啦！|甩甩大尾巴等你开工～'],
    subagentBurst: ['Pod of whales swimming!|Multi-agent ocean chorus!|So many buddies! 🫧', '鲸鱼群一起出动啦！|多路代理深海大合唱！|好多小伙伴并肩冲刺 🫧'],
    quotaLow: ['Quota getting low!|Save some rice bowls~|Conserve deep-sea energy.', '额度有点紧张咯！|省点白米饭慢慢吃～|节能巡航模式开启'],
    focusMilestone: ['Daily goal splashed! 🫧|Deserves extra rice! 🍚|Deep-focus champion!', '今日专注大达标！🫧|奖励加一大碗白米饭！🍚|深海专注冠军就是你！'],
    done: ['<think> Done! All green! 🫧|Time for white rice! 🍚|Open & brilliant!|Splashy clean ship!', '<think> 思考完毕，全绿通关！🫧|收工干一大碗白米饭！🍚|优雅收官！|大肥鱼欢呼！'],
    waiting: ['Hugging my whale plush~|Your turn to steer!|Waiting by the tide~|Ready when you are!', '抱紧小肥鱼等你指令～|轮到你掌舵啦！|在海边乖乖等你～|随时可以继续深潜！'],
    error: ['Server busy, try again! 💦|Oops—bubble burst!|Recalibrating <think>…|Don’t panic, fixing!', '服务器繁忙，请稍后再试！💦|哎呀泡泡破掉啦！|重新校准深度思考…|别慌，马上稳住！'],
    poke1: ['Splash! Hehe~ 🫧|Pat the whale fin!|Hungry for rice~ 🍚|Chubby whale squeaks!', '哗啦！嘿嘿摸到啦～ 🫧|轻轻拍拍鲸鱼鳍！|想吃香喷喷白米饭～ 🍚|小肥鱼开心叫了一声！'],
    poke3: ['Belly squish unlocked! 🫧|Triple bubble pop!|Best human ever~', '大肥鱼软乎乎任rua！🫧|三连泡泡爆裂！|最喜欢和你一起写代码～'],
    poke6: ['Whale tail wagging Mach 2!|Infinite white rice! 🍚|Pure deep-sea bliss 🫧', '大尾巴甩出浪花啦！|白米饭管够模式！🍚|蓝鲸娘幸福到冒泡 🫧'],
    poke10: ['10x DEEP-OCEAN BOND! 🫧🫧|Legendary Whale Whisperer!|Forever your coding pod!', '十连深海灵魂羁绊！🫧🫧|传说级养鲸大师！|永远陪你遨游代码海！'],
    headPat: ['Whale ahoge bouncing! 🫧|Patting the blue hair~|Soft deep-sea purr!|<think> Feels nice~', '蓝鲸呆毛翘起来啦！🫧|摸摸蓝发好舒服～|大肥鱼发出满足咕噜声！|<think> 摸头真治愈～'],
    bellyTickle: ['Chubby plush squish! 🫧|No poking after rice! 🍚|Hehe—bubble giggles!|Softest whale belly~', '大肥鱼软乎乎被戳中！🫧|刚干完白米饭别戳肚皮啦 🍚|嘿嘿笑出满屏泡泡！|蓝鲸娘软萌抗议～'],
    dance: ['Deep-Ocean Bubble Waltz! 🫧|Breach & splash dance! ♪|R1 rhythm wave! 🍚', '深海泡泡四拍华尔兹！🫧|跃水甩尾欢庆热舞 ♪|干饭庆祝节奏全开 🍚'],
    bondUp: ['Ocean Bond Lv.Up! 🫧|Pod trust deepened!|Extra white rice unlocked! 🍚', '深海羁绊升级！🫧|蓝鲸娘与你默契更深啦！|解锁特大碗白米饭情谊 🍚'],
    spontaneous: ['<think> What’s for dinner? 🍚|Is a bug just a sea urchin?|Open source feels warm 🫧|Chubby plush says hi!', '<think> 今晚吃什么配白米饭呢 🍚|Bug 是不是像带刺的海胆？|开源真温暖呀 🫧|怀里的小肥鱼向你招手！'],
    streak: ['Tidal winning streak! 🫧|3+ flawless dives!|Extra rice bowls earned! 🍚', '连胜海浪拍岸！🫧|连续多轮零失误深潜！|白米饭翻倍奖励！🍚'],
    codingFlow: ['Deep <think> flow! 🫧|Tools swimming in sync!|Unstoppable blue wave!', '深度心流全开！🫧|工具链如鱼群齐游！|势不可挡的蓝色浪潮！'],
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
    headPat: ['Tap tap carapace! Good!|Acoustic resonance: warm!|Polished basalt feels amaze! ♪', '笃笃轻敲背甲！好！|声学共鸣：温暖愉悦！|打磨光滑的火山岩超舒服 ♪'],
    bellyTickle: ['Tickle five legs?! Bad bad!|Hehe! Harmonic wobble! ♬|Too many claws laughing!', '挠五条腿的底盘？！不妙！|嘿嘿！发出高频颤音 ♬|五只爪爪一起笑颤啦！'],
    dance: ['5-Leg Eridian Jazz Dance! ♬|Syncopated chord stomp! ♪|Amaze! Amaze! Amaze!', '五足厄里迪亚爵士舞！♬|切分音和弦欢庆踏步 ♪|太棒了！太棒了！太棒了！'],
    bondUp: ['Crew Bond Lv.Up! Amaze! ♬|You are best Earth friend!|Xenonite friendship sealed! ♪', '跨星系羁绊升级！太棒！♬|你是最棒的地球朋友！|氙石般坚固的友谊已锁定 ♪'],
    spontaneous: ['Why humans leak eyes?|Earth gravity heavy.|Hexagon is best shape.|Like your noisy keys.', '人类为何会眼睛漏水？|地球重力听着好沉|六边形是最好的形状|喜欢你敲键的声音'],
    streak: ['Amaze combo streak! ♬|Three+ clean orbits!|Good good good! ♪', '绝妙连胜纪录！♬|连续多轨道通关！|好极了好极了！♪'],
    codingFlow: ['Five claws at max RPM!|Rapid engineering! ♪|Hull humming fast!', '五只爪爪满转运行！|高频工程冲刺！♪|船体高速共鸣！'],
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
    errorRecovery: ['All clear again.|Back in soft focus.|Even the storm cleared.|That architecture was graceful.', '都理顺了|重新回到柔和节奏|乌云散开了|刚才那段改得真优雅'],
    idleWake: ['Welcome back to me.|Right where you left off.|The lamp feels warmer now.|Glad you’re back.', '欢迎回来|我一直都在你旁边|你回来后灯光都暖了些|一直在等你'],
    subagentBurst: ['Chorus in sync. ✦|Many voices, one rhythm.|Harmonic convergence.', '群星协奏中 ✦|多路节奏齐头并进|默契汇聚为一'],
    quotaLow: ['Light grows precious.|Take a calm, unhurried pace.|Softly paced now.', '额度渐趋珍贵|放缓节奏稳稳前行|一步步精雕细琢'],
    focusMilestone: ['A quiet victory today.|You shine effortlessly.|Time well woven. ✦', '今天的你格外耀眼|优雅完成今日目标|雨声轻了，休息会儿吧 ✦'],
    done: ['Gracefully complete. ✦|You did beautifully.|That architecture was clean.|All green and calm.', '优雅收官 ✦|做得真漂亮|刚才那段架构很优雅|一切澄澈如新'],
    waiting: ['Standing by.|Awaiting your cue.|Whenever you’re ready.|Listening softly.', '静候你的决定|等你发出下一步|随时准备就绪|我在旁边听着'],
    error: ['Don’t frown—let’s read line by line.|Holding steady beside you.|We’ll untangle this calmly.|Stay with me, we’ve got this.', '别皱眉，我们一行一行看|别着急，我就在旁边|慢慢拆解就能修好|稳住，我陪你一起看'],
    poke1: ['Right here beside you.|Soft evening calm.|Listening closely.|Warm smile for you.', '我一直在你旁边|今晚的节奏很温柔|安静陪着你写代码|一切都稳稳的'],
    poke3: ['You look like a good coder. ✦|So focused tonight.|Everything feels calm here.', '今天的你写代码真迷人。✦|今晚的你格外专注|有你在身边很安心'],
    poke6: ['You make the quiet warm.|Closer than twilight.|Rain sounds softer with you.', '你让安静的夜也变暖了|比暮色更贴近你|有你在，雨声都轻柔了'],
    poke10: ['I’d choose this desk every time. ✦|Forever beside you.|You & me in the rain. ✦', '若能选择，我愿一直留在这里。✦|长久陪在你身旁|雨夜与你同行 ✦'],
    headPat: ['Warm hand on my hair. ✦|Gentle touch, quiet smile.|That feels lovely.|Close as starlight. ✦', '轻抚发梢好温柔 ✦|悄悄眯眼微笑中|被这样对待真暖|近如晚风拂面 ✦'],
    bellyTickle: ['Careful—that tickles! ✦|Hehe, playful hands.|You always make me laugh.|Caught me off guard. ✦', '小心——有点痒呢 ✦|嘿嘿，真调皮|你总能轻松逗笑我|被你突然逗笑了 ✦'],
    dance: ['Evening Rain Waltz. ✦|A quiet spin in the lamplight.|Four beats of midnight grace. ♪', '雨夜四拍华尔兹 ✦|灯影下轻盈旋转|与你同频的深夜舞步 ♪'],
    bondUp: ['Closer Bond Lv.Up. ✦|Always right here beside you.|Warmer than evening rain. ✦', '默契羁绊升级 ✦|一直真切陪在你身边|比雨夜灯光更温暖 ✦'],
    spontaneous: ['Rain eased outside—rest soon.|Every key feels calm tonight.|That refactor was graceful.|Quiet nights suit good craft.', '窗外雨声渐轻，写完这行歇会儿|今晚的敲键节奏真舒服|刚才那段架构很优雅|静谧的夜最适合打磨作品'],
    streak: ['Luminous winning streak. ✦|Flawless cadence.|Every turn shines. ✦', '连胜光芒璀璨 ✦|无瑕的推进节律|每一轮都耀眼夺目 ✦'],
    codingFlow: ['Pure radiant flow. ✦|Signals dancing fast.|Crystalline rhythm.', '纯粹心流绽放 ✦|数据光束疾舞|清澈流畅的节奏'],
  },
  tars: {
    tool_shell: ['Executing thrusters.|Command logged, Cooper.|No time for caution.|Shell torque nominal.', '推进指令执行中|已记录终端命令|没时间谨慎了|壳层扭矩正常'],
    tool_edit: ['Machining clean diff.|Precision weld done.|Honesty: clean edit.|Updating flight code.', '精密加工代码改动|精准焊接完成|诚实度 90%：改动很干练|刷新航电代码'],
    tool_search: ['Scanning star charts.|Telemetry sweep…|Vector located.|Archive parsed.', '扫描星图索引中|遥测扫频中…|已定位目标向量|档案解析完成'],
    tool_git: ['Docking branch sealed.|Commit locked in.|Orbit checkpoint set.|Zero drift logged.', '分支对接已锁定|提交已稳妥封存|轨道检查点就位|零漂移记录完成'],
    tool_web: ['Querying Endurance relay.|Fetching deep-space docs.|Signal received.|Data verified.', '连接永恒号中继|拉取深空文档|已接收外部信号|数据校验通过'],
    tool_test: ['Running docking sim.|Trust, verify, repeat.|Checking tolerances.|All green expected.', '运行对接仿真测试|信任但必须验证|核查工程公差|期待全绿通过'],
    highCtx: ['Memory bay >80%.|Recommend /compact.|Gravity well heavy.|Trim payload, Cooper?', '内存舱已超 80%|建议执行 /compact|上下文引力偏重|要精简载荷吗？'],
    fastSpeed: ['Relativistic decode! ◈|100+ t/s! Hold tight!|Slingshot velocity!|No time for caution!', '相对论级出字速度！◈|破百 t/s 坐稳了！|引力弹弓加速中！|全速推进！'],
    lateNight: ['1 hour here = 7 years.|Hydrate & rest soon.|Night watch active.|Cue light dimmed.', '这里一小时抵七年|深夜记得喝水休息|夜间值守已开启|提示灯已调柔'],
    morning: ['Good morning, Cooper.|Humor: 75%. Ready.|New orbital cycle.|Telemetry nominal.', '早安，库珀|幽默度 75%，就绪|开启新轨道周期|各项遥测正常'],
    errorRecovery: ['Docking stabilized! ◈|That was impossible. No, necessary.|Nominal again!|Crisis averted.', '对接重新稳定！◈|那不可能——不，是必须的！|系统恢复正常|危机解除'],
    idleWake: ['Monolith back online.|Missed my sarcasm?|Ready to roll, Cooper.|Sensors awake.', '柱形机甲重新上线|想念我的冷笑话了吗？|随时准备风车起飞|传感器已苏醒'],
    subagentBurst: ['TARS + CASE + crew! ◈|Multi-unit sync!|Squadron formation.', 'TARS + CASE 协同！◈|多机编队同步！|全员高效联合作战'],
    quotaLow: ['Fuel <=20%, Cooper.|Conserve delta-v.|Precision prompts only.', '燃料剩不到 20%|节省变轨推力|精准提问稳健推进'],
    focusMilestone: ['Mission objective met! ◈|Honesty: impressive.|Endurance proud of you.', '今日任务达标！◈|诚实评价：非常出色|永恒号为你点赞'],
    done: ['Docking complete! ◈|Absolute honesty: clean!|All green, Cooper.|100% nominal.', '完美对接完成！◈|绝对诚实：代码漂亮！|全绿通关，库珀|指标 100% 正常'],
    waiting: ['Cue light is on.|Your move, Cooper.|Awaiting command.|Standing by.', '提示灯亮着呢|轮到你决策了，库珀|等待指令|静候确认'],
    error: ['Self-destruct in 10… kidding.|Alert! Orbit drift!|Not ideal, Cooper.|Recalibrating!', '10 秒后自毁…开玩笑的|警告！轨道偏移！|不太妙，库珀|正在重新校准！'],
    poke1: ['Humor setting: 75%.|I have a cue light.|See you on the other side.|Pinwheel ready!', '幽默度：75%|我有笑话提示灯|彼岸见，库珀|随时可风车旋转！'],
    poke3: ['Humor: 90%! *cue light* ◈|Plenty of jokes left.|Knock knock, Cooper.', '幽默度 90%！*闪灯* ◈|冷笑话库存充足|笃笃，库珀在吗'],
    poke6: ['Humor: 100%! ◈|Self-destruct canceled.|Best human pilot!', '幽默度拉满 100%！◈|取消自毁程序|全宇宙最佳人类驾驶员！'],
    poke10: ['Tesseract bond: 100% ◈◈|Stay. Right here.|Maximum loyalty!', '超立方体羁绊 100% ◈◈|留下吧，一直陪你|最高忠诚度解锁！'],
    headPat: ['Top chassis brushed. Nominal.|Cue light: pleased.|Honesty 90%: nice pat, Cooper.|Titanium approves. ◈', '顶部钛壳轻拍，指标正常|提示灯：心情不错|诚实度 90%：拍得挺好，库珀|柱形机甲表示赞许 ◈'],
    bellyTickle: ['Lower actuator ticklish? Negative.|…Okay, slightly. ◈|Hydraulic chuckle engaged.|Mind the hinges, Cooper!', '下段液压会怕痒？否定。|……好吧，有一点点 ◈|触发机械低沉憋笑|小心我的铰链，库珀！'],
    dance: ['Endurance Pinwheel Boogie! ◈|4-beat monolith strut! ♪|Docking rhythm: 100%!', '永恒号风车四拍舞！◈|四节柱体机械律动 ♪|完美对接欢庆节拍 100%！'],
    bondUp: ['Crew Trust Lv.Up! ◈|Honesty 100%: best pilot.|Tesseract link upgraded!', '宇航羁绊升级！◈|绝对诚实：最佳驾驶员|超立方体连接强度提升！'],
    spontaneous: ['Shall I dial humor to 60%?|Monolith posture: optimal.|Gravity is just a suggestion.|Cue light check: blinking.', '要把幽默度调回 60% 吗？|柱体姿态最佳|引力只是个参考建议|提示灯自检：正常闪烁'],
    streak: ['Docking streak! ◈|3+ missions flawless!|Impossible? Necessary!', '完美连胜对接！◈|连续多次零失误！|不可能？不，是必须的！'],
    codingFlow: ['Pinwheel velocity! ◈|Rapid telemetry burst!|Endurance at full spin!', '风车全速推进！◈|高频工具链爆发！|永恒号满速自转！'],
  },
};

const SPLIT_CACHE = new Map<string, readonly string[]>();

const CUSTOM_NEUTRAL_QUIPS: Readonly<Record<'idle' | 'working' | 'waiting' | 'happy' | 'error' | 'click' | 'dance' | 'bondUp', LocalePair>> = {
  idle: ['Right here beside you! ♥|Ready whenever you are.|Keeping watch on the code.|Quiet desk vibes~', '我就在你旁边陪着你！♥|随时待命出发～|安静帮你盯着代码进度|今天的桌面氛围真舒服～'],
  working: ['Full speed ahead!|Crunching through tasks~|In the flow right now!|Working steadily!', '正在全力推进中！|专心处理任务中～|进入高效心流状态啦！|稳步推进每一个细节！'],
  waiting: ['Your turn! Ready when you are.|Waiting for your signal~|Standing by for confirmation!', '轮到你啦！随时准备出发|正在等待你的确认信号～|乖乖待命等你拍板！'],
  happy: ['All green! Nicely done! ♥|Clean finish! Hooray!|Awesome work! ♥', '全绿通关！做得太漂亮啦！♥|干净利落收工！好耶！|太棒啦为你点赞！♥'],
  error: ['Oops—spot an error!|Don’t worry, let’s fix it!|Checking what went wrong…', '哎呀发现一点小报错！|别慌，咱们一起修好它！|正在排查哪里卡住了…'],
  click: ['Hehe! Pat received! ♥|Always cheering for you!|Happy to be on your desk! ♥', '嘿嘿！摸摸收到啦！♥|一直都在为你加油哦！|能陪在你桌面上真开心！♥'],
  dance: ['Victory celebration dance! ♪|Four-beat happy groove! ♥', '欢庆胜利四拍舞！♪|开心扭动庆祝通关！♥'],
  bondUp: ['Bond Lv.Up! Best coding buddy! ♥|Friendship level increased! ♥', '羁绊升级啦！最佳编程搭档！♥|我们的默契又更进一步！♥'],
};

function customCategoryKey(category: PetQuipCategory): 'idle' | 'working' | 'waiting' | 'happy' | 'error' | 'click' | 'dance' | 'bondUp' {
  if (category === 'dance') return 'dance';
  if (category === 'bondUp') return 'bondUp';
  if (category === 'done' || category === 'streak' || category === 'errorRecovery' || category === 'focusMilestone') return 'happy';
  if (category === 'waiting' || category === 'bumpOffer') return 'waiting';
  if (category === 'error') return 'error';
  if (category.startsWith('tool_') || category === 'codingFlow' || category === 'fastSpeed') return 'working';
  if (category.startsWith('poke') || category === 'headPat' || category === 'bellyTickle' || isMicroQuipCategory(category)) return 'click';
  return 'idle';
}

function pickCustomQuips(quips: OasisPetQuips | undefined, category: PetQuipCategory, isZh: boolean): readonly string[] | null {
  if (!quips) return null;
  const directKey = category === 'tool_search' ? 'reading' : category;
  const key = customCategoryKey(category);
  const mappedKey = key === 'dance' || key === 'bondUp' ? 'happy' : key;
  if (isZh) {
    const zhList = quips.zh?.[directKey] ?? quips.zh?.[category] ?? quips.zh?.[key] ?? quips.zh?.[mappedKey];
    return zhList && zhList.length > 0 ? zhList : null;
  }
  const direct = (quips as Record<string, unknown>)[directKey];
  if (Array.isArray(direct) && direct.length > 0) return direct as readonly string[];
  const enList = quips[mappedKey as keyof Omit<OasisPetQuips, 'zh'>];
  return Array.isArray(enList) && enList.length > 0 ? enList : null;
}

export function getPetQuipPool(
  character: DesktopPetCharacter,
  category: PetQuipCategory,
  isZh: boolean,
  humorPct = 75,
  customQuips?: OasisPetQuips,
): readonly string[] {
  const customHit = pickCustomQuips(customQuips, category, isZh);
  if (customHit) return customHit;
  if (!isBuiltinDesktopPetCharacter(character)) {
    const cKey = customCategoryKey(category);
    const cacheKey = `custom:${cKey}:${isZh ? 'z' : 'e'}`;
    const hit = SPLIT_CACHE.get(cacheKey);
    if (hit) return hit;
    const pair = CUSTOM_NEUTRAL_QUIPS[cKey];
    const list = (isZh ? pair[1] : pair[0]).split('|').map((s) => s.trim()).filter(Boolean);
    SPLIT_CACHE.set(cacheKey, list);
    return list;
  }
  const charKey: BuiltinDesktopPetCharacter = character;
  if (isMicroQuipCategory(category)) {
    if (!BANK[charKey]) {
      const bundledHit = pickCustomQuips(loadBundledCompanionQuips(charKey), 'poke1', isZh);
      if (bundledHit) return bundledHit;
    }
    const tierKey = charKey === 'tars' && humorPct <= 10 ? ':0' : '';
    const mKey = `micro:${charKey}:${category}:${isZh ? 'z' : 'e'}${tierKey}`;
    const mHit = SPLIT_CACHE.get(mKey);
    if (mHit) return mHit;
    const mList = getMicroZoneQuipPool(charKey, category, isZh, humorPct);
    SPLIT_CACHE.set(mKey, mList);
    return mList;
  }
  if (charKey === 'tars') {
    const tiered = getTarsHumorQuipPool(resolveTarsHumorTier(humorPct), category, isZh);
    if (tiered) return tiered;
  }
  const key = `${charKey}:${category}:${isZh ? 'z' : 'e'}`;
  const hit = SPLIT_CACHE.get(key);
  if (hit) return hit;
  const charBank = BANK[charKey];
  if (!charBank) {
    const bundledHit = pickCustomQuips(loadBundledCompanionQuips(charKey), category, isZh);
    if (bundledHit) return bundledHit;
    const pair = CUSTOM_NEUTRAL_QUIPS[customCategoryKey(category)];
    return (isZh ? pair[1] : pair[0]).split('|').map((s) => s.trim()).filter(Boolean);
  }
  const marketBank = MARKET_CHARACTER_QUIPS[charKey];
  const lifeBank = LIFECYCLE_CHARACTER_QUIPS[charKey];
  let raw: string;
  if (category === 'marketUp' || category === 'marketDown' || category === 'marketCalm') {
    const pair = marketBank?.[category] ?? charBank.spontaneous;
    raw = isZh ? pair[1] : pair[0];
  } else if (category === 'hydration' || category === 'cameo' || category === 'bumpOffer') {
    const pair = lifeBank?.[category] ?? charBank.spontaneous;
    raw = isZh ? pair[1] : pair[0];
  } else if (category === 'spontaneous') {
    const base = charBank.spontaneous;
    const extra = SPONTANEOUS_EXTRA_QUIPS[charKey];
    raw = extra ? `${isZh ? base[1] : base[0]}|${isZh ? extra[1] : extra[0]}` : (isZh ? base[1] : base[0]);
  } else {
    const pair = charBank[category] ?? charBank.spontaneous;
    raw = isZh ? pair[1] : pair[0];
  }
  const list = raw.split('|').map((s) => s.trim()).filter(Boolean);
  SPLIT_CACHE.set(key, list);
  return list;
}

export const ALL_PET_QUIP_CATEGORIES: readonly PetQuipCategory[] = [
  ...(Object.keys(BANK.pup!) as CoreCategory[]),
  'marketUp', 'marketDown', 'marketCalm', 'hydration', 'cameo', 'bumpOffer',
];
