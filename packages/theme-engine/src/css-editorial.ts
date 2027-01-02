import { clamp, hexToOklch, normalizeHue, oklchToHex, parseHexColor, rgbToHex, solveDualContrastOklch } from './oklch.js';
import type { GeneratedThemeTokens, ProseAccent, SurfaceStyle, SyntaxTokens, UserBubbleStyle } from './types.js';

export interface ProseAccentTokens {
  readonly codeInk: string;
  readonly thoughtInk: string;
  readonly headingTint: string;
  readonly markerInk: string;
  readonly railEnd: string;
}

function hueDist(a: number, b: number): number {
  const d = Math.abs(normalizeHue(a) - normalizeHue(b));
  return d > 180 ? 360 - d : d;
}

function mixHexSrgb(hexA: string, weightA: number, hexB: string): string {
  const a = parseHexColor(hexA), b = parseHexColor(hexB), w = clamp(weightA, 0, 1);
  return rgbToHex({
    r: Math.round(a.r * w + b.r * (1 - w)),
    g: Math.round(a.g * w + b.g * (1 - w)),
    b: Math.round(a.b * w + b.b * (1 - w)),
  });
}

function worstCodeChipBg(isDark: boolean, s1: string, fg: string, primary: string, pillBg: string): string {
  if (!isDark) return mixHexSrgb('#ffffff', 0.80, s1);
  const flatBase = mixHexSrgb(fg, 0.052, s1);
  const flatChip = mixHexSrgb(primary, 0.035, flatBase);
  const layeredBase = /^#[0-9a-f]{6}$/i.test(pillBg) ? pillBg : mixHexSrgb(fg, 0.06, s1);
  const layeredChip = mixHexSrgb(primary, 0.045, layeredBase);
  return hexToOklch(flatChip).l >= hexToOklch(layeredChip).l ? flatChip : layeredChip;
}

/**
 * Solves APCA (`|Lc| >= 65`) + WCAG (`>= 4.6:1`) guaranteed dual-tone prose tokens across all 56
 * theme variants, preserving monochrome silver-slate discipline on `monolith`/`titanium` and
 * preventing single-hue collapse when `primary` and `syn.keyword` share a hue.
 */
