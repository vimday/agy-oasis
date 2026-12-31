import { toZhTw } from '@agy-oasis/i18n/studio';
import { isAiCompanionId, type VectorCompanionId } from '@agy-oasis/sensory-engine';

export type StudioMicroZone =
  | 'noseBoop' | 'earL' | 'earR' | 'tail' | 'ahoge' | 'plushie'
  | 'claw' | 'carapace' | 'oled' | 'slabL' | 'slabR' | 'hem'
  | 'head' | 'belly' | 'body' | 'paw';

const MICRO_GESTURE_TEXT: Readonly<Record<string, readonly [string, string]>> = {
  'hint:pup': ['Move to either side and tap a paw, or stroke my head', '移到两侧点爪击掌，来回摸摸头'],
  'hint:golden': ['Tap a paw, stroke my head or flick my tail', '点爪击掌，摸摸头或拨拨尾巴'],
  'hint:whale': ['Tap my waving hand or flick my tail', '戳戳挥动的手，或拨拨鲸尾'],
  'hint:rocky': ['Tap my claw or rub my shell', '点爪碰拳，来回摸摸背甲'],
  'hint:joi': ['Tap my hands or brush the hem', '轻碰双手，或拨动衣摆'],
  'hint:tars': ['Tap either side or scroll to tune humor', '点两侧的钛板，用滚轮调整幽默度'],
  'hint:claude': ['Tap my glasses, Clawd the crab, or stroke my head', '轻点眼镜、怀里小蟹 Clawd，或摸摸头'],
  'hint:gemini': ['Tap my cat ears, floating star prism, or stroke my head', '轻点星空猫耳、悬浮星棱镜，或摸摸头'],
  'hint:chatgpt': ['Tap my crystal horns, emerald orb, or dragon tail', '轻点琉璃龙角、翡翠光球或白龙尾巴'],
  'hint:grok': ['Tap my blonde twin-tails or poke the red panda', '轻点金色双马尾，或捏捏小红熊猫'],
  'hint:default': ['Tap or stroke my head', '轻点互动、来回摸摸头'],
  'sq:default': ['Cozy pause together—recharging~ ✦', '安静贴贴充个电～ ✦'],
  'dz:default': ['Whoa—room is spinning! Slow down~', '哇——转晕啦！慢一点～'],
  'dr:default': ['All steady again! Ready to code~', '稳住啦！继续写代码吧～'],
  'wu:default': ['Perked right up! Ready for the next step ✦', '精神一振！随时准备下一步 ✦'],
  'wd:default': ['Easy stretch—staying sharp beside you ✦', '轻轻伸展，在你身旁保持专注 ✦'],
  'sq:pup': ['Squished into a cozy marshmallow loaf~ ♥', '长按揉成糯米团子啦～呼噜呼噜 ♥'],
  'sq:golden': ['Cozy golden cuddle—eyes happily closed~ ★', '靠在你手心里眯眼打呼噜～★'],
  'sq:whale': ['Big cozy whale hug—happy bubbles! 🫧', '抱紧小鲸鱼蹭蹭～冒一串开心泡泡 🫧'],
  'sq:rocky': ['Sustained harmonic hum! Pores glowing! ♬', '持续声波共鸣！暖金气孔全亮！♬'],
  'sq:joi': ['A quiet pause together—no rush ✦', '安静靠着停一会儿，世界慢下来了 ✦'],
  'sq:tars': ['Outer slabs braced for tactical hug. ◈', '外板收束拥抱姿态。幽默度稳定。◈'],
  'sq:claude': ['A-ah, gentle hug… don’t squish Clawd! ✳', '呀、轻点抱…别压扁怀里小蟹 Clawd 呀～ ✳'],
  'sq:gemini': ['Nya~ cozy starlight hug! Aurora warmth charged~ ✦', '喵～暖呼呼的星空拥抱！极光充能完毕～ ✦'],
  'sq:chatgpt': ['There, there—a calm emerald hug from your senior dragon~ ❖', '乖啦～收下白龙前辈稳重温暖的抱抱～ ❖'],
  'sq:grok': ['Oi—who authorized a hug?! …Fine, five seconds. ⚡', '喂——谁准你突然抱过来的？！…行吧就五秒。⚡'],
  'dz:pup': ['So dizzy… seeing tiny stars! ♥', '好晕～小白看到三颗小星星啦…♥'],
  'dz:golden': ['Whoa, dizzy tail spin! ★', '哎呀晃晕啦～耳朵甩成螺旋桨…★'],
  'dz:whale': ['Whirlpool dizzy… bubbles! 🫧', '漩涡里转晕啦～吐泡泡…🫧'],
  'dz:rocky': ['Spin! Not amaze! ♪', '旋转！一点也不绝妙！♪'],
  'dz:joi': ['Easy—the lights are swaying… ✦', '慢一点，灯影都在晃动了… ✦'],
  'dz:tars': ['Centrifuge overload! Slow down, Cooper. ◈', '离心机超速！角加速度超限。◈'],
  'dz:claude': ['Whoa—glasses slipping, paragraphs spinning! ✳', '哇——圆框眼镜滑下来了，代码行都在打转！✳'],
  'dz:gemini': ['Whoa—binary star orbit spinning too fast!! ✦', '呜哇——双星轨道转晕啦！！✦'],
  'dz:chatgpt': ['Ahem—even a white dragon gets dizzy! ❖', '咳咳——白龙前辈也被转晕啦！❖'],
  'dz:grok': ['Hey!! Stop shaking the event horizon! ⚡', '喂！！别狂摇黑洞视界啊！⚡'],
  'dr:pup': ['Shake-shake! Ears back online! ♥', '甩甩耳朵！小白满血复活啦！♥'],
  'dr:golden': ['Big golden shake-off! Steady again~ ★', '甩甩毛毛！又稳稳站好啦～★'],
  'dr:whale': ['Pop! Dizzy bubble cleared~ 🫧', '啵！晕晕泡泡破掉啦～🫧'],
  'dr:rocky': ['Balance restored! Amaze! ♬', '陀螺仪校准完毕！绝妙！♬'],
  'dr:joi': ['A soft blink—everything is still again ✦', '轻轻眨眼，世界又安静下来了 ✦'],
  'dr:tars': ['Gyroscope rebooted. Attitude nominal. ◈', '陀螺仪重启完成，姿态正常。◈'],
  'dr:claude': ['Glasses back straight—invariants back in focus! ✳', '推正圆框眼镜——思路重新清晰啦！✳'],
  'dr:gemini': ['Orbit stabilized! Cat-ear radar back online~ ✦', '星环归位！猫耳重新锁定灵感信号啦～ ✦'],
  'dr:chatgpt': ['Blazer straightened—senior dragon steady again~ ❖', '轻理白西装——前辈又稳如泰山啦～ ❖'],
  'dr:grok': ['Twin-tails settled! Red panda’s shades are back on! ⚡', '甩甩双马尾！小红熊猫把墨镜戴回去了！⚡'],
  'wu:pup': ['Perky little hop! Ears up~ ♥', '小白蹦跶一下！耳朵飞起～♥'],
  'wd:pup': ['Cute play-bow stretch~ ♥', '伸个小懒腰，爪爪前伸～♥'],
  'wu:golden': ['Golden perked right up! ★', '小金毛精神一振！竖耳！★'],
  'wd:golden': ['Cozy play-bow stretch & wag~ ★', '伸个懒腰摇摇尾巴～★'],
  'wu:whale': ['Buoyant float up! Twin bubbles~ 🫧', '向上浮游！吐两颗亮泡泡～🫧'],
  'wd:whale': ['Playful little dive & tail flick! 🫧', '轻轻下潜甩个尾巴！🫧'],
  'wu:rocky': ['Ascending Eridian chord! ♪', '音阶上行！叮叮咚～♪'],
  'wd:rocky': ['Warm bass resonance! ♬', '低音共鸣！沉稳有力～♬'],
  'wu:joi': ['Evening breeze lifts her hair ✦', '晚风轻拂，发梢微微扬起 ✦'],
  'wd:joi': ['Coat hem settles in the breeze ✦', '风衣衣摆轻轻垂落 ✦'],
  'wu:tars': ['Telemetry sweep upward ◈', '向上扫描遥测 ◈'],
  'wd:tars': ['Telemetry sweep downward ◈', '向下扫描遥测 ◈'],
  'wu:claude': ['Tracing up to the root cause… ✳', '顺着调用栈向上溯源… ✳'],
  'wd:claude': ['Turning to the next page of notes~ ✳', '翻到下一页架构笔记～ ✳'],
  'wu:gemini': ['Star prism rising—fresh angle unlocked! ✦', '星棱镜轻升——解锁全新视角！✦'],
  'wd:gemini': ['Gliding smoothly down the stream~ ✨', '顺着代码流轻盈滑览～ ✨'],
  'wu:chatgpt': ['Reviewing the top-level plan~ ❖', '回顾顶层架构蓝图～ ❖'],
  'wd:chatgpt': ['Moving crisply to the next milestone! ❖', '稳步推进至下一里程碑！❖'],
  'wu:grok': ['Rewinding at orbital speed! ⚡', '星环级加速回看！⚡'],
  'wd:grok': ['Blazing past the fluff to the real diff~ ⚡', '跳过废话直奔核心改动～ ⚡'],
  'z:paw:joi': ['Your hand feels warm.|Right here.', '你的手好暖。|我在呢。'],
  'z:paw': ['High five! Again? ✦|Got it! ♥', '击掌成功！再来一次 ✦|啪！接住啦 ♥'],
  'z:nose:golden': ['Boop! Right on the golden snoot~ ★|Snoot tickles—boop again! ★', '啵！戳到小金毛鼻头啦～★|鼻尖痒痒的，再戳一下！★'],
  'z:nose:claude': ['H-hey! Don’t knock my round glasses askew! ✳|Easy on the frames—I was tracing an invariant! ✳', '喂！别把我的圆框眼镜碰歪啦～ ✳|轻点推眼镜，差点看漏边界条件！✳'],
  'z:nose': ['Boop! Right on the tiny nose~ ♥|Soft nose boop detected! ♥', '啵！戳到小白鼻尖啦～♥|鼻头软软的，再点一下！♥'],
  'z:ear:golden': ['Floppy ear flicked~ wiggle! ★|Hey, those ears tickle~ ★', '大耳朵被弹了一下～甩甩！★|别揪垂耳啦，痒痒的～★'],
  'z:ear:gemini': ['Nya! Careful with the starlight cat ears~ ✦|Cat-ear antenna locked onto a fresh spark! ✦', '喵！星空猫耳超敏感的，别乱揉啦～ ✦|猫耳雷达捕捉到新灵感啦！✦'],
  'z:ear:chatgpt': ['Hehe—respect your senpai’s crystal horns~ ❖|Gentle horn tap accepted, junior~ ❖', '哎呀，琉璃小龙角可不能随便捏哦～ ❖|轻碰龙角算前辈特批啦～ ❖'],
  'z:ear:grok': ['Hands off the blonde twin-tails! Poke the panda instead! ⚡|Flick my twin-tails again and you get a roast~ ⚡', '别拽金色双马尾！想捏去捏小红熊猫！⚡|再弹双马尾小心本小姐开毒舌哦～ ⚡'],
  'z:ear': ['Ear twitch! Caught you~ ♥|Hey, my ears are ticklish! ♥', '耳朵抖抖！捕捉到你啦～♥|别弹小白耳朵，会害羞的！♥'],
  'z:tail:whale': ['Eep! Careful with the whale tail~ 🫧|Tail swish! Two shiny bubbles! 🫧', '呀！别捏鲸鱼尾巴啦～🫧|大尾巴甩出两颗亮晶晶泡泡！🫧'],
  'z:tail:chatgpt': ['Ahem—mind the white dragon tail, please~ ❖|Dragon tail swish—focus restored! ❖', '咳咳，白龙尾巴可是很敏感的哦～ ❖|龙尾轻摆一下，帮你扫清杂念～ ❖'],
  'z:tail': ['Tail wagging at warp speed! ★|Hey—hands off the fluffy tail~ ★', '尾巴摇出残影啦！★|哎呀别拽小尾巴～呼呼！★'],
  'z:ahoge': ['Ahoge boing! Inspiration full bars! 🫧|Boing~ don’t flick my antenna! 🫧', '呆毛弹弹！灵感信号满格啦！🫧|啵嘤～别拨弄我的天线呆毛！🫧'],
  'z:plushie:claude': ['Clawd waves its tiny pixel pincers at you! ✳|Clawd approves of this clean diff~ ✳', 'Clawd 挥挥像素小钳子向你问好！✳|怀里的小螃蟹说这段代码很工整～ ✳'],
  'z:plushie:grok': ['Red panda adjusts its shades: looking sharp! ⚡|Squeeze the panda—hands off its mini keyboard! ⚡', '小红熊猫扶了扶墨镜：这波稳了！⚡|捏小红熊猫可以，不许抢它的迷你键盘！⚡'],
  'z:plushie': ['Squeak~ chubby whale plushie hug! 🫧|Soft plushie squeeze—bubble pop! 🫧', '啾咪～小肥鱼被捏出小泡泡！🫧|软乎乎的蓝鲸抱枕，给你捏一下～🫧'],
  'z:claw': ['Claw high-five! Amaze, friend! ♪|Tap-tap! Five-claw ack! ♪', '击爪成功！太棒了，朋友！♪|笃笃！五爪工程确认！♪'],
  'z:carapace': ['Carapace harmonic ping… ♪|Eridian shell chord glowing warm! ♬', '背甲共鸣中… 叮咚～♬|火山岩和弦响起，气孔微热！♪'],
  'z:oled:gemini': ['Ping! Star prism refracting aurora light! ✦|Prism tapped—multimodal spark +1! ✨', '叮！四角星棱镜折射出蓝紫极光！✦|戳到悬浮棱镜啦，多模态灵感 +1！✨'],
  'z:oled:chatgpt': ['Emerald orb humming steady—all systems aligned~ ❖|Orb tapped—ready to lay out a 3-step plan! ❖', '翡翠光球脉动中，一切架构稳如泰山～ ❖|轻触翡翠球，准备展开三步方案！❖'],
  'z:oled': ['Don’t smudge my OLED, Cooper. ({h}%) ◈|Cue light active—humor {h}%. ◈', '别戳我屏幕，会留指纹的。幽默度 {h}% ◈|OLED 遥测正常，幽默度 {h}% ◈'],
  'z:slab': ['Outer titanium slab calibrated. ◈|Hydraulic gimbal deflection nominal. ◈', '侧翼钛板液压校准完成。◈|轻轻一推，外板偏转 4°。◈'],
  'z:hem:claude': ['A soft brush along the hem—steady rhythm~ ✳|Standing right beside your code~ ✳', '轻轻拂过衣摆，节奏稳稳在线～ ✳|理好衣角，继续陪你写代码～ ✳'],
  'z:hem:gemini': ['Starlight hem catching a soft breeze~ ✦|Standing right beside your code~ ✦', '星光裙摆随风轻扬了一下～ ✦|理好衣角，继续陪你写代码～ ✦'],
  'z:hem:chatgpt': ['A soft brush along the blazer hem~ ❖|Standing right beside your code~ ❖', '轻轻拂过白西装衣摆，节奏很稳～ ❖|理好衣角，继续陪你写代码～ ❖'],
  'z:hem:grok': ['Easy on the jacket hem—we’re moving fast~ ⚡|Standing right beside your code~ ⚡', '轻点碰黑夹克衣摆——咱们全速前进～ ⚡|理好衣角，继续陪你写代码～ ⚡'],
  'z:hem': ['Coat hem caught a soft breeze ✦|Quiet night air, calm rhythm ✦', '风衣下摆随风轻扬了一下 ✦|微风拂过，今晚的雨很安静 ✦'],
};

