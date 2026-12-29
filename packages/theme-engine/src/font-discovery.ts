import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectExtraEditorCandidates, discoverExtraEditorTypography, type ExtraEditorSource,
} from './font-discovery-editors.js';
import { sanitizeFontName } from './typography.js';

export interface DiscoveredEditorTypography {
  readonly source: 'ghostty' | 'nvim' | 'ghostty+nvim' | ExtraEditorSource;
  readonly monoFontFamily: string;
  readonly italicFontFamily: string;
  readonly fontFeatures: string;
  readonly ligatures: boolean;
  readonly italicComments: boolean;
  readonly italicKeywords: boolean;
  readonly fontThicken: boolean;
  readonly fontSizePx?: number;
  readonly configPaths: readonly string[];
}

export interface FontDiscoveryResult {
  readonly ghostty: {
    readonly found: boolean;
    readonly path: string | null;
    readonly families: readonly string[];
    readonly italicFamily: string | null;
    readonly features: readonly string[];
    readonly fontThicken: boolean;
    readonly fontSizePx: number | null;
  };
  readonly nvim: {
    readonly found: boolean;
    readonly paths: readonly string[];
    readonly guifont: string | null;
    readonly italicComments: boolean;
    readonly italicKeywords: boolean;
  };
  readonly recommended: DiscoveredEditorTypography | null;
  readonly installedCodingFonts: readonly string[];
}

interface KnownFontMatcher {
  readonly family: string;
  readonly pattern: RegExp;
}

const KNOWN_CODING_FONTS: readonly KnownFontMatcher[] = [
  { family: 'FiraCode Nerd Font Mono', pattern: /firacode.*nerd.*mono/i },
  { family: 'FiraCode Nerd Font', pattern: /firacode.*nerd/i },
  { family: 'Fira Code', pattern: /fira[-_\s]?code/i },
  { family: 'Maple Mono NF CN', pattern: /maple[-_\s]?mono.*nf[-_\s]?cn/i },
  { family: 'Maple Mono NF', pattern: /maple[-_\s]?mono.*nf/i },
  { family: 'Maple Mono', pattern: /maple[-_\s]?mono/i },
  { family: 'JetBrainsMono Nerd Font', pattern: /jetbrains.*mono.*nerd/i },
  { family: 'JetBrains Mono', pattern: /jetbrains[-_\s]?mono/i },
  { family: 'Monaspace Neon', pattern: /monaspace[-_\s]?neon/i },
  { family: 'Monaspace Radon', pattern: /monaspace[-_\s]?radon/i },
  { family: 'Monaspace Argon', pattern: /monaspace[-_\s]?argon/i },
  { family: 'Iosevka Nerd Font Mono', pattern: /iosevka.*nerd.*mono/i },
  { family: 'Iosevka', pattern: /iosevka/i },
  { family: 'Cascadia Code', pattern: /cascadia[-_\s]?code|caskaydia/i },
  { family: 'Hack Nerd Font', pattern: /hack.*nerd/i },
  { family: 'Victor Mono', pattern: /victor[-_\s]?mono/i },
  { family: 'CommitMono', pattern: /commit[-_\s]?mono/i },
  { family: 'Geist Mono', pattern: /geist[-_\s]?mono/i },
  { family: 'Berkeley Mono', pattern: /berkeley[-_\s]?mono/i },
  { family: 'LxgwWenKai Mono', pattern: /lxgw.*wenkai.*mono/i },
];

const MAX_CONFIG_BYTES = 128 * 1024;
const FONT_EXT_RE = /\.(ttf|otf|ttc|woff2)$/i;

function safeReadUtf8(filePath: string): string | null {
  try {
    const st = fs.lstatSync(filePath);
    if (!st.isFile() || st.size > MAX_CONFIG_BYTES) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

export function parseGhosttyConfigText(text: string): {
  families: string[];
  italicFamily: string | null;
  features: string[];
  fontThicken: boolean;
  fontSizePx: number | null;
} {
  const families: string[] = [];
  let italicFamily: string | null = null;
  const features: string[] = [];
  let fontThicken = false;
  let fontSizePx: number | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\s*#.*$/, '').trim();
    if (!line) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const rawVal = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '').trim();
    if (!rawVal) continue;
    if (key === 'font-family') {
      const fam = sanitizeFontName(rawVal);
      if (fam && !families.includes(fam)) families.push(fam);
    } else if (key === 'font-family-italic') {
      const fam = sanitizeFontName(rawVal);
      if (fam) italicFamily = fam;
    } else if (key === 'font-feature') {
      const feat = rawVal.replace(/[^a-zA-Z0-9,\s=+-]/g, '').trim();
      if (feat && !features.includes(feat)) features.push(feat);
    } else if (key === 'font-thicken') {
      fontThicken = rawVal.toLowerCase() === 'true' || rawVal === '1';
    } else if (key === 'font-size') {
      const n = Number(rawVal);
      if (Number.isFinite(n) && n >= 8 && n <= 32) fontSizePx = Math.round(n);
    }
  }
  return { families, italicFamily, features, fontThicken, fontSizePx };
}