export function solveProseAccentTokens(
  tokens: GeneratedThemeTokens,
  syn: SyntaxTokens,
  weekColor: string,
  proseAccent: ProseAccent = 'balanced',
): ProseAccentTokens {
  const isDark = tokens.mode === 'dark';
  const pref: 'lighter' | 'darker' = isDark ? 'lighter' : 'darker';
  const s1 = tokens.surfaces.s1;
  const okP = hexToOklch(tokens.accent.primary);
  const okKw = hexToOklch(syn.keyword);
  const okType = hexToOklch(syn.type);
  const okNum = hexToOklch(syn.number);
  const okFg = hexToOklch(tokens.inks.foreground);
  const okMut = hexToOklch(tokens.inks.mutedForeground);
  const isMono = okP.c < 0.055;
  const isEd = proseAccent === 'editorial';
  const chipBg = worstCodeChipBg(isDark, s1, tokens.inks.foreground, tokens.accent.primary, tokens.interactions.pillBg);

  // Dual-tone gradient end-stop: monochrome silver step, native keyword when distinct, else distinct curated accent.
  const railEnd = isMono
    ? oklchToHex({
      l: isDark ? clamp(okP.l - 0.16, 0.56, 0.72) : clamp(okP.l + 0.16, 0.46, 0.62),
      c: clamp(okP.c * 0.78, 0.012, 0.036),
      h: normalizeHue(okP.h + 10),
    })
    : hueDist(okP.h, okKw.h) >= 24
      ? syn.keyword
      : ([syn.type, syn.string, syn.fn].find((hex) => hueDist(okP.h, hexToOklch(hex).h) >= 28) ?? weekColor);

  // Jewel inline-code ink: glacial/mineral secondary jewel hue on chromatic themes, crisp ice-silver on monochrome.
  const jewelCand = isMono ? okP : (hueDist(okP.h, okType.h) >= 12 ? okType : hexToOklch(syn.string));
  const edHue = isMono ? okP.h : (hueDist(okP.h, okKw.h) >= 24 ? okKw.h : jewelCand.h);
  const codeInk = solveDualContrastOklch(chipBg, {
    l: isDark ? clamp(okFg.l - (isEd ? 0.06 : 0.04), 0.76, 0.90) : clamp(okFg.l + (isEd ? 0.18 : 0.15), 0.30, 0.45),
    c: isMono
      ? clamp(okP.c * (isEd ? 1.12 : 0.95), 0.018, 0.048)
      : clamp((isEd ? Math.max(jewelCand.c, okP.c) * 0.78 : jewelCand.c * 0.68), 0.052, isEd ? 0.125 : 0.102),
    h: isEd ? edHue : jewelCand.h,
  }, isEd ? 4.6 : 5.0, isEd ? 66 : 68, pref);

  // Cool-warm counterpoint for cursive thinking metadata (`Worked for 1m`): warm amber/champagne on cool themes, cool mineral on warm themes.
  const warmDistinct = hueDist(okP.h, okNum.h) >= 26 ? okNum : okType;
  const thoughtInk = solveDualContrastOklch(s1, {
    l: isDark ? clamp(okMut.l + 0.08, 0.70, 0.80) : clamp(okMut.l - 0.03, 0.38, 0.48),
    c: isMono ? clamp(okP.c * 0.48, 0.008, 0.022) : clamp(Math.min(warmDistinct.c * 0.38, 0.052), 0.022, isEd ? 0.052 : 0.042),
    h: isMono ? okP.h : warmDistinct.h,
  }, 4.6, 65, pref);

  const headingTint = solveDualContrastOklch(s1, {
    l: isDark ? clamp(okFg.l + (isEd ? -0.01 : 0.02), 0.88, 0.97) : clamp(okFg.l + (isEd ? 0.06 : 0.02), 0.18, 0.32),
    c: isMono
      ? clamp(okP.c * (isEd ? 0.85 : 0.48), 0.008, 0.036)
      : clamp(okP.c * (isEd ? 0.48 : 0.24), 0.016, isEd ? 0.078 : 0.042),
    h: okP.h,
  }, isEd ? 6.2 : 7.2, isEd ? 76 : 82, pref);

  const markerInk = solveDualContrastOklch(s1, {
    l: isDark ? clamp(okP.l, 0.72, 0.84) : clamp(okP.l, 0.35, 0.48),
    c: isMono
      ? clamp(okP.c * (isEd ? 1.05 : 0.90), 0.018, 0.046)
      : clamp(okP.c * (isEd ? 0.94 : 0.78), 0.045, isEd ? 0.140 : 0.115),
    h: okP.h,
  }, 4.6, 65, pref);

  return { codeInk, thoughtInk, headingTint, markerInk, railEnd };
}

const PROSE_SCOPE = ':is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"])';
const HEADING_SCOPE = ':is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],.markdown-body,.prose)';
const INLINE_CODE_SCOPE = ':is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="user-message-bubble"],.markdown-body,.prose) :not(pre):not(.shiki):not(.hljs):not([data-language])>code:not(pre code)';
const THOUGHT_SCOPE = '[data-testid="conversation-view"] [data-oasis-cursive="1"]:not(.codicon):not([class*="codicon-"]):not(svg):not(svg *)';

const BUBBLE_SEL = ':is([data-testid="user-message-bubble"],.agy-user-bubble)';

/**
 * Architectural 5-style User Chat Bubble system (`editorial` | `rail` | `plinth` | `etched` | `plain`), decoupled from
 * `proseAccent` so the user's chosen silhouette works cleanly across Flat, Layered, Light & Dark:
 * - `editorial` (default — Zed × Ghostty): de-bubbled borderless quiet canvas wash + fading 1px top drafting rule.
 * - `rail` (classic Oasis Left Rail): flush-left 2px dual-tone vertical accent rail (`0 8px 8px 0`) echoing sidebar & blockquote rails.
 * - `plinth` (Linear × Dieter Rams): pure solid matte tonal step + 1px anodized hairline + 1px overhead top-bevel catchlight.
 * - `etched` (Apple × Leica): 98% zero-cast neutral matte ceramic + inset 1px micro-etched groove + surgical 28% top-edge optical filament.
 * - `plain` (classic unadorned): pure undecorated flat matte bubble with zero borders, rails, gradients, or shadows.
 */
