import { CA, CC, CG, CW, CY, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Authentic Blade Runner 2049 Joi:
// Razor-sharp cyan-silver bob & hot-pink pointing hologram (assets/pet/joi.png) emerging cleanly
// from a slim Wallace Corp Emanator puck, with base-only hologram scanlines (zero face blur).
const SIL = 'M32,9C37.2,9 40.2,12.5 40,18.5 39.8,23 38.8,26.8 36.8,28.8L41.8,31C45.5,32.5 47.2,36.2 46.6,43.2 46.2,46.4 41.2,49.4 32,50 22.8,49.4 17.8,46.4 17.4,43.2 16.8,36.2 18.5,32.5 22.2,31L27.2,28.8C25.2,26.8 24.2,23 24,18.5 23.8,12.5 26.8,9 32,9Z';
const FACE = 'M27.4,15.8C27.4,12.5 29.4,11.2 32,11.2s4.6,1.3 4.6,4.6c0,3.7-1.4,7.2-3.2,8.9-.8.7-2,.7-2.8,0C28.8,23 27.4,19.5 27.4,15.8Z';
// Base-only projection beam scan ticks (strictly below face/hand so facial clarity stays 100%)
const BASE_SCANS = 'M17,46.6h30M19.5,49.2h25M22.5,51.6h19';

export function buildJoiPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, pfx: p } = ctx;
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const magenta = dk ? '#F472B6' : '#DB2777';
  const amber = dk ? '#FBBF24' : '#D97706';
  const led = mi === 5 ? '#EF4444' : mi === 3 ? CA : mi === 4 ? CG : magenta;
  const lens = mi === 5 ? '#F87171' : mi === 3 ? '#FBBF24' : mi === 4 ? CY : magenta;

  const bd: SvgNode[] = [
    grad(`${p}m`, 'v', [['0', dk ? '#475569' : '#64748B'], ['.5', dk ? '#1E293B' : '#334155'], ['1', '#0F172A']]),
    grad(`${p}g`, 'r', [['0', lens, dk ? 0.30 : 0.16], ['1', lens, 0]]),
  ];
  const puck = W([
    ...(dg ? [] : [sh(dk, 14.2)]),
    E(32, 57.2, 17, 3.6, U(`${p}g`)),
    P('M19,55.5a13,1.5 0 0 1 26,0v1.4a13,1.5 0 0 1-26,0Z', U(`${p}m`), '#E2E8F0', 0.45, 0.96),
    E(32, 56.3, 7.6, 0.8, '#060A12', lens, 0.72, mi === 6 ? 0.55 : 0.92),
    S('M28.4,56.3h7.2', '#F0F9FF', 0.65, mi === 6 ? 0.45 : 0.78),
    S('M41.4,56.6h0', led, 1.8, 0.32), S('M41.4,56.6h0', led, 0.9),
  ]);

  if (mi === 6) {
    return { back: { d: bd, n: [puck] }, front: { n: [] } };
  }

  bd.push(grad(`${p}cn`, 'v', [['0', magenta, dk ? 0.24 : 0.14], ['.52', cyan, dk ? 0.11 : 0.06], ['1', magenta, 0]]));
  const back: VectorScene = { d: bd, n: [puck, P('M24.5,55.6L16.5,44.5h31L39.5,55.6Z', U(`${p}cn`))] };

  const fd: SvgNode[] = [grad(`${p}sl`, 'h', [['0', dk ? '#93C5FD' : CW, 0], ['.25', dk ? '#BAE6FD' : magenta, dk ? 0.22 : 0.14], ['.75', dk ? '#F9A8D4' : cyan, dk ? 0.22 : 0.14], ['1', dk ? '#F9A8D4' : CW, 0]])];
  const fn: SvgNode[] = [S(BASE_SCANS, U(`${p}sl`), 0.5)];
  const phShift = fmt(Math.sin(ctx.ph * 1.5) * 1.2);
  if (mi === 1) {
    fn.push(
      P(`M4.5,${fmt(28 + phShift)}l6-1.1-.4,8.2-6,1.1Z`, cyan, cyan, 0.75, 0.2),
      S(`M5.8,${fmt(30.4 + phShift)}l3.4-.6M5.6,${fmt(32.8 + phShift)}l2.4-.4`, cyan, 0.85, 0.88),
      P(`M53,${fmt(16 - phShift)}l6,1.1-.4,8.2-6-1.1Z`, magenta, magenta, 0.75, 0.2),
      S(`M54.2,${fmt(18.5 - phShift)}l3.4.6M54,${fmt(21 - phShift)}l2.4.4`, magenta, 0.85, 0.88),
    );
  } else if (mi === 2) {
    const shD = 'M48.5,11l10.5-1.6-1.2,13.5-10.5,1.6Z';
    fn.push(P(shD, cyan, '', 0, 0.18), S(shD, cyan, 1), S('M50,13.6l6.8-.9', magenta, 0.95), S('M49.8,17l6.2-.9M49.5,20.2l4.8-.7', cyan, 0.85, 0.88));
  } else if (mi === 3) {
    fn.push(E(32, 50.2, 11.5, 2.0, '', CA, 1.15, 0.88), E(32, 46.2, 16, 2.4, '', CA, 0.85, 0.45));
  } else if (mi === 4) {
    fn.push(spk(10, 12, 0.78, magenta), spk(54, 13, 0.82, amber), spk(56, 28, 0.62, cyan), spk(9, 41, 0.58, cyan));
  } else if (mi === 5) {
    fn.push(S('M6,12h11M49,18h10', cyan, 1.0, 0.86), S('M5,42h12M47,46h11', '#FB7185', 1.0, 0.86));
  }
  return { back, front: { d: fd, n: fn } };
}

export function buildJoiScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { back, front } = buildJoiPhotoLayers(ctx);
  if (ctx.mi === 6) return back;
  const lift = ctx.mi === 4 ? -2 : ctx.mi === 3 ? -1 : ctx.wk ? -0.8 : 0;
  const tilt = ctx.mi === 2 ? R(2.5, 32, 28) : '';
  const tr = [lift ? T(0, lift) : '', tilt].filter(Boolean).join(' ');

  if (artUri) {
    // Strictly 1:1 square draw rect (60x60) at full opacity — zero vertical squash or face ghosting
    return { d: [...(back.d ?? []), ...(front.d ?? [])], n: [...back.n, IMG(artUri, 2, 0, 60, 60, 1, tr), ...front.n] };
  }

  // Compact headless SVG fallback (zero chibi) when artUri is omitted
  const { mi, dk, pfx: p } = ctx;
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const magenta = dk ? '#F472B6' : '#DB2777';
  const d: SvgNode[] = [...(back.d ?? []), ...(front.d ?? []), grad(`${p}ct`, 'v', [['0', cyan, 0.14], ['1', magenta, 0.82]])];
  const body: SvgNode[] = mi === 5
    ? [P(SIL, cyan, '#7DD3FC', 0.7, 0.7, T(-2.2)), P(SIL, magenta, '#F9A8D4', 0.7, 0.7, T(2.2))]
    : [P(SIL, U(`${p}ct`)), P(FACE, '#F0C0B2')];
  return { d, n: [...back.n, W(body, tr, 0.95), ...front.n] };
}
