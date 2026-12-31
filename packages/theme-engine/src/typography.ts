import { buildEditorialHeadingsCss } from './css-editorial.js';
import { clamp } from './oklch.js';
import {
  buildEditorialCjkFontFace,
  DEFAULT_ITALIC_FALLBACKS,
  DEFAULT_MONO_FALLBACKS,
  DEFAULT_UI_FALLBACKS,
  DEFAULT_UI_SERIF_FALLBACKS,
  EDITORIAL_CJK_HIRAGINO_FAMILY,
  EDITORIAL_CJK_PLEX_FAMILY,
  EDITORIAL_CJK_SANS_FAMILY,
  EDITORIAL_CJK_SERIF_FAMILY,
  EDITORIAL_CJK_WENKAI_FAMILY,
  TYPOGRAPHY_PRESETS,
  type TypographyPreset,
} from './typography-presets.js';
import type { OklchThemeParams } from './types.js';

export {
  buildEditorialCjkFontFace,
  DEFAULT_ITALIC_FALLBACKS,
  DEFAULT_MONO_FALLBACKS,
  DEFAULT_UI_FALLBACKS,
  DEFAULT_UI_SERIF_FALLBACKS,
  EDITORIAL_CJK_HIRAGINO_FAMILY,
  EDITORIAL_CJK_PLEX_FAMILY,
  EDITORIAL_CJK_SANS_FAMILY,
  EDITORIAL_CJK_SERIF_FAMILY,
  EDITORIAL_CJK_WENKAI_FAMILY,
  TYPOGRAPHY_PRESETS,
};
export type { TypographyPreset };

export interface TypographyOptions {
  fontFamily?: string; monoFontFamily?: string; italicFontFamily?: string; codeFontSizePx?: number;
  ligatures?: boolean; fontFeatures?: string; italicComments?: boolean; italicKeywords?: boolean;
  fontThicken?: boolean; applyMonoToUi?: boolean; editorialHeadings?: boolean;
}

const GENERIC_FAMILIES = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
]);
const FEATURE_TOKEN_RE = /^([a-zA-Z0-9]{4})(?:\s*=\s*|\s+)?(0|1|on|off)?$/;
const NEG_FEATURE_RE = /^-([a-zA-Z0-9]{4})$/;
const GHOSTTY_COMPOSITE_FAMILY = 'OasisGhosttyMono';
const GHOSTTY_ITALIC_FAMILY = 'OasisGhosttyItalic';

function firstNamedFamily(raw: string | undefined): string {
  if (!raw) return '';
  for (const part of raw.split(',')) {
    const clean = sanitizeFontName(part);
    if (clean && !GENERIC_FAMILIES.has(clean.toLowerCase())) return clean;
  }
  return '';
}

function localSrc(names: readonly string[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const n of names) {
    const clean = sanitizeFontName(n);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(`local('${clean}')`);
  }
  return parts.join(',');
}

function monoWeightLocals(fam: string, weight: 400 | 500 | 600 | 700): string[] {
  const isFiraNfm = /^firacode\s+nerd\s+font\s+mono$/i.test(fam);
  const tag = weight === 400 ? 'Regular' : weight === 500 ? 'Medium' : weight === 600 ? 'SemiBold' : 'Bold';
  const nfShort = weight === 400 ? 'Reg' : weight === 500 ? 'Med' : weight === 600 ? 'SemBd' : 'Bold';
  const compact = fam.replace(/\s+/g, '');
  const mapleDash = fam.replace(/^Maple\s+Mono\b/i, 'MapleMono').replace(/\s+/g, '-');
  const list: string[] = weight === 400 ? [fam, `${fam} Regular`] : [`${fam} ${tag}`];
  if (isFiraNfm) list.push(`Fira Code ${tag} Nerd Font Complete Mono`, `FiraCodeNerdFontCompleteM-${tag}`, `FiraCodeNFM-${nfShort}`);
  list.push(`${mapleDash}-${tag}`, `${compact}-${tag}`);
  return list;
}