export function parseNvimConfigText(text: string): {
  guifont: string | null;
  italicComments: boolean;
  italicKeywords: boolean;
} {
  let guifont: string | null = null;
  const gf = /guifont\s*=\s*["']([^"'\r\n]+)["']/.exec(text);
  if (gf) {
    const first = gf[1]!.split(',')[0]?.split(':')[0]?.replace(/\\ /g, ' ').trim() ?? '';
    const clean = sanitizeFontName(first);
    if (clean) guifont = clean;
  }
  const italicComments = /\[?\s*["']?@?comment(?:\.documentation)?["']?\s*\]?\s*=\s*\{[^}]*italic\s*=\s*true/i.test(text);
  const italicKeywords = /\[?\s*["']?@?keyword(?:\.[a-z_]+)?["']?\s*\]?\s*=\s*\{[^}]*italic\s*=\s*true/i.test(text);
  return { guifont, italicComments, italicKeywords };
}

function scanFontDirs(dirs: readonly string[]): string[] {
  const found = new Set<string>();
  for (const dir of dirs) {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { continue; }
    const queue: Array<{ base: string; items: fs.Dirent[]; depth: number }> = [{ base: dir, items: entries, depth: 0 }];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const ent of cur.items) {
        if (ent.isDirectory() && cur.depth < 2) {
          try {
            queue.push({ base: path.join(cur.base, ent.name), items: fs.readdirSync(path.join(cur.base, ent.name), { withFileTypes: true }), depth: cur.depth + 1 });
          } catch {}
        } else if (FONT_EXT_RE.test(ent.name)) {
          for (const matcher of KNOWN_CODING_FONTS) {
            if (!found.has(matcher.family) && matcher.pattern.test(ent.name)) found.add(matcher.family);
          }
        }
      }
    }
  }
  return KNOWN_CODING_FONTS.map((m) => m.family).filter((f) => found.has(f));
}

let cachedResult: { stamp: string; result: FontDiscoveryResult } | null = null;

function statStamp(p: string): string {
  try {
    const st = fs.statSync(p);
    return `${p}:${Math.round(st.mtimeMs)}:${st.size}`;
  } catch {
    return `${p}:0`;
  }
}

const EMPTY_FONT_DISCOVERY: FontDiscoveryResult = {
  ghostty: { found: false, path: null, families: [], italicFamily: null, features: [], fontThicken: false, fontSizePx: null },
  nvim: { found: false, paths: [], guifont: null, italicComments: false, italicKeywords: false },
  recommended: null,
  installedCodingFonts: [],
};

export function discoverLocalTypography(opts: {
  homeDir?: string;
  platform?: NodeJS.Platform;
  extraFontDirs?: readonly string[];
  bypassCache?: boolean;
} = {}): FontDiscoveryResult {
  try {
    return discoverLocalTypographyImpl(opts);
  } catch {
    return EMPTY_FONT_DISCOVERY;
  }
}

function discoverLocalTypographyImpl(opts: {
  homeDir?: string;
  platform?: NodeJS.Platform;
  extraFontDirs?: readonly string[];
  bypassCache?: boolean;
}): FontDiscoveryResult {
  const home = opts.homeDir || os.homedir();
  const platform = opts.platform ?? process.platform;
  const ghosttyCandidates = [
    path.join(home, '.config', 'ghostty', 'config'),
    ...(platform === 'darwin' ? [path.join(home, 'Library', 'Application Support', 'com.mitchellh.ghostty', 'config')] : []),
  ];
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const nvimCandidates = [
    path.join(home, '.config', 'nvim', 'lua', 'chadrc.lua'),
    path.join(home, '.config', 'nvim', 'lua', 'options.lua'),
    path.join(home, '.config', 'nvim', 'init.lua'),
    ...(platform === 'win32' ? [
      path.join(localAppData, 'nvim', 'lua', 'chadrc.lua'),
      path.join(localAppData, 'nvim', 'lua', 'options.lua'),
      path.join(localAppData, 'nvim', 'init.lua'),
    ] : []),
  ];
  const extraPaths = collectExtraEditorCandidates(home, platform).map((c) => c.path);
  const fontDirs = opts.extraFontDirs
    ? [...opts.extraFontDirs]
    : platform === 'darwin'
      ? [path.join(home, 'Library', 'Fonts'), '/Library/Fonts']
      : platform === 'win32'
        ? [path.join(home, 'AppData', 'Local', 'Microsoft', 'Windows', 'Fonts'), path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts')]
        : [path.join(home, '.local', 'share', 'fonts'), '/usr/local/share/fonts', '/usr/share/fonts'];

  const stamp = [...ghosttyCandidates, ...nvimCandidates, ...extraPaths, ...fontDirs].map(statStamp).join('|');
  if (!opts.bypassCache && cachedResult && cachedResult.stamp === stamp) {
    return cachedResult.result;
  }

  let ghosttyPath: string | null = null;
  let ghosttyParsed = { families: [] as string[], italicFamily: null as string | null, features: [] as string[], fontThicken: false, fontSizePx: null as number | null };
  for (const cand of ghosttyCandidates) {
    const txt = safeReadUtf8(cand);
    if (txt !== null) {
      ghosttyPath = cand;
      ghosttyParsed = parseGhosttyConfigText(txt);
      break;
    }
  }

  const nvimPaths: string[] = [];
  let nvimGuifont: string | null = null;
  let nvimItalicComments = false;
  let nvimItalicKeywords = false;
  for (const cand of nvimCandidates) {
    const txt = safeReadUtf8(cand);
    if (txt === null) continue;
    nvimPaths.push(cand);
    const parsed = parseNvimConfigText(txt);
    if (!nvimGuifont && parsed.guifont) nvimGuifont = parsed.guifont;
    if (parsed.italicComments) nvimItalicComments = true;
    if (parsed.italicKeywords) nvimItalicKeywords = true;
  }

  const installedCodingFonts = scanFontDirs(fontDirs);
  const monoList = ghosttyParsed.families.length > 0
    ? ghosttyParsed.families
    : nvimGuifont ? [nvimGuifont] : [];
  const italicFamily = ghosttyParsed.italicFamily
    ?? (monoList.length > 1 ? monoList[1]! : monoList[0] ?? '');

  let recommended: DiscoveredEditorTypography | null = null;
  if (monoList.length > 0 || nvimItalicComments || nvimItalicKeywords) {
    const source: DiscoveredEditorTypography['source'] = ghosttyPath && nvimPaths.length
      ? 'ghostty+nvim' : ghosttyPath ? 'ghostty' : 'nvim';
    const feats = ghosttyParsed.features.length ? ghosttyParsed.features.join(', ') : 'calt, liga';
    const hasNegLiga = ghosttyParsed.features.some((f) => /^-liga\b|^liga\s*=\s*0/i.test(f));
    recommended = {
      source,
      monoFontFamily: monoList.join(', '),
      italicFontFamily: italicFamily,
      fontFeatures: feats,
      ligatures: !hasNegLiga,
      italicComments: nvimItalicComments || Boolean(ghosttyParsed.italicFamily),
      italicKeywords: nvimItalicKeywords,
      fontThicken: ghosttyParsed.fontThicken,
      ...(ghosttyParsed.fontSizePx ? { fontSizePx: ghosttyParsed.fontSizePx } : {}),
      configPaths: [...(ghosttyPath ? [ghosttyPath] : []), ...nvimPaths],
    };
  } else {
    const extra = discoverExtraEditorTypography(home, platform);
    if (extra) {
      recommended = {
        source: extra.source,
        monoFontFamily: extra.monoFontFamily,
        italicFontFamily: extra.italicFontFamily,
        fontFeatures: extra.fontFeatures,
        ligatures: extra.ligatures,
        italicComments: true,
        italicKeywords: false,
        fontThicken: false,
        ...(extra.fontSizePx ? { fontSizePx: extra.fontSizePx } : {}),
        configPaths: [extra.path],
      };
    }
  }

  const result: FontDiscoveryResult = {
    ghostty: {
      found: Boolean(ghosttyPath),
      path: ghosttyPath,
      families: ghosttyParsed.families,
      italicFamily: ghosttyParsed.italicFamily,
      features: ghosttyParsed.features,
      fontThicken: ghosttyParsed.fontThicken,
      fontSizePx: ghosttyParsed.fontSizePx,
    },
    nvim: {
      found: nvimPaths.length > 0,
      paths: nvimPaths,
      guifont: nvimGuifont,
      italicComments: nvimItalicComments,
      italicKeywords: nvimItalicKeywords,
    },
    recommended,
    installedCodingFonts,
  };
  if (!opts.bypassCache) cachedResult = { stamp, result };
  return result;
}