export function buildUserBubbleCss(
  rootSel: string,
  isDark: boolean,
  style: UserBubbleStyle | 'prism' | 'spine' | 'matte' = 'editorial',
  surfaceStyle: SurfaceStyle = 'layered',
  userBubbleTint = true,
  customBubbleTint = false,
): string {
  const R = `${rootSel}[data-oasis-theme]`;
  const isFlat = surfaceStyle === 'flat';
  const rLg = 'var(--oasis-r-lg,10px)';
  const radius = isFlat ? '10px' : rLg;
  const resolved: UserBubbleStyle = style === 'rail' || style === 'spine'
    ? 'rail'
    : style === 'plinth'
      ? 'plinth'
      : style === 'etched'
        ? 'etched'
        : style === 'plain' || style === 'matte'
          ? 'plain'
          : 'editorial';
  const tr = 'transition:background-color var(--oasis-dur-press,120ms) var(--oasis-ease),border-color var(--oasis-dur-press,120ms) var(--oasis-ease),box-shadow var(--oasis-dur-press,120ms) var(--oasis-ease)';

  if (resolved === 'plain') {
    const bg = isFlat
      ? (userBubbleTint
        ? `color-mix(in srgb,var(--primary) ${isDark ? '6.5%' : '5.8%'},color-mix(in srgb,var(--foreground) ${isDark ? '3.4%' : '2.8%'},var(--oasis-s1)))`
        : `color-mix(in srgb,var(--foreground) ${isDark ? '6.8%' : '5.2%'},var(--oasis-s1))`)
      : (userBubbleTint && isDark ? 'color-mix(in srgb,var(--primary) 6%,var(--oasis-bubble-bg))' : 'var(--oasis-bubble-bg)');
    const border = isFlat ? 'border:0!important;' : 'border:1px solid var(--oasis-b1)!important;';
    const shadow = isFlat || surfaceStyle === 'hairline' ? 'box-shadow:none!important;' : 'box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important;';
    return `${R} ${BUBBLE_SEL}{background-color:${bg}!important;background-image:none!important;${border}border-radius:${radius}!important;${shadow}${tr}}`;
  }

  if (resolved === 'rail') {
    const bg = isFlat
      ? (userBubbleTint
        ? `color-mix(in srgb,var(--primary) ${isDark ? '6.5%' : '5.8%'},color-mix(in srgb,var(--foreground) ${isDark ? '3.4%' : '2.8%'},var(--oasis-s1)))`
        : `color-mix(in srgb,var(--foreground) ${isDark ? '4.2%' : '3.2%'},var(--oasis-s1))`)
      : (userBubbleTint
        ? `color-mix(in srgb,var(--primary) ${isDark ? '6%' : '5%'},var(--oasis-bubble-bg))`
        : 'var(--oasis-bubble-bg)');
    const hoverBg = isFlat
      ? (userBubbleTint
        ? `color-mix(in srgb,var(--primary) ${isDark ? '8.2%' : '7.4%'},color-mix(in srgb,var(--foreground) ${isDark ? '4.4%' : '3.6%'},var(--oasis-s1)))`
        : `color-mix(in srgb,var(--foreground) ${isDark ? '5.4%' : '4.2%'},var(--oasis-s1))`)
      : (userBubbleTint
        ? `color-mix(in srgb,var(--primary) ${isDark ? '7.8%' : '6.8%'},var(--oasis-bubble-bg))`
        : `color-mix(in srgb,var(--foreground) ${isDark ? '4%' : '3%'},var(--oasis-bubble-bg))`);
    const railGrad = userBubbleTint
      ? `linear-gradient(180deg,color-mix(in srgb,var(--primary) ${isDark ? '88%' : '82%'},transparent) 0%,color-mix(in srgb,var(--oasis-rail-end) ${isDark ? '72%' : '64%'},transparent) 100%)`
      : `linear-gradient(180deg,color-mix(in srgb,var(--foreground) ${isDark ? '38%' : '30%'},transparent) 0%,color-mix(in srgb,var(--foreground) ${isDark ? '18%' : '14%'},transparent) 100%)`;
    const border = isFlat ? 'border:0!important;' : 'border:1px solid var(--oasis-b1)!important;border-left:0!important;';
    const shadow = isFlat || surfaceStyle === 'hairline' ? 'box-shadow:none!important;' : 'box-shadow:var(--oasis-card-shadow)!important;';
    return [
      `${R} ${BUBBLE_SEL}{background-color:${bg}!important;background-image:${railGrad}!important;background-size:2px 100%!important;background-position:left top!important;background-repeat:no-repeat!important;${border}border-radius:0 8px 8px 0!important;${shadow}${tr}}`,
      `${R} ${BUBBLE_SEL}:hover{background-color:${hoverBg}!important}`,
    ].join('\n');
  }

  if (resolved === 'editorial') {
    const bg = customBubbleTint
      ? 'var(--oasis-bubble-bg)'
      : isDark
        ? (userBubbleTint
          ? 'color-mix(in srgb,var(--oasis-beam-0,var(--primary)) 6.2%,var(--oasis-s2))'
          : 'color-mix(in srgb,var(--foreground) 4.2%,var(--oasis-s1))')
        : (userBubbleTint
          ? 'color-mix(in srgb,var(--oasis-beam-0,var(--primary)) 4.4%,#fff)'
          : 'color-mix(in srgb,#fff 90%,var(--oasis-s1))');
    const wash = isDark
      ? (userBubbleTint
        ? 'linear-gradient(150deg,color-mix(in srgb,var(--oasis-beam-0,var(--primary)) 9%,transparent) 0%,color-mix(in srgb,var(--oasis-beam-1,var(--oasis-rail-end)) 4.5%,transparent) 48%,transparent 100%)'
        : 'linear-gradient(150deg,color-mix(in srgb,var(--foreground) 4%,transparent) 0%,transparent 72%)')
      : (userBubbleTint
        ? 'linear-gradient(150deg,color-mix(in srgb,var(--oasis-beam-0,var(--primary)) 6.5%,transparent) 0%,color-mix(in srgb,var(--oasis-beam-1,var(--oasis-rail-end)) 3%,transparent) 52%,transparent 100%)'
        : 'linear-gradient(150deg,rgba(255,255,255,.72) 0%,transparent 76%)');
    const topRule = userBubbleTint
      ? `linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--oasis-beam-0,var(--primary)) ${isDark ? '62%' : '52%'},transparent) 22%,color-mix(in srgb,var(--oasis-beam-1,var(--oasis-rail-end)) ${isDark ? '44%' : '36%'},transparent) 58%,transparent 96%)`
      : `linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--foreground) ${isDark ? '26%' : '20%'},transparent) 34%,transparent 92%)`;
    const isHairline = surfaceStyle === 'hairline';
    const drop = isFlat || isHairline ? '' : (isDark ? ',0 6px 18px -11px rgba(0,0,0,.48)' : ',0 4px 14px -8px rgba(15,23,42,.10)');
    const hoverDrop = isFlat || isHairline ? '' : (isDark ? ',0 8px 22px -10px rgba(0,0,0,.56)' : ',0 6px 18px -8px rgba(15,23,42,.13)');
    const rim = isHairline
      ? 'none'
      : isDark
        ? (userBubbleTint
          ? `inset 0 0 0 1px color-mix(in srgb,var(--primary) 13%,color-mix(in srgb,var(--foreground) 7.5%,transparent))${drop}`
          : `inset 0 0 0 1px color-mix(in srgb,var(--foreground) 9%,transparent)${drop}`)
        : (userBubbleTint
          ? `inset 0 0 0 1px color-mix(in srgb,var(--primary) 14%,color-mix(in srgb,var(--foreground) 7%,transparent))${drop}`
          : `inset 0 0 0 1px color-mix(in srgb,var(--foreground) 8%,transparent)${drop}`);
    const hoverRim = isHairline
      ? 'none'
      : isDark
        ? (userBubbleTint
          ? `inset 0 0 0 1px color-mix(in srgb,var(--primary) 22%,color-mix(in srgb,var(--foreground) 10%,transparent))${hoverDrop}`
          : `inset 0 0 0 1px color-mix(in srgb,var(--foreground) 13%,transparent)${hoverDrop}`)
        : (userBubbleTint
          ? `inset 0 0 0 1px color-mix(in srgb,var(--primary) 22%,color-mix(in srgb,var(--foreground) 10%,transparent))${hoverDrop}`
          : `inset 0 0 0 1px color-mix(in srgb,var(--foreground) 12%,transparent)${hoverDrop}`);
    const border = isHairline ? 'border:1px solid var(--oasis-b1)!important;' : 'border:0!important;';
    const topPos = isHairline ? 'top center' : 'top 1px center';
    return [
      `${R} ${BUBBLE_SEL}{background-color:${bg}!important;background-image:${topRule},${wash}!important;background-size:100% 1px,100% 100%!important;background-position:${topPos},center!important;background-repeat:no-repeat!important;${border}border-radius:12px 12px 4px 12px!important;box-shadow:${rim}!important;${tr}}`,
      `${R} ${BUBBLE_SEL}:hover{box-shadow:${hoverRim}!important}`,
    ].join('\n');
  }

  if (resolved === 'etched') {
    const bg = customBubbleTint
      ? 'var(--oasis-bubble-bg)'
      : isDark
        ? 'color-mix(in srgb,var(--foreground) 4.2%,var(--oasis-s1))'
        : 'color-mix(in srgb,#fff 88%,var(--oasis-s1))';
    const filament = userBubbleTint
      ? `linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--primary) ${isDark ? '74%' : '68%'},transparent) 55%,color-mix(in srgb,var(--primary) ${isDark ? '24%' : '20%'},transparent) 100%)`
      : `linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--foreground) ${isDark ? '34%' : '28%'},transparent) 55%,transparent 100%)`;
    const groove = `inset 0 0 0 1px color-mix(in srgb,var(--foreground) ${isDark ? '7.5%' : '7%'},transparent)`;
    const hoverGroove = `inset 0 0 0 1px color-mix(in srgb,var(--foreground) ${isDark ? '11.5%' : '11%'},transparent)`;
    return [
      `${R} ${BUBBLE_SEL}{background-color:${bg}!important;background-image:${filament}!important;background-size:28% 1px!important;background-position:right 14px top 0!important;background-repeat:no-repeat!important;border:0!important;border-radius:${radius}!important;box-shadow:${groove}!important;${tr}}`,
      `${R} ${BUBBLE_SEL}:hover{box-shadow:${hoverGroove}!important}`,
    ].join('\n');
  }

  // Default: `plinth` — CNC Matte Plinth (pure solid matte tonal step + 1px precision hairline + 1px overhead top-bevel catchlight)
  const bg = customBubbleTint
    ? 'var(--oasis-bubble-bg)'
    : isDark
      ? (userBubbleTint ? 'color-mix(in srgb,var(--primary) 4.2%,var(--oasis-s2))' : 'var(--oasis-s2)')
      : (userBubbleTint ? 'color-mix(in srgb,var(--primary) 2.5%,#fff)' : 'color-mix(in srgb,#fff 92%,var(--oasis-s1))');
  const borderCol = isDark
    ? (userBubbleTint ? 'color-mix(in srgb,var(--primary) 16%,color-mix(in srgb,var(--foreground) 8.5%,transparent))' : 'color-mix(in srgb,var(--foreground) 9.5%,transparent)')
    : (userBubbleTint ? 'color-mix(in srgb,var(--primary) 14%,color-mix(in srgb,var(--foreground) 8%,transparent))' : 'color-mix(in srgb,var(--foreground) 8.5%,transparent)');
  const hoverBorderCol = isDark
    ? (userBubbleTint ? 'color-mix(in srgb,var(--primary) 24%,color-mix(in srgb,var(--foreground) 12%,transparent))' : 'color-mix(in srgb,var(--foreground) 13.5%,transparent)')
    : (userBubbleTint ? 'color-mix(in srgb,var(--primary) 22%,color-mix(in srgb,var(--foreground) 11%,transparent))' : 'color-mix(in srgb,var(--foreground) 12.5%,transparent)');
  const shadow = isDark
    ? 'inset 0 1px 0 color-mix(in srgb,#fff 6.5%,transparent)'
    : 'inset 0 1px 0 rgba(255,255,255,.92),0 1px 2px rgba(15,23,42,.04)';
  const hoverShadow = isDark
    ? 'inset 0 1px 0 color-mix(in srgb,#fff 9.5%,transparent)'
    : 'inset 0 1px 0 rgba(255,255,255,.96),0 2px 6px -2px rgba(15,23,42,.08)';
  return [
    `${R} ${BUBBLE_SEL}{background-color:${bg}!important;background-image:none!important;border:1px solid ${borderCol}!important;border-radius:${radius}!important;box-shadow:${shadow}!important;${tr}}`,
    `${R} ${BUBBLE_SEL}:hover{border-color:${hoverBorderCol}!important;box-shadow:${hoverShadow}!important}`,
  ].join('\n');
}

