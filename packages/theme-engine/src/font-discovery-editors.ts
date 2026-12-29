import fs from 'node:fs';
import path from 'node:path';
import { sanitizeFontName } from './typography.js';

export type ExtraEditorSource = 'kitty' | 'wezterm' | 'alacritty' | 'windows-terminal' | 'vscode';

export interface ParsedExtraEditorFont {
  readonly source: ExtraEditorSource;
  readonly path: string;
  readonly monoFontFamily: string;
  readonly italicFontFamily: string;
  readonly fontFeatures: string;
  readonly ligatures: boolean;
  readonly fontSizePx?: number;
}

const MAX_BYTES = 128 * 1024;

function readSmallFile(filePath: string): string | null {
  try {
    const st = fs.lstatSync(filePath);
    if (!st.isFile() || st.size > MAX_BYTES) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function stripJsoncComments(raw: string): string {
  // Strip // and /* */ outside strings safely for VS Code / Windows Terminal JSONC.
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    const nx = raw[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === '/' && nx === '/') { while (i < raw.length && raw[i] !== '\n') i++; out += '\n'; continue; }
    if (ch === '/' && nx === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i++; continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

export function parseVscodeSettingsText(text: string): Omit<ParsedExtraEditorFont, 'source' | 'path'> | null {
  try {
    const obj = JSON.parse(stripJsoncComments(text)) as Record<string, unknown>;
    const rawFam = typeof obj['editor.fontFamily'] === 'string' ? obj['editor.fontFamily'] : '';
    const families = rawFam.split(',').map((s) => sanitizeFontName(s.replace(/^["']|["']$/g, '').trim())).filter(Boolean);
    if (!families.length) return null;
    const rawLig = obj['editor.fontLigatures'];
    let ligatures = true;
    let fontFeatures = 'calt, liga';
    if (rawLig === false) { ligatures = false; fontFeatures = ''; }
    else if (typeof rawLig === 'string' && rawLig.trim()) {
      const cleaned = rawLig.replace(/["']/g, '').replace(/[^a-zA-Z0-9,\s=+-]/g, '').trim();
      if (cleaned) fontFeatures = cleaned;
    }
    const rawSize = Number(obj['editor.fontSize']);
    const fontSizePx = Number.isFinite(rawSize) && rawSize >= 8 && rawSize <= 32 ? Math.round(rawSize) : undefined;
    return {
      monoFontFamily: families.join(', '),
      italicFontFamily: families[0]!,
      fontFeatures,
      ligatures,
      ...(fontSizePx ? { fontSizePx } : {}),
    };
  } catch {
    return null;
  }
}

export function parseWindowsTerminalSettingsText(text: string): Omit<ParsedExtraEditorFont, 'source' | 'path'> | null {
  try {
    const obj = JSON.parse(stripJsoncComments(text)) as {
      profiles?: { defaults?: { font?: { face?: string; size?: number }; fontFace?: string; fontSize?: number } };
    };
    const def = obj.profiles?.defaults;
    const rawFace = def?.font?.face ?? def?.fontFace ?? '';
    const face = sanitizeFontName(rawFace);
    if (!face) return null;
    const rawSize = Number(def?.font?.size ?? def?.fontSize);
    const fontSizePx = Number.isFinite(rawSize) && rawSize >= 8 && rawSize <= 32 ? Math.round(rawSize) : undefined;
    return {
      monoFontFamily: face,
      italicFontFamily: face,
      fontFeatures: 'calt, liga',
      ligatures: true,
      ...(fontSizePx ? { fontSizePx } : {}),
    };
  } catch {
    return null;
  }
}

export function parseKittyConfigText(text: string): Omit<ParsedExtraEditorFont, 'source' | 'path'> | null {
  let mono = '';
  let italic = '';
  let ligatures = true;
  let fontSizePx: number | undefined;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\s*#.*$/, '').trim();
    if (!line) continue;
    const m = /^(\S+)\s+(.+)$/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const val = m[2]!.trim().replace(/^family=["']?([^"']+)["']?$/i, '$1').trim();
    if (key === 'font_family' && val.toLowerCase() !== 'auto') mono = sanitizeFontName(val);
    else if (key === 'italic_font' && val.toLowerCase() !== 'auto') italic = sanitizeFontName(val);
    else if (key === 'disable_ligatures' && val.toLowerCase() === 'always') ligatures = false;
    else if (key === 'font_size') {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 8 && n <= 32) fontSizePx = Math.round(n);
    }
  }
  if (!mono) return null;
  return {
    monoFontFamily: mono,
    italicFontFamily: italic || mono,
    fontFeatures: ligatures ? 'calt, liga' : '',
    ligatures,
    ...(fontSizePx ? { fontSizePx } : {}),
  };
}

export function parseAlacrittyConfigText(text: string): Omit<ParsedExtraEditorFont, 'source' | 'path'> | null {
  let section = '';
  let mono = '';
  let italic = '';
  let fontSizePx: number | undefined;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const sec = /^\[([^\]]+)\]$/.exec(line);
    if (sec) { section = sec[1]!.trim().toLowerCase(); continue; }
    const kv = /^([a-z0-9_.-]+)\s*=\s*(.+)$/.exec(line);
    if (!kv) continue;
    const k = kv[1]!.toLowerCase();
    const v = kv[2]!.trim().replace(/^["']|["']$/g, '').trim();
    if ((section === 'font.normal' || (section === 'font' && k === 'normal.family')) && (k === 'family' || k === 'normal.family')) {
      mono = sanitizeFontName(v);
    } else if ((section === 'font.italic' || (section === 'font' && k === 'italic.family')) && (k === 'family' || k === 'italic.family')) {
      italic = sanitizeFontName(v);
    } else if (section === 'font' && k === 'size') {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 8 && n <= 32) fontSizePx = Math.round(n);
    }
  }
  if (!mono) return null;
  return {
    monoFontFamily: mono,
    italicFontFamily: italic || mono,
    fontFeatures: 'calt, liga',
    ligatures: true,
    ...(fontSizePx ? { fontSizePx } : {}),
  };
}

export function parseWeztermConfigText(text: string): Omit<ParsedExtraEditorFont, 'source' | 'path'> | null {
  const families: string[] = [];
  const fb = /wezterm\.font_with_fallback\s*\(\s*\{([\s\S]*?)\}\s*\)/.exec(text);
  if (fb) {
    for (const m of fb[1]!.matchAll(/["']([^"'\r\n]+)["']/g)) {
      const f = sanitizeFontName(m[1]!);
      if (f && !families.includes(f)) families.push(f);
    }
  }
  if (!families.length) {
    const single = /wezterm\.font\s*\(\s*(?:\{[^}]*family\s*=\s*)?["']([^"'\r\n]+)["']/.exec(text);
    if (single) {
      const f = sanitizeFontName(single[1]!);
      if (f) families.push(f);
    }
  }
  if (!families.length) return null;
  const sz = /\bfont_size\s*=\s*(\d+(?:\.\d+)?)/.exec(text);
  const rawSz = sz ? Number(sz[1]) : NaN;
  const fontSizePx = Number.isFinite(rawSz) && rawSz >= 8 && rawSz <= 32 ? Math.round(rawSz) : undefined;
  return {
    monoFontFamily: families.join(', '),
    italicFontFamily: families[1] ?? families[0]!,
    fontFeatures: 'calt, liga',
    ligatures: true,
    ...(fontSizePx ? { fontSizePx } : {}),
  };
}

export function collectExtraEditorCandidates(home: string, platform: NodeJS.Platform): Array<{ source: ExtraEditorSource; path: string }> {
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const out: Array<{ source: ExtraEditorSource; path: string }> = [
    { source: 'kitty', path: path.join(home, '.config', 'kitty', 'kitty.conf') },
    { source: 'wezterm', path: path.join(home, '.config', 'wezterm', 'wezterm.lua') },
    { source: 'wezterm', path: path.join(home, '.wezterm.lua') },
    { source: 'alacritty', path: path.join(home, '.config', 'alacritty', 'alacritty.toml') },
  ];
  if (platform === 'win32') {
    out.push({ source: 'alacritty', path: path.join(appData, 'alacritty', 'alacritty.toml') });
    out.push({ source: 'windows-terminal', path: path.join(localAppData, 'Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json') });
    out.push({ source: 'windows-terminal', path: path.join(localAppData, 'Microsoft', 'Windows Terminal', 'settings.json') });
    out.push({ source: 'vscode', path: path.join(appData, 'Code', 'User', 'settings.json') });
  } else if (platform === 'darwin') {
    out.push({ source: 'vscode', path: path.join(home, 'Library', 'Application Support', 'Code', 'User', 'settings.json') });
  } else {
    out.push({ source: 'vscode', path: path.join(home, '.config', 'Code', 'User', 'settings.json') });
  }
  return out;
}

export function discoverExtraEditorTypography(home: string, platform: NodeJS.Platform): ParsedExtraEditorFont | null {
  for (const cand of collectExtraEditorCandidates(home, platform)) {
    const txt = readSmallFile(cand.path);
    if (!txt) continue;
    const parsed =
      cand.source === 'kitty' ? parseKittyConfigText(txt)
        : cand.source === 'wezterm' ? parseWeztermConfigText(txt)
          : cand.source === 'alacritty' ? parseAlacrittyConfigText(txt)
            : cand.source === 'windows-terminal' ? parseWindowsTerminalSettingsText(txt)
              : parseVscodeSettingsText(txt);
    if (parsed) return { source: cand.source, path: cand.path, ...parsed };
  }
  return null;
}
