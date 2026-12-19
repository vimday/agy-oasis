import type { CompanionPose, EntityPackDescriptor } from './types.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export type BuiltinCompanionId = 'nyx' | 'moss' | 'kanso' | 'lantern' | 'bonsai';

export const BUILTIN_COMPANION_IDS: readonly BuiltinCompanionId[] = Object.freeze([
  'nyx',
  'moss',
  'kanso',
  'lantern',
  'bonsai',
]);

export interface BuiltinCompanionMeta {
  id: BuiltinCompanionId;
  name: string;
  zhName: string;
  subtitle: string;
  accentHex: string;
}

export const BUILTIN_COMPANION_META: Readonly<Record<BuiltinCompanionId, BuiltinCompanionMeta>> = Object.freeze({
  nyx: { id: 'nyx', name: 'Nyx', zhName: '玄夜猫', subtitle: 'Obsidian Cat', accentHex: '#74C69D' },
  moss: { id: 'moss', name: 'Moss', zhName: '青苔狐', subtitle: 'Moss Fox', accentHex: '#52B788' },
  kanso: { id: 'kanso', name: 'Kanso', zhName: '折纸鹤', subtitle: 'Origami Crane', accentHex: '#D97757' },
  lantern: { id: 'lantern', name: 'Lantern', zhName: '暖灯灵', subtitle: 'Warm Spirit', accentHex: '#F2B84B' },
  bonsai: { id: 'bonsai', name: 'Bonsai', zhName: '苔景龟', subtitle: 'Terrarium Turtle', accentHex: '#4FA879' },
});

type PxRect = readonly [x: number, y: number, w: number, h: number, color: string];

interface MascotColors {
  outline: string;
  body: string;
  shade: string;
  light: string;
  accent: string;
  eye: string;
}

const MASCOT_PALETTES: Readonly<Record<BuiltinCompanionId, MascotColors>> = Object.freeze({
  nyx: { outline: '#121318', body: '#272936', shade: '#1B1D27', light: '#434659', accent: '#74C69D', eye: '#FDE047' },
  moss: { outline: '#1A241E', body: '#5D8C6B', shade: '#3F694D', light: '#EFECE2', accent: '#E09F5A', eye: '#1A241E' },
  kanso: { outline: '#2B2724', body: '#F4F1EA', shade: '#D9D2C5', light: '#FFFFFF', accent: '#C85240', eye: '#2B2724' },
  lantern: { outline: '#2D2118', body: '#F7E3B5', shade: '#D9A758', light: '#FFF9E8', accent: '#E67E45', eye: '#2D2118' },
  bonsai: { outline: '#1B2820', body: '#4A7C59', shade: '#32593E', light: '#8FB996', accent: '#D8A35D', eye: '#1B2820' },
});

function isBuiltinId(id: string): id is BuiltinCompanionId {
  return id === 'nyx' || id === 'moss' || id === 'kanso' || id === 'lantern' || id === 'bonsai';
}

function buildPoseOverlay(pose: CompanionPose, c: MascotColors, headY: number): PxRect[] {
  const out: PxRect[] = [];
  if (pose === 'working') {
    // Tiny glowing architectural code spark in front of paws
    out.push([25, headY + 4, 2, 2, c.accent], [27, headY + 2, 1, 2, '#FFF7CC'], [24, headY + 7, 3, 1, c.accent]);
  } else if (pose === 'reading') {
    // Open cream miniature book
    out.push([11, 24, 10, 4, c.outline], [12, 25, 4, 2, '#FAF6EC'], [16, 25, 4, 2, '#EDE6D4']);
  } else if (pose === 'sleep') {
    // Floating crisp pixel z
    out.push([23, 6, 3, 1, c.accent], [24, 7, 1, 1, c.accent], [23, 8, 3, 1, c.accent]);
  } else if (pose === 'dragged') {
    // Motion lines above ears
    out.push([14, 3, 1, 2, c.accent], [17, 3, 1, 2, c.accent]);
  }
  return out;
}

function buildEyes(pose: CompanionPose, lx: number, rx: number, y: number, eyeColor: string): PxRect[] {
  if (pose === 'sleep') {
    return [[lx, y + 1, 2, 1, eyeColor], [rx, y + 1, 2, 1, eyeColor]];
  }
  if (pose === 'reading') {
    return [[lx, y + 1, 2, 1, eyeColor], [rx, y + 1, 2, 1, eyeColor]];
  }
  if (pose === 'dragged') {
    return [[lx, y, 2, 2, eyeColor], [rx, y, 2, 2, eyeColor], [lx + 1, y, 1, 1, '#FFFFFF'], [rx + 1, y, 1, 1, '#FFFFFF']];
  }
  return [[lx, y, 2, 2, eyeColor], [rx, y, 2, 2, eyeColor]];
}

