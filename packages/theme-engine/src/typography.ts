import { clamp } from './oklch.js';
import type { OklchThemeParams } from './types.js';

export interface TypographyOptions {
  fontFamily?: string;
  monoFontFamily?: string;
  italicFontFamily?: string;
  codeFontSizePx?: number;
  ligatures?: boolean;
  fontFeatures?: string;
  italicComments?: boolean;
  italicKeywords?: boolean;
  fontThicken?: boolean;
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
  'Maple Mono NF CN', 'Maple Mono', 'JetBrains Mono', 'SF Mono', 'ui-monospace', 'monospace',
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
    ligatures: p.ligatures !== false,
    fontFeatures: p.fontFeatures ?? 'calt, liga',
    italicComments: p.italicComments !== false,
    italicKeywords: Boolean(p.italicKeywords),
    fontThicken: Boolean(p.fontThicken),
  };
}

export function hasCustomTypography(opts: TypographyOptions): boolean {
  return Boolean(
    opts.fontFamily?.trim() ||
    opts.monoFontFamily?.trim() ||
    opts.italicFontFamily?.trim() ||
    (typeof opts.codeFontSizePx === 'number' && opts.codeFontSizePx > 0) ||
    opts.ligatures === false ||
    opts.italicKeywords ||
    opts.fontThicken ||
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
  }
  if (typeof opts.codeFontSizePx === 'number' && Number.isFinite(opts.codeFontSizePx) && opts.codeFontSizePx >= 10) {
    vars['--oasis-code-size'] = `${clamp(Math.round(opts.codeFontSizePx), 10, 24)}px`;
  }
  return vars;
}

const CODE_SURFACES =
  ':is(pre,code,kbd,samp,.code-block,[class*="code-block"],[class*="font-mono"],[data-language],[data-testid*="code"],[data-testid*="diff"],.shiki,.hljs,.prism-code,.cm-editor,.cm-content,.cm-line,.xterm,.xterm-rows,.monaco-editor .view-lines,.monaco-editor .view-line,.monaco-diff-editor .view-lines,.monaco-editor .margin-view-overlays):not(.codicon):not([class*="codicon-"])';
const CODE_DESCENDANTS =
  ':is(pre,code,.code-block,[class*="code-block"],[class*="font-mono"],[data-language],.shiki,.hljs,.prism-code,.cm-content,.cm-line,.monaco-editor .view-lines,.monaco-editor .view-line) :not(.codicon):not([class*="codicon-"]):not(svg):not(svg *)';
const COMMENT_ITALIC_SEL =
  ':is(.hljs-comment,.hljs-doctag,.cm-comment,.mtki,.monaco-editor .mtki,.token.comment,.shiki span[style*="italic"],pre :is(em,i),code :is(em,i))';
const KEYWORD_ITALIC_SEL = ':is(.hljs-keyword,.cm-keyword,.token.keyword)';

export function compileTypographyRules(rootSel: string, opts: TypographyOptions): string {
  const vars = resolveTypographyVars(opts);
  const varDecls = [
    `--oasis-mono:${vars['--oasis-mono']};`,
    `--font-mono:${vars['--oasis-mono']}!important;`,
    `--font-code:${vars['--oasis-mono']}!important;`,
    `--font-family-mono:${vars['--oasis-mono']}!important;`,
    `--code-font-family:${vars['--oasis-mono']}!important;`,
    `--editor-font-family:${vars['--oasis-mono']}!important;`,
    `--monaco-monospace-font:${vars['--oasis-mono']}!important;`,
    `--vscode-editor-font-family:${vars['--oasis-mono']}!important;`,
    `--vscode-terminal-font-family:${vars['--oasis-mono']}!important;`,
    `--oasis-font-italic:${vars['--oasis-font-italic']};`,
    `--oasis-code-features:${vars['--oasis-code-features']};`,
    `--oasis-code-ligatures:${vars['--oasis-code-ligatures']};`,
    ...(vars['--oasis-font'] ? [`--oasis-font:${vars['--oasis-font']};`, `--font-sans:${vars['--oasis-font']}!important;`] : []),
    ...(vars['--oasis-code-size'] ? [`--oasis-code-size:${vars['--oasis-code-size']};`] : []),
  ].join('');
  const sizeDecl = vars['--oasis-code-size'] ? `font-size:var(--oasis-code-size)!important;` : '';
  const thickenDecl = opts.fontThicken ? '-webkit-font-smoothing:subpixel-antialiased;' : '';
  const rules: string[] = [
    `${rootSel},${rootSel}>body,${rootSel} .monaco-workbench{${varDecls}}`,
    // letter-spacing: 0 !important is required so Chromium/HarfBuzz never disables calt/liga inside inherited prose (p/li).
    `${rootSel} ${CODE_SURFACES},${rootSel} ${CODE_DESCENDANTS}{font-family:var(--oasis-mono)!important;font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;letter-spacing:0!important;text-rendering:optimizeLegibility;${thickenDecl}}`,
    ...(sizeDecl ? [`${rootSel} :is(pre,pre code,.shiki,.hljs,.cm-content,.monaco-editor .view-lines){${sizeDecl}}`] : []),
  ];
  if (opts.italicComments !== false && (opts.italicFontFamily?.trim() || opts.monoFontFamily?.trim())) {
    rules.push(
      `${rootSel} ${COMMENT_ITALIC_SEL}{font-family:var(--oasis-font-italic)!important;font-style:italic!important;font-feature-settings:var(--oasis-code-features)!important;font-variant-ligatures:var(--oasis-code-ligatures)!important;letter-spacing:0!important}`,
    );
    rules.push(
      `${rootSel} :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) blockquote{font-style:italic}`,
    );
  }
  if (opts.italicKeywords && (opts.italicFontFamily?.trim() || opts.monoFontFamily?.trim())) {
    rules.push(
      `${rootSel} ${KEYWORD_ITALIC_SEL}{font-family:var(--oasis-font-italic)!important;font-style:italic!important;letter-spacing:0!important}`,
    );
  }
  return rules.join('\n');
}

export function compileStandaloneTypographyCss(opts: TypographyOptions): string {
  return compileTypographyRules('html[data-oasis-typography="1"]', opts) + '\n';
}
