import type { PianoChassisTokens } from '@agy-oasis/theme-engine';
import type { PianoPalette } from './types.js';

export const NUM_WHITE_KEYS = 35; // 5 full octaves C2..B6
export const NUM_SPECTRUM_BARS = 60;
export const NUM_PULSE_SAMPLES = 64;
export const SETTLE_IDLE_MS = 600;

export const GRAND_WHITE_MIDI: readonly number[] = Object.freeze([
  36, 38, 40, 41, 43, 45, 47,
  48, 50, 52, 53, 55, 57, 59,
  60, 62, 64, 65, 67, 69, 71,
  72, 74, 76, 77, 79, 81, 83,
  84, 86, 88, 89, 91, 93, 95,
]);

export const PC_TO_WHITE_OFFSET: readonly number[] = Object.freeze([0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]);
export const PC_IS_BLACK: readonly number[] = Object.freeze([0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]);
export const PENTATONIC_PHRASE: readonly number[] = Object.freeze([0, 2, 4, 5, 7, 5, 4, 2, -2, 0, 2, 4]);
export const ARPEGGIO_SCALE_OFFSETS: readonly number[] = Object.freeze([0, 1, 2, 4, 5]);

/**
 * Refined architectural frosted keybed palettes:
 * - Light themes (`mist`, `alabaster`, `latte`, `solarized`, `sakura`, `porcelain`, `matcha`): frosted trays, satin ivory keys, matte graphite sharps.
 * - Dark themes (`obsidian`, `moss`, `vesper`, `carbon`, `verdigris`, ...): smoked anodized trays, low-glare ivory keys, velvety ebony sharps.
 */