/**
 * Emits dual-tone editorial prose rules AFTER `THEME_FLAT_CSS` & `buildSpatialGlassCss` so
 * gradient left rails & H1/H2 bottom fades work seamlessly across all 4 surface styles, while
 * `minimal` emits zero rules (100% v2.32.2 parity) and Dark `p, li` never loses 100% luminance.
 */
export function buildProseAccentCss(
  rootSel: string,
  isDark: boolean,
  proseAccent: ProseAccent = 'balanced',
): string {
  if (proseAccent === 'minimal') return '';
  const R = `${rootSel}[data-oasis-theme]`;
  const isEd = proseAccent === 'editorial';
  const [railA1, railA2] = isEd ? ['88%', '76%'] : ['68%', '56%'];
  const [ruleA1, ruleA2] = isEd ? ['62%', '44%'] : ['42%', '28%'];
  const railGrad = `linear-gradient(180deg,color-mix(in srgb,var(--primary) ${railA1},transparent) 0%,color-mix(in srgb,var(--oasis-rail-end) ${railA2},transparent) 100%)`;
  const ruleGrad = `linear-gradient(90deg,color-mix(in srgb,var(--primary) ${ruleA1},transparent) 0%,color-mix(in srgb,var(--oasis-rail-end) ${ruleA2},transparent) 65%,transparent 100%)`;

  const rules: string[] = [
    `${R} ${PROSE_SCOPE} blockquote{border-left:0!important;padding:7px 13px 7px 15px!important;border-radius:0 7px 7px 0!important;background-image:${railGrad}!important;background-size:2px 100%!important;background-position:left top!important;background-repeat:no-repeat!important}`,
    `${R} ${PROSE_SCOPE} :is(h1,h2){color:var(--oasis-heading-tint);border-bottom:0!important;padding-bottom:.30em;background-image:${ruleGrad}!important;background-size:100% 1px!important;background-position:left bottom!important;background-repeat:no-repeat!important}`,
    `${R} ${PROSE_SCOPE} li::marker{color:var(--oasis-marker-ink)}`,
    `${R} :is(.agy-md-table,.md-table-host) th{color:color-mix(in srgb,var(--secondary-foreground) 78%,var(--oasis-marker-ink) 22%)}`,
    `${R}[data-oasis-scheme] ${INLINE_CODE_SCOPE}{color:var(--oasis-code-ink)!important}`,
    `${R} ${THOUGHT_SCOPE}{color:var(--oasis-thought-ink)!important;opacity:1!important}`,
  ];

  if (isEd) {
    const h2Tick = `linear-gradient(180deg,var(--primary) 0%,var(--oasis-rail-end) 100%)`;
    rules.push(
      `${R} ${PROSE_SCOPE} h1{background-size:100% 1.5px!important}`,
      `${R} ${PROSE_SCOPE} h2{padding-left:10px;margin-top:1.45em;background-image:${h2Tick},${ruleGrad}!important;background-size:2px 68%,100% 1px!important;background-position:left 32%,left bottom!important;background-repeat:no-repeat,no-repeat!important}`,
      `${R} ${PROSE_SCOPE} h3{color:var(--oasis-heading-tint)}`,
      `${R} :is(.agy-md-table,.md-table-host) tbody td:first-child{font-weight:500;color:var(--foreground)}`,
    );
    if (isDark) {
      rules.push(`${R} ${PROSE_SCOPE} :is(strong,b){font-weight:600;color:color-mix(in srgb,var(--foreground) 90%,color-mix(in srgb,var(--oasis-thought-ink) 40%,#fff 60%) 10%)}`);
    }
  }
  return rules.join('\n');
}