function italicWeightLocals(fam: string, weight: 300 | 400 | 500 | 600 | 700): string[] {
  const tag = weight === 300 ? 'Light' : weight === 400 ? '' : weight === 500 ? 'Medium' : weight === 600 ? 'SemiBold' : 'Bold';
  const dashed = fam.replace(/\s+/g, '-');
  const compact = fam.replace(/\s+/g, '');
  const mapleDash = fam.replace(/^Maple\s+Mono\b/i, 'MapleMono').replace(/\s+/g, '-');
  const full = tag ? `${fam} ${tag} Italic` : `${fam} Italic`;
  const ps = tag ? `${tag}Italic` : 'Italic';
  const list = [full, `${mapleDash}-${ps}`, `${dashed}-${ps}`, `${compact}-${ps}`];
  if (weight !== 400) list.push(`${fam} Italic`, `${mapleDash}-Italic`, `${compact}-Italic`);
  return list;
}

/**
 * Emits a Ghostty-compatible composite `@font-face` family (`OasisGhosttyMono`) that binds
 * upright weights to the user's primary monospace font and ALL italic weights to their cursive
 * italic face (e.g. `FiraCode Nerd Font Mono` upright + `Maple Mono NF CN Italic` cursive),
 * so Chromium never synthesizes ugly slanted FiraCode on Shiki/Monaco/Prism/Markdown italics.
 */
const CURSIVE_ITALIC_HINT_RE = /(?:maple|victor|cascadia|operator|monaspace|fantasque|cartograph|dank|italic)/i;
const NO_ITALIC_MONO_RE = /^(?:fira\s*code|monaco|inconsolata)/i;

export function buildGhosttyCompositeFontFace(opts: TypographyOptions): string {
  const mono = firstNamedFamily(opts.monoFontFamily);
  const second = opts.monoFontFamily?.split(',')[1] ? firstNamedFamily(opts.monoFontFamily.split(',')[1]) : '';
  const italic = firstNamedFamily(opts.italicFontFamily)
    || (second && CURSIVE_ITALIC_HINT_RE.test(second) ? second : '')
    || (mono && !NO_ITALIC_MONO_RE.test(mono) ? mono : '');
  if (!italic || (opts.italicComments === false && !opts.italicKeywords)) return '';
  const faces: string[] = [];
  if (mono) {
    for (const w of [400, 500, 600, 700] as const) {
      faces.push(`@font-face{font-family:'${GHOSTTY_COMPOSITE_FAMILY}';font-style:normal;font-weight:${w};src:${localSrc(monoWeightLocals(mono, w))}}`);
    }
  }
  for (const w of [300, 400, 500, 600, 700] as const) {
    const src = localSrc(italicWeightLocals(italic, w));
    if (mono) faces.push(`@font-face{font-family:'${GHOSTTY_COMPOSITE_FAMILY}';font-style:italic;font-weight:${w};src:${src}}`);
    faces.push(`@font-face{font-family:'${GHOSTTY_ITALIC_FAMILY}';font-style:italic;font-weight:${w};src:${src}}`);
  }
  return faces.join('\n');
}