export const PIANO_PALETTES: Readonly<Record<string, PianoPalette>> = Object.freeze({
  mist: {
    chassis: 'rgba(232,227,218,0.86)', cheekTop: 'rgba(220,214,204,0.92)', cheekBot: 'rgba(196,190,179,0.92)',
    rail: 'rgba(42,34,24,0.10)', pinDot: 'rgba(182,150,92,0.72)',
    felt: 'rgba(148,72,68,0.28)', stringLine: '62,56,48',
    restTop: '#FCFBF8', restMid: '#F8F5EF', restBot: '#F3EFE7', restLip: '#DDD7CC',
    pressTop: '#E2DDD4', pressMid: '#D4CEC3', pressBot: '#C9C2B6', pressLip: '#B5AEA1',
    sideShadow: '42,34,24',
    blackRestTop: '#3C3936', blackRestMid: '#312E2B', blackRestBot: '#262422', blackCrown: '#46423E',
    blackPressTop: '#56524D', blackPressMid: '#484440', blackPressBot: '#35322F', blackPressCrown: '#635F5A',
    hammerShank: 'rgba(128,108,86,0.68)', hammerRim: 'rgba(48,42,36,0.42)', hammerFelt: '#F8F5EE', hammerCore: '#9A4A48',
    noteInk: '62,56,48',
  },
  alabaster: {
    chassis: 'rgba(236,229,217,0.88)', cheekTop: 'rgba(222,212,196,0.94)', cheekBot: 'rgba(198,187,170,0.94)',
    rail: 'rgba(54,42,28,0.11)', pinDot: 'rgba(186,148,84,0.76)',
    felt: 'rgba(148,72,68,0.30)', stringLine: '84,66,46',
    restTop: '#FDFBF7', restMid: '#F9F4EA', restBot: '#F2EBD9', restLip: '#D9CEBC',
    pressTop: '#E3DACB', pressMid: '#D4C9B8', pressBot: '#C7BBA9', pressLip: '#B2A592',
    sideShadow: '52,40,26',
    blackRestTop: '#3F3A35', blackRestMid: '#332E29', blackRestBot: '#27231F', blackCrown: '#4A443E',
    blackPressTop: '#595149', blackPressMid: '#4A433C', blackPressBot: '#36312C', blackPressCrown: '#685F56',
    hammerShank: 'rgba(132,102,72,0.70)', hammerRim: 'rgba(54,42,28,0.44)', hammerFelt: '#FAF6EE', hammerCore: '#9A4844',
    noteInk: '84,66,46',
  },
  latte: {
    chassis: 'rgba(230,233,239,0.88)', cheekTop: 'rgba(220,224,232,0.94)', cheekBot: 'rgba(196,201,214,0.94)',
    rail: 'rgba(76,79,105,0.11)', pinDot: 'rgba(136,57,239,0.72)',
    felt: 'rgba(136,57,239,0.28)', stringLine: '76,79,105',
    restTop: '#FAFBFD', restMid: '#F3F5FA', restBot: '#EAEFF6', restLip: '#CCD2E0',
    pressTop: '#DCE1EC', pressMid: '#CDD4E3', pressBot: '#C0C8DA', pressLip: '#A8B1C7',
    sideShadow: '56,58,82',
    blackRestTop: '#3E4158', blackRestMid: '#313448', blackRestBot: '#252738', blackCrown: '#4B4F6B',
    blackPressTop: '#5B4E7A', blackPressMid: '#4C4068', blackPressBot: '#362D4D', blackPressCrown: '#8839EF',
    hammerShank: 'rgba(124,112,152,0.70)', hammerRim: 'rgba(56,58,82,0.44)', hammerFelt: '#F6F7FB', hammerCore: '#8839EF',
    noteInk: '76,79,105',
  },
  solarized: {
    chassis: 'rgba(238,232,213,0.90)', cheekTop: 'rgba(228,221,199,0.95)', cheekBot: 'rgba(206,198,174,0.95)',
    rail: 'rgba(101,123,131,0.13)', pinDot: 'rgba(38,139,210,0.76)',
    felt: 'rgba(38,139,210,0.28)', stringLine: '88,110,117',
    restTop: '#FEF9EC', restMid: '#FDF6E3', restBot: '#F5EDD6', restLip: '#D8CEB2',
    pressTop: '#E6DEC4', pressMid: '#D8CFB2', pressBot: '#CBC1A2', pressLip: '#B5AA89',
    sideShadow: '72,66,46',
    blackRestTop: '#2E434A', blackRestMid: '#21353B', blackRestBot: '#16272C', blackCrown: '#3A535C',
    blackPressTop: '#265B7A', blackPressMid: '#1E4C68', blackPressBot: '#14354A', blackPressCrown: '#268BD2',
    hammerShank: 'rgba(147,161,161,0.74)', hammerRim: 'rgba(7,54,66,0.46)', hammerFelt: '#FDF6E3', hammerCore: '#268BD2',
    noteInk: '88,110,117',
  },
  moss: {
    chassis: 'rgba(17,24,21,0.86)', cheekTop: 'rgba(26,38,32,0.92)', cheekBot: 'rgba(12,18,15,0.94)',
    rail: 'rgba(255,255,255,0.08)', pinDot: 'rgba(198,188,136,0.70)',
    felt: 'rgba(146,56,62,0.42)', stringLine: '198,220,206',
    restTop: '#D2DBD5', restMid: '#DCE5DF', restBot: '#E3ECE6', restLip: '#99A89F',
    pressTop: '#8C9B92', pressMid: '#9EADA4', pressBot: '#AEBDB4', pressLip: '#6E7D74',
    sideShadow: '0,0,0',
    blackRestTop: '#161E1A', blackRestMid: '#1D2722', blackRestBot: '#101613', blackCrown: '#26332D',
    blackPressTop: '#384A41', blackPressMid: '#496054', blackPressBot: '#24312B', blackPressCrown: '#587466',
    hammerShank: 'rgba(162,148,120,0.74)', hammerRim: 'rgba(12,18,15,0.72)', hammerFelt: '#E2ECE5', hammerCore: '#9A3C42',
    noteInk: '198,220,206',
  },
  obsidian: {
    chassis: 'rgba(22,22,25,0.86)', cheekTop: 'rgba(34,34,39,0.92)', cheekBot: 'rgba(16,16,19,0.94)',
    rail: 'rgba(255,255,255,0.08)', pinDot: 'rgba(208,186,138,0.70)',
    felt: 'rgba(148,54,60,0.42)', stringLine: '214,208,198',
    restTop: '#D6D2CA', restMid: '#DFDBD3', restBot: '#E5E1D9', restLip: '#9F9B93',
    pressTop: '#8F8B84', pressMid: '#A29E97', pressBot: '#B2AEA6', pressLip: '#736F69',
    sideShadow: '0,0,0',
    blackRestTop: '#19191D', blackRestMid: '#222228', blackRestBot: '#151518', blackCrown: '#2B2B33',
    blackPressTop: '#3E404A', blackPressMid: '#525562', blackPressBot: '#282930', blackPressCrown: '#636675',
    hammerShank: 'rgba(170,146,116,0.74)', hammerRim: 'rgba(14,14,16,0.72)', hammerFelt: '#E6E2D8', hammerCore: '#9C3B42',
    noteInk: '214,208,198',
  },
  vesper: {
    chassis: 'rgba(18,22,32,0.86)', cheekTop: 'rgba(28,35,50,0.92)', cheekBot: 'rgba(13,16,24,0.94)',
    rail: 'rgba(255,255,255,0.08)', pinDot: 'rgba(212,192,144,0.72)',
    felt: 'rgba(148,58,70,0.42)', stringLine: '196,210,235',
    restTop: '#D2D7E0', restMid: '#DCE1EB', restBot: '#E3E8F1', restLip: '#98A1B2',
    pressTop: '#8A93A5', pressMid: '#9CA6BA', pressBot: '#ADB7CB', pressLip: '#6E7789',
    sideShadow: '0,0,0',
    blackRestTop: '#161A26', blackRestMid: '#202638', blackRestBot: '#12151F', blackCrown: '#2B3349',
    blackPressTop: '#3C4763', blackPressMid: '#515F83', blackPressBot: '#272E42', blackPressCrown: '#62739E',
    hammerShank: 'rgba(164,146,124,0.74)', hammerRim: 'rgba(12,16,24,0.74)', hammerFelt: '#E4E9F2', hammerCore: '#9E3E4E',
    noteInk: '196,210,235',
  },
  spacewalk: {
    chassis: 'rgba(10,16,30,0.88)', cheekTop: 'rgba(16,28,48,0.94)', cheekBot: 'rgba(6,11,22,0.95)',
    rail: 'rgba(0,186,201,0.22)', pinDot: 'rgba(0,186,201,0.88)',
    felt: 'rgba(0,186,201,0.38)', stringLine: '164,232,244',
    restTop: '#D4E2EE', restMid: '#DFECF6', restBot: '#E8F2FA', restLip: '#8CA8BE',
    pressTop: '#7EA5BE', pressMid: '#92B7CE', pressBot: '#A4C6DC', pressLip: '#5B8098',
    sideShadow: '0,10,22',
    blackRestTop: '#101B2E', blackRestMid: '#182742', blackRestBot: '#0B1322', blackCrown: '#22385C',
    blackPressTop: '#244A66', blackPressMid: '#306488', blackPressBot: '#142C42', blackPressCrown: '#3C88AE',
    hammerShank: 'rgba(116,198,214,0.76)', hammerRim: 'rgba(8,16,30,0.76)', hammerFelt: '#E4F4FA', hammerCore: '#00BAC9',
    noteInk: '164,232,244',
  },
  cyberpunk: {
    chassis: 'rgba(16,8,26,0.90)', cheekTop: 'rgba(28,12,44,0.94)', cheekBot: 'rgba(10,5,18,0.96)',
    rail: 'rgba(0,240,255,0.22)', pinDot: 'rgba(255,42,133,0.90)',
    felt: 'rgba(255,42,133,0.44)', stringLine: '0,240,255',
    restTop: '#DCE6F2', restMid: '#E6EFFA', restBot: '#EEF5FC', restLip: '#909CB8',
    pressTop: '#8C88BA', pressMid: '#A29CD0', pressBot: '#B4AFDF', pressLip: '#6A6596',
    sideShadow: '12,0,22',
    blackRestTop: '#190E2B', blackRestMid: '#24143E', blackRestBot: '#120820', blackCrown: '#381C5C',
    blackPressTop: '#6B1C54', blackPressMid: '#8C246C', blackPressBot: '#3C0E34', blackPressCrown: '#FF2A85',
    hammerShank: 'rgba(0,240,255,0.76)', hammerRim: 'rgba(16,8,26,0.78)', hammerFelt: '#EEF4FC', hammerCore: '#FF2A85',
    noteInk: '0,240,255',
  },
  dracula: {
    chassis: 'rgba(28,26,40,0.90)', cheekTop: 'rgba(42,38,58,0.94)', cheekBot: 'rgba(18,16,28,0.96)',
    rail: 'rgba(189,147,249,0.22)', pinDot: 'rgba(255,121,198,0.86)',
    felt: 'rgba(189,147,249,0.42)', stringLine: '189,147,249',
    restTop: '#DBD8EB', restMid: '#E4E2F2', restBot: '#ECEAF7', restLip: '#9992B5',
    pressTop: '#968DB8', pressMid: '#AAA1CC', pressBot: '#BCB4DC', pressLip: '#746B96',
    sideShadow: '12,8,24',
    blackRestTop: '#1F1D2E', blackRestMid: '#2C2942', blackRestBot: '#151320', blackCrown: '#403B5E',
    blackPressTop: '#56437A', blackPressMid: '#6E569B', blackPressBot: '#34284D', blackPressCrown: '#BD93F9',
    hammerShank: 'rgba(189,147,249,0.72)', hammerRim: 'rgba(20,18,30,0.78)', hammerFelt: '#F0EEFA', hammerCore: '#FF79C6',
    noteInk: '189,147,249',
  },
  tokyonight: {
    chassis: 'rgba(20,24,38,0.90)', cheekTop: 'rgba(30,36,56,0.94)', cheekBot: 'rgba(14,17,28,0.96)',
    rail: 'rgba(122,162,247,0.22)', pinDot: 'rgba(125,207,255,0.86)',
    felt: 'rgba(122,162,247,0.40)', stringLine: '122,162,247',
    restTop: '#D4DCEF', restMid: '#DFE6F5', restBot: '#E8EEFA', restLip: '#8E9BB8',
    pressTop: '#8898BC', pressMid: '#9CACCE', pressBot: '#AEBDDC', pressLip: '#667598',
    sideShadow: '8,12,24',
    blackRestTop: '#161A2B', blackRestMid: '#212740', blackRestBot: '#101320', blackCrown: '#30395C',
    blackPressTop: '#334C7C', blackPressMid: '#4465A4', blackPressBot: '#203152', blackPressCrown: '#7AA2F7',
    hammerShank: 'rgba(122,162,247,0.74)', hammerRim: 'rgba(14,18,30,0.78)', hammerFelt: '#EBF0FA', hammerCore: '#7DCFFF',
    noteInk: '122,162,247',
  },
  nord: {
    chassis: 'rgba(36,42,54,0.88)', cheekTop: 'rgba(48,56,72,0.94)', cheekBot: 'rgba(28,33,44,0.95)',
    rail: 'rgba(136,192,208,0.22)', pinDot: 'rgba(136,192,208,0.84)',
    felt: 'rgba(129,161,193,0.40)', stringLine: '136,192,208',
    restTop: '#D8E0EA', restMid: '#E3E9F0', restBot: '#ECEFF4', restLip: '#95A2B4',
    pressTop: '#8FA2B8', pressMid: '#A3B4C8', pressBot: '#B4C4D6', pressLip: '#6E8096',
    sideShadow: '16,20,28',
    blackRestTop: '#242A36', blackRestMid: '#31394A', blackRestBot: '#1B2029', blackCrown: '#434C5E',
    blackPressTop: '#3F5A6E', blackPressMid: '#52758E', blackPressBot: '#2A3D4C', blackPressCrown: '#88C0D0',
    hammerShank: 'rgba(136,192,208,0.72)', hammerRim: 'rgba(24,29,38,0.76)', hammerFelt: '#ECEFF4', hammerCore: '#88C0D0',
    noteInk: '136,192,208',
  },
  catppuccin: {
    chassis: 'rgba(28,26,40,0.89)', cheekTop: 'rgba(42,39,58,0.94)', cheekBot: 'rgba(20,18,30,0.95)',
    rail: 'rgba(203,166,247,0.22)', pinDot: 'rgba(245,194,231,0.86)',
    felt: 'rgba(203,166,247,0.40)', stringLine: '203,166,247',
    restTop: '#DDD9EC', restMid: '#E6E2F2', restBot: '#EFEBF7', restLip: '#9A93B4',
    pressTop: '#9B8FB8', pressMid: '#AFA3CC', pressBot: '#C0B5DC', pressLip: '#786D96',
    sideShadow: '14,12,24',
    blackRestTop: '#1E1E2E', blackRestMid: '#2B2B40', blackRestBot: '#151521', blackCrown: '#3E3E5A',
    blackPressTop: '#564675', blackPressMid: '#6E5A94', blackPressBot: '#352B4A', blackPressCrown: '#CBA6F7',
    hammerShank: 'rgba(203,166,247,0.72)', hammerRim: 'rgba(22,20,34,0.76)', hammerFelt: '#F2EEFA', hammerCore: '#F5C2E7',
    noteInk: '203,166,247',
  },
  gruvbox: {
    chassis: 'rgba(38,34,30,0.90)', cheekTop: 'rgba(54,48,42,0.94)', cheekBot: 'rgba(26,23,20,0.96)',
    rail: 'rgba(250,189,47,0.22)', pinDot: 'rgba(250,189,47,0.86)',
    felt: 'rgba(215,153,33,0.40)', stringLine: '250,189,47',
    restTop: '#E4DAC4', restMid: '#ECE3CE', restBot: '#F2EBD9', restLip: '#A89B82',
    pressTop: '#AD9E82', pressMid: '#BFB094', pressBot: '#CFC1A6', pressLip: '#867860',
    sideShadow: '18,14,10',
    blackRestTop: '#262320', blackRestMid: '#36312C', blackRestBot: '#1C1917', blackCrown: '#4C453E',
    blackPressTop: '#6C5428', blackPressMid: '#8A6B32', blackPressBot: '#46361A', blackPressCrown: '#FABD2F',
    hammerShank: 'rgba(250,189,47,0.72)', hammerRim: 'rgba(28,24,20,0.78)', hammerFelt: '#F4EEDC', hammerCore: '#FE8019',
    noteInk: '250,189,47',
  },
  rosepine: {
    chassis: 'rgba(30,27,44,0.90)', cheekTop: 'rgba(42,38,62,0.94)', cheekBot: 'rgba(21,19,32,0.96)',
    rail: 'rgba(235,188,186,0.22)', pinDot: 'rgba(246,193,119,0.88)',
    felt: 'rgba(235,111,146,0.42)', stringLine: '235,188,186',
    restTop: '#E4DCD8', restMid: '#EDE6E2', restBot: '#F4EEEC', restLip: '#A89A98',
    pressTop: '#B29AA0', pressMid: '#C4ADB2', pressBot: '#D3BEC3', pressLip: '#8A737A',
    sideShadow: '16,12,24',
    blackRestTop: '#211E30', blackRestMid: '#2E2A42', blackRestBot: '#171523', blackCrown: '#423C5C',
    blackPressTop: '#6E3B50', blackPressMid: '#8C4D66', blackPressBot: '#462434', blackPressCrown: '#EBBCBA',
    hammerShank: 'rgba(246,193,119,0.74)', hammerRim: 'rgba(24,21,36,0.78)', hammerFelt: '#F5EFEA', hammerCore: '#EB6F92',
    noteInk: '235,188,186',
  },
  sakura: {
    chassis: 'rgba(246,235,239,0.92)', cheekTop: 'rgba(252,244,247,0.96)', cheekBot: 'rgba(232,216,222,0.96)',
    rail: 'rgba(200,75,120,0.18)', pinDot: 'rgba(186,138,76,0.84)',
    felt: 'rgba(204,72,118,0.34)', stringLine: '204,72,118',
    restTop: '#FFFDFD', restMid: '#FDF7F9', restBot: '#F7EBF0', restLip: '#CDB4BE',
    pressTop: '#ECCCD8', pressMid: '#E3BCCB', pressBot: '#D6A8BA', pressLip: '#A8798C',
    sideShadow: '88,42,60',
    blackRestTop: '#4A2B38', blackRestMid: '#3C202C', blackRestBot: '#2A141E', blackCrown: '#683F50',
    blackPressTop: '#963A5E', blackPressMid: '#B54872', blackPressBot: '#5E2038', blackPressCrown: '#F8BBD0',
    hammerShank: 'rgba(186,120,136,0.68)', hammerRim: 'rgba(74,43,56,0.68)', hammerFelt: '#FFF8FA', hammerCore: '#D64B7B',
    noteInk: '188,58,104',
  },
  porcelain: {
    chassis: 'rgba(232,236,243,0.90)', cheekTop: 'rgba(241,244,249,0.95)', cheekBot: 'rgba(208,214,225,0.95)',
    rail: 'rgba(42,68,148,0.14)', pinDot: 'rgba(47,85,212,0.80)',
    felt: 'rgba(47,85,212,0.28)', stringLine: '56,70,104',
    restTop: '#FCFDFF', restMid: '#F4F7FC', restBot: '#E9EEF6', restLip: '#C6CFE0',
    pressTop: '#D6E0F2', pressMid: '#C5D3EC', pressBot: '#B5C6E5', pressLip: '#94A9CE',
    sideShadow: '36,48,78',
    blackRestTop: '#2E3548', blackRestMid: '#222838', blackRestBot: '#171C28', blackCrown: '#3E4760',
    blackPressTop: '#2B479E', blackPressMid: '#3658C0', blackPressBot: '#1E3372', blackPressCrown: '#5B82F6',
    hammerShank: 'rgba(104,122,162,0.72)', hammerRim: 'rgba(34,42,64,0.48)', hammerFelt: '#F7F9FD', hammerCore: '#2F55D4',
    noteInk: '47,85,212',
  },
  matcha: {
    chassis: 'rgba(227,234,222,0.90)', cheekTop: 'rgba(236,241,231,0.95)', cheekBot: 'rgba(202,213,195,0.95)',
    rail: 'rgba(45,98,68,0.14)', pinDot: 'rgba(176,146,84,0.80)',
    felt: 'rgba(46,112,74,0.30)', stringLine: '58,84,66',
    restTop: '#FAFDF7', restMid: '#F3F8EE', restBot: '#E8F0E1', restLip: '#C5D3BC',
    pressTop: '#D5E3CE', pressMid: '#C4D7BC', pressBot: '#B4CBA9', pressLip: '#94B089',
    sideShadow: '38,58,42',
    blackRestTop: '#2E3C32', blackRestMid: '#222E25', blackRestBot: '#172119', blackCrown: '#3E5043',
    blackPressTop: '#2B5E42', blackPressMid: '#367653', blackPressBot: '#1E4430', blackPressCrown: '#4FA876',
    hammerShank: 'rgba(114,132,102,0.72)', hammerRim: 'rgba(38,56,42,0.48)', hammerFelt: '#F6FAF2', hammerCore: '#2F744E',
    noteInk: '47,116,78',
  },
  carbon: {
    chassis: 'rgba(18,19,22,0.90)', cheekTop: 'rgba(28,30,34,0.95)', cheekBot: 'rgba(12,13,15,0.96)',
    rail: 'rgba(255,116,38,0.22)', pinDot: 'rgba(255,116,38,0.88)',
    felt: 'rgba(242,100,25,0.42)', stringLine: '236,158,112',
    restTop: '#D8DADF', restMid: '#E2E4E8', restBot: '#EAECEF', restLip: '#989CA6',
    pressTop: '#A48E82', pressMid: '#B89F90', pressBot: '#C8B0A2', pressLip: '#826B5E',
    sideShadow: '0,0,0',
    blackRestTop: '#17181C', blackRestMid: '#212329', blackRestBot: '#101114', blackCrown: '#2E3139',
    blackPressTop: '#7C3816', blackPressMid: '#A2491B', blackPressBot: '#4E220C', blackPressCrown: '#FF7426',
    hammerShank: 'rgba(192,148,118,0.74)', hammerRim: 'rgba(14,15,18,0.78)', hammerFelt: '#EAECEF', hammerCore: '#FF7426',
    noteInk: '255,134,68',
  },
  verdigris: {
    chassis: 'rgba(14,29,36,0.90)', cheekTop: 'rgba(21,42,52,0.95)', cheekBot: 'rgba(9,20,26,0.96)',
    rail: 'rgba(224,152,86,0.22)', pinDot: 'rgba(224,152,86,0.86)',
    felt: 'rgba(208,132,68,0.40)', stringLine: '184,218,224',
    restTop: '#D3E0E2', restMid: '#DEE9EB', restBot: '#E8F1F2', restLip: '#8FA6AA',
    pressTop: '#9BA49A', pressMid: '#B0B6A8', pressBot: '#C2C6B8', pressLip: '#768076',
    sideShadow: '4,14,18',
    blackRestTop: '#13262F', blackRestMid: '#1B3541', blackRestBot: '#0C1A21', blackCrown: '#284A5A',
    blackPressTop: '#6B4A28', blackPressMid: '#8B6034', blackPressBot: '#442E18', blackPressCrown: '#E09856',
    hammerShank: 'rgba(206,158,108,0.74)', hammerRim: 'rgba(10,22,28,0.78)', hammerFelt: '#E6F0F1', hammerCore: '#E09856',
    noteInk: '224,162,102',
  },
});

