import {
  buildSpeechTimeline, sampleSpeechFrame, shouldShowTalkSprite,
} from './pet-lip-sync.js';
import { defaultPoseForCompanion } from './pet-pose-map.js';
import {
  getVectorCompanionChime, getVectorCompanionComboQuip, getVectorCompanionEmote, getVectorCompanionQuip,
  type VectorCompanionId,
} from './vector-companions.js';

export const STAGE_PLAY_CSS = `
@keyframes oasisDance{0%,100%{transform:none}18%{transform:translate(-5px,-10px) rotate(-7deg)}42%{transform:translate(5px,-11px) rotate(7deg)}66%{transform:translate(-4px,-9px) rotate(-5deg)}84%{transform:translate(4px,-6px) rotate(4deg)}}
@keyframes oasisStartle{0%,100%{transform:none}25%{transform:translateY(-6px) rotate(-6deg)}55%{transform:translateY(-3px) rotate(6deg)}80%{transform:translateY(-1px) rotate(-3deg)}}
@keyframes oasisSpeakNod{0%,100%{transform:none}40%{transform:translateY(-2.4px) scale(.988,1.022)}75%{transform:translateY(-.6px) rotate(1.4deg)}}
@keyframes oasisLsEmote{0%{opacity:0;transform:translate(-50%,2px) scale(.65)}24%{opacity:1;transform:translate(-50%,-10px) scale(1.08)}100%{opacity:0;transform:translate(-50%,-24px) scale(.9)}}
.oasis-anim-dance{animation:oasisDance 1.35s cubic-bezier(.22,1,.36,1)}
.oasis-anim-startle{animation:oasisStartle .46s cubic-bezier(.22,1,.36,1)}
.oasis-ls-actor[data-speaking="1"] .oasis-ls-hop{animation:oasisSpeakNod .26s ease-in-out infinite}
.oasis-ls-emote{position:absolute;left:50%;top:-6px;z-index:5;pointer-events:none;font-size:13px;line-height:1;font-weight:700;text-shadow:0 1px 5px rgba(0,0,0,.35);animation:oasisLsEmote .64s cubic-bezier(.16,1,.3,1) forwards}
@media (prefers-reduced-motion:reduce){.oasis-anim-dance,.oasis-anim-startle,.oasis-ls-emote,.oasis-ls-actor[data-speaking="1"] .oasis-ls-hop{animation:none!important}}
`;

const ZONE_Q: Record<VectorCompanionId, readonly [string, string, string, string]> = {
  pup: ['Ears melting~ ♥', '摸头耳朵融化～ ♥', 'Ticklish paws! ♥', '肚皮好痒呀！♥'],
  golden: ['Soft head pat~ ★', '温柔摸摸头～ ★', 'Golden belly flop! ★', '小金毛露肚皮！★'],
  whale: ['Ahoge bouncing~ 🫧', '呆毛翘起来啦～ 🫧', 'Not after rice! 🍚', '刚干饭别戳肚皮 🍚'],
  rocky: ['Tap carapace! ♪', '轻敲背甲！♪', 'Five-leg tickle! ♬', '挠五条腿啦！♬'],
  joi: ['Warm hand on my hair ✦', '轻抚发梢好温柔 ✦', 'Careful—tickles! ✦', '小心——有点痒呢 ✦'],
  tars: ['Chassis nominal ◈', '钛壳轻拍正常 ◈', 'Slightly ticklish ◈', '液压有点怕痒 ◈'],
  claude: ['Easy on the glasses~ ✳', '轻点碰眼镜呀～ ✳', 'Careful—warm tea! ✳', '小心别碰洒红茶啦！✳'],
  gemini: ['Twin ribbons twinkling! ✦', '双星发带闪闪发亮！✦', 'Prism resonance~ ✦', '星棱镜共振啦～ ✦'],
  chatgpt: ['Don’t poke my horns~ ❖', '别乱戳龙角呀～ ❖', 'Careful—emerald orb! ❖', '小心翡翠能量球！❖'],
  grok: ['Hands off the ribbons! ⚡', '别扯我的双马尾！⚡', 'Hey—watch the blazer! ⚡', '喂——别碰制服啦！⚡'],
};
const TRICK_Q: Record<Exclude<VectorCompanionId, 'tars'>, readonly [string, string, string, string]> = {
  rocky: ['oasis-anim-dance', '👊', 'Fist my bump! Amaze! ♬', '超绝碰拳！太棒了！♬'],
  whale: ['oasis-anim-dance', '🍚', 'Bubble fountain & rice! 🫧', '泡泡喷泉 & 白米饭！🫧'],
  joi: ['oasis-anim-levitate', '✦', 'Evening rain walk ✦', '雨夜同行 ✦'],
  pup: ['oasis-anim-dance', '🦴', 'Biscuit fetch! ♥', '叼骨头冲刺！♥'],
  golden: ['oasis-anim-dance', '🎾', 'Tennis catch! ★', '稳稳接网球！★'],
  claude: ['oasis-anim-levitate', '✳', 'Surgical diff audit! ✳', '精准审阅 Diff 完成！✳'],
  gemini: ['oasis-anim-levitate', '✦', 'Twin-star prism beam! ✦', '双子星棱镜流光！✦'],
  chatgpt: ['oasis-anim-dance', '❖', '3-step dragon roadmap! ❖', '白龙三步方案就绪！❖'],
  grok: ['oasis-anim-dance', '⚡', 'Zero-filter speedrun! ⚡', '毒舌极速吐槽开启！⚡'],
};