function getMascotRects(id: BuiltinCompanionId, pose: CompanionPose): PxRect[] {
  const c = MASCOT_PALETTES[id];
  const bob = pose === 'walk' ? -1 : pose === 'dragged' ? -3 : pose === 'sleep' ? 3 : 0;
  const r: PxRect[] = [];

  if (id === 'nyx') {
    if (pose === 'sleep') {
      r.push(
        [7, 21, 18, 7, c.outline], [8, 22, 16, 5, c.body], [9, 20, 3, 2, c.outline], [10, 21, 1, 1, c.body],
        [15, 20, 3, 2, c.outline], [16, 21, 1, 1, c.body], [19, 24, 5, 2, c.shade], [11, 25, 2, 1, c.accent],
        ...buildEyes('sleep', 10, 14, 23, c.eye),
      );
    } else {
      const y = 8 + bob;
      // Pointed ears, head, collar, torso, curved tail, paws
      r.push(
        [9, y, 3, 3, c.outline], [10, y + 1, 1, 2, c.body], [20, y, 3, 3, c.outline], [21, y + 1, 1, 2, c.body],
        [9, y + 3, 14, 9, c.outline], [10, y + 4, 12, 7, c.body], [11, y + 4, 10, 2, c.light],
        ...buildEyes(pose, 12, 18, y + 6, c.eye),
        [15, y + 9, 2, 1, c.accent],
        [10, y + 12, 12, 7, c.outline], [11, y + 12, 10, 1, c.accent], [11, y + 13, 10, 5, c.body],
        [13, y + 14, 6, 4, c.shade],
        // Tail
        [22, y + 14, 3, 2, c.outline], [24, y + 11, 2, 4, c.outline], [23, y + 14, 2, 1, c.body], [24, y + 12, 1, 2, c.body],
      );
      if (pose === 'walk') {
        r.push([11, y + 19, 3, 3, c.outline], [12, y + 19, 1, 2, c.light], [18, y + 18, 3, 2, c.outline]);
      } else if (pose === 'dragged') {
        r.push([11, y + 19, 2, 4, c.outline], [19, y + 19, 2, 4, c.outline]);
      } else {
        r.push([11, y + 19, 3, 2, c.outline], [18, y + 19, 3, 2, c.outline]);
      }
    }
    return [...r, ...buildPoseOverlay(pose, c, 10 + bob)];
  }

  if (id === 'moss') {
    const y = 9 + bob;
    if (pose === 'sleep') {
      r.push(
        [6, 21, 20, 7, c.outline], [7, 22, 18, 5, c.body], [18, 22, 6, 4, c.light],
        [8, 19, 3, 3, c.outline], [9, 20, 1, 2, c.body], [14, 19, 3, 3, c.outline], [15, 20, 1, 2, c.body],
        ...buildEyes('sleep', 9, 13, 23, c.eye),
      );
    } else {
      // Tall fox ears, cream cheek ruff, fluffy botanical tail
      r.push(
        [8, y - 1, 4, 4, c.outline], [9, y, 2, 3, c.body], [10, y + 1, 1, 2, c.light],
        [20, y - 1, 4, 4, c.outline], [21, y, 2, 3, c.body], [21, y + 1, 1, 2, c.light],
        [9, y + 3, 14, 8, c.outline], [10, y + 4, 12, 6, c.body], [10, y + 8, 12, 2, c.light],
        ...buildEyes(pose, 12, 18, y + 6, c.eye),
        [15, y + 8, 2, 1, c.outline],
        [10, y + 11, 12, 7, c.outline], [11, y + 12, 10, 5, c.body], [13, y + 12, 6, 4, c.light],
        // Leafy tail
        [22, y + 12, 5, 5, c.outline], [23, y + 13, 3, 3, c.body], [25, y + 12, 2, 2, c.light],
        [11, y + 18, 3, pose === 'walk' ? 3 : 2, c.outline], [18, y + 18, 3, 2, c.outline],
      );
    }
    return [...r, ...buildPoseOverlay(pose, c, 10 + bob)];
  }

  if (id === 'kanso') {
    const y = 8 + bob;
    // Geometric origami crane silhouette
    r.push(
      [14, y, 4, 4, c.outline], [15, y + 1, 2, 2, c.body], [15, y + 1, 2, 1, c.accent],
      [12, y + 2, 2, 2, c.outline], [12, y + 3, 2, 1, c.accent],
      [15, y + 4, 3, 7, c.outline], [16, y + 4, 1, 6, c.light],
      // Folded wings + body diamond
      [5, y + 7, 10, 6, c.outline], [6, y + 8, 8, 4, c.shade], [7, y + 8, 6, 2, c.light],
      [17, y + 6, 10, 6, c.outline], [18, y + 7, 8, 4, c.body], [19, y + 7, 5, 2, c.light],
      [11, y + 11, 10, 7, c.outline], [12, y + 12, 8, 5, c.body], [13, y + 15, 6, 2, c.shade],
      ...buildEyes(pose, 15, 16, y + 2, c.eye),
      [14, y + 18, 1, pose === 'sleep' ? 1 : 3, c.outline], [17, y + 18, 1, pose === 'walk' ? 2 : 3, c.outline],
    );
    return [...r, ...buildPoseOverlay(pose, c, 9 + bob)];
  }

  if (id === 'lantern') {
    const y = 7 + bob;
    // Architectural floating warm paper lantern spirit
    r.push(
      [13, y, 6, 2, c.outline], [14, y + 1, 4, 1, c.shade],
      [9, y + 2, 14, 14, c.outline], [10, y + 3, 12, 12, c.body], [12, y + 4, 8, 10, c.light],
      [10, y + 6, 12, 1, c.shade], [10, y + 11, 12, 1, c.shade],
      ...buildEyes(pose, 12, 18, y + 7, c.eye),
      [15, y + 10, 2, 1, c.accent],
      [12, y + 16, 8, 2, c.outline], [13, y + 16, 6, 1, c.shade],
      // Floating tassel spark
      [15, y + 18, 2, 3, c.accent],
    );
    return [...r, ...buildPoseOverlay(pose, c, 10 + bob)];
  }

  // `bonsai` — Terrarium Turtle with tiny sprout on mossy dome shell
  const y = 11 + bob;
  r.push(
    // Sprout on top of glass-moss shell
    [15, y - 4, 2, 4, '#2D6A4F'], [13, y - 5, 2, 2, '#52B788'], [17, y - 5, 2, 2, '#74C69D'],
    // Domed shell
    [9, y, 14, 10, c.outline], [10, y + 1, 12, 8, c.body], [12, y + 2, 8, 4, c.light], [10, y + 7, 12, 2, c.accent],
    // Head & feet
    [5, y + 5, 5, 5, c.outline], [6, y + 6, 3, 3, c.light],
    ...buildEyes(pose, 6, 8, y + 7, c.eye),
    [10, y + 10, 4, pose === 'walk' ? 3 : 2, c.outline], [11, y + 10, 2, 1, c.shade],
    [18, y + 10, 4, 2, c.outline], [19, y + 10, 2, 1, c.shade],
  );
  return [...r, ...buildPoseOverlay(pose, c, y)];
}

