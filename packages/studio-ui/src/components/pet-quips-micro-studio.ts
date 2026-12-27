import { toZhTw } from '@agy-oasis/i18n/studio';
import type { VectorCompanionId } from '@agy-oasis/sensory-engine';

export type StudioMicroZone =
  | 'noseBoop' | 'earL' | 'earR' | 'tail' | 'ahoge' | 'plushie'
  | 'claw' | 'carapace' | 'oled' | 'slabL' | 'slabR' | 'hem'
  | 'head' | 'belly' | 'body' | 'paw';

const STAGE_HINT: Record<VectorCompanionId, readonly [string, string]> = {
  pup: ['Move to either side and tap a paw, or stroke my head', '移到两侧点爪击掌，来回摸摸头'],
  golden: ['Tap a paw, stroke my head or flick my tail', '点爪击掌，摸摸头或拨拨尾巴'],
  whale: ['Tap my waving hand or flick my tail', '戳戳挥动的手，或拨拨鲸尾'],
  rocky: ['Tap my claw or rub my shell', '点爪碰拳，来回摸摸背甲'],
  joi: ['Tap my hands or brush the hem', '轻碰双手，或拨动衣摆'],
  tars: ['Tap either side or scroll to tune humor', '点两侧的钛板，用滚轮调整幽默度'],
};

export function stageHint(character: VectorCompanionId, isZh: boolean, locale: string) {
  const text = STAGE_HINT[character][isZh ? 1 : 0];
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
  return cv < 0.40 ? 'head' : cv > 0.58 ? 'belly' : 'body';
}

export function studioRubMaxNy(character: VectorCompanionId): number {
  if (character === 'joi') return -0.34;
  if (character === 'whale') return -0.18;
  if (character === 'tars') return 0.12;
  if (character === 'rocky') return 0.18;
  return 0.28;
}

export function pickStudioMicroZoneQuip(
  character: VectorCompanionId, zone: StudioMicroZone, isZh: boolean, locale?: string, humorPct = 75,
): string | null {
  if (zone === 'paw' && character === 'joi') return pick(isZh ? ['你的手好暖。', '我在呢。'] : ['Your hand feels warm.', 'Right here.'], locale);
  if (zone === 'paw') return pick(isZh ? ['击掌成功！再来一次 ✦', '啪！接住啦 ♥'] : ['High five! Again? ✦', 'Got it! ♥'], locale);
  if (zone === 'noseBoop') {
    return character === 'golden'
      ? pick(isZh ? ['啵！戳到小金毛鼻头啦～★', '鼻尖痒痒的，再戳一下！★'] : ['Boop! Right on the golden snoot~ ★', 'Snoot tickles—boop again! ★'], locale)
      : pick(isZh ? ['啵！戳到小白鼻尖啦～♥', '鼻头软软的，再点一下！♥'] : ['Boop! Right on the tiny nose~ ♥', 'Soft nose boop detected! ♥'], locale);
  }
  if (zone === 'earL' || zone === 'earR') {
    return character === 'golden'
      ? pick(isZh ? ['大耳朵被弹了一下～甩甩！★', '别揪垂耳啦，痒痒的～★'] : ['Floppy ear flicked~ wiggle! ★', 'Hey, those ears tickle~ ★'], locale)
      : pick(isZh ? ['耳朵抖抖！捕捉到你啦～♥', '别弹小白耳朵，会害羞的！♥'] : ['Ear twitch! Caught you~ ♥', 'Hey, my ears are ticklish! ♥'], locale);
  }
  if (zone === 'tail') {
    return character === 'whale'
      ? pick(isZh ? ['呀！别捏鲸鱼尾巴啦～🫧', '大尾巴甩出两颗亮晶晶泡泡！🫧'] : ['Eep! Careful with the whale tail~ 🫧', 'Tail swish! Two shiny bubbles! 🫧'], locale)
      : pick(isZh ? ['尾巴摇出残影啦！★', '哎呀别拽小尾巴～呼呼！★'] : ['Tail wagging at warp speed! ★', 'Hey—hands off the fluffy tail~ ★'], locale);
  }
  if (zone === 'ahoge') return pick(isZh ? ['呆毛弹弹！灵感信号满格啦！🫧', '啵嘤～别拨弄我的天线呆毛！🫧'] : ['Ahoge boing! Inspiration full bars! 🫧', 'Boing~ don’t flick my antenna! 🫧'], locale);
  if (zone === 'plushie') return pick(isZh ? ['啾咪～小肥鱼被捏出小泡泡！🫧', '软乎乎的蓝鲸抱枕，给你捏一下～🫧'] : ['Squeak~ chubby whale plushie hug! 🫧', 'Soft plushie squeeze—bubble pop! 🫧'], locale);
  if (zone === 'claw') return pick(isZh ? ['击爪成功！太棒了，朋友！♪', '笃笃！五爪工程确认！♪'] : ['Claw high-five! Amaze, friend! ♪', 'Tap-tap! Five-claw ack! ♪'], locale);
  if (zone === 'carapace') return pick(isZh ? ['背甲共鸣中… 叮咚～♬', '火山岩和弦响起，气孔微热！♪'] : ['Carapace harmonic ping… ♪', 'Eridian shell chord glowing warm! ♬'], locale);
  if (zone === 'oled') return pick(isZh ? [`别戳我屏幕，会留指纹的。幽默度 ${humorPct}% ◈`, `OLED 遥测正常，幽默度 ${humorPct}% ◈`] : [`Don’t smudge my OLED, Cooper. (${humorPct}%) ◈`, `Cue light active—humor ${humorPct}%. ◈`], locale);
  if (zone === 'slabL' || zone === 'slabR') return pick(isZh ? ['侧翼钛板液压校准完成。◈', '轻轻一推，外板偏转 4°。◈'] : ['Outer titanium slab calibrated. ◈', 'Hydraulic gimbal deflection nominal. ◈'], locale);
  if (zone === 'hem') return pick(isZh ? ['风衣下摆随风轻扬了一下 ✦', '微风拂过，今晚的雨很安静 ✦'] : ['Coat hem caught a soft breeze ✦', 'Quiet night air, calm rhythm ✦'], locale);
  return null;
}

export function pickStudioLongSqueezeQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  const m: Record<VectorCompanionId, readonly [string, string]> = {
    pup: ['Squished into a cozy marshmallow loaf~ ♥', '长按揉成糯米团子啦～呼噜呼噜 ♥'],
    golden: ['Cozy golden cuddle—eyes happily closed~ ★', '靠在你手心里眯眼打呼噜～★'],
    whale: ['Big cozy whale hug—happy bubbles! 🫧', '抱紧小鲸鱼蹭蹭～冒一串开心泡泡 🫧'],
    rocky: ['Sustained harmonic hum! Pores glowing! ♬', '持续声波共鸣！暖金气孔全亮！♬'],
    joi: ['A quiet pause together—no rush ✦', '安静靠着停一会儿，世界慢下来了 ✦'],
    tars: ['Outer slabs braced for tactical hug. ◈', '外板收束拥抱姿态。幽默度稳定。◈'],
  };
  return pick([m[character][isZh ? 1 : 0]], locale);
}

export function pickStudioDizzyQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  const m: Record<VectorCompanionId, readonly [string, string]> = {
    pup: ['So dizzy… seeing tiny stars! ♥', '好晕～小白看到三颗小星星啦…♥'],
    golden: ['Whoa, dizzy tail spin! ★', '哎呀晃晕啦～耳朵甩成螺旋桨…★'],
    whale: ['Whirlpool dizzy… bubbles! 🫧', '漩涡里转晕啦～吐泡泡…🫧'],
    rocky: ['Spin! Not amaze! ♪', '旋转！一点也不绝妙！♪'],
    joi: ['Easy—the lights are swaying… ✦', '慢一点，灯影都在晃动了… ✦'],
    tars: ['Centrifuge overload! Slow down, Cooper. ◈', '离心机超速！角加速度超限。◈'],
  };
  return pick([m[character][isZh ? 1 : 0]], locale);
}

export function pickStudioDizzyRecoverQuip(character: VectorCompanionId, isZh: boolean, locale?: string): string {
  const m: Record<VectorCompanionId, readonly [string, string]> = {
    pup: ['Shake-shake! Ears back online! ♥', '甩甩耳朵！小白满血复活啦！♥'],
    golden: ['Big golden shake-off! Steady again~ ★', '甩甩毛毛！又稳稳站好啦～★'],
    whale: ['Pop! Dizzy bubble cleared~ 🫧', '啵！晕晕泡泡破掉啦～🫧'],
    rocky: ['Balance restored! Amaze! ♬', '陀螺仪校准完毕！绝妙！♬'],
    joi: ['A soft blink—everything is still again ✦', '轻轻眨眼，世界又安静下来了 ✦'],
    tars: ['Gyroscope rebooted. Attitude nominal. ◈', '陀螺仪重启完成，姿态正常。◈'],
  };
  return pick([m[character][isZh ? 1 : 0]], locale);
}

export function pickStudioWheelQuip(character: VectorCompanionId, up: boolean, isZh: boolean, locale?: string): string {
  const m: Record<VectorCompanionId, readonly [readonly [string, string], readonly [string, string]]> = {
    pup: [['Perky little hop! Ears up~ ♥', '小白蹦跶一下！耳朵飞起～♥'], ['Cute play-bow stretch~ ♥', '伸个小懒腰，爪爪前伸～♥']],
    golden: [['Golden perked right up! ★', '小金毛精神一振！竖耳！★'], ['Cozy play-bow stretch & wag~ ★', '伸个懒腰摇摇尾巴～★']],
    whale: [['Buoyant float up! Twin bubbles~ 🫧', '向上浮游！吐两颗亮泡泡～🫧'], ['Playful little dive & tail flick! 🫧', '轻轻下潜甩个尾巴！🫧']],
    rocky: [['Ascending Eridian chord! ♪', '音阶上行！叮叮咚～♪'], ['Warm bass resonance! ♬', '低音共鸣！沉稳有力～♬']],
    joi: [['Evening breeze lifts her hair ✦', '晚风轻拂，发梢微微扬起 ✦'], ['Coat hem settles in the breeze ✦', '风衣衣摆轻轻垂落 ✦']],
    tars: [['Telemetry sweep upward ◈', '向上扫描遥测 ◈'], ['Telemetry sweep downward ◈', '向下扫描遥测 ◈']],
  };
  return pick([m[character][up ? 0 : 1][isZh ? 1 : 0]], locale);
}