export type StageClickZone = 'head' | 'belly' | 'body';

export function detectStageClickZone(actor: HTMLElement, clientY?: number): StageClickZone {
  if (typeof clientY !== 'number' || !Number.isFinite(clientY)) return 'body';
  const rect = actor.getBoundingClientRect();
  if (rect.height <= 0) return 'body';
  const frac = (clientY - rect.top) / rect.height;
  return frac <= 0.42 ? 'head' : frac >= 0.56 ? 'belly' : 'body';
}

export function buildHuddleOverrides(squadLen: number, leaderIdx: number, center = 50): Record<number, { xPct: number; flip: boolean }> {
  const gap = Math.min(14, 82 / Math.max(1, squadLen - 1));
  const out: Record<number, { xPct: number; flip: boolean }> = { [leaderIdx]: { xPct: center, flip: false } };
  let rank = 1;
  for (let i = 0; i < squadLen; i++) {
    if (i === leaderIdx) continue;
    const tx = Math.max(8, Math.min(92, center + (rank % 2 === 1 ? -1 : 1) * gap * Math.ceil(rank / 2)));
    out[i] = { xPct: tx, flip: tx > center };
    rank++;
  }
  return out;
}

export function playActorAnim(actor: HTMLElement | undefined, cls: string): void {
  const hop = actor?.querySelector('.oasis-ls-hop') as HTMLElement | null;
  if (!hop) return;
  hop.classList.remove('oasis-anim-hop', 'oasis-anim-shimmy', 'oasis-anim-levitate', 'oasis-anim-highfive', 'oasis-anim-dance', 'oasis-anim-startle');
  void hop.offsetWidth; hop.classList.add(cls);
}

export function spawnStageEmote(doc: Document, actor: HTMLElement | undefined, glyph: string): void {
  const hop = actor?.querySelector('.oasis-ls-hop');
  if (!hop || !glyph) return;
  const el = doc.createElement('span');
  el.className = 'oasis-ls-emote';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = glyph;
  hop.appendChild(el);
  const tid = setTimeout(() => { el.remove(); }, 680);
  (tid as unknown as { unref?: () => void }).unref?.();
}

export class StagePlayTracker {
  private tarsHumorIdx = 2;
  private completionStreak = 0;
  private lastCompletionAt = 0;
  private hadError = false;
  private lastRubX = 0;
  private lastRubDir = 0;
  private rubRev = 0;
  private lastRubAt = 0;
  private lastRubEmitAt = 0;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private speechActor: HTMLElement | null = null;
  private restoreMouth?: () => void;

  stopSpeech(): void {
    if (this.speechTimer !== null) { clearTimeout(this.speechTimer); this.speechTimer = null; }
    this.speechActor?.removeAttribute('data-speaking');
    this.restoreMouth?.();
    this.restoreMouth = undefined;
    this.speechActor = null;
  }

  startSpeech(actor: HTMLElement | undefined, id: VectorCompanionId, text: string, durationMs: number, talkHref?: string): void {
    this.stopSpeech();
    if (!actor || !text.trim()) return;
    const timeline = buildSpeechTimeline(text, id, Math.min(2800, Math.round(durationMs * 0.85)));
    if (timeline.totalMs <= 0) return;
    const pose = actor.getAttribute('data-portrait');
    const base = actor.querySelector('svg image')?.getAttribute('href');
    // Continue across a redraw of the same portrait, but never overwrite a
    // replacement costume, character or image when the old speech ends.
    const mouth = base && talkHref && pose === defaultPoseForCompanion(id)
      ? (open: boolean) => {
          if (actor.getAttribute('data-vector') !== id || actor.getAttribute('data-portrait') !== pose) return;
          const image = actor.querySelector('svg image');
          if (!image) return;
          const previous = image.getAttribute('href');
          const next = open ? talkHref : base;
          if ((previous === base || previous === talkHref) && previous !== next) image.setAttribute('href', next);
        }
      : undefined;
    this.speechActor = actor;
    if (mouth) this.restoreMouth = () => mouth(false);
    actor.setAttribute('data-speaking', '1');
    const t0 = Date.now();
    const step = () => {
      this.speechTimer = null;
      const elapsed = Date.now() - t0;
      if (elapsed >= timeline.totalMs) { this.stopSpeech(); return; }
      if (mouth && pose) mouth(shouldShowTalkSprite(id, pose, sampleSpeechFrame(timeline, elapsed)));
      if (this.speechActor === actor) {
        this.speechTimer = setTimeout(step, 65);
        (this.speechTimer as unknown as { unref?: () => void }).unref?.();
      }
    };
    this.speechTimer = setTimeout(step, 65);
    (this.speechTimer as unknown as { unref?: () => void }).unref?.();
  }

