import type {
  CompanionPose,
  EntityPackDescriptor,
  MilestoneAccessoryId,
  MilestoneTheme,
  SpriteTier,
} from './types.js';

export interface CrownPose {
  hidden: boolean;
  x: number;
  y: number;
  rot: string;
  wRatio: number;
}

type AnchorTuple = readonly [x: number, y: number, s: number, d: 1 | -1];

export const HEAD_ANCHOR_HD: Readonly<Record<string, Record<'idle' | 'walk' | 'working' | 'reading', AnchorTuple>>> = Object.freeze({
  aquaturtle: { idle: [58, 10, 1.0, 1], walk: [60, 10, 0.98, 1], working: [52, 23, 0.85, 1], reading: [58, 10, 1.0, 1] },
  dragon: { idle: [58, 16, 0.96, 1], walk: [65, 22, 0.9, 1], working: [51, 20, 0.88, 1], reading: [57, 16, 0.96, 1] },
  emberdino: { idle: [44, 9, 0.96, -1], walk: [60, 10, 0.94, 1], working: [50, 24, 0.88, -1], reading: [44, 9, 0.98, -1] },
  goat: { idle: [50, 8, 1.02, 1], walk: [64, 12, 0.96, 1], working: [46, 10, 0.96, 1], reading: [50, 9, 1.02, 1] },
  horse: { idle: [60, 8, 0.94, 1], walk: [68, 11, 0.88, 1], working: [46, 15, 0.9, 1], reading: [56, 8, 0.94, 1] },
  leafdino: { idle: [69, 22, 0.96, 1], walk: [71, 23, 0.96, 1], working: [58, 23, 0.9, 1], reading: [40, 12, 0.98, -1] },
  mochi: { idle: [61, 14, 1.0, 1], walk: [68, 26, 0.86, 1], working: [50, 18, 0.92, 1], reading: [42, 13, 0.98, -1] },
  monkey: { idle: [58, 9, 1.0, 1], walk: [65, 9, 0.98, 1], working: [49, 16, 0.92, 1], reading: [54, 9, 1.0, 1] },
  nyx: { idle: [40, 15, 0.98, -1], walk: [62, 17, 0.92, 1], working: [52, 18, 0.9, -1], reading: [42, 14, 0.96, -1] },
  ox: { idle: [54, 11, 1.0, 1], walk: [60, 15, 0.94, 1], working: [48, 17, 0.92, 1], reading: [52, 11, 1.0, 1] },
  panda: { idle: [47, 9, 1.0, 1], walk: [54, 10, 0.96, 1], working: [44, 12, 0.96, 1], reading: [48, 9, 1.0, 1] },
  pig: { idle: [56, 8, 1.02, 1], walk: [62, 14, 0.96, 1], working: [48, 14, 0.94, 1], reading: [52, 8, 1.0, 1] },
  rabbit: { idle: [55, 27, 0.9, 1], walk: [62, 26, 0.88, 1], working: [45, 27, 0.86, 1], reading: [49, 27, 0.9, 1] },
  rat: { idle: [54, 12, 0.98, 1], walk: [62, 25, 0.88, 1], working: [44, 16, 0.92, 1], reading: [50, 12, 0.98, 1] },
  redpanda: { idle: [61, 12, 1.02, 1], walk: [65, 19, 0.92, 1], working: [48, 22, 0.88, -1], reading: [35, 11, 1.0, -1] },
  rooster: { idle: [56, 12, 0.94, 1], walk: [56, 12, 0.94, 1], working: [44, 13, 0.9, 1], reading: [52, 12, 0.94, 1] },
  shiba: { idle: [61, 14, 0.98, 1], walk: [64, 13, 0.98, 1], working: [47, 17, 0.92, 1], reading: [56, 13, 0.98, 1] },
  snake: { idle: [52, 10, 0.92, 1], walk: [72, 20, 0.88, 1], working: [42, 16, 0.88, 1], reading: [52, 10, 0.92, 1] },
  tiger: { idle: [60, 9, 1.0, 1], walk: [62, 16, 0.94, 1], working: [46, 16, 0.92, 1], reading: [54, 9, 1.0, 1] },
  voltchu: { idle: [57, 25, 0.92, 1], walk: [64, 29, 0.9, 1], working: [48, 28, 0.86, 1], reading: [38, 24, 0.92, -1] },
});

