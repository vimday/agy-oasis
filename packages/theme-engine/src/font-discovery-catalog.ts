import fs from 'node:fs';
import path from 'node:path';

export interface KnownFontMatcher {
  readonly family: string;
  readonly pattern: RegExp;
}

export const KNOWN_CODING_FONTS: readonly KnownFontMatcher[] = [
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

export const KNOWN_UI_FONTS: readonly KnownFontMatcher[] = [
  { family: 'IBM Plex Sans SC', pattern: /ibm[-_\s]?plex[-_\s]?sans[-_\s]?sc/i },
  { family: 'LXGW WenKai', pattern: /lxgw[-_\s]?wenkai(?!.*mono)/i },
  { family: 'Inter', pattern: /^inter(?:[-_.\s]|var|display)/i },
  { family: 'Newsreader', pattern: /^newsreader/i },
  { family: 'HarmonyOS Sans SC', pattern: /harmonyos[-_\s]?sans[-_\s]?sc/i },
  { family: 'MiSans', pattern: /^misans(?:[-_.\s]|vf)/i },
  { family: 'Source Han Sans SC', pattern: /source[-_\s]?han[-_\s]?sans(?:[-_\s]?(?:sc|cn|vf)|\.)/i },
  { family: 'Noto Sans SC', pattern: /noto[-_\s]?sans[-_\s]?(?:sc|cjk[-_\s]?sc|cjk\b)/i },
  { family: 'Source Han Serif SC', pattern: /source[-_\s]?han[-_\s]?serif(?:[-_\s]?(?:sc|cn|vf)|\.)/i },
  { family: 'Noto Serif CJK SC', pattern: /noto[-_\s]?serif[-_\s]?(?:sc|cjk[-_\s]?sc|cjk\b)/i },
  { family: 'Hiragino Sans GB', pattern: /hiragino[-_\s]?sans[-_\s]?gb/i },
  { family: 'Songti SC', pattern: /^songti\./i },
];

// Guaranteed macOS system families (PingFang moved to /System/Library/AssetsV2 on macOS 15+).
export const MACOS_BUILTIN_UI_FONTS: readonly string[] = [
  'SF Pro Text', 'SF Mono', 'PingFang SC', 'Hiragino Sans GB', 'Songti SC',
];

const FONT_EXT_RE = /\.(ttf|otf|ttc|woff2)$/i;

export function scanInstalledFonts(
  dirs: readonly string[],
  platform: NodeJS.Platform,
  includeSystemBuiltins = true,
): { installedCodingFonts: string[]; installedUiFonts: string[] } {
  const coding = new Set<string>();
  const ui = new Set<string>();
  if (includeSystemBuiltins && platform === 'darwin') {
    for (const f of MACOS_BUILTIN_UI_FONTS) ui.add(f);
  }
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
            const sub = path.join(cur.base, ent.name);
            queue.push({ base: sub, items: fs.readdirSync(sub, { withFileTypes: true }), depth: cur.depth + 1 });
          } catch {}
        } else if (FONT_EXT_RE.test(ent.name)) {
          for (const m of KNOWN_CODING_FONTS) if (!coding.has(m.family) && m.pattern.test(ent.name)) coding.add(m.family);
          for (const m of KNOWN_UI_FONTS) if (!ui.has(m.family) && m.pattern.test(ent.name)) ui.add(m.family);
        }
      }
    }
  }
  const orderedUi = [
    ...KNOWN_UI_FONTS.map((m) => m.family).filter((f) => ui.has(f)),
    ...MACOS_BUILTIN_UI_FONTS.filter((f) => ui.has(f) && !KNOWN_UI_FONTS.some((m) => m.family === f)),
  ];
  return {
    installedCodingFonts: KNOWN_CODING_FONTS.map((m) => m.family).filter((f) => coding.has(f)),
    installedUiFonts: orderedUi,
  };
}
