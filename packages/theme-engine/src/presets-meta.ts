import type { OklchThemeSeed, ThemePreset, ThemePresetId } from './types.js';

export const THEME_PRESET_IDS: readonly ThemePresetId[] = Object.freeze([
  'atelier', 'folio', 'inkslate', 'nocturne', 'monolith', 'kanso', 'ocean', 'flexoki', 'kanagawa', 'rams', 'velvet', 'prism', 'celadon', 'aperture',
  'mist', 'alabaster', 'latte', 'solarized', 'sakura', 'porcelain', 'matcha', 'washi', 'travertine',
  'onyx', 'palenight', 'oceanic', 'darker', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk',
  'dracula', 'tokyonight', 'nord', 'catppuccin', 'gruvbox', 'rosepine', 'carbon', 'verdigris', 'bordeaux', 'titanium',
]);

const FLAT_DARK_SCHOOL = new Set(['onyx', 'palenight', 'oceanic', 'darker']);

type PresetSeedInput = Omit<OklchThemeSeed, 'mode' | 'radiusScale' | 'fontWeightScale'>;

function makePreset(
  id: ThemePresetId,
  name: string,
  zhName: string,
  description: string,
  mode: 'light' | 'dark',
  beamPaletteId: string,
  seed: PresetSeedInput,
  darkCounterpart?: PresetSeedInput,
  flat?: boolean,
): ThemePreset {
  const lightOrPrimary = Object.freeze({ mode, ...seed, radiusScale: 1.0, fontWeightScale: 1.0 });
  const darkSeed = darkCounterpart
    ? Object.freeze({ mode: 'dark' as const, ...darkCounterpart, radiusScale: 1.0, fontWeightScale: 1.0 })
    : undefined;
  const school = darkSeed ? 'flagship' : mode === 'light' ? 'light' : FLAT_DARK_SCHOOL.has(id) ? 'flatDark' : 'classicDark';
  return Object.freeze({
    id, name, zhName, description, mode, school, beamPaletteId,
    ...(darkSeed ? { adaptive: true, seeds: Object.freeze({ light: lightOrPrimary, dark: darkSeed }) } : {}),
    ...(flat ? { flat: true } : {}),
    seed: lightOrPrimary,
  });
}

