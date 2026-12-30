import type { TypographyPreset } from '@agy-oasis/theme-engine';
import type { FontDiscoverySnapshot } from '../types.js';

export interface PresetFontStatus {
  readonly probed: boolean;
  readonly ready: boolean;
  readonly missing: readonly string[];
  readonly brewCmd: string | null;
}

const FONT_TO_CASK: Readonly<Record<string, string>> = {
  Inter: 'font-inter',
  'IBM Plex Sans SC': 'font-ibm-plex-sans-sc',
  'LXGW WenKai': 'font-lxgw-wenkai',
  Newsreader: 'font-newsreader',
  'FiraCode Nerd Font Mono': 'font-fira-code-nerd-font',
  'Maple Mono NF CN': 'font-maple-mono-nf-cn',
  'JetBrains Mono': 'font-jetbrains-mono-nerd-font',
  'Monaspace Neon': 'font-monaspace',
  'Iosevka Nerd Font Mono': 'font-iosevka-nerd-font',
};

const PRESET_REQUIREMENTS: Readonly<Record<TypographyPreset['id'], { ui?: readonly string[]; mono?: readonly string[] }>> = {
  native: {},
  'fira-maple': { mono: ['FiraCode Nerd Font Mono', 'Maple Mono NF CN'] },
  'ibm-plex-cn': { ui: ['IBM Plex Sans SC', 'Inter'], mono: ['FiraCode Nerd Font Mono'] },
  'wenkai-studio': { ui: ['LXGW WenKai'], mono: ['Maple Mono NF CN'] },
  'hiragino-editorial': { ui: ['Hiragino Sans GB'], mono: ['FiraCode Nerd Font Mono'] },
  'swiss-workbench': { ui: ['Inter'], mono: ['FiraCode Nerd Font Mono'] },
  'editorial-book': { ui: ['Songti SC'], mono: ['Maple Mono NF CN'] },
  'apple-studio': { ui: ['SF Pro Text', 'PingFang SC'], mono: ['SF Mono'] },
  'maple-cn': { mono: ['Maple Mono NF CN'] },
  'jetbrains-mono': { mono: ['JetBrains Mono'] },
  monaspace: { mono: ['Monaspace Neon'] },
  iosevka: { mono: ['Iosevka Nerd Font Mono'] },
};

function hasFamily(set: ReadonlySet<string>, family: string): boolean {
  const key = family.toLowerCase();
  if (set.has(key)) return true;
  if (key.startsWith('firacode')) return set.has('fira code') || set.has('firacode nerd font');
  if (key.startsWith('maple mono')) return set.has('maple mono') || set.has('maple mono nf');
  if (key.startsWith('jetbrains')) return set.has('jetbrainsmono nerd font');
  if (key.startsWith('iosevka')) return set.has('iosevka');
  return false;
}

export function resolvePresetFontStatus(
  presetId: TypographyPreset['id'],
  discovery: FontDiscoverySnapshot | null,
): PresetFontStatus {
  if (!discovery || (!discovery.installedCodingFonts && !discovery.installedUiFonts)) {
    return { probed: false, ready: true, missing: [], brewCmd: null };
  }
  const req = PRESET_REQUIREMENTS[presetId];
  if (!req || (!req.ui?.length && !req.mono?.length)) {
    return { probed: true, ready: true, missing: [], brewCmd: null };
  }
  const uiSet = new Set((discovery.installedUiFonts ?? []).map((f) => f.toLowerCase()));
  const monoSet = new Set([...(discovery.installedCodingFonts ?? []), ...(discovery.installedUiFonts ?? [])].map((f) => f.toLowerCase()));
  const missing: string[] = [];
  for (const f of req.ui ?? []) if (!hasFamily(uiSet, f)) missing.push(f);
  for (const f of req.mono ?? []) if (!hasFamily(monoSet, f)) missing.push(f);
  if (missing.length === 0) return { probed: true, ready: true, missing: [], brewCmd: null };
  const casks = Array.from(new Set(missing.map((m) => FONT_TO_CASK[m]).filter((c): c is string => Boolean(c))));
  const isMac = !discovery.platform || discovery.platform === 'darwin';
  return {
    probed: true,
    ready: false,
    missing,
    brewCmd: isMac && casks.length ? `brew install --cask ${casks.join(' ')}` : null,
  };
}
