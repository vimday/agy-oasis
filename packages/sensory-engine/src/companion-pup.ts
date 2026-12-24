import { CA, CC, CW, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Authentic Korean Moonlab Studio "线条小狗":
// Independent standalone characters — 小白 (Maltese, `pup`) & 小金毛 (Golden Retriever, `golden`).
const INK = '#111111';
const K = (d: string, f?: string, w = 2): SvgNode => P(d, f, INK, w);
const HRT = (x: number, y: number, s = 1, f = '#F45D6B'): SvgNode =>
  P('M0,2.5C-3.4,.3-3.4-3-.9-3c.6,0 .9.5 .9,1 0-.5.3-1 .9-1 2.5,0 2.5,3.3-.9,5.5Z', f, INK, 0.85, 0, `${T(x, y)} scale(${s})`);

export function buildPupPhotoLayers(ctx: VectorRenderCtx, isGolden = false): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 19 : 21)];
  if (dk) {
    const glowHex = isGolden ? '#FDE4B8' : '#FAF8F4';
    bd.push(grad(`${p}pg`, 'r', [['0', glowHex, 0.22], ['.7', glowHex, 0.06], ['1', glowHex, 0]]));
    bn.push(E(32, 34, 24, 20, U(`${p}pg`)));
  }

  const bob = fmt(Math.sin(ph * 1.8) * 1.1);
  const fn: SvgNode[] = mi === 6
    ? [S(ZZ, dk ? '#E2E8F0' : '#44403C', 1.6, 0.94, T(4, -5))]
    : mi === 1
      ? [
          spk(9, fmt(19 + bob), 0.82, CA),
          spk(55, fmt(16 - bob), 0.68, isGolden ? '#F59E0B' : '#F472B6'),
          S(`M13,${fmt(12 + bob)}V7.8l4.2-1v4.2`, CC, 1.35),
          S(`M12.2,${fmt(12.5 + bob)}h0M16.4,${fmt(11.5 + bob)}h0`, CC, 2.5),
        ]
      : mi === 2
        ? [
            S('M9.5,14h0', CC, 9.6, 0.22),
            E(9.5, 14, 4.6, 4.6, '', dk ? '#E2E8F0' : '#334155', 1.6),
            S('M13,17.5l3.5,3.5', dk ? '#E2E8F0' : '#334155', 2),
          ]
        : mi === 3
          ? [S('M50,10c0-2.6 5.2-2.6 5.2,.3 0,2-2.5,2.3-2.5,4.2M52.7,17.8h0', CA, 2.2)]
          : mi === 4
            ? [HRT(12, 14, 0.95, isGolden ? '#F59E0B' : '#F45D6B'), HRT(52, 13, 0.85, '#FB7185'), spk(32, 7.5, 0.78, CA)]
            : mi === 5
              ? [
                  S('M52,9.5v6.8M52,19.3h0', '#E11D48', 2.3),
                  P('M9.5,20c-1.8,2.2-1.8,4 0,4s1.8-1.8 0-4Z', '#38BDF8', INK, 0.8),
                ]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildPupScene(ctx: VectorRenderCtx, artUri?: string, isGolden = false): VectorScene {
  const { mi, dk, dg } = ctx;
  const { back, front } = buildPupPhotoLayers(ctx, isGolden);
  const tr = mi === 6 ? T(0, 6) : dg ? T(0, -2) : mi === 1 ? R(-3, 32, 34) : mi === 2 ? R(5, 32, 34) : mi === 4 ? T(0, -3.5) : mi === 5 ? `${T(0, 1.5)} ${R(-4, 32, 34)}` : '';

  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 3, 3, 58, 58, mi === 6 ? 0.82 : 1, tr), ...front.n] };
  }

  // Compact Moonlab single-dog fallback when artUri is omitted (headless tests)
  const fill = isGolden ? '#E3C59B' : (dk ? '#FAF8F4' : CW);
  const body: SvgNode[] = [
    K('M18,22c-3-4-7-5-8-2s2,8 6,10c-2,6-2,17 0,24 2,2 8,2 10,0 1-3 3-4 6-4s5,1 6,4c2,2 8,2 10,0 2-7 2-18 0-24 4-2 7-7 6-10s-5-2-8,2c-4-2-10-2-14-2s-10,0-14,2Z', fill, 1.5),
    ...(isGolden ? [S('M17,39q15,3.5 30,0', '#E87D74', 1.6)] : []),
    S('M25.5,27h0M38.5,27h0', INK, 2.1),
    S('M32,27.5v2M27.8,29.3q2.1,1.8 4.2,0.2q2.1,1.6 4.2,-0.3', INK, 1.25),
  ];
  return { d: back.d, n: [...back.n, W(body, tr), ...front.n] };
}
