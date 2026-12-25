import { CA, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Grounded cinematic Blade Runner 2049 Joi companion:
// Real soft contact floor shadow (zero Emanator puck, zero volumetric cone, zero scanlines).
const SIL = 'M32,9C37.2,9 40.2,12.5 40,18.5 39.8,23 38.8,26.8 36.8,28.8L41.8,31C45.5,32.5 47.2,36.2 46.6,43.2 46.2,46.4 41.2,49.4 32,50 22.8,49.4 17.8,46.4 17.4,43.2 16.8,36.2 18.5,32.5 22.2,31L27.2,28.8C25.2,26.8 24.2,23 24,18.5 23.8,12.5 26.8,9 32,9Z';
const FACE = 'M27.4,15.8C27.4,12.5 29.4,11.2 32,11.2s4.6,1.3 4.6,4.6c0,3.7-1.4,7.2-3.2,8.9-.8.7-2,.7-2.8,0C28.8,23 27.4,19.5 27.4,15.8Z';

export function buildJoiPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg } = ctx;
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const rose = dk ? '#F472B6' : '#DB2777';
  const amber = dk ? '#FBBF24' : '#D97706';

  const back: VectorScene = { n: dg ? [] : [sh(dk, 13.5)] };
  if (mi === 6) return { back, front: { n: [] } };

  const fn: SvgNode[] = [];
  const phShift = fmt(Math.sin(ctx.ph * 1.5) * 1.1);
  if (mi === 1) {
    fn.push(
      P(`M5,${fmt(28 + phShift)}l5.6-1-.4,7.6-5.6,1Z`, cyan, cyan, 0.7, 0.16),
      P(`M53.4,${fmt(16 - phShift)}l5.6,1-.4,7.6-5.6-1Z`, rose, rose, 0.7, 0.16),
    );
  } else if (mi === 2) {
    const shD = 'M49,11.5l10-1.5-1.1,12.8-10,1.5Z';
    fn.push(P(shD, cyan, '', 0, 0.14), S(shD, cyan, 0.9), S('M50.5,14l6.4-.8', rose, 0.85), S('M50.2,17.2l5.6-.8', cyan, 0.8, 0.82));
  } else if (mi === 3) {
    fn.push(spk(51, 16, 0.72, CA), spk(13, 22, 0.56, amber));
  } else if (mi === 4) {
    fn.push(spk(10, 12, 0.78, rose), spk(54, 13, 0.82, amber), spk(56, 28, 0.62, cyan), spk(9, 41, 0.58, cyan));
  }
  return { back, front: { n: fn } };
}

export function buildJoiScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { back, front } = buildJoiPhotoLayers(ctx);
  const lift = ctx.mi === 4 ? -1.8 : ctx.mi === 3 ? -0.8 : ctx.wk ? -0.6 : 0;
  const tilt = ctx.mi === 2 ? R(2.0, 32, 28) : '';
  const tr = [lift ? T(0, lift) : '', tilt].filter(Boolean).join(' ');
  const op = ctx.mi === 6 ? 0.92 : 1;

  if (artUri) {
    return { d: [...(back.d ?? []), ...(front.d ?? [])], n: [...back.n, IMG(artUri, 2, 1, 60, 60, op, tr), ...front.n] };
  }

  const { dk, pfx: p } = ctx;
  const slate = dk ? '#334155' : '#1E293B';
  const rose = dk ? '#F472B6' : '#DB2777';
  const d: SvgNode[] = [...(back.d ?? []), ...(front.d ?? []), grad(`${p}ct`, 'v', [['0', slate, 0.92], ['1', rose, 0.45]])];
  return { d, n: [...back.n, W([P(SIL, U(`${p}ct`)), P(FACE, '#F0C0B2')], tr, op), ...front.n] };
}