  idleMicroBeat(id: VectorCompanionId): { anim: string; emote: string } {
    return id === 'joi' || id === 'gemini' || id === 'claude' ? { anim: 'oasis-anim-levitate', emote: getVectorCompanionEmote(id) }
      : id === 'tars' || id === 'rocky' ? { anim: 'oasis-anim-shimmy', emote: id === 'rocky' ? '♪' : '◈' }
      : { anim: 'oasis-anim-hop', emote: getVectorCompanionEmote(id) };
  }

  clickReaction(id: VectorCompanionId, pokeCount: number, zone: StageClickZone, locale?: string) {
    const isZh = typeof locale === 'string' && /^zh\b/i.test(locale), combo = pokeCount % 5 === 0;
    const anim = id === 'rocky' || id === 'tars' ? 'oasis-anim-shimmy' : id === 'joi' ? 'oasis-anim-levitate' : 'oasis-anim-hop';
    const emote = zone === 'head' ? (id === 'whale' ? '🫧' : '♥') : zone === 'belly' ? '✦' : getVectorCompanionEmote(id);
    const z = ZONE_Q[id];
    const quip = combo ? getVectorCompanionComboQuip(id, locale)
      : zone === 'head' ? z[isZh ? 1 : 0]
      : zone === 'belly' ? z[isZh ? 3 : 2]
      : getVectorCompanionQuip(id, 'poke', locale, pokeCount);
    return { anim, emote, quip, combo, notes: getVectorCompanionChime(id, combo) };
  }

  soloTrick(id: VectorCompanionId, locale?: string) {
    const isZh = typeof locale === 'string' && /^zh\b/i.test(locale);
    if (id === 'tars') {
      const steps = [0, 60, 75, 90, 100] as const;
      this.tarsHumorIdx = (this.tarsHumorIdx + 1) % steps.length;
      const pct = steps[this.tarsHumorIdx]!;
      return {
        anim: pct === 100 ? 'oasis-anim-dance' : 'oasis-anim-shimmy',
        emote: `${pct}%`,
        quip: isZh ? `TARS 幽默度 → ${pct}%！◈` : `TARS Humor → ${pct}%! ◈`,
        notes: getVectorCompanionChime('tars', pct >= 90),
      };
    }
    const [anim, emote, en, zh] = TRICK_Q[id];
    return { anim, emote, quip: isZh ? zh : en, notes: getVectorCompanionChime(id, true) };
  }

  hoverRub(id: VectorCompanionId, actor: HTMLElement, clientX: number, clientY: number, locale?: string) {
    const rect = actor.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ny = (clientY - rect.top) / rect.height;
    if (ny > 0.52) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const now = Date.now();
    if (now - this.lastRubAt > 480) { this.rubRev = 0; this.lastRubDir = 0; this.lastRubX = nx; this.lastRubAt = now; return null; }
    const dx = nx - this.lastRubX;
    if (Math.abs(dx) < 0.16) return null;
    const dir = dx > 0 ? 1 : -1;
    if (this.lastRubDir !== 0 && dir !== this.lastRubDir) this.rubRev += 1;
    this.lastRubDir = dir; this.lastRubX = nx; this.lastRubAt = now;
    if (this.rubRev >= 3 && now - this.lastRubEmitAt >= 2600) {
      this.rubRev = 0; this.lastRubEmitAt = now;
      const isZh = typeof locale === 'string' && /^zh\b/i.test(locale);
      return {
        anim: 'oasis-anim-shimmy',
        emote: id === 'whale' ? '🫧' : '♥',
        quip: isZh ? '呼噜呼噜～摸头超舒服！' : 'Purr purr~ lovely head rubs!',
        notes: getVectorCompanionChime(id, false),
      };
    }
    return null;
  }

  hookAnim(mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle'): string | null {
    const now = Date.now();
    if (mood === 'error') { this.hadError = true; this.completionStreak = 0; return 'oasis-anim-startle'; }
    if (mood === 'happy') {
      const recovered = this.hadError;
      this.hadError = false;
      this.completionStreak = now - this.lastCompletionAt <= 180_000 ? this.completionStreak + 1 : 1;
      this.lastCompletionAt = now;
      return recovered || this.completionStreak >= 3 ? 'oasis-anim-dance' : 'oasis-anim-hop';
    }
    return null;
  }
}
