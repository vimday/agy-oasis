import type { GeneratedThemeTokens } from './types.js';

export type ThemeExportFormat = 'ghostty' | 'vscode' | 'css';

export interface ThemeExportMeta {
  readonly id: string;
  readonly name: string;
  readonly monoFontFamily?: string;
  readonly ligatures?: boolean;
}

/**
 * Generates portable theme snippets for Ghostty, VS Code, or CSS custom properties
 * directly from compiled OKLCH theme tokens (pure browser-safe, zero Node deps).
 */
export function exportThemeConfig(
  tokens: GeneratedThemeTokens,
  meta: ThemeExportMeta,
  format: ThemeExportFormat,
): string {
  const { surfaces: s, inks: i, accent: a, borders: b, syntax: syn, ansi } = tokens;
  const label = meta.name || meta.id;

  if (format === 'ghostty') {
    const ansiList = [
      ansi.black, ansi.red, ansi.green, ansi.yellow, ansi.blue, ansi.magenta, ansi.cyan, ansi.white,
      ansi.brightBlack, ansi.brightRed, ansi.brightGreen, ansi.brightYellow,
      ansi.brightBlue, ansi.brightMagenta, ansi.brightCyan, ansi.brightWhite,
    ];
    const lines = [
      `# Oasis Theme: ${label} (${tokens.mode})`,
      `background = ${s.s1}`,
      `foreground = ${i.foreground}`,
      `cursor-color = ${a.primary}`,
      `cursor-text = ${s.s0}`,
      `selection-background = ${s.s3}`,
      `selection-foreground = ${i.foreground}`,
      ...ansiList.map((hex, idx) => `palette = ${idx}=${hex}`),
    ];
    const firstFont = meta.monoFontFamily?.split(',')[0]?.replace(/^["']|["']$/g, '').trim();
    if (firstFont) lines.push(`font-family = ${firstFont}`);
    if (meta.ligatures === false) lines.push('font-feature = -liga', 'font-feature = -calt');
    return lines.join('\n') + '\n';
  }

  if (format === 'vscode') {
    const payload = {
      'workbench.colorCustomizations': {
        'editor.background': s.s1,
        'editor.foreground': i.foreground,
        'sideBar.background': s.s0,
        'sideBar.foreground': i.secondaryForeground,
        'activityBar.background': s.s0,
        'titleBar.activeBackground': s.s0,
        'statusBar.background': s.s0,
        'panel.background': s.s1,
        'editorCursor.foreground': a.primary,
        'focusBorder': a.primary,
        'editorGroup.border': b.b1,
        'sideBar.border': b.b1,
        'terminal.background': s.s0,
        'terminal.foreground': i.foreground,
        'terminal.ansiBlack': ansi.black,
        'terminal.ansiRed': ansi.red,
        'terminal.ansiGreen': ansi.green,
        'terminal.ansiYellow': ansi.yellow,
        'terminal.ansiBlue': ansi.blue,
        'terminal.ansiMagenta': ansi.magenta,
        'terminal.ansiCyan': ansi.cyan,
        'terminal.ansiWhite': ansi.white,
        'terminal.ansiBrightBlack': ansi.brightBlack,
        'terminal.ansiBrightRed': ansi.brightRed,
        'terminal.ansiBrightGreen': ansi.brightGreen,
        'terminal.ansiBrightYellow': ansi.brightYellow,
        'terminal.ansiBrightBlue': ansi.brightBlue,
        'terminal.ansiBrightMagenta': ansi.brightMagenta,
        'terminal.ansiBrightCyan': ansi.brightCyan,
        'terminal.ansiBrightWhite': ansi.brightWhite,
      },
      'editor.tokenColorCustomizations': {
        comments: { foreground: syn.comment, fontStyle: 'italic' },
        keywords: syn.keyword,
        functions: syn.fn,
        strings: syn.string,
        numbers: syn.number,
        types: syn.type,
        variables: syn.property,
      },
    };
    return JSON.stringify(payload, null, 2) + '\n';
  }

  // CSS Custom Properties
  const cssLines = [
    `/* Oasis Theme: ${label} (${tokens.mode}) */`,
    ':root {',
    `  --oasis-s0: ${s.s0};`,
    `  --oasis-s1: ${s.s1};`,
    `  --oasis-s2: ${s.s2};`,
    `  --oasis-s3: ${s.s3};`,
    `  --oasis-s4: ${s.s4};`,
    `  --oasis-fg: ${i.foreground};`,
    `  --oasis-fg-secondary: ${i.secondaryForeground};`,
    `  --oasis-fg-muted: ${i.mutedForeground};`,
    `  --oasis-primary: ${a.primary};`,
    `  --oasis-b1: ${b.b1};`,
    `  --oasis-b2: ${b.b2};`,
    `  --oasis-syn-comment: ${syn.comment};`,
    `  --oasis-syn-keyword: ${syn.keyword};`,
    `  --oasis-syn-fn: ${syn.fn};`,
    `  --oasis-syn-string: ${syn.string};`,
    `  --oasis-syn-number: ${syn.number};`,
    `  --oasis-syn-type: ${syn.type};`,
    `  --oasis-syn-property: ${syn.property};`,
    `  --oasis-syn-punct: ${syn.punct};`,
    '}',
  ];
  return cssLines.join('\n') + '\n';
}
