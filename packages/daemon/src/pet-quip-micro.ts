import type { BuiltinDesktopPetCharacter } from '@agy-oasis/protocol';

export type PetMicroQuipCategory =
  | 'noseBoop' | 'earFlick' | 'tailTug' | 'ahoge' | 'plushSqueeze'
  | 'clawTap' | 'carapaceChime' | 'oledTap' | 'slabTap' | 'hemSwish' | 'squeeze';

type LocalePair = readonly [en: string, zh: string];

const MICRO_KEYS = new Set<string>([
  'noseBoop', 'earFlick', 'tailTug', 'ahoge', 'plushSqueeze',
  'clawTap', 'carapaceChime', 'oledTap', 'slabTap', 'hemSwish', 'squeeze',
]);

export function isMicroQuipCategory(cat: string): cat is PetMicroQuipCategory {
  return MICRO_KEYS.has(cat);
}

const DEFAULT_MICRO: Readonly<Record<PetMicroQuipCategory, LocalePair>> = {
  noseBoop: ['Boop! Right on the tiny nose~ ♥|Soft nose boop detected! ♥|Hehe—boop recharge complete! ♥', '啵！戳到小鼻尖啦～♥|鼻头软软的，再点一下！♥|嘻嘻，鼻尖贴贴充电中！♥'],
  earFlick: ['Ear twitch! Caught you~ ♥|Hey, my ears are ticklish! ♥|Ear radar locked onto cursor! ♥', '耳朵抖抖！捕捉到你啦～♥|别弹耳朵，会害羞的！♥|竖耳雷达已对准你的光标！♥'],
  tailTug: ['Tail wagging at warp speed! ♥|Hey—hands off the fluffy tail~ ♥|Tail generator at 100%! ♥', '尾巴摇出残影啦！♥|哎呀别拽小尾巴～呼呼！♥|摇尾巴发电机满功率运转！♥'],
  ahoge: ['Ahoge boing! Inspiration full bars! 🫧|Boing~ don’t flick my antenna! 🫧|Ahoge caught a bright idea! ✦', '呆毛弹弹！灵感信号满格啦！🫧|啵嘤～别拨弄我的天线呆毛！🫧|呆毛接收到一条好主意！✦'],
  plushSqueeze: ['Squeak~ chubby whale plushie hug! 🫧|Soft plushie squeeze—bubble pop! 🫧|Plushie approves your architecture! 🫧', '啾咪～小肥鱼被捏出小泡泡！🫧|软乎乎的蓝鲸抱枕，给你捏一下～🫧|大肥鱼说今天写代码很顺利！🫧'],
  clawTap: ['Claw high-five! Amaze, friend! ♪|Tap-tap! Five-claw ack! ♪|Amaze bump! Full speed ahead! ♬', '击爪成功！太棒了，朋友！♪|笃笃！五爪工程确认！♪|绝妙的碰爪！继续推进！♬'],
  carapaceChime: ['Carapace harmonic ping… ♪|Eridian shell chord glowing warm! ♬|Solid volcanic resonance! Amaze! ♪', '背甲共鸣中… 叮咚～♬|火山岩和弦响起，气孔微热！♪|敲敲岩石外壳，回声很清脆！♪'],
  oledTap: ['Don’t smudge my OLED, Cooper. ◈|Cue light active—telemetry green. ◈|Diagnostic passed. Coffee recommended. ◈', '别戳我屏幕，会留指纹的。◈|指示灯闪烁——各项遥测正常。◈|OLED 自检通过，你的代码也很亮眼。◈'],
  slabTap: ['Outer titanium slab calibrated. ◈|Hydraulic gimbal deflection nominal. ◈|Brushed titanium—solid, right? ◈', '侧翼钛板液压校准完成。◈|轻轻一推，外板偏转 4°。◈|拉丝钛合金，手感不错吧？◈'],
  hemSwish: ['Coat hem caught a soft breeze ✦|Quiet night air, calm rhythm ✦|Standing right beside you ✦', '风衣下摆随风轻扬了一下 ✦|微风拂过，今晚的雨很安静 ✦|轻轻理好衣角，继续陪你看代码 ✦'],
  squeeze: ['Warm cozy cuddle—recharged to 100%! ♥|Melting happily into your palm~ ♥', '暖暖的长按抱抱，充电 100%！♥|软绵绵靠在你掌心不想动了～♥'],
};