const VECTOR_HEAD_ANCHOR: Readonly<Record<'pup' | 'golden' | 'rocky', Record<'idle' | 'walk' | 'working' | 'reading', AnchorTuple>>> = Object.freeze({
  pup: { idle: [50, 21, 0.92, 1], walk: [50, 19, 0.92, 1], working: [48, 22, 0.9, 1], reading: [55, 22, 0.9, -1] },
  golden: { idle: [50, 20, 0.92, 1], walk: [50, 18, 0.92, 1], working: [48, 21, 0.9, 1], reading: [55, 21, 0.9, -1] },
  rocky: { idle: [50, 18, 0.88, 1], walk: [50, 17, 0.88, 1], working: [49, 19, 0.86, 1], reading: [54, 19, 0.86, -1] },
});

export function resolveCrownPose(speciesId: string, tier: SpriteTier, poseName: CompanionPose): CrownPose {
  const sp = speciesId.startsWith('vector:') ? speciesId.slice(7) : speciesId;
  if (sp === 'joi' || sp === 'tars' || sp === 'whale' || sp === 'claude' || sp === 'gemini' || sp === 'chatgpt' || sp === 'grok') return { hidden: true, x: 50, y: 12, rot: '0deg', wRatio: 0.3 };
  const hidden = poseName === 'sleep' || poseName === 'dragged';
  const vectorMap = sp === 'pup' || sp === 'golden' || sp === 'rocky' ? VECTOR_HEAD_ANCHOR[sp] : undefined;
  const spMap = vectorMap ?? (tier === 'hd' ? HEAD_ANCHOR_HD[sp] : undefined);
  const poseKey: 'idle' | 'walk' | 'working' | 'reading' =
    poseName === 'walk' || poseName === 'working' || poseName === 'reading' ? poseName : 'idle';
  const t: AnchorTuple = spMap ? spMap[poseKey] : [50, 11, 1.0, 1];
  return { hidden, x: t[0], y: t[1] + 2.6 * t[2], rot: `${-6 * t[3]}deg`, wRatio: 0.35 * t[2] };
}

export function resolveMilestoneTier(dailyPrompts: number, isLateNight = false): MilestoneAccessoryId {
  if (isLateNight && dailyPrompts >= 3) return 'moon';
  if (dailyPrompts >= 40) return 'crown';
  if (dailyPrompts >= 24) return 'bloom';
  if (dailyPrompts >= 12) return 'note';
  if (dailyPrompts >= 5) return 'ribbon';
  if (dailyPrompts >= 1) return 'clover';
  return 'none';
}

export function importPrismPetEntityPack(
  spritesBySpecies: Readonly<Record<string, Record<string, string>>>,
  tier: SpriteTier = 'hd',
  milestoneProps?: Partial<Record<MilestoneTheme, Partial<Record<MilestoneAccessoryId, string>>>>,
): EntityPackDescriptor {
  const species: EntityPackDescriptor['species'] = {};
  for (const [spId, poses] of Object.entries(spritesBySpecies)) {
    if (!poses || typeof poses.idle !== 'string' || !poses.idle) continue;
    species[spId] = {
      idle: poses.idle,
      walk: poses.walk,
      working: poses.working,
      reading: poses.reading,
      sleep: poses.sleep,
      dragged: poses.dragged,
    };
  }
  return { id: `imported-prismpet-${tier}`, name: `PrismPet Imported (${tier})`, tier, species, milestoneProps };
}
