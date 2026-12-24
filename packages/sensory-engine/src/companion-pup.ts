import { CA, CC, CW, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Authentic Korean Moonlab Studio "线条小狗" (Maltese 小白 & Golden Retriever 小金毛) desktop pet duo:
// Bundled official-style transparent sprite (`assets/pet/pup.png`) + expressive desktop-pet mood FX.
const INK = '#1B1817';
const K = (d: string, f?: string, w = 2): SvgNode => P(d, f, INK, w);
const HRT = (x: number, y: number, s = 1, f = '#F45D6B'): SvgNode =>
  P('M0,2.5C-3.4,.3-3.4-3-.9-3c.6,0 .9.5 .9,1 0-.5.3-1 .9-1 2.5,0 2.5,3.3-.9,5.5Z', f, INK, 0.85, 0, `${T(x, y)} scale(${s})`);

export function buildPupPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 21 : 23)];
  if (dk) {
    bd.push(grad(`${p}pg`, 'r', [['0', '#FDE8D0', 0.2], ['.7', '#FDE8D0', 0.05], ['1', '#FDE8D0', 0]]));
    bn.push(E(32, 35, 25, 19, U(`${p}pg`)));
  }

  const bob = fmt(Math.sin(ph * 1.8) * 1.1);
  const fn: SvgNode[] = mi === 6
    ? [S(ZZ, dk ? '#E2E8F0' : '#44403C', 1.6, 0.94, T(4, -5))]
    : mi === 1
      ? [
          spk(8, fmt(21 + bob), 0.82, CA),
          spk(56, fmt(17 - bob), 0.65, '#F472B6'),
          S(`M13,${fmt(14 + bob)}V9.5l4.2-1v4.2`, CC, 1.35),
          S(`M12.2,${fmt(14.5 + bob)}h0M16.4,${fmt(13.5 + bob)}h0`, CC, 2.5),
        ]
      : mi === 2
        ? [
            S('M11,18h0', CC, 10.5, 0.22),
            E(11, 18, 5.2, 5.2, '', dk ? '#E2E8F0' : '#334155', 1.65),
            S('M14.8,21.8l4,4', dk ? '#E2E8F0' : '#334155', 2.1),
          ]
        : mi === 3
          ? [S('M50,10.5c0-2.6 5.2-2.6 5.2,.3 0,2-2.5,2.3-2.5,4.2M52.7,18.2h0', CA, 2.2)]
          : mi === 4
            ? [HRT(12, 16, 0.95), HRT(53, 14, 0.85, '#FB7185'), spk(32, 9, 0.78, CA)]
            : mi === 5
              ? [
                  S('M52,10v6.8M52,19.8h0', '#E11D48', 2.3),
                  P('M9,22c-1.8,2.2-1.8,4 0,4s1.8-1.8 0-4Z', '#38BDF8', INK, 0.8),
                ]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildPupScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { mi, dk, dg } = ctx;
  const { back, front } = buildPupPhotoLayers(ctx);
  const tr = mi === 6 ? T(0, 6) : dg ? T(0, -2) : mi === 1 ? R(-2, 32, 34) : mi === 2 ? R(4, 32, 34) : mi === 4 ? T(0, -3.2) : mi === 5 ? `${T(0, 1.5)} ${R(-4, 32, 34)}` : '';

  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 3, 5, 58, 54, mi === 6 ? 0.82 : 1, tr), ...front.n] };
  }

  // Compact Moonlab 小白 & 小金毛 fallback when artUri is omitted (headless tests)
  const wFill = dk ? '#FAF8F4' : CW;
  const gFill = dk ? '#EDB96D' : '#F4BE6E';
  const body: SvgNode[] = [
    K('M33,34c-1.6,5-1.5,14 0,19 2.8,1.8 14,1.8 17,0 1.6-4.5 1.6-14 0-19Z', gFill),
    K('M31,24c0-7.2 5-10.2 11.2-10.2S53.5,16.8 53.5,24c.5,6.6-3.5,10.4-11.2,10.4S30.5,30.6 31,24Z', gFill),
    S('M38.5,24.5h0M46,24.5h0', INK, 3.2),
    K('M14,41c-1.4,3.8-1.4,11 0,14.6 2.4,1.4 12.2,1.4 14.8,0 1.4-3.6 1.4-10.8 0-14.6Z', wFill),
    K('M11.5,31.5c0-6.2 4.4-9 10.2-9s10.2,2.8 10.2,9c.5,6-3.2,9.4-10.2,9.4S11,37.5 11.5,31.5Z', wFill),
    S('M18.2,31.5h0M25.2,31.5h0', INK, 3.1),
  ];
  return { d: back.d, n: [...back.n, W(body, tr), ...front.n] };
}
