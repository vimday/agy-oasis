import { CA, CC, CG, CR, CW, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

// DeepSeek Community "蓝色大肥鱼 / 蓝鲸娘" (Blue Whale Girl & Chubby Whale Mascot):
// Brand #4D6BFE electric sapphire blue, crisp white sailor accents, luminous bubbles & R1 <think> starlight.
export function buildWhalePhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const bob = fmt(Math.sin(ph * 1.9) * 1.3);
  const dsBlue = dk ? '#69B7FF' : '#4D6BFE';
  const aqua = dk ? '#9BE7FF' : '#0EA5E9';

  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 21 : mi === 4 ? 19 : 17)];
  if (dk) {
    bd.push(grad(`${p}wg`, 'r', [['0', '#4D6BFE', 0.28], ['.65', '#38BDF8', 0.1], ['1', '#38BDF8', 0]]));
    bn.push(E(32, 35, 25, 21, U(`${p}wg`)));
  }

  const fn: SvgNode[] = mi === 6
    ? [
        E(49, 19, 2.3, 2.3, '', aqua, 1.1, 0.8),
        S(ZZ, dk ? '#BAE6FD' : '#1E3A8A', 1.5, 0.9, T(3, -5)),
      ]
    : mi === 1
      ? [
          E(11, fmt(20 + bob), 2.5, 2.5, '', aqua, 1.2, 0.9),
          E(53, fmt(15 - bob * 0.8), 1.9, 1.9, '', dsBlue, 1.15, 0.88),
          spk(14, fmt(12 - bob * 0.5), 0.72, dsBlue),
        ]
      : mi === 2
        ? [
            E(51, fmt(14 + bob * 0.6), 2.8, 2.8, '', aqua, 1.25, 0.9),
            E(55, fmt(21 - bob * 0.5), 1.6, 1.6, '', dsBlue, 1.1, 0.78),
          ]
        : mi === 3
          ? [E(51, fmt(14 + bob * 0.6), 3.4, 3.4, '', aqua, 1.2, 0.9), E(50, fmt(13 + bob * 0.6), 0.9, 0.9, CW, '', 0, 0.85)]
          : mi === 4
            ? [spk(11, 13, 0.82, dsBlue), spk(53, 12, 0.86, aqua), E(54, 24, 2.4, 2.4, '', aqua, 1.15, 0.88)]
            : mi === 5
              ? [P('M52,11c1.8,2.6 2.2,4.4 0,6.2c-2.2,-1.8 -1.8,-3.6 0,-6.2Z', aqua, dsBlue, 0.9), S('M11,15l3,3m0-3-3,3', CR, 1.55)]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildWhaleScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { mi, dk, dg, wk, pfx: p } = ctx;
  const { back, front } = buildWhalePhotoLayers(ctx);
  const tr = mi === 6 ? T(0, 6) : dg ? T(0, -2.5) : mi === 1 ? R(wk ? 3.5 : -3.5, 32, 34) : mi === 4 ? T(0, -3) : mi === 5 ? R(-4.5, 32, 34) : '';

  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 2, 1, 60, 60, mi === 6 ? 0.92 : 1, tr), ...front.n] };
  }

  // Cute chubby DeepSeek #4D6BFE blue whale fallback when artUri is omitted
  const gid = `${p}wb`;
  const out = '#141E3C';
  const body = P('M15,36c0-12 9-20 20-20c10,0 16,6 16,15c0,9-7,15-18,15c-11,0-18-4-18-10Z', U(gid), out, 1.5);
  const belly = P('M18,39c4,4 12,6 22,5c-3,4-9,5-16,4c-4-1-6-4-6-9Z', '#F4F8FF', '', 0, 0.95);
  const tail = P('M49,33c4-4 8-6 10-3c-1,3-3,5-5,6c3,2 5,4 4,7c-3,1-7-2-9-6Z', '#4D6BFE', out, 1.35);
  const eye = mi === 6 ? S('M25,31c1.6,1.2 3.2,1.2 4.8,0', out, 1.5) : E(27.5, 30.5, 2.2, 2.5, out);
  return {
    d: [...(back.d ?? []), grad(gid, 'd', [['0', '#69B7FF'], ['1', '#4D6BFE']])],
    n: [...back.n, W([tail, body, belly, eye, E(26.8, 29.6, 0.7, 0.7, CW)], tr), ...front.n],
  };
}