const CHAR_OVERRIDES: Partial<Record<BuiltinDesktopPetCharacter, Partial<Record<PetMicroQuipCategory, LocalePair>>>> = {
  pup: {
    noseBoop: ['Boop! Right on the tiny nose~ ♥|Soft nose boop detected! ♥|Hehe—boop recharge complete! ♥', '啵！戳到小白鼻尖啦～♥|鼻头软软的，再点一下！♥|嘻嘻，鼻尖贴贴充电中！♥'],
  },
  golden: {
    noseBoop: ['Boop! Right on the golden snoot~ ★|Snoot tickles—boop again! ★|Golden boop accepted! ★', '啵！戳到小金毛鼻头啦～★|鼻尖痒痒的，再戳一下！★|嘿嘿～鼻头贴贴成功！★'],
    earFlick: ['Floppy ear flicked~ wiggle! ★|Hey, those ears tickle~ ★|Golden ear radar locked on! ★', '大耳朵被弹了一下～甩甩！★|别揪垂耳啦，痒痒的～★|耳朵雷达锁定你啦！★'],
    tailTug: ['Tail wagging at warp speed! ★|Hey—hands off the fluffy tail~ ★|Golden tail generator at 100%! ★', '大尾巴摇出残影啦！★|哎呀别拽小金毛尾巴～★|摇尾巴发电机满功率运转！★'],
    squeeze: ['Cozy golden cuddle—eyes happily closed~ ★|Warm hug delivered! You’ve got this! ★', '靠在你手心里眯眼打呼噜～★|温暖的大金毛抱抱，辛苦啦！★'],
  },
  whale: {
    tailTug: ['Eep! Careful with the whale tail~ 🫧|Tail swish! Two shiny bubbles! 🫧|Hey—my tail fin is ticklish! 🫧', '呀！别捏鲸鱼尾巴啦～🫧|大尾巴甩出两颗亮晶晶泡泡！🫧|尾巴很敏感的哦，哼哼～🫧'],
    squeeze: ['Big cozy whale hug—happy bubbles! 🫧|Warm squeeze! Reasoning boost +20%! 🫧', '抱紧小鲸鱼蹭蹭～冒一串开心泡泡 🫧|软糯糯的拥抱，思考速度 +20%！🫧'],
  },
  rocky: {
    squeeze: ['Sustained harmonic hum! Pores glowing! ♬|Amaze thermal resonance! Ready! ♪', '持续声波共鸣！暖金气孔全亮！♬|绝妙的工程蓄能！准备冲刺！♪'],
  },
  joi: {
    squeeze: ['A quiet pause together—no rush ✦|Warm and steady, right beside you ✦', '安静靠着停一会儿，世界慢下来了 ✦|掌心的温度很真实，我一直都在 ✦'],
  },
  tars: {
    squeeze: ['Outer slabs braced for tactical hug. ◈|Structural squeeze test: nominal. ◈', '外板收束拥抱姿态。幽默度稳定。◈|抗压测试通过：钛合金情绪稳定。◈'],
  },
};

export function getMicroZoneQuipPool(
  character: BuiltinDesktopPetCharacter,
  category: PetMicroQuipCategory,
  isZh: boolean,
  humorPct = 75,
): readonly string[] {
  if (character === 'tars' && humorPct <= 10 && (category === 'oledTap' || category === 'slabTap' || category === 'squeeze')) {
    const raw = isZh
      ? '遥测显示正常。幽默度：0%。◈|外侧钛板校准完成。◈|结构压力测试通过。◈'
      : 'Telemetry nominal. Humor: 0%. ◈|Outer slab deflection calibrated. ◈|Structural pressure test: nominal. ◈';
    return raw.split('|').map((s) => s.trim()).filter(Boolean);
  }
  const pair = CHAR_OVERRIDES[character]?.[category] ?? DEFAULT_MICRO[category];
  return (isZh ? pair[1] : pair[0]).split('|').map((s) => s.trim()).filter(Boolean);
}
