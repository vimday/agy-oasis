import { memo } from 'preact/compat';
import { useId } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { normalizeUserBubbleStyle } from '@agy-oasis/protocol/browser';
import { toZhTw } from '@agy-oasis/i18n/studio';
import {
  buildSurfaceGrainDataUri, solveProseAccentTokens,
  type AmbientWash, type ComposerFocusStyle, type GeneratedThemeTokens, type GlassMaterial, type ProseAccent,
  type SurfaceStyle, type SyntaxTokens, type ThemePresetPreviewSwatches, type UserBubbleStyle,
} from '@agy-oasis/theme-engine';
import { OasisMark } from './Icons.js';

// Architectural surface-hierarchy swatch: displays real s0/s1/s2/s3/s4 elevation contrast, accent, and ink clarity.
// Adaptive presets render a refined diagonal Light/Dark split preview showing both crafted polarities at once.
export const ThemeSwatch = memo(function ThemeSwatch({ colors, darkColors, dark, adaptive, flat, selected, tokens }: {
  colors: ThemePresetPreviewSwatches; darkColors?: ThemePresetPreviewSwatches; dark: boolean; adaptive?: boolean; flat?: boolean; selected?: boolean; tokens?: GeneratedThemeTokens;
}) {
  const live = tokens && (adaptive || (tokens.mode === 'dark') === dark) ? tokens : undefined;
  const c = !adaptive && live ? live.surfaces : colors;
  const primary = !adaptive && live ? live.accent.primary : colors.primary;
  const ink = !adaptive && live ? live.inks.foreground : colors.foreground;
  const d = adaptive && darkColors ? darkColors : null;
  const clipId = `oasis-sw-dark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const borderOp = flat ? '0' : '.16';
  const barLow = dark ? '.22' : '.30';
  const barMid = dark ? '.32' : '.40';
  const barHi = dark ? '.42' : '.50';
  const railFill = flat ? c.s1 : c.s0;
  const cardFill = flat ? ink : c.s2;
  const cardOp = flat ? (dark ? '.085' : '.052') : '1';
  const cardFill3 = flat ? ink : c.s3;
  const cardOp3 = flat ? (dark ? '.12' : '.082') : '1';
  return (
    <svg class="oasis-palette-chip" viewBox="0 0 120 50" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
      style={{ background: c.s1 }}>
      {d && <defs><clipPath id={clipId}><polygon points="64,0 120,0 120,50 48,50" /></clipPath></defs>}
      <rect x="0" y="0" width="28" height="50" fill={railFill} />
      <line x1="28" y1="0" x2="28" y2="50" stroke={ink} stroke-opacity={borderOp} stroke-width=".75" />
      {flat && <rect x="0" y="9" width="2.2" height="5.2" fill={primary} />}
      <rect x="6" y="10" width="16" height="3.2" rx="1.6" fill={primary} />
      <rect x="6" y="18" width="13" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <rect x="6" y="24" width="10" height="2.2" rx="1.1" fill={ink} opacity={barLow} />
      <rect x="6" y="30" width="14" height="2.2" rx="1.1" fill={ink} opacity={barLow} />
      <rect x="35" y="7" width="78" height="22" rx="3.5" fill={cardFill} fill-opacity={cardOp} stroke={ink} stroke-opacity={borderOp} stroke-width=".75" />
      {flat && <rect x="35" y="27.2" width="24" height="1.8" fill={primary} />}
      <rect x="41" y="13" width="28" height="3.4" rx="1.7" fill={primary} />
      <rect x="41" y="20" width="44" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <circle cx="98" cy="14.7" r="2.2" fill={c.s4} stroke={ink} stroke-opacity={borderOp} stroke-width=".5" />
      <circle cx="105" cy="14.7" r="2.2" fill={primary} />
      <rect x="35" y="33" width="37" height="11" rx="3" fill={cardFill} fill-opacity={cardOp} stroke={ink} stroke-opacity={borderOp} stroke-width=".7" />
      <rect x="40" y="37.5" width="18" height="2.2" rx="1.1" fill={ink} opacity={barHi} />
      <rect x="76" y="33" width="37" height="11" rx="3" fill={cardFill3} fill-opacity={cardOp3} stroke={ink} stroke-opacity={borderOp} stroke-width=".7" />
      <rect x="81" y="37.5" width="14" height="2.2" rx="1.1" fill={ink} opacity={barMid} />
      <rect x="98" y="37.5" width="10" height="2.2" rx="1.1" fill={primary} opacity=".75" />
      {d && <g clip-path={`url(#${clipId})`}>
        <rect x="0" y="0" width="120" height="50" fill={d.s1} />
        <rect x="35" y="7" width="78" height="22" rx="3.5" fill={flat ? d.foreground : d.s2} fill-opacity={flat ? '.085' : '1'} stroke={d.foreground} stroke-opacity={borderOp} stroke-width=".75" />
        {flat && <rect x="89" y="27.2" width="24" height="1.8" fill={d.primary} />}
        <rect x="41" y="13" width="28" height="3.4" rx="1.7" fill={d.primary} />
        <rect x="41" y="20" width="44" height="2.2" rx="1.1" fill={d.foreground} opacity=".34" />
        <circle cx="98" cy="14.7" r="2.2" fill={d.s4} stroke={d.foreground} stroke-opacity={flat ? '0' : '.18'} stroke-width=".5" />
        <circle cx="105" cy="14.7" r="2.2" fill={d.primary} />
        <rect x="35" y="33" width="37" height="11" rx="3" fill={flat ? d.foreground : d.s2} fill-opacity={flat ? '.085' : '1'} stroke={d.foreground} stroke-opacity={borderOp} stroke-width=".7" />
        <rect x="76" y="33" width="37" height="11" rx="3" fill={flat ? d.foreground : d.s3} fill-opacity={flat ? '.12' : '1'} stroke={d.foreground} stroke-opacity={borderOp} stroke-width=".7" />
        <rect x="81" y="37.5" width="14" height="2.2" rx="1.1" fill={d.foreground} opacity=".34" />
        <rect x="98" y="37.5" width="10" height="2.2" rx="1.1" fill={d.primary} opacity=".88" />
        <line x1="64" y1="0" x2="48" y2="50" stroke={d.foreground} stroke-opacity=".22" stroke-width=".9" />
      </g>}
      {selected && <g>
        <circle cx="14" cy="39" r="6.5" fill={ink} />
        <path d="m11 39 2.2 2.2 3.8-4.4" stroke={c.s0} stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </g>}
    </svg>
  );
});