export function sanitizeFontName(raw: string): string {
  return raw.replace(/[\r\n{};<>\\"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 64);
}

export function buildSafeFontStack(raw: string | undefined, fallbacks: readonly string[] = DEFAULT_MONO_FALLBACKS): string {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (entry: string): void => {
    const clean = sanitizeFontName(entry);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(GENERIC_FAMILIES.has(key) ? key : `'${clean}'`);
  };
  if (raw && raw.trim()) {
    for (const part of raw.split(',')) push(part);
  }
  for (const fb of fallbacks) push(fb);
  return out.join(', ');
}

export function parseOpenTypeFeatures(raw: string | undefined, ligatures = true): {
  featureSettings: string;
  variantLigatures: string;
  tags: string[];
} {
  const map = new Map<string, 0 | 1>();
  if (raw && raw.trim()) {
    for (const piece of raw.split(/[\s,]+/)) {
      const token = piece.trim();
      if (!token) continue;
      const neg = NEG_FEATURE_RE.exec(token);
      if (neg) { map.set(neg[1]!, 0); continue; }
      const m = FEATURE_TOKEN_RE.exec(token);
      if (!m) continue;
      const tag = m[1]!;
      const val = m[2] === '0' || m[2] === 'off' ? 0 : 1;
      map.set(tag, val);
    }
  }
  if (!ligatures) {
    map.set('calt', 0);
    map.set('liga', 0);
    map.set('dlig', 0);
  } else {
    if (!map.has('calt')) map.set('calt', 1);
    if (!map.has('liga')) map.set('liga', 1);
  }
  const tags: string[] = [];
  const parts: string[] = [];
  for (const [tag, val] of map.entries()) {
    parts.push(`"${tag}" ${val}`);
    if (val === 1) tags.push(tag);
  }
  const hasDlig = map.get('dlig') === 1;
  const variantLigatures = !ligatures
    ? 'none'
    : hasDlig ? 'contextual common-ligatures discretionary-ligatures' : 'contextual common-ligatures';
  return {
    featureSettings: parts.length ? parts.join(', ') : (ligatures ? '"calt" 1, "liga" 1' : '"calt" 0, "liga" 0'),
    variantLigatures,
    tags,
  };
}

export function typographyOptionsFromParams(p: Partial<OklchThemeParams> | undefined): TypographyOptions {
  if (!p) return {};
  return {
    ...(p.fontFamily ? { fontFamily: p.fontFamily } : {}),
    ...(p.monoFontFamily ? { monoFontFamily: p.monoFontFamily } : {}),
    ...(p.italicFontFamily ? { italicFontFamily: p.italicFontFamily } : {}),
    ...(typeof p.codeFontSizePx === 'number' && p.codeFontSizePx > 0 ? { codeFontSizePx: p.codeFontSizePx } : {}),
    ligatures: p.ligatures !== false, fontFeatures: p.fontFeatures ?? 'calt, liga',
    italicComments: p.italicComments !== false, italicKeywords: Boolean(p.italicKeywords),
    fontThicken: Boolean(p.fontThicken), applyMonoToUi: Boolean(p.applyMonoToUi),
    ...(typeof p.editorialHeadings === 'boolean' ? { editorialHeadings: p.editorialHeadings } : {}),
  };
}

export function hasCustomTypography(opts: TypographyOptions): boolean {
  return Boolean(
    opts.fontFamily?.trim() || opts.monoFontFamily?.trim() || opts.italicFontFamily?.trim() ||
    (typeof opts.codeFontSizePx === 'number' && opts.codeFontSizePx > 0) ||
    opts.ligatures === false || opts.italicComments === false || opts.italicKeywords || opts.fontThicken ||
    opts.applyMonoToUi || opts.editorialHeadings ||
    (opts.fontFeatures && opts.fontFeatures.trim() && opts.fontFeatures.trim() !== 'calt, liga'),
  );
}

export function resolveTypographyVars(opts: TypographyOptions): Record<string, string> {
  const monoStack = buildSafeFontStack(opts.monoFontFamily, DEFAULT_MONO_FALLBACKS);
  const italicSeed = opts.italicFontFamily?.trim() || opts.monoFontFamily?.trim() || '';
  const italicStack = buildSafeFontStack(italicSeed, DEFAULT_ITALIC_FALLBACKS);
  const { featureSettings, variantLigatures } = parseOpenTypeFeatures(opts.fontFeatures, opts.ligatures !== false);
  const vars: Record<string, string> = {
    '--oasis-mono': monoStack,
    '--oasis-font-italic': italicStack,
    '--oasis-code-features': featureSettings,
    '--oasis-code-ligatures': variantLigatures,
  };
  if (opts.fontFamily?.trim()) {
    const wantsSerif = /(?:^|,)\s*(?:ui-serif|serif)\s*(?:,|$)/i.test(opts.fontFamily);
    vars['--oasis-font'] = buildSafeFontStack(opts.fontFamily, wantsSerif ? DEFAULT_UI_SERIF_FALLBACKS : DEFAULT_UI_FALLBACKS);
  } else if (opts.applyMonoToUi && (opts.monoFontFamily?.trim() || opts.italicFontFamily?.trim())) {
    vars['--oasis-font'] = monoStack;
  }
  if (typeof opts.codeFontSizePx === 'number' && Number.isFinite(opts.codeFontSizePx) && opts.codeFontSizePx >= 10) {
    vars['--oasis-code-size'] = `${clamp(Math.round(opts.codeFontSizePx), 10, 24)}px`;
  }
  return vars;
}

const NO_ICO = ':not(.codicon):not([class*="codicon-"])';
const NO_SVG = `${NO_ICO}:not(svg):not(svg *)`;
const CODE_SURFACES =
  `:where(:is(pre,code,kbd,samp,.code-block,[class*="code-block"],[class*="font-mono"],[data-language],[data-testid*="code"],[data-testid*="diff"],.shiki,.hljs,.prism-code,.cm-editor,.cm-content,.cm-line,.xterm,.xterm-rows,.monaco-editor .view-lines,.monaco-editor .view-line,.monaco-diff-editor .view-lines,.monaco-editor .margin-view-overlays)${NO_ICO})`;
const CODE_DESCENDANTS =
  `:where(pre,code,.code-block,[class*="code-block"],[class*="font-mono"],[data-language],.shiki,.hljs,.prism-code,.cm-content,.cm-line,.monaco-editor .view-lines,.monaco-editor .view-line) :where(${NO_SVG})`;
const UI_LIGATURE_SURFACES =
  `:where(:is(body,button,input,textarea,select,p,li,a,span,div,td,th,label,blockquote,[contenteditable="true"],[data-testid="conversation-view"],[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="step-plan"])${NO_SVG})`;
const COMMENT_ITALIC_SEL =
  ':is(.hljs-comment,.hljs-doctag,.cm-comment,.tok-comment,[data-oasis-syn="comment"],.mtki,.monaco-editor .mtki,.token.comment,.token.prolog,.token.doctype,.shiki span[style*="italic"],[data-language] [class*="comment"],pre [class*="comment"],code [class*="comment"],pre :is(em,i,.italic,[style*="italic"]),code :is(em,i,.italic,[style*="italic"]))';
const KEYWORD_ITALIC_SEL =
  ':is(.hljs-keyword,.hljs-selector-tag,.hljs-attr,.cm-keyword,.tok-keyword,[data-oasis-syn="keyword"],.token.keyword,.token.attr-name,[data-language] [class*="keyword"],pre [class*="keyword"],code [class*="keyword"])';
// Only the verified label, never a disclosure's contents or its neighbors.
const THOUGHT_CURSIVE_SEL = `[data-testid="conversation-view"] [data-oasis-cursive="1"]${NO_SVG}`;
const THOUGHT_CURSIVE_INNER_SEL = `[data-testid="conversation-view"] [data-oasis-cursive="1"] :is(span,strong,b,em,i)${NO_SVG}:not([data-language]):not([class*="font-mono"]):not([data-testid*="diff"]):not(:is(pre,code,kbd,samp,[data-language],[class*="font-mono"],[data-testid*="diff"]) *)`;

export function compileTypographyRules(rootSel: string, opts: TypographyOptions): string {
  const vars = resolveTypographyVars(opts);
  const cjkFaceCss = buildEditorialCjkFontFace();
  const fontFaceCss = buildGhosttyCompositeFontFace(opts);
  const hasMonoFace = Boolean(fontFaceCss && firstNamedFamily(opts.monoFontFamily));
  const effectiveMono = hasMonoFace ? `'${GHOSTTY_COMPOSITE_FAMILY}', ${vars['--oasis-mono']}` : vars['--oasis-mono'];
  const effectiveItalic = fontFaceCss ? `'${GHOSTTY_ITALIC_FAMILY}', ${vars['--oasis-font-italic']}` : vars['--oasis-font-italic'];
  const effectiveUiFont = opts.fontFamily?.trim()
    ? vars['--oasis-font']
    : (opts.applyMonoToUi && (opts.monoFontFamily?.trim() || opts.italicFontFamily?.trim()) ? effectiveMono : '');
  const varDecls = [
    `--oasis-mono:${effectiveMono};`,
    ...['--font-mono', '--font-code', '--font-family-mono', '--code-font-family', '--editor-font-family', '--monaco-monospace-font', '--vscode-editor-font-family', '--vscode-terminal-font-family'].map((k) => `${k}:${effectiveMono}!important;`),
    `--oasis-font-italic:${effectiveItalic};`,
    `--oasis-code-features:${vars['--oasis-code-features']};`, `--oasis-code-ligatures:${vars['--oasis-code-ligatures']};`,
    ...(effectiveUiFont ? [`--oasis-font:${effectiveUiFont};`, ...['--font-sans', '--font-body', '--vscode-font-family'].map((k) => `${k}:${effectiveUiFont}!important;`)] : []),
    ...(vars['--oasis-code-size'] ? [`--oasis-code-size:${vars['--oasis-code-size']};`] : []),
  ].join('');
  const sizeDecl = vars['--oasis-code-size'] ? `font-size:var(--oasis-code-size)!important;` : '';
  const secondMono = opts.monoFontFamily?.split(',')[1] ? firstNamedFamily(opts.monoFontFamily.split(',')[1]) : '';
  const hasExplicitItalic = Boolean(opts.italicFontFamily?.trim() || (secondMono && CURSIVE_ITALIC_HINT_RE.test(secondMono)));
  const italicSynthDecl = hasExplicitItalic ? ';font-synthesis-style:none' : ';font-synthesis-style:auto';
  // Respect the user's explicit fontThicken toggle faithfully across all displays & polarities
  // (critical for crisp macOS Retina CJK & code bone structure when enabled).
  const smoothDecl = opts.fontThicken
    ? '-webkit-font-smoothing:subpixel-antialiased;'
    : '-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;';
  const featBase = `font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;font-synthesis-weight:auto;font-synthesis-style:${hasExplicitItalic ? 'none' : 'auto'};text-rendering:auto;${smoothDecl}`;
  const featDecl = `${featBase}letter-spacing:0!important;`;
  const italicDecl = `font-family:var(--oasis-font-italic)!important;font-style:italic!important;font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;letter-spacing:0!important;${smoothDecl.slice(0, -1)}${italicSynthDecl}`;
  const uiFontRule = effectiveUiFont
    ? (opts.applyMonoToUi
      ? `${rootSel} ${UI_LIGATURE_SURFACES}{font-family:var(--oasis-font)!important;${featBase}}`
      : `${rootSel} ${UI_LIGATURE_SURFACES}{font-family:var(--oasis-font)!important}`)
    : '';
  const rules: string[] = [
    cjkFaceCss,
    ...(fontFaceCss ? [fontFaceCss] : []),
    `${rootSel},${rootSel}>body,${rootSel} .monaco-workbench{${varDecls}}`,
    ...(uiFontRule ? [uiFontRule] : []),
    // Low-specificity :where() lets italic comment/keyword rules win cleanly; letter-spacing:0 keeps HarfBuzz calt/liga active.
    `${rootSel} ${CODE_SURFACES},${rootSel} ${CODE_DESCENDANTS}{font-family:var(--oasis-mono)!important;${featDecl}}`,
    `${rootSel} :is(.xterm,.xterm-rows,.xterm *,.xterm-rows *){text-rendering:optimizeSpeed}`,
    ...(opts.fontThicken
      ? [`${rootSel} :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]){-webkit-font-smoothing:subpixel-antialiased}`]
      : []),
    ...(sizeDecl ? [`${rootSel} :is(pre,pre code,.shiki,.hljs,.cm-content,.monaco-editor .view-lines){${sizeDecl}}`] : []),
  ];
  if (opts.italicComments !== false) {
    rules.push(`${rootSel} ${THOUGHT_CURSIVE_SEL}{${italicDecl};color:var(--oasis-thought-ink,var(--muted-foreground))}`);
    rules.push(`${rootSel} ${THOUGHT_CURSIVE_INNER_SEL}{${italicDecl}}`);
    // Host hydration can temporarily nest code under an old status label.
    rules.push(`${rootSel} [data-oasis-cursive="1"] :is(pre,code,kbd,samp,[data-language],[class*="font-mono"],[data-testid*="diff"]){font-family:var(--oasis-mono)!important;font-style:normal!important}`);
    rules.push(`${rootSel} ${COMMENT_ITALIC_SEL}{${italicDecl}}`);
  }
  if (opts.italicKeywords && (opts.italicFontFamily?.trim() || opts.monoFontFamily?.trim())) {
    rules.push(`${rootSel} ${KEYWORD_ITALIC_SEL}{${italicDecl}}`);
  }
  return rules.join('\n');
}

export function compileStandaloneTypographyCss(opts: TypographyOptions): string {
  const rootSel = 'html[data-oasis-typography="1"]';
  const headingCss = buildEditorialHeadingsCss(rootSel, opts.editorialHeadings, opts.fontFamily);
  return compileTypographyRules(rootSel, opts) + (headingCss ? `\n${headingCss}` : '') + '\n';
}
