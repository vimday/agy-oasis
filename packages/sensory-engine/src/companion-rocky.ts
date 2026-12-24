import { CA, CC, CG, CR, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh } from './companion-vector-ir.js';

// Authentic Project Hail Mary Rocky (Eridian):
// Realistic blind volcanic-basalt pentagonal carapace, woven Eridian cloth wrap, 5 multi-jointed
// rock limbs with 3-pronged stone claws (from bundled assets/pet/rocky.png) + grounded mood props.
type Leg = readonly [number, number, number, number, number, number];
const mir = (l: Leg): Leg => [64 - l[0], l[1], 64 - l[2], l[3], 64 - l[4], l[5]];
const BASE: readonly Leg[] = [[19, 32, 9.5, 39, 10.5, 55.5], [23, 36, 15.5, 45.5, 19, 56.5], [32, 37, 32, 48, 32, 56.5], mir([23, 36, 15.5, 45.5, 19, 56.5]), mir([19, 32, 9.5, 39, 10.5, 55.5])];
const SHELL = 'M31.5,13L46.5,19.5 49,31 41.5,39 22.5,39 15,31 17.5,19.5Z';
const TOP_PLATE = 'M31.8,15.5L42.5,20.5 40.5,29.5 23.5,29.5 21.5,20.5Z';
const SASH = 'M35.5,16.5L43.5,20.5 42.2,31.2 35.8,37.8 31.2,37.8 34.5,28.8Z';

export function buildRockyPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const out = dk ? '#141210' : '#1A1715';
  const pulse = fmt(Math.sin(ph * 1.8) * 1.2);

  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 20 : mi === 5 ? 24 : 22)];
  if (dk) {
    bd.push(grad(`${p}rg`, 'r', [['0', '#D9CBB6', 0.24], ['.65', '#A89B87', 0.08], ['1', '#A89B87', 0]]));
    bn.push(E(32, 35, 25, 20, U(`${p}rg`)));
  }

  // Physically grounded 2026 Project Hail Mary Eridian props (ZERO sci-fi eyes/face/HUD)
  // Note: rocky.png already holds his brushed-steel wrench & amber Xenonite cylinder cleanly!
  const fn: SvgNode[] = mi === 6
    ? [S(ZZ, dk ? '#E2E8F0' : '#44403C', 1.65, 0.94, T(3, -5))]
    : mi === 1
      ? [
          S(`M11,${fmt(23 + pulse * 0.5)}l2.4,2.4m0-2.4-2.4,2.4`, CA, 1.5),
          S(`M15,${fmt(17 - pulse * 0.4)}l1.8,0m-.9-.9 0,1.8`, '#FDE68A', 1.45),
          S(`M51,${fmt(15 + pulse * 0.4)}a6,6 0 0 1 5.2,5.5`, CG, 1.35, 0.88),
        ]
      : mi === 2
        ? [
            S('M49.5,14a7.5,7.5 0 0 1 5.5,8.5', CC, 1.45, 0.92),
            S(`M51.5,${fmt(10.5 + pulse * 0.4)}a12,12 0 0 1 8,13`, CC, 1.15, 0.56),
          ]
        : mi === 3
          ? [S('M48,13a5.5,5.5 0 0 1 7.2,6.2M50,9.5a9.5,9.5 0 0 1 9.5,10', CA, 1.4, 0.9)]
          : mi === 4
            ? [
                S('M49,15V7.5l6.5-1.6v6.8', CG, 1.65),
                S('M48,15.5h0M54.5,13.9h0', CG, 3.3),
                S('M14,12.5V7.8l3.8-.9', CA, 1.45),
                S('M13.3,13h0', CA, 2.8),
              ]
            : mi === 5
              ? [S('M50,13.5l3.6,3.6m0-3.6-3.6,3.6M10.5,15.5l2.6-2.6m1.4,4.6l3-1', CR, 1.65)]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildRockyScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { mi, dk, dg, wk, ph, pfx: p } = ctx;
  const { back, front } = buildRockyPhotoLayers(ctx);
  const tr = mi === 6 ? T(0, 8) : dg ? T(0, -2) : mi === 1 ? R(-3, 32, 32) : mi === 2 ? R(7, 32, 32) : mi === 4 ? T(0, -3) : mi === 5 ? `${T(0, 2)} ${R(-4, 32, 32)}` : '';

  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 4, 4, 56, 56, mi === 6 ? 0.78 : 1, tr), ...front.n] };
  }

  // Compact blind basalt Eridian vector fallback when artUri is omitted
  const out = dk ? '#141210' : '#1A1715';
  const top = dk ? '#70685E' : '#585149';
  const limb = dk ? '#625B52' : '#4A433C';
  const gid = `${p}rb`;
  let segs = '', claws = '';
  for (let i = 0; i < 5; i++) {
    let [hx, hy, kx, ky, fx, fy] = BASE[i];
    if (mi === 6) { hy += 10; kx = (hx + kx) * 0.52; ky += 6; fx = 32 + (fx - 32) * 0.62; fy = 56.5; }
    else if (mi === 4 && (i === 0 || i === 4)) { hy = 30; kx = i === 0 ? 10 : 54; ky = 26; fx = i === 0 ? 9 : 55; fy = 17; }
    else if (mi === 3 && i === 4) { hx = 45; hy = 31; kx = 52; ky = 29; fx = 55; fy = 22; }
    else if (wk && (i === 1 || i === 4)) { ky -= 2.5; fy -= 3; }
    segs += `M${fmt(hx)},${fmt(hy)}L${fmt(kx)},${fmt(ky)}L${fmt(fx)},${fmt(fy)}`;
    claws += `M${fmt(fx)},${fmt(fy)}l-2.4,1.3M${fmt(fx)},${fmt(fy)}l2.4,1.3`;
  }
  const carapace = W([P(SHELL, U(gid), out, 1.7), P(TOP_PLATE, top, dk ? '#B8AEA2' : '#57514A', 0.9, 0.9), P(SASH, dk ? '#B9986E' : '#A98558', out, 1, 0.88)], tr);
  return {
    d: [...(back.d ?? []), grad(gid, 'd', [['0', top], ['1', dk ? '#2B2723' : '#1F1C19']])],
    n: [...back.n, S(segs, out, 5.4), S(segs, limb, 3.2), S(claws, out, 2.5), carapace, ...front.n],
  };
}