const LIGHT_PIANO_THEMES = new Set(['mist', 'alabaster', 'latte', 'solarized', 'sakura', 'porcelain', 'matcha']);

export function resolvePianoPalette(themeSlug: string, isDark: boolean): PianoPalette {
  const hit = PIANO_PALETTES[themeSlug];
  if (hit) {
    const slugIsLight = LIGHT_PIANO_THEMES.has(themeSlug);
    if (slugIsLight === !isDark) return hit;
  }
  return isDark ? PIANO_PALETTES.obsidian : PIANO_PALETTES.mist;
}

export function pianoPaletteFromThemeTokens(tokens: PianoChassisTokens, isDark: boolean): PianoPalette {
  const base = isDark ? PIANO_PALETTES.obsidian : PIANO_PALETTES.mist;
  return {
    ...base,
    felt: tokens.feltCrimson || base.felt,
    pinDot: tokens.brassPin || base.pinDot,
    restTop: tokens.whiteKeyTop || base.restTop,
    restMid: tokens.whiteKeyFace || base.restMid,
    restLip: tokens.whiteKeyEdge || base.restLip,
    blackRestTop: tokens.blackKeyTop || base.blackRestTop,
    blackRestMid: tokens.blackKeySide || base.blackRestMid,
  };
}

export function hasBlackAfter(wIdx: number): boolean {
  if (wIdx < 0 || wIdx >= NUM_WHITE_KEYS - 1) return false;
  const mod = wIdx % 7;
  return mod !== 2 && mod !== 6;
}