export function ThemePreview({ name, title, command, tokens, syntax, description, glassMaterial, surfaceStyle, composerFocusStyle, ambientWash, userBubbleTint, userBubbleStyle, italicComments, proseAccent, surfaceGrain, editorialHeadings, bodyFontFamily, zh, zhTw, perimeterRing, controls, compact, flat }: {
  name: string; title: string; command: string; tokens: GeneratedThemeTokens;
  syntax?: SyntaxTokens; description?: string; glassMaterial?: GlassMaterial;
  surfaceStyle?: SurfaceStyle; composerFocusStyle?: ComposerFocusStyle; ambientWash?: AmbientWash;
  userBubbleTint?: boolean; userBubbleStyle?: UserBubbleStyle; italicComments?: boolean; proseAccent?: ProseAccent; surfaceGrain?: boolean; editorialHeadings?: boolean;
  bodyFontFamily?: string; zh?: boolean; zhTw?: boolean; perimeterRing?: boolean;
  controls?: ComponentChildren; compact?: boolean; flat?: boolean;
}) {
  const { surfaces: s, inks, accent, borders, status, contrastReport, beamOrb } = tokens;
  const syn = syntax ?? tokens.syntax;
  const curProse: ProseAccent = proseAccent ?? 'balanced';
  const curBubble: UserBubbleStyle = normalizeUserBubbleStyle(userBubbleStyle) ?? 'editorial';
  const proseTok = curProse === 'minimal' ? null : solveProseAccentTokens(tokens, syn, beamOrb.stops[1], curProse);
  const railEnd = proseTok?.railEnd ?? beamOrb.stops[1];
  const trZh = (str: string) => (zhTw ? toZhTw(str) : str);
  const ratio = contrastReport.foregroundOnS1;
  const lc = Math.round(Math.abs(contrastReport.foregroundOnS1Lc ?? 90));
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';
  const effSurface: SurfaceStyle = surfaceStyle ?? (flat ? 'flat' : 'layered');
  const isFlat = effSurface === 'flat', isHairline = effSurface === 'hairline', isFramed = effSurface === 'framed';
  const glassOp = glassMaterial === 'opaque' ? 100 : glassMaterial === 'subtle' ? 88 : 74;
  const glassBlur = glassMaterial === 'opaque' ? 'none' : glassMaterial === 'subtle' ? 'blur(10px) saturate(125%)' : 'blur(18px) saturate(165%)';
  const isDarkMode = tokens.mode === 'dark';
  const washPct = ambientWash === 'off' ? 0 : ambientWash === 'luminous' ? (isDarkMode ? 10.5 : 7.6) : (isDarkMode ? 6.2 : 4.2);
  const washPct2 = ambientWash === 'off' ? 0 : ambientWash === 'luminous' ? (isDarkMode ? 7.4 : 5.6) : (isDarkMode ? 4.4 : 3.2);
  const washImg = washPct > 0
    ? `radial-gradient(ellipse 68% 82px at 26% 0%, color-mix(in srgb, ${accent.primary} ${washPct}%, transparent), transparent 72%), radial-gradient(ellipse 58% 86px at 82% 100%, color-mix(in srgb, ${syn.fn} ${washPct2}%, transparent), transparent 74%)`
    : '';
  const bgImg = surfaceGrain
    ? (washImg ? `${buildSurfaceGrainDataUri(isDarkMode)}, ${washImg}` : buildSurfaceGrainDataUri(isDarkMode))
    : (washImg || undefined);
  const focusMode: ComposerFocusStyle = composerFocusStyle ?? 'auto';
  const showRing = focusMode === 'ring' || (focusMode === 'auto' && perimeterRing !== false);
  const showLine = focusMode === 'line' || (focusMode === 'auto' && !showRing);
  const dockSheen = !isDarkMode && glassOp < 100 ? 'inset 0 1px 0 rgba(255,255,255,.92), 0 6px 16px -8px rgba(15,23,42,.09)' : '';
  const prismLineBg = showLine ? `linear-gradient(90deg, transparent 6px, ${beamOrb.stops[0]} 12%, ${beamOrb.stops[1]} 38%, ${beamOrb.stops[2]} 66%, ${beamOrb.stops[3]} 88%, transparent calc(100% - 6px))` : undefined;
  const composerShadow = showRing
    ? `0 0 0 1.25px color-mix(in srgb, ${accent.primary} 72%, transparent), 0 0 10px -2px color-mix(in srgb, ${accent.primary} 38%, transparent)${dockSheen ? `, ${dockSheen}` : ''}`
    : (dockSheen || undefined);
  const elevations = (
    <span class="oasis-elevations" style={{ borderColor: isFlat ? 'transparent' : borders.b2 }}>
      {[s.s0, s.s1, s.s2, s.s3, s.s4].map((color, i) => (
        <i key={i} style={{ background: color }} title={`S${i} · ${color}`} />
      ))}
    </span>
  );
  const heading = {
    color: proseTok?.headingTint,
    fontFamily: !editorialHeadings ? undefined : bodyFontFamily && /(?:^|,)\s*(?:ui-serif|serif)\s*(?:,|$)/i.test(bodyFontFamily)
      ? "'Inter Display', 'Inter', 'IBM Plex Sans SC', 'SF Pro Display', -apple-system, 'PingFang SC', sans-serif"
      : "'Newsreader', ui-serif, 'Charter', 'Songti SC', Georgia, serif",
  };
  const italic = italicComments === false ? {} : { fontFamily: 'var(--oasis-font-italic, var(--oasis-mono))', fontStyle: 'italic' };
  const surface = {
    backgroundColor: s.s1, backgroundImage: bgImg, color: inks.foreground, '--preview-line': borders.b1, '--preview-muted': inks.secondaryForeground,
    ...(surfaceGrain ? { backgroundRepeat: washImg ? 'repeat, no-repeat, no-repeat' : 'repeat', backgroundSize: washImg ? '160px 160px, auto, auto' : '160px 160px' } : {}),
  };
  // Keep the specimen constant so an A/B comparison only changes the palette.
  const specimen = (
    <div class="oasis-specimen">
      <span style={{ ...italic, color: proseTok?.thoughtInk ?? inks.mutedForeground }}>{zh ? trZh('审阅中…') : 'Reviewing…'}</span>
      <div>{zh ? <>{trZh('对照两种配色，')}<br />{trZh('检查代码层次。')}</> : <>Compare colors.<br />Check contrast.</>}</div>
      <code style={{ background: isFlat ? `color-mix(in srgb, ${s.s0} 64%, ${s.s1})` : s.s0, borderColor: isFlat ? 'transparent' : isFramed ? borders.b2 : borders.b1 }}>
        <span style={{ color: syn.keyword }}>git </span><span style={{ color: syn.fn }}>diff </span>
        <span style={{ color: syn.string }}>src/ui.ts</span><br />
        <span style={{ color: inks.mutedForeground }}>18  </span>
        <span style={{ color: syn.comment, ...italic }}>// colors</span>
        <span class="oasis-preview-diff" aria-hidden="true">
          <span style={{ color: status.success }}>+14</span><span style={{ color: status.error }}>−3</span>
          {!compact && <span class="oasis-preview-glass" style={{
            marginLeft: 'auto', background: glassOp === 100 ? s.s4 : `color-mix(in srgb, ${s.s4} ${glassOp}%, transparent)`,
            backdropFilter: glassBlur, WebkitBackdropFilter: glassBlur,
            borderColor: borders.b2, color: inks.secondaryForeground,
          }}>⌘K</span>}
        </span>
      </code>
    </div>
  );
  if (compact) return (
    <figure class="oasis-compare-card" aria-label={title + ' · ' + name} style={{
      ...surface,
      borderColor: isFlat ? 'transparent' : isFramed ? borders.b2 : undefined, boxShadow: isFlat ? `inset 0 -2px 0 ${accent.primary}` : undefined,
    }}>
      <figcaption>
        <span>{title}</span>
        <strong style={heading} class="oasis-truncate" title={name}>{name}</strong>
      </figcaption>
      {specimen}
      <span class="oasis-mono" style={{ fontSize: '11px' }} title={`WCAG ${ratio.toFixed(1)}:1 · APCA Lc ${lc}`}>{grade} · Lc {lc}</span>
      {elevations}
      <span class="oasis-compare-accent oasis-mono" style={{ background: accent.primary, color: accent.primaryForeground }}>
        {accent.primary}
      </span>
    </figure>
  );
  return (
    <figure class="oasis-workbench" aria-label={title + ' · ' + name} style={{
      ...surface, '--oasis-accent': accent.primary, borderColor: isFlat ? 'transparent' : isHairline ? borders.b1 : borders.b2,
    }}>
      <div class="oasis-preview-rail" style={{ background: isFlat ? s.s1 : s.s0, color: inks.sidebarForeground, borderRightColor: isFlat ? 'transparent' : isFramed ? borders.b2 : undefined }}>
        <div class="oasis-preview-chrome" aria-hidden="true"><i /><i /><i /></div>
        <span><OasisMark size={16} /> Oasis</span>
        <div class="oasis-preview-nav" aria-hidden="true">
          <div class="oasis-preview-active" style={{
            background: isFlat ? `color-mix(in srgb, ${accent.primary} 10%, ${s.s1})` : s.s2,
            borderRadius: isFlat ? '0 5px 5px 0' : undefined,
            boxShadow: isFlat ? `inset 2px 0 0 ${accent.primary}` : undefined,
          }}>
            <b style={{ background: accent.primary }} />
            <i style={{ background: inks.foreground }} />
          </div>
          <div class="oasis-preview-slot"><b style={{ background: status.success }} /><i /></div>
          <div class="oasis-preview-slot"><b style={{ background: status.warning }} /><i /></div>
          <div class="oasis-preview-slot"><b style={{ background: borders.b2 }} /><i /></div>
        </div>
        <div class="oasis-preview-meter" aria-hidden="true">
          <span style={{ background: isFlat ? `color-mix(in srgb, ${inks.foreground} 6%, ${s.s1})` : s.s2 }}><i style={{ width: '72%', background: accent.primary }} /></span>
        </div>
      </div>
      <figcaption>
        <div class="oasis-preview-head" style={{
          borderBottomColor: isFlat ? 'transparent' : undefined,
          background: glassOp < 100 ? `color-mix(in srgb, ${s.s1} ${glassOp}%, transparent)` : undefined,
          backdropFilter: glassBlur, WebkitBackdropFilter: glassBlur,
        }}>
          {controls ?? <span>{title}</span>}
          <span class="oasis-preview-badge" style={{ background: isFlat ? `color-mix(in srgb, ${inks.foreground} 5%, ${s.s1})` : s.s2 }}
            title={`WCAG ${ratio.toFixed(1)}:1 · APCA Lc ${lc}`}>
            WCAG {grade} · {ratio.toFixed(1)}:1 · Lc {lc}
          </span>
        </div>
        <div class="oasis-preview-thread">
          <span style={curBubble === 'plain' ? {
            backgroundColor: userBubbleTint === false
              ? (isFlat ? `color-mix(in srgb, ${inks.foreground} 4.2%, ${s.s1})` : s.s2)
              : (isFlat ? `color-mix(in srgb, ${accent.primary} 6.2%, color-mix(in srgb, ${inks.foreground} 3%, ${s.s1}))` : `color-mix(in srgb, ${accent.primary} 6%, ${s.s2})`),
            border: isFlat ? '0' : `1px solid ${borders.b1}`, borderRadius: '9px', boxShadow: 'none',
          } : curBubble === 'rail' ? {
            backgroundColor: userBubbleTint === false
              ? (isFlat ? `color-mix(in srgb, ${inks.foreground} 4%, ${s.s1})` : s.s2)
              : (isFlat ? `color-mix(in srgb, ${accent.primary} 6.5%, color-mix(in srgb, ${inks.foreground} 3%, ${s.s1}))` : `color-mix(in srgb, ${accent.primary} 6%, ${s.s2})`),
            backgroundImage: userBubbleTint === false
              ? `linear-gradient(180deg, color-mix(in srgb, ${inks.foreground} 36%, transparent), color-mix(in srgb, ${inks.foreground} 16%, transparent))`
              : `linear-gradient(180deg, ${accent.primary}, ${railEnd})`,
            backgroundSize: '2px 100%', backgroundPosition: 'left top', backgroundRepeat: 'no-repeat',
            border: '0', borderRadius: '0 8px 8px 0', boxShadow: 'none',
          } : curBubble === 'editorial' ? {
            backgroundColor: userBubbleTint === false
              ? `color-mix(in srgb, ${inks.foreground} 3%, ${s.s1})`
              : `color-mix(in srgb, ${accent.primary} 2.8%, color-mix(in srgb, ${inks.foreground} 2.6%, ${s.s1}))`,
            backgroundImage: userBubbleTint === false
              ? `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${inks.foreground} ${isDarkMode ? '20%' : '16%'}, transparent) 32%, transparent 100%)`
              : `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${accent.primary} ${isDarkMode ? '48%' : '40%'}, transparent) 20%, color-mix(in srgb, ${inks.foreground} 11%, transparent) 62%, transparent 100%)`,
            backgroundSize: '100% 1px', backgroundPosition: 'top center', backgroundRepeat: 'no-repeat',
            border: '0', borderRadius: '6px', boxShadow: 'none',
          } : curBubble === 'etched' ? {
            backgroundColor: isDarkMode ? `color-mix(in srgb, ${inks.foreground} 4.2%, ${s.s1})` : `color-mix(in srgb, #fff 88%, ${s.s1})`,
            backgroundImage: userBubbleTint === false
              ? `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${inks.foreground} ${isDarkMode ? '34%' : '28%'}, transparent) 55%, transparent 100%)`
              : `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${accent.primary} ${isDarkMode ? '74%' : '68%'}, transparent) 55%, color-mix(in srgb, ${accent.primary} 22%, transparent) 100%)`,
            backgroundSize: '30% 1px', backgroundPosition: 'right 10px top 0', backgroundRepeat: 'no-repeat',
            border: '0', borderRadius: '9px',
            boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${inks.foreground} ${isDarkMode ? '7.5%' : '7%'}, transparent)`,
          } : {
            backgroundColor: isDarkMode
              ? (userBubbleTint === false ? s.s2 : `color-mix(in srgb, ${accent.primary} 4.2%, ${s.s2})`)
              : (userBubbleTint === false ? `color-mix(in srgb, #fff 92%, ${s.s1})` : `color-mix(in srgb, ${accent.primary} 2.5%, #fff)`),
            borderColor: userBubbleTint === false
              ? `color-mix(in srgb, ${inks.foreground} ${isDarkMode ? '9.5%' : '8.5%'}, transparent)`
              : `color-mix(in srgb, ${accent.primary} ${isDarkMode ? '16%' : '14%'}, color-mix(in srgb, ${inks.foreground} 8.5%, transparent))`,
            borderRadius: '9px',
            boxShadow: isDarkMode
              ? 'inset 0 1px 0 rgba(255,255,255,.065)'
              : 'inset 0 1px 0 rgba(255,255,255,.92), 0 1px 2px rgba(15,23,42,.04)',
          }}><strong style={heading}>{name}</strong></span>
          {specimen}
          <div class="oasis-mono" style={{ color: proseTok?.codeInk ?? inks.foreground }}>agy-oasis theme {command}</div>
          {description && <p class="oasis-preview-desc" title={description}>{description}</p>}
        </div>
        <div class="oasis-preview-composer" style={{
          backgroundColor: isDarkMode
            ? (isHairline ? s.s2 : s.s3)
            : (glassOp < 100 ? `color-mix(in srgb, #fff 82%, ${s.s1})` : (isHairline ? s.s2 : s.s3)),
          ...(prismLineBg ? { backgroundImage: prismLineBg, backgroundSize: '100% 2px', backgroundPosition: 'bottom center', backgroundRepeat: 'no-repeat' } : {}),
          borderColor: isFlat || showRing ? 'transparent' : isHairline ? borders.b1 : borders.b2, borderRadius: isFlat ? '8px' : undefined, boxShadow: composerShadow,
        }}>
          {elevations}
          <span class="oasis-mono" style={{ color: inks.secondaryForeground }}>{accent.primary}</span>
          <span style={{ background: accent.primary, color: accent.primaryForeground }} aria-hidden="true">↑</span>
        </div>
      </figcaption>
    </figure>
  );
}