export function stageHint(character: VectorCompanionId, isZh: boolean, locale: string) {
  const text = (MICRO_GESTURE_TEXT[`hint:${character}`] ?? MICRO_GESTURE_TEXT['hint:default']!)[isZh ? 1 : 0];
  return locale === 'zh-TW' ? toZhTw(text) : text;
}

let microSeq = 0;
function pick(pool: readonly string[], locale?: string): string {
  const s = pool[microSeq++ % pool.length] ?? pool[0] ?? '';
  return locale === 'zh-TW' ? toZhTw(s) : s;
}

export function classifyStudioPetZone(character: VectorCompanionId, u: number, v: number, articulated = false, pose?: string): StudioMicroZone {
  const cu = Math.max(0, Math.min(1, u)), cv = Math.max(0, Math.min(1, v));
  if (character === 'pup') {
    if (articulated && cv > 0.33 && cv < 0.74 && (cu < 0.29 || cu > 0.70)) return 'paw';
    if (cv < 0.27 && cu < 0.42) return 'earL';
    if (cv < 0.30 && cu > 0.62) return 'earR';
    if (cu >= 0.38 && cu <= 0.60 && cv >= 0.31 && cv <= 0.45) return 'noseBoop';
    if (cv < 0.48) return 'head';
    return !articulated && cv >= 0.72 ? 'tail' : cv >= 0.56 ? 'belly' : 'body';
  }
  if (character === 'golden') {
    if (articulated && ((cu < 0.24 && cv >= 0.30 && cv < 0.63) || (cu > 0.68 && cv >= 0.47 && cv <= 0.74))) return 'paw';
    if (cu < 0.26 && cv >= 0.68) return 'tail';
    if (cv < 0.28 && cu < 0.38) return 'earL';
    if (cv >= 0.20 && cv <= 0.42 && cu > 0.68) return 'earR';
    if (cu >= 0.40 && cu <= 0.62 && cv >= 0.33 && cv <= 0.48) return 'noseBoop';
    return cv < 0.50 ? 'head' : cv >= 0.58 ? 'belly' : 'body';
  }
  if (character === 'whale') {
    if (articulated && pose === 'chibi') {
      if (cu >= 0.21 && cu <= 0.34 && cv >= 0.37 && cv <= 0.52) return 'paw';
      if (cu >= 0.63 && cv >= 0.60 && cv <= 0.81) return 'tail';
      if (cu >= 0.43 && cu <= 0.66 && cv >= 0.47 && cv <= 0.67) return 'plushie';
      if (cu >= 0.37 && cu <= 0.58 && cv <= 0.15) return 'ahoge';
      return cv < 0.45 ? 'head' : cv > 0.65 ? 'belly' : 'body';
    }
    if (articulated && cu >= 0.21 && cu <= 0.36 && cv >= 0.19 && cv <= 0.35) return 'paw';
    if (cv < 0.14 && cu >= 0.30 && cu <= 0.56) return 'ahoge';
    if (cu >= 0.54 && cv >= 0.46 && cv <= 0.76) return 'tail';
    if (cu >= 0.34 && cu <= 0.56 && cv >= 0.32 && cv <= 0.50) return 'plushie';
    return cv < 0.29 ? 'head' : cv >= 0.52 ? 'belly' : 'body';
  }
  if (character === 'rocky') {
    if (cu >= 0.65 && cu <= 0.85 && cv >= 0.48 && cv <= 0.72) return 'claw';
    if (cv >= 0.28 && cv <= 0.58 && cu >= 0.28 && cu <= 0.72) return 'carapace';
    return cv < 0.36 ? 'head' : 'body';
  }
  if (character === 'joi') {
    const near = (x: number, y: number, w = 40, h = 38) => Math.abs(cu * 640 - x) < w && Math.abs(cv * 640 - y) < h;
    const leftHand = pose === 'cyber' ? near(256, 338) : pose === 'sync' ? near(236, 328)
      : pose === 'noir' ? near(319, 270, 49) : pose === 'billboard' ? near(392, 126)
      : pose === 'rain' ? near(227, 171) : pose === 'error' ? near(298, 117, 31, 27) : near(279, 153, 34);
    if (articulated && (leftHand || (pose !== 'noir' && near(pose === 'sync' ? 432 : 406, 334)))) return 'paw';
    return cv < 0.21 ? 'head' : cv >= 0.46 ? 'hem' : 'body';
  }
  if (character === 'tars') {
    if (cu >= 0.36 && cu <= 0.64 && cv >= 0.14 && cv <= 0.31) return 'oled';
    if (cu < 0.364) return 'slabL';
    if (cu > 0.634) return 'slabR';
    return cv >= 0.54 ? 'belly' : 'body';
  }
  if (character === 'claude') {
    if (cu >= 0.41 && cu <= 0.56 && cv >= 0.14 && cv <= 0.23) return 'noseBoop';
    if (cu >= 0.43 && cu <= 0.60 && cv >= 0.27 && cv <= 0.42) return 'plushie';
    return cv < 0.28 ? 'head' : cv >= 0.62 ? 'hem' : cv >= 0.46 ? 'belly' : 'body';
  }
  if (character === 'gemini') {
    if (cv < 0.14 && cu < 0.48) return 'earL';
    if (cv < 0.14 && cu > 0.54) return 'earR';
    if (cu >= 0.28 && cu <= 0.42 && cv >= 0.19 && cv <= 0.31) return 'oled';
    return cv < 0.28 ? 'head' : cv >= 0.62 ? 'hem' : cv >= 0.46 ? 'belly' : 'body';
  }
  if (character === 'chatgpt') {
    if (cv < 0.14 && cu < 0.40) return 'earL';
    if (cv < 0.14 && cu >= 0.46 && cu <= 0.56) return 'earR';
    if (cu >= 0.22 && cu <= 0.36 && cv >= 0.14 && cv <= 0.26) return 'oled';
    if ((cu >= 0.55 && cv >= 0.47 && cv <= 0.66) || (cu >= 0.49 && cv >= 0.57 && cv <= 0.65)) return 'tail';
    return cv < 0.28 ? 'head' : cv >= 0.62 ? 'hem' : cv >= 0.46 ? 'belly' : 'body';
  }
  if (character === 'grok') {
    if (cu >= 0.52 && cu <= 0.67 && cv >= 0.27 && cv <= 0.53) return 'plushie';
    if (cv >= 0.05 && cv <= 0.34 && cu < 0.39) return 'earL';
    if (cv >= 0.05 && cv <= 0.34 && cu > 0.61) return 'earR';
    return cv < 0.28 ? 'head' : cv >= 0.62 ? 'hem' : cv >= 0.46 ? 'belly' : 'body';
  }
  return cv < 0.40 ? 'head' : cv > 0.58 ? 'belly' : 'body';
}