export function buildBuiltinCompanionSvg(
  doc: Document,
  speciesId: string,
  pose: CompanionPose = 'idle',
  sizePx = 48,
): SVGSVGElement {
  const id: BuiltinCompanionId = isBuiltinId(speciesId) ? speciesId : 'nyx';
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-oasis-mascot', id);
  svg.setAttribute('data-oasis-pose', pose);

  for (const [x, y, w, h, fill] of getMascotRects(id, pose)) {
    const rect = doc.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(w));
    rect.setAttribute('height', String(h));
    rect.setAttribute('fill', fill);
    svg.appendChild(rect);
  }
  return svg;
}

export function renderBuiltinCompanionDataUri(speciesId: string, pose: CompanionPose = 'idle'): string {
  const id: BuiltinCompanionId = isBuiltinId(speciesId) ? speciesId : 'nyx';
  const rects = getMascotRects(id, pose)
    .map(([x, y, w, h, fill]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`)
    .join('');
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">${rects}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

export function createBuiltinCompanionPack(): EntityPackDescriptor {
  const poses: readonly CompanionPose[] = ['idle', 'walk', 'working', 'reading', 'sleep', 'dragged'];
  const species: EntityPackDescriptor['species'] = {};
  for (const id of BUILTIN_COMPANION_IDS) {
    species[id] = {
      idle: renderBuiltinCompanionDataUri(id, 'idle'),
      walk: renderBuiltinCompanionDataUri(id, 'walk'),
      working: renderBuiltinCompanionDataUri(id, 'working'),
      reading: renderBuiltinCompanionDataUri(id, 'reading'),
      sleep: renderBuiltinCompanionDataUri(id, 'sleep'),
      dragged: renderBuiltinCompanionDataUri(id, 'dragged'),
    };
    void poses;
  }
  return {
    id: 'builtin-oasis-pixel32',
    name: 'Oasis Built-In Mascots (pixel32)',
    tier: 'pixel32',
    species,
  };
}