export const THEME_PRESETS: readonly ThemePreset[] = Object.freeze([
  makePreset(
    'atelier', 'Atelier', '静域青石',
    'Default flagship: architectural matte graphite (#111318) & Swiss ceramic plaster (#F6F6F4) with Nordic periwinkle focus and Ghostty-calibrated syntax.',
    'light', 'atelier-fjord',
    { surfaceHue: 96, surfaceChroma: 0.0032, baseL: 0.972, stepDeltaL: 0.020, accentHue: 266, accentChroma: 0.118, accentL: 0.47, warmth: 0.02, contrast: 1.04 },
    { surfaceHue: 266, surfaceChroma: 0.0102, baseL: 0.186, stepDeltaL: 0.022, accentHue: 268, accentChroma: 0.106, accentL: 0.725, warmth: -0.01, contrast: 1.04 },
  ),
  makePreset(
    'folio', 'Folio', '墨笺书房',
    'Adaptive archival cotton paper & Japanese sumi-carbon with burnished champagne-bronze ink crafted for deep coding and research.',
    'light', 'folio-bronze',
    { surfaceHue: 86, surfaceChroma: 0.0105, baseL: 0.962, stepDeltaL: 0.022, accentHue: 68, accentChroma: 0.088, warmth: 0.14, contrast: 1.03 },
    { surfaceHue: 70, surfaceChroma: 0.0060, baseL: 0.180, stepDeltaL: 0.022, accentHue: 68, accentChroma: 0.078, warmth: 0.08, contrast: 1.03 },
  ),
  makePreset(
    'inkslate', 'Inkslate', '幽蓝墨境',
    'Adaptive Ghostty & Neovim blue-graphite slate with glacier cyan accents, harmonized syntax tokens, and crisp glacial daylight polarity.',
    'light', 'inkslate-cyan',
    { surfaceHue: 238, surfaceChroma: 0.0065, baseL: 0.968, stepDeltaL: 0.021, accentHue: 206, accentChroma: 0.125, warmth: -0.06, contrast: 1.04 },
    { surfaceHue: 254, surfaceChroma: 0.0125, baseL: 0.178, stepDeltaL: 0.021, accentHue: 204, accentChroma: 0.112, warmth: -0.04, contrast: 1.04 },
  ),
  makePreset(
    'nocturne', 'Nocturne', '星夜琉璃',
    'Midnight blue-violet obsidian glass with ice-cyan, coral-rose & wisteria syntax harmony, paired with porcelain-twilight daylight.',
    'light', 'nocturne-orchid',
    { surfaceHue: 276, surfaceChroma: 0.0085, baseL: 0.970, stepDeltaL: 0.020, accentHue: 290, accentChroma: 0.132, accentL: 0.48, warmth: -0.02, contrast: 1.04 },
    { surfaceHue: 276, surfaceChroma: 0.0160, baseL: 0.186, stepDeltaL: 0.020, accentHue: 288, accentChroma: 0.112, accentL: 0.745, warmth: -0.04, contrast: 1.04, inkWarmth: 0.08 },
  ),
  makePreset(
    'monolith', 'Monolith', '极简冷岩',
    'Adaptive architectural monochrome: zero-cast cool obsidian graphite (#0D0E0F) with glacial silver-ice focal & Swiss gallery plaster (#F9FAFB) with razor slate ink.',
    'light', 'monolith-silver',
    { surfaceHue: 250, surfaceChroma: 0.0022, baseL: 0.985, stepDeltaL: 0.017, accentHue: 252, accentChroma: 0.040, accentL: 0.36, warmth: 0.0, contrast: 1.04 },
    { surfaceHue: 255, surfaceChroma: 0.0032, baseL: 0.162, stepDeltaL: 0.022, accentHue: 252, accentChroma: 0.045, accentL: 0.84, warmth: 0.0, contrast: 1.04 },
    true,
  ),
  makePreset(
    'kanso', 'Kanso', '枯山石庭',
    'Adaptive Kinfolk dry-garden editorial: zero-yellowing limestone-washi paper (#F7F4EF) & charred cedar sumi-slate (#171412) with quiet Kyoto moss-jade accents.',
    'light', 'kanso-jade',
    { surfaceHue: 82, surfaceChroma: 0.0075, baseL: 0.968, stepDeltaL: 0.019, accentHue: 158, accentChroma: 0.072, accentL: 0.48, warmth: 0.06, contrast: 1.04 },
    { surfaceHue: 70, surfaceChroma: 0.0062, baseL: 0.194, stepDeltaL: 0.022, accentHue: 158, accentChroma: 0.068, accentL: 0.76, warmth: 0.04, contrast: 1.04 },
    true,
  ),
  makePreset(
    'ocean', 'Ocean', '深海平境',
    'Adaptive monolithic flat borderless abyssal navy (#0F111A) & gallery white (#FAFAFA) with luminous Material teal (#80CBC4 / #00796B) and soft-pastel syntax.',
    'light', 'ocean-teal',
    { surfaceHue: 220, surfaceChroma: 0.0012, baseL: 0.985, stepDeltaL: 0.016, accentHue: 181, accentChroma: 0.093, accentL: 0.517, warmth: 0.0, contrast: 1.04 },
    { surfaceHue: 274.6, surfaceChroma: 0.0188, baseL: 0.180, stepDeltaL: 0.019, accentHue: 188, accentChroma: 0.076, accentL: 0.791, warmth: 0.0, contrast: 1.04 },
    true,
  ),
  makePreset(
    'flexoki', 'Flexoki', '墨纸柔光',
    'Archival cotton paper (#FCF9F0) & warm sumi-espresso (#131210) calibrated to mineral pigments for 8-hour reading, research & deep coding.',
    'light', 'flexoki-cyan',
    { surfaceHue: 96, surfaceChroma: 0.014, baseL: 0.984, stepDeltaL: 0.019, accentHue: 192, accentChroma: 0.095, accentL: 0.48, warmth: 0.12, contrast: 1.04, inkWarmth: 0.16 },
    { surfaceHue: 80, surfaceChroma: 0.0046, baseL: 0.180, stepDeltaL: 0.020, accentHue: 186, accentChroma: 0.082, accentL: 0.75, warmth: 0.08, contrast: 1.04, inkWarmth: 0.28 },
    true,
  ),
  makePreset(
    'kanagawa', 'Kanagawa', '浮世浪墨',
    'Adaptive seamless velvet sumi-midnight (#13141B) with warm Fuji silk ivory (#ECE9DF) & sunlit Lotus washi daylight with mineral sapphire accents.',
    'light', 'kanagawa-wave',
    { surfaceHue: 94, surfaceChroma: 0.018, baseL: 0.954, stepDeltaL: 0.022, accentHue: 266, accentChroma: 0.118, accentL: 0.46, warmth: 0.16, contrast: 1.04, inkWarmth: 0.12 },
    { surfaceHue: 268, surfaceChroma: 0.0125, baseL: 0.184, stepDeltaL: 0.019, accentHue: 248, accentChroma: 0.076, accentL: 0.76, warmth: -0.02, contrast: 1.04, inkWarmth: 0.48 },
    true,
  ),
  makePreset(
    'rams', 'Rams', '博朗极境',
    'Adaptive Dieter Rams industrial precision: anodized silver-aluminum & deep matte graphite chassis punctuated by surgical Braun Signal Orange.',
    'light', 'rams-orange',
    { surfaceHue: 95, surfaceChroma: 0.003, baseL: 0.954, stepDeltaL: 0.020, accentHue: 36, accentChroma: 0.178, accentL: 0.56, warmth: 0.0, contrast: 1.05 },
    { surfaceHue: 240, surfaceChroma: 0.0025, baseL: 0.180, stepDeltaL: 0.020, accentHue: 38, accentChroma: 0.142, accentL: 0.74, warmth: 0.0, contrast: 1.05 },
    true,
  ),
  makePreset(
    'velvet', 'Velvet', '丝绒暮金',
    'Adaptive seamless satin anthracite-velvet (#121317) with brushed rose-cashmere (#D4B49C) & gallery silk-linen (#F8F6F3) with smoked rosewood.',
    'light', 'velvet-cashmere',
    { surfaceHue: 70, surfaceChroma: 0.0055, baseL: 0.974, stepDeltaL: 0.018, accentHue: 42, accentChroma: 0.088, accentL: 0.44, warmth: 0.04, contrast: 1.04, inkWarmth: 0.14 },
    { surfaceHue: 252, surfaceChroma: 0.0055, baseL: 0.184, stepDeltaL: 0.018, accentHue: 52, accentChroma: 0.058, accentL: 0.79, warmth: 0.02, contrast: 1.04, inkWarmth: 0.30 },
    true,
  ),
  makePreset(
    'prism', 'Oasis Prism', '绿洲棱镜',
    'Signature OASIS flagship: gallery optical porcelain (#F5F8FA) with Zeiss sapphire (#1B5DAF) & velvet obsidian slate (#111419) with refracted platinum-ice, opal-violet & champagne optics.',
    'light', 'prism-optical',
    { surfaceHue: 252, surfaceChroma: 0.0042, baseL: 0.977, stepDeltaL: 0.018, accentHue: 256, accentChroma: 0.145, accentL: 0.485, warmth: -0.02, contrast: 1.04, inkWarmth: -0.06 },
    { surfaceHue: 258, surfaceChroma: 0.0115, baseL: 0.192, stepDeltaL: 0.020, accentHue: 236, accentChroma: 0.084, accentL: 0.785, warmth: 0.0, contrast: 1.04, inkWarmth: 0.14 },
    true,
  ),
  makePreset(
    'celadon', 'Celadon', '天青汝窑',
    'Song Dynasty Ru-ware sky-after-rain porcelain (#F0F5F5) & shadow-celadon ink glaze (#10171A) paired with agate celadon teal, ice-crackle cyan & restrained Kintsugi gold.',
    'light', 'celadon-ruware',
    { surfaceHue: 196, surfaceChroma: 0.0056, baseL: 0.967, stepDeltaL: 0.018, accentHue: 215, accentChroma: 0.076, accentL: 0.490, warmth: 0.0, contrast: 1.04 },
    { surfaceHue: 218, surfaceChroma: 0.0115, baseL: 0.198, stepDeltaL: 0.019, accentHue: 204, accentChroma: 0.068, accentL: 0.790, warmth: 0.0, contrast: 1.04 },
    true,
  ),
  makePreset(
    'aperture', 'Aperture', '徕卡光圈',
    'Leica anodized silver-magnesium (#F4F4F2) & zero-cast matte darkroom black (#111214) punctuated surgically by optical Leica crimson (#C8322B / #E04F44).',
    'light', 'aperture-leica',
    { surfaceHue: 106, surfaceChroma: 0.0024, baseL: 0.966, stepDeltaL: 0.018, accentHue: 26, accentChroma: 0.178, accentL: 0.520, warmth: 0.0, contrast: 1.05 },
    { surfaceHue: 258, surfaceChroma: 0.0032, baseL: 0.181, stepDeltaL: 0.019, accentHue: 27, accentChroma: 0.165, accentL: 0.720, warmth: 0.0, contrast: 1.05 },
    true,
  ),
  makePreset('mist', 'Mist', '宣纸晨雾', 'Soft xuan-paper morning mist with quiet celadon ink accents.', 'light', 'celadon-mist',
    { surfaceHue: 86, surfaceChroma: 0.011, baseL: 0.958, stepDeltaL: 0.026, accentHue: 186, accentChroma: 0.095, warmth: 0.14, contrast: 1.0 }),
  makePreset('alabaster', 'Alabaster', '暖白陶瓷', 'Minimalist gallery paper (#F7F7F7) with disciplined studio cobalt accents and restrained syntax noise.', 'light', 'terracotta-warm',
    { surfaceHue: 80, surfaceChroma: 0.002, baseL: 0.974, stepDeltaL: 0.020, accentHue: 264, accentChroma: 0.142, accentL: 0.47, warmth: 0.0, contrast: 1.04 }),
  makePreset('latte', 'Catppuccin Latte', '拿铁柔光', 'Soft Catppuccin Latte parchment surfaces with refined mauve-violet accents.', 'light', 'catppuccin-latte',
    { surfaceHue: 258, surfaceChroma: 0.012, baseL: 0.946, stepDeltaL: 0.026, accentHue: 294, accentChroma: 0.145, warmth: -0.04, contrast: 1.04 }),
  makePreset('solarized', 'Solarized Light', '暖沙日光', 'Iconic warm cream-sand Solarized surfaces with clear cerulean blue accents.', 'light', 'solarized-day',
    { surfaceHue: 88, surfaceChroma: 0.024, baseL: 0.952, stepDeltaL: 0.025, accentHue: 218, accentChroma: 0.125, warmth: 0.32, contrast: 1.04 }),
  makePreset('sakura', 'Sakura', '初樱和纸', 'Delicate Kyoto cherry-blossom washi paper with crisp sakura-crimson ink accents.', 'light', 'sakura-petal',
    { surfaceHue: 14, surfaceChroma: 0.015, baseL: 0.964, stepDeltaL: 0.025, accentHue: 352, accentChroma: 0.142, warmth: 0.12, contrast: 1.04 }),
  makePreset('porcelain', 'Porcelain', '青花冷瓷', 'Cool Swiss drafting porcelain paper with ultramarine cobalt accents.', 'light', 'porcelain-cobalt',
    { surfaceHue: 235, surfaceChroma: 0.005, baseL: 0.970, stepDeltaL: 0.024, accentHue: 262, accentChroma: 0.175, warmth: -0.06, contrast: 1.04 }),
  makePreset('matcha', 'Matcha', '宇治茶笺', 'Kyoto Uji matcha studio paper with botanical emerald ink accents.', 'light', 'matcha-studio',
    { surfaceHue: 132, surfaceChroma: 0.014, baseL: 0.956, stepDeltaL: 0.025, accentHue: 146, accentChroma: 0.120, warmth: 0.08, contrast: 1.04 }),
  makePreset('washi', 'Washi', '朱印和纸', 'Crisp Kyoto kozo calligraphy paper with hanko cinnabar seal-red accents.', 'light', 'washi-cinnabar',
    { surfaceHue: 82, surfaceChroma: 0.005, baseL: 0.965, stepDeltaL: 0.025, accentHue: 26, accentChroma: 0.175, warmth: 0.04, contrast: 1.06 }),
  makePreset('travertine', 'Travertine', '暖灰洞石', 'Matte architectural limestone studio surfaces with Dieter Rams burnished ochre accents.', 'light', 'travertine-ochre',
    { surfaceHue: 90, surfaceChroma: 0.008, baseL: 0.936, stepDeltaL: 0.026, accentHue: 66, accentChroma: 0.155, warmth: 0.10, contrast: 1.06 }),
  makePreset('onyx', 'Onyx', '玄墨黑金', 'Couture pitch-onyx lacquer surfaces with satin brushed 18K champagne-gold accents and museum-calibrated metallic syntax.', 'dark', 'onyx-champagne',
    { surfaceHue: 74, surfaceChroma: 0.0025, baseL: 0.140, stepDeltaL: 0.030, accentHue: 82, accentChroma: 0.084, warmth: 0.04, contrast: 1.04 }, undefined, true),
  makePreset('palenight', 'Palenight', '薄暮紫岚', 'Monolithic flat borderless twilight violet-slate (#292D3E) with luminous lavender (#C792EA) accents and soft-pastel syntax.', 'dark', 'palenight-lilac',
    { surfaceHue: 274.1, surfaceChroma: 0.0314, baseL: 0.301, stepDeltaL: 0.019, accentHue: 311, accentChroma: 0.135, accentL: 0.743, warmth: 0.0, contrast: 1.04 }, undefined, true),
  makePreset('oceanic', 'Oceanic', '沧澜青灰', 'Monolithic flat borderless classic blue-slate (#263238) with luminous Material teal (#80CBC4) accents and soft-pastel syntax.', 'dark', 'oceanic-teal',
    { surfaceHue: 229.8, surfaceChroma: 0.0195, baseL: 0.309, stepDeltaL: 0.019, accentHue: 188, accentChroma: 0.076, accentL: 0.791, warmth: 0.0, contrast: 1.04 }, undefined, true),
  makePreset('darker', 'Darker', '哑光炭墨', 'Monolithic flat borderless zero-cast matte charcoal (#212121) with luminous Material teal (#80CBC4) accents and soft-pastel syntax.', 'dark', 'darker-teal',
    { surfaceHue: 220, surfaceChroma: 0.0004, baseL: 0.248, stepDeltaL: 0.019, accentHue: 188, accentChroma: 0.076, accentL: 0.791, warmth: 0.0, contrast: 1.04 }, undefined, true),
  makePreset('moss', 'Moss', '松针暗绿', 'Deep pine-needle botanical dark surfaces with serene jade highlights.', 'dark', 'forest-jade',
    { surfaceHue: 158, surfaceChroma: 0.018, baseL: 0.196, stepDeltaL: 0.032, accentHue: 154, accentChroma: 0.125, warmth: 0.0, contrast: 1.0 }),
  makePreset('obsidian', 'Obsidian', '曜石暗夜', 'Warm volcanic stone charcoal with restrained iris illumination.', 'dark', 'obsidian-iris',
    { surfaceHue: 68, surfaceChroma: 0.008, baseL: 0.188, stepDeltaL: 0.03, accentHue: 278, accentChroma: 0.132, warmth: 0.12, contrast: 1.0 }),
  makePreset('vesper', 'Vesper', '暮蓝夜曲', 'Minimalist pitch obsidian (#101010) with warm apricot (#FFC799) & peppermint syntax crafted for silent late-night coding.', 'dark', 'vesper-cobalt',
    { surfaceHue: 70, surfaceChroma: 0.002, baseL: 0.172, stepDeltaL: 0.028, accentHue: 58, accentChroma: 0.095, accentL: 0.84, warmth: 0.02, contrast: 1.04 }),
  makePreset('spacewalk', 'Spacewalk', '太空漫步', 'Deep orbital midnight-indigo surfaces with luminous cyan-starlight accents.', 'dark', 'spacewalk-orbital',
    { surfaceHue: 252, surfaceChroma: 0.022, baseL: 0.145, stepDeltaL: 0.032, accentHue: 205, accentChroma: 0.145, warmth: -0.2, contrast: 1.05 }),
  makePreset('cyberpunk', 'Cyberpunk', '赛博朋克', 'Deep neon-noir obsidian-violet surfaces with electric magenta-rose accents.', 'dark', 'cyberpunk-neon',
    { surfaceHue: 288, surfaceChroma: 0.026, baseL: 0.13, stepDeltaL: 0.032, accentHue: 332, accentChroma: 0.19, warmth: -0.15, contrast: 1.1 }),
  makePreset('dracula', 'Dracula', '吸血鬼暗紫', 'Iconic midnight plum-slate surfaces with luminous vampire violet accents.', 'dark', 'dracula-violet',
    { surfaceHue: 274, surfaceChroma: 0.022, baseL: 0.175, stepDeltaL: 0.032, accentHue: 300, accentChroma: 0.165, warmth: -0.05, contrast: 1.05 }),
  makePreset('tokyonight', 'Tokyo Night', '东京暗夜', 'Deep rain-washed indigo storm surfaces with crisp electric cobalt accents.', 'dark', 'tokyo-cobalt',
    { surfaceHue: 266, surfaceChroma: 0.024, baseL: 0.165, stepDeltaL: 0.032, accentHue: 256, accentChroma: 0.155, warmth: -0.16, contrast: 1.04 }),
  makePreset('nord', 'Nord', '北欧极光', 'Arctic polar-night slate surfaces with calm glacial frost-blue highlights.', 'dark', 'nord-frost',
    { surfaceHue: 244, surfaceChroma: 0.019, baseL: 0.212, stepDeltaL: 0.03, accentHue: 210, accentChroma: 0.105, warmth: -0.18, contrast: 1.02 }),
  makePreset('catppuccin', 'Catppuccin', '猫布奇诺', 'Velvety Mocha cocoa-lavender surfaces with soft pastel mauve accents.', 'dark', 'catppuccin-mauve',
    { surfaceHue: 278, surfaceChroma: 0.02, baseL: 0.178, stepDeltaL: 0.031, accentHue: 312, accentChroma: 0.135, warmth: 0.06, contrast: 1.02 }),
  makePreset('gruvbox', 'Gruvbox', '复古暖棕', 'Warm retro espresso charcoal surfaces with golden ochre-amber accents.', 'dark', 'gruvbox-amber',
    { surfaceHue: 66, surfaceChroma: 0.014, baseL: 0.195, stepDeltaL: 0.032, accentHue: 78, accentChroma: 0.14, warmth: 0.34, contrast: 1.04 }),
  makePreset('rosepine', 'Rosé Pine', '暮樱松夜', 'Velvety moonlit pine-indigo surfaces with warm rose-blush and champagne accents.', 'dark', 'rosepine-moon',
    { surfaceHue: 284, surfaceChroma: 0.022, baseL: 0.168, stepDeltaL: 0.032, accentHue: 14, accentChroma: 0.122, warmth: 0.12, contrast: 1.04 }),
  makePreset('carbon', 'Carbon', '曜碳朱砂', 'Anodized matte carbon charcoal with international signal-orange accents.', 'dark', 'carbon-vermilion',
    { surfaceHue: 245, surfaceChroma: 0.004, baseL: 0.155, stepDeltaL: 0.032, accentHue: 38, accentChroma: 0.185, warmth: 0.0, contrast: 1.06 }),
  makePreset('verdigris', 'Verdigris', '黛青古铜', 'Abyssal petrol-verdigris dial surfaces with burnished copper-bronze accents.', 'dark', 'verdigris-copper',
    { surfaceHue: 206, surfaceChroma: 0.021, baseL: 0.182, stepDeltaL: 0.031, accentHue: 60, accentChroma: 0.148, warmth: 0.04, contrast: 1.04 }),
  makePreset('bordeaux', 'Bordeaux', '勃艮第绒', 'Deep velvet oxblood-burgundy surfaces with luminous Parisian champagne-gold accents.', 'dark', 'bordeaux-champagne',
    { surfaceHue: 10, surfaceChroma: 0.024, baseL: 0.160, stepDeltaL: 0.032, accentHue: 86, accentChroma: 0.116, warmth: 0.10, contrast: 1.05 }),
  makePreset('titanium', 'Titanium', '冷钛银幕', 'Zero-cast anodized brushed titanium surfaces with restrained glacial platinum-silver accents.', 'dark', 'titanium-platinum',
    { surfaceHue: 232, surfaceChroma: 0.003, baseL: 0.164, stepDeltaL: 0.032, accentHue: 214, accentChroma: 0.044, warmth: -0.04, contrast: 1.05 }),
]);

export const THEME_PRESET_MAP: Readonly<Record<ThemePresetId, ThemePreset>> = Object.freeze(
  Object.fromEntries(THEME_PRESETS.map((preset) => [preset.id, preset])) as Record<ThemePresetId, ThemePreset>,
);

export function isThemePresetId(id: unknown): id is ThemePresetId {
  return typeof id === 'string' && Object.hasOwn(THEME_PRESET_MAP, id);
}

export function getThemePreset(id: ThemePresetId | string): ThemePreset {
  return isThemePresetId(id) ? THEME_PRESET_MAP[id] : THEME_PRESET_MAP.atelier;
}

export function listThemePresets(): readonly ThemePreset[] {
  return THEME_PRESETS;
}

export const PRESET_SEEDS: Readonly<Record<ThemePresetId, OklchThemeSeed>> = Object.freeze(
  Object.fromEntries(THEME_PRESETS.map((preset) => [preset.id, preset.seed])) as Record<ThemePresetId, OklchThemeSeed>,
);