const DISPLAY_SERIF_STACK = `'Newsreader', ui-serif, 'Charter', 'OasisEditorialCJKSerif', 'Songti SC', 'Hiragino Mincho ProN', 'Noto Serif CJK SC', 'Georgia', serif`;
const DISPLAY_SANS_STACK = `'Inter Display', 'Inter', 'OasisPlexCJK', 'IBM Plex Sans SC', 'SF Pro Display', 'OasisEditorialCJK', -apple-system, 'PingFang SC', sans-serif`;

/** Contrasts display headings (`h1, h2, h3`) against body prose for magazine editorial material hierarchy. */
export function buildEditorialHeadingsCss(
  rootSel: string,
  editorialHeadings?: boolean,
  bodyFontFamily?: string,
): string {
  if (!editorialHeadings) return '';
  const bodyIsSerif = Boolean(bodyFontFamily && /(?:^|,)\s*(?:ui-serif|serif)\s*(?:,|$)/i.test(bodyFontFamily));
  const stack = bodyIsSerif ? DISPLAY_SANS_STACK : DISPLAY_SERIF_STACK;
  const tracking = bodyIsSerif ? '-0.028em' : '-0.022em';
  return `${rootSel} ${HEADING_SCOPE} :is(h1,h2,h3){font-family:${stack}!important;letter-spacing:${tracking};font-weight:600}`;
}
