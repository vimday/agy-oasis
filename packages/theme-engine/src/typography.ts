import { clamp } from './oklch.js';
import type { OklchThemeParams } from './types.js';

export interface TypographyOptions {
  fontFamily?: string; monoFontFamily?: string; italicFontFamily?: string; codeFontSizePx?: number;
  ligatures?: boolean; fontFeatures?: string; italicComments?: boolean; italicKeywords?: boolean;
  fontThicken?: boolean; applyMonoToUi?: boolean;
}

export interface TypographyPreset {
  readonly id: 'native' | 'fira-maple' | 'maple-cn' | 'jetbrains-mono' | 'monaspace' | 'iosevka';
  readonly name: string;
  readonly zhName: string;
  readonly description: string;
  readonly monoFontFamily: string;
  readonly italicFontFamily: string;
  readonly fontFeatures: string;
  readonly ligatures: boolean;
  readonly italicComments: boolean;
  readonly italicKeywords: boolean;
  readonly fontThicken: boolean;
}

export const DEFAULT_MONO_FALLBACKS: readonly string[] = Object.freeze([
  'FiraCode Nerd Font Mono', 'Fira Code', 'Maple Mono NF CN', 'Maple Mono', 'JetBrainsMono Nerd Font', 'JetBrains Mono',
  'SF Mono', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'ui-monospace', 'monospace',
]);

export const DEFAULT_ITALIC_FALLBACKS: readonly string[] = Object.freeze([
  'Maple Mono NF CN', 'Maple Mono', 'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono', 'SF Mono', 'Menlo', 'Consolas', 'ui-monospace', 'monospace',
]);

export const TYPOGRAPHY_PRESETS: readonly TypographyPreset[] = Object.freeze([
  {
    id: 'native', name: 'Host Native', zhName: '原生默认',
    description: 'Preserve Antigravity default fonts without overrides.',
    monoFontFamily: '', italicFontFamily: '', fontFeatures: 'calt, liga',
    ligatures: true, italicComments: false, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'fira-maple', name: 'FiraCode + Maple Cursive', zhName: 'FiraCode + Maple 连笔',
    description: 'Ghostty / Neovim pairing: crisp FiraCode ligatures with Maple Mono NF CN cursive italics & CJK.',
    monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: true, fontThicken: true,
  },
  {
    id: 'maple-cn', name: 'Maple Mono NF CN', zhName: 'Maple Mono 连笔中文',
    description: 'Rounded cursive programming ligatures with aligned 2:1 CJK glyphs.',
    monoFontFamily: 'Maple Mono NF CN, Maple Mono',
    italicFontFamily: 'Maple Mono NF CN',
    fontFeatures: 'calt, liga, ss01',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: true,
  },
  {
    id: 'jetbrains-mono', name: 'JetBrains Mono', zhName: 'JetBrains Mono 经典',
    description: 'High x-height technical legibility with clean operator ligatures.',
    monoFontFamily: 'JetBrains Mono, JetBrainsMono Nerd Font, Maple Mono NF CN',
    italicFontFamily: 'JetBrains Mono, Maple Mono NF CN',
    fontFeatures: 'calt, liga, zero',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'monaspace', name: 'Monaspace Neon + Radon', zhName: 'Monaspace 手写斜体',
    description: 'GitHub Monaspace texture healing with handwritten Radon comment italics.',
    monoFontFamily: 'Monaspace Neon, Monaspace Neon Var',
    italicFontFamily: 'Monaspace Radon, Monaspace Radon Var',
    fontFeatures: 'calt, liga, ss01, ss02, ss03',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
  {
    id: 'iosevka', name: 'Iosevka Precision', zhName: 'Iosevka 精密窄体',
    description: 'Slender editorial monospace built for dense side-by-side diffs.',
    monoFontFamily: 'Iosevka Nerd Font Mono, Iosevka',
    italicFontFamily: 'Iosevka Nerd Font Mono, Iosevka',
    fontFeatures: 'calt, liga',
    ligatures: true, italicComments: true, italicKeywords: false, fontThicken: false,
  },
]);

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
  if (weight !== 400) list.push(fam);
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
export function buildGhosttyCompositeFontFace(opts: TypographyOptions): string {
  const mono = firstNamedFamily(opts.monoFontFamily);
  const italic = firstNamedFamily(opts.italicFontFamily) || (opts.monoFontFamily?.split(',')[1] ? firstNamedFamily(opts.monoFontFamily.split(',')[1]) : '') || mono;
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
  };
}