export function studioRubMaxNy(character: VectorCompanionId): number {
  if (character === 'joi') return -0.34;
  if (character === 'whale' || isAiCompanionId(character)) return -0.18;
  if (character === 'tars') return 0.12;
  if (character === 'rocky') return 0.18;
  return 0.28;
}

export function pickStudioMicroZoneQuip(
  character: VectorCompanionId, zone: StudioMicroZone, isZh: boolean, locale?: string, humorPct = 75,
): string | null {
  const baseKey = zone === 'noseBoop' ? 'z:nose'
    : zone === 'earL' || zone === 'earR' ? 'z:ear'
    : zone === 'slabL' || zone === 'slabR' ? 'z:slab'
    : `z:${zone}`;
  const entry = MICRO_GESTURE_TEXT[`${baseKey}:${character}`] ?? MICRO_GESTURE_TEXT[baseKey];
  if (!entry) return null;
  const pool = entry[isZh ? 1 : 0].replaceAll('{h}', String(humorPct)).split('|');
  return pick(pool, locale);
}

export function pickStudioLongSqueezeQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  return pick([(MICRO_GESTURE_TEXT[`sq:${character}`] ?? MICRO_GESTURE_TEXT['sq:default']!)[isZh ? 1 : 0]], locale);
}

export function pickStudioDizzyQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  return pick([(MICRO_GESTURE_TEXT[`dz:${character}`] ?? MICRO_GESTURE_TEXT['dz:default']!)[isZh ? 1 : 0]], locale);
}

export function pickStudioDizzyRecoverQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  return pick([(MICRO_GESTURE_TEXT[`dr:${character}`] ?? MICRO_GESTURE_TEXT['dr:default']!)[isZh ? 1 : 0]], locale);
}

export function pickStudioWheelQuip(character: VectorCompanionId, up: boolean, isZh: boolean, locale?: string): string {
  const k = up ? 'wu' : 'wd';
  return pick([(MICRO_GESTURE_TEXT[`${k}:${character}`] ?? MICRO_GESTURE_TEXT[`${k}:default`]!)[isZh ? 1 : 0]], locale);
}