export function nearestBlackKey(targetWhiteIdx: number): number {
  if (hasBlackAfter(targetWhiteIdx)) return targetWhiteIdx;
  if (hasBlackAfter(targetWhiteIdx - 1)) return targetWhiteIdx - 1;
  if (hasBlackAfter(targetWhiteIdx + 1)) return targetWhiteIdx + 1;
  return -1;
}

export function midiToPianoKey(midi: number): { wIdx: number; isBlack: boolean; xRatio: number } {
  const clamped = Math.max(36, Math.min(95, Math.round(midi)));
  const rel = clamped - 36;
  const oct = Math.floor(rel / 12);
  const pc = rel % 12;
  const wIdx = Math.max(0, Math.min(NUM_WHITE_KEYS - 1, oct * 7 + PC_TO_WHITE_OFFSET[pc]));
  const isBlack = Boolean(PC_IS_BLACK[pc]) && hasBlackAfter(wIdx);
  const xRatio = isBlack ? (wIdx + 1) / NUM_WHITE_KEYS : (wIdx + 0.5) / NUM_WHITE_KEYS;
  return { wIdx, isBlack, xRatio };
}

export function buildHarmonicArpeggioSteps(playheadRatio: number): number[] {
  const targetIdx = Math.max(8, Math.min(NUM_WHITE_KEYS - 1, Math.floor(playheadRatio * NUM_WHITE_KEYS)));
  const steps: number[] = [];
  for (let oct = 0; oct < 5; oct++) {
    for (let s = 0; s < ARPEGGIO_SCALE_OFFSETS.length; s++) {
      const k = 1 + oct * 7 + ARPEGGIO_SCALE_OFFSETS[s];
      if (k >= 1 && k <= targetIdx) steps.push(k);
    }
  }
  if (steps.length === 0 || steps[steps.length - 1] !== targetIdx) steps.push(targetIdx);
  if (steps.length > 12) {
    const sampled: number[] = [];
    for (let i = 0; i < 12; i++) {
      const idx = Math.min(steps.length - 1, Math.round((i / 11) * (steps.length - 1)));
      if (sampled.length === 0 || sampled[sampled.length - 1] !== steps[idx]) sampled.push(steps[idx]);
    }
    return sampled;
  }
  return steps;
}