export function hasCustomTypography(opts: TypographyOptions): boolean {
  return Boolean(
    opts.fontFamily?.trim() || opts.monoFontFamily?.trim() || opts.italicFontFamily?.trim() ||
    (typeof opts.codeFontSizePx === 'number' && opts.codeFontSizePx > 0) ||
    opts.ligatures === false || opts.italicKeywords || opts.fontThicken || opts.applyMonoToUi ||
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
    vars['--oasis-font'] = buildSafeFontStack(opts.fontFamily, ['Inter', '-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'PingFang SC', 'sans-serif']);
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
  `:where(:is(body,button,input,textarea,select,p,li,a,span,div,h1,h2,h3,h4,h5,h6,td,th,label,blockquote,[contenteditable="true"],[data-testid="conversation-view"],[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="step-plan"])${NO_SVG})`;
const COMMENT_ITALIC_SEL =
  ':is(.hljs-comment,.hljs-doctag,.cm-comment,.tok-comment,.mtki,.monaco-editor .mtki,.token.comment,.token.prolog,.token.doctype,.shiki span[style*="italic"],[data-language] [class*="comment"],pre [class*="comment"],code [class*="comment"],pre :is(em,i,.italic,[style*="italic"]),code :is(em,i,.italic,[style*="italic"]))';
const KEYWORD_ITALIC_SEL =
  ':is(.hljs-keyword,.hljs-selector-tag,.cm-keyword,.tok-keyword,.token.keyword,[data-language] [class*="keyword"],pre [class*="keyword"],code [class*="keyword"])';
const PROSE_ITALIC_SEL =
  `:is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"],[data-testid="conversation-view"],[data-testid="step-plan"],[data-testid*="thought"],.markdown-body,.prose) :is(em,i${NO_ICO}:not([aria-hidden="true"]),blockquote,blockquote p,.italic,[style*="font-style: italic"],[style*="font-style:italic"])${NO_ICO}`;
// Claude-Code-style selective calligraphic cursive: `Worked for 17s`, thought/tool disclosure headers,
// expanded step/tool/subagent rows, live step checklist, and live focus status bar — leaves outer prose & UI chrome native.
const THOUGHT_CURSIVE_SEL =
  `:is([data-oasis-cursive="1"],[data-oasis-cursive="1"] *${NO_SVG}:not(pre):not(pre *),[data-testid="step-plan"],[data-testid="step-plan"] *${NO_SVG},[data-testid*="thought"],[data-testid*="thinking"],[data-testid*="reasoning"],[data-testid*="worked"],[data-testid*="working"],[data-testid*="tool-call"],[data-testid*="step-group"],[data-testid*="subagent-message"],[data-testid*="agent-message"])${NO_SVG}`;

export function compileTypographyRules(rootSel: string, opts: TypographyOptions): string {
  const vars = resolveTypographyVars(opts);
  const fontFaceCss = buildGhosttyCompositeFontFace(opts);
  const hasMonoFace = Boolean(fontFaceCss && firstNamedFamily(opts.monoFontFamily));
  const effectiveMono = hasMonoFace ? `'${GHOSTTY_COMPOSITE_FAMILY}', ${vars['--oasis-mono']}` : vars['--oasis-mono'];
  const effectiveItalic = fontFaceCss ? `'${GHOSTTY_ITALIC_FAMILY}', ${vars['--oasis-font-italic']}` : vars['--oasis-font-italic'];
  const effectiveUiFont = opts.fontFamily?.trim()
    ? vars['--oasis-font']
    : (opts.applyMonoToUi && (opts.monoFontFamily?.trim() || opts.italicFontFamily?.trim()) ? effectiveMono : '');
  const varDecls = [
    `--oasis-mono:${effectiveMono};`,
    `--font-mono:${effectiveMono}!important;`, `--font-code:${effectiveMono}!important;`,
    `--font-family-mono:${effectiveMono}!important;`, `--code-font-family:${effectiveMono}!important;`,
    `--editor-font-family:${effectiveMono}!important;`, `--monaco-monospace-font:${effectiveMono}!important;`,
    `--vscode-editor-font-family:${effectiveMono}!important;`, `--vscode-terminal-font-family:${effectiveMono}!important;`,
    `--oasis-font-italic:${effectiveItalic};`,
    `--oasis-code-features:${vars['--oasis-code-features']};`, `--oasis-code-ligatures:${vars['--oasis-code-ligatures']};`,
    ...(effectiveUiFont ? [`--oasis-font:${effectiveUiFont};`, `--font-sans:${effectiveUiFont}!important;`, `--font-body:${effectiveUiFont}!important;`, `--vscode-font-family:${effectiveUiFont}!important;`] : []),
    ...(vars['--oasis-code-size'] ? [`--oasis-code-size:${vars['--oasis-code-size']};`] : []),
  ].join('');
  const sizeDecl = vars['--oasis-code-size'] ? `font-size:var(--oasis-code-size)!important;` : '';
  const thickenDecl = opts.fontThicken ? '-webkit-font-smoothing:subpixel-antialiased;' : '';
  const featDecl = `font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;letter-spacing:0!important;text-rendering:optimizeLegibility;${thickenDecl}`;
  const italicDecl = `font-family:var(--oasis-font-italic)!important;font-style:italic!important;font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;letter-spacing:0!important`;
  const rules: string[] = [
    ...(fontFaceCss ? [fontFaceCss] : []),
    `${rootSel},${rootSel}>body,${rootSel} .monaco-workbench{${varDecls}}`,
    ...(effectiveUiFont ? [`${rootSel} ${UI_LIGATURE_SURFACES}{font-family:var(--oasis-font)!important;${featDecl}}`] : []),
    // Low-specificity :where() lets italic comment/keyword/quote rules win cleanly; letter-spacing:0 keeps HarfBuzz calt/liga active.
    `${rootSel} ${CODE_SURFACES},${rootSel} ${CODE_DESCENDANTS}{font-family:var(--oasis-mono)!important;${featDecl}}`,
    ...(sizeDecl ? [`${rootSel} :is(pre,pre code,.shiki,.hljs,.cm-content,.monaco-editor .view-lines){${sizeDecl}}`] : []),
  ];
  if (opts.italicComments !== false) {
    rules.push(`${rootSel} ${THOUGHT_CURSIVE_SEL}{${italicDecl}}`);
    rules.push(`${rootSel} [data-oasis-cursive="1"] pre{font-family:var(--oasis-mono)!important;font-style:normal!important}`);
    rules.push(`${rootSel} ${COMMENT_ITALIC_SEL}{${italicDecl}}`);
    rules.push(`${rootSel} ${PROSE_ITALIC_SEL}{${italicDecl}}`);
  }
  if (opts.italicKeywords && (opts.italicFontFamily?.trim() || opts.monoFontFamily?.trim())) {
    rules.push(`${rootSel} ${KEYWORD_ITALIC_SEL}{${italicDecl}}`);
  }
  return rules.join('\n');
}

export function compileStandaloneTypographyCss(opts: TypographyOptions): string {
  return compileTypographyRules('html[data-oasis-typography="1"]', opts) + '\n';
}
