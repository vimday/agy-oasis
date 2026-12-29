import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import { getThemePreset, type ThemePresetId } from '@agy-oasis/theme-engine';

const ZH_CN_THEME_DESCS: Readonly<Record<ThemePresetId, string>> = Object.freeze({
  atelier: '画廊暖石膏浅色与哑光黑曜石暗色双极基准，冷静克制的冷钴青焦点，全天候阅读无疲劳。',
  folio: '档案牛皮宣纸浅色与松烟炭墨暗色双极书房体系，温润陶土棕点缀，适合长文研究。',
  inkslate: 'Ghostty × Neovim 蓝灰石墨双极典范，青靛强调色搭配顺滑连笔语法和声。',
  nocturne: '星夜靛蓝琉璃双极体系，深邃雾靛底色搭配玫红与青翠冷暖双焦点。',
  monolith: 'Linear / Geist 建筑冷岩双极单色，零彩偏冷灰（#0D0E0F / #F9FAFB）配冰银焦点。',
  kanso: 'Kinfolk 枯山水石庭双极美学，暖石宣纸与炭烧杉木黑搭配京都苔藓青玉。',
  ocean: '经典 Material Ocean 扁平一体化双极平面（#0F111A / #FAFAFA），柔和粉彩语法与青绿焦点。',
  flexoki: '无缝模拟纸墨双极体系（#FFFCF0 / #100F0E），自然油墨低眩光阅读质感。',
  kanagawa: '无缝浮世松烟丝绒黑（#13141B）× 暖富士宣纸白与莲纸浅色，水墨雾蓝低饱和和声。',
  rams: '博朗工业哑光石材（#F1F1EE / #18191C）搭配手术刀式博朗橙功能焦点。',
  velvet: '无缝哑光丝绒炭黑（#121317）× 拉丝玫瑰羊绒金与羊绒宣丝白，静奢高定层次。',
  prism: 'OASIS 原创旗舰：光学冷瓷白（#F5F7FA）× 瑞士钴蓝 / 丝绒炭蓝（#121519）× 克制冰铂蓝与暖丝绸白墨。',
  celadon: '宋代汝窑雨过天青瓷白（#F0F5F5）× 玛瑙青瓷 / 影青墨釉（#10171A）× 冰裂天青与金缮暖金。',
  aperture: '徕卡阳极氧化冷银白（#F4F4F2）与暗房哑光镁黑（#111214），手术刀式徕卡绯红点睛。',
  mist: '柔润宣纸晨雾浅色基底，配以清雅青瓷墨色点缀。',
  alabaster: '极简美术馆雪花石膏白（#F7F7F7），严谨工作室钴蓝焦点与低噪语法。',
  latte: 'Catppuccin Latte 柔和奶油浅色，温润丁香紫强调色。',
  solarized: '经典 Solarized 暖羊皮纸浅色，精密校准青蓝焦点。',
  sakura: '轻柔樱花宣纸浅色基底，淡雅樱绯强调色。',
  porcelain: '冷润青瓷白釉底色，搭配通透窑变钴蓝点缀。',
  matcha: '静谧抹茶纸笺浅色，低饱和竹叶森绿焦点。',
  washi: '手抄和纸温润浅色，配以朱砂印泥赤色点缀。',
  travertine: '温润洞石建筑浅色，搭配暖琥珀赭石焦点。',
  onyx: '施坦威玄墨黑漆扁平基底，搭配 18K 缎面香槟金与低饱和矿物语法。',
  palenight: '经典 Material Palenight 扁平薄暮紫灰（#292D3E），配淡紫与柔粉彩语法。',
  oceanic: '经典 Material Oceanic 扁平蓝灰（#263238），明暗均衡的青绿强调色。',
  darker: '纯正 Material Darker 扁平哑光炭黑（#212121），不偏蓝不偏紫极度耐看。',
  moss: '幽深松苔森林暗色，搭配柔和翠绿焦点。',
  obsidian: '深邃黑曜石夜幕暗色，配以温润紫水晶强调色。',
  vesper: '极简黑金暮色暗调，温润暖琥珀高光与低噪语法。',
  spacewalk: '深空星际暗蓝底色，清澈冷电光冰蓝焦点。',
  cyberpunk: '赛博朋克霓虹暗夜，紫红与电青高辨识度对比。',
  dracula: '经典 Dracula 深紫暗黑，柔和紫罗兰与薄荷语法和声。',
  tokyonight: '经典 Tokyo Night 东京蓝夜，天蓝与薰衣草柔光和声。',
  nord: '北欧极地冰霜暗灰蓝，冷静霜青极低眼疲劳。',
  catppuccin: 'Catppuccin Mocha 柔和摩卡暗色，粉彩丁香紫点缀。',
  gruvbox: '复古 Gruvbox 暖炭灰暗色，经典琥珀暖金与苔绿语法。',
  rosepine: 'Rosé Pine 暗夜松木底色，柔玫瑰与暮紫诗意配色。',
  carbon: '硬朗碳纤维哑光黑，高对比暖橙焦点。',
  verdigris: '古铜绿锈暗灰青底色，温润铜金焦点点缀。',
  bordeaux: '深醇波尔多酒红暗调，香槟玫瑰金柔和焦点。',
  titanium: '极纯拉丝钛金冷暗灰，零彩偏银灰金属焦点。',
});

export function resolveLocalizedThemeDescription(
  presetId: ThemePresetId,
  language?: string,
  hostLang?: string,
): string {
  const loc = resolveEffectiveLocale(language, hostLang);
  if (loc === 'zh-CN') return ZH_CN_THEME_DESCS[presetId] ?? getThemePreset(presetId).description;
  if (loc === 'zh-TW') return toZhTw(ZH_CN_THEME_DESCS[presetId] ?? getThemePreset(presetId).description);
  return getThemePreset(presetId).description;
}
