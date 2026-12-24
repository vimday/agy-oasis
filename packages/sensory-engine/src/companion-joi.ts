import { CA, CC, CG, CW, CY, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Authentic Blade Runner 2049 Joi:
// Photorealistic virtual human hologram portrait (from bundled assets/pet/joi.png) projecting
// out of an industrial dark-metal Wallace Corp Emanator puck, with DNEG scanlines and mood VFX.
const SIL = 'M32,9C37.2,9 40.2,12.5 40,18.5 39.8,23 38.8,26.8 36.8,28.8L41.8,31C45.5,32.5 47.2,36.2 46.6,43.2 46.2,46.4 41.2,49.4 32,50 22.8,49.4 17.8,46.4 17.4,43.2 16.8,36.2 18.5,32.5 22.2,31L27.2,28.8C25.2,26.8 24.2,23 24,18.5 23.8,12.5 26.8,9 32,9Z';
const FACE = 'M27.4,15.8C27.4,12.5 29.4,11.2 32,11.2s4.6,1.3 4.6,4.6c0,3.7-1.4,7.2-3.2,8.9-.8.7-2,.7-2.8,0C28.8,23 27.4,19.5 27.4,15.8Z';

function scanlinePath(): string {
  let d = '';
  for (let y = 9; y <= 49; y += 2.6) {
    const hw = y < 25 ? 8.5 + (y - 9) * 0.2 : y < 34 ? 12 + (y - 25) * 0.7 : 18 - (y - 34) * 0.16;
    d += `M${fmt(32 - hw)},${fmt(y)}h${fmt(hw * 2)}`;
  }
  return d;
}
const SCANLINES = scanlinePath();

export function buildJoiPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, pfx: p } = ctx;
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const magenta = dk ? '#F472B6' : '#DB2777';
  const amber = dk ? '#FBBF24' : '#D97706';
  const led = mi === 5 ? '#EF4444' : mi === 3 ? CA : mi === 4 ? CG : magenta;
  const lens = mi === 5 ? '#F87171' : mi === 3 ? '#FBBF24' : mi === 4 ? CY : magenta;

  const bd: SvgNode[] = [
    grad(`${p}m`, 'h', [['0', '#334155'], ['.35', '#64748B'], ['.7', '#475569'], ['1', '#1E293B']]),
    grad(`${p}t`, 'd', [['0', '#94A3B8'], ['1', '#334155']]),
  ];
  const puck = W([
    ...(dg ? [] : [sh(dk, 16)]),
    P('M17.2,53.4v2.6a14.8,2.3 0 0 0 29.6,0v-2.6Z', U(`${p}m`), '#0F172A', 1),
    E(32, 53.4, 14.8, 2.3, U(`${p}t`), '#0F172A', 0.85),
    S('M20.5,52.2a12,1.5 0 0 1 23,0', '#E2E8F0', 0.65, 0.5),
    E(32, 53.4, 6.4, 1.2, '#090D16', '#475569', 0.7),
    S('M28.6,53.4h6.8', lens, 1.45, mi === 6 ? 0.65 : 0.96),
    S('M41,55.4h0', led, 3.6, 0.28), S('M41,55.4h0', led, 1.8),
  ]);

  if (mi === 6) {
    bd.push(grad(`${p}g`, 'r', [['0', lens, 0.6], ['1', lens, 0]]));
    return {
      back: { d: bd, n: [puck, E(32, 50.8, 10, 1.6, U(`${p}g`)), S('M24,50.8h16', cyan, 1.25, 0.85), S('M27.5,48h9', magenta, 0.8, 0.5)] },
      front: { n: [] },
    };
  }

  bd.push(grad(`${p}cn`, 'v', [['0', magenta, dk ? 0.5 : 0.34], ['.48', cyan, 0.16], ['1', magenta, 0]]));
  const back: VectorScene = { d: bd, n: [puck, P('M26.2,52.8L12.5,33h39L37.8,52.8Z', U(`${p}cn`))] };

  const fd: SvgNode[] = [grad(`${p}sl`, 'h', [['0', dk ? '#FCE7F3' : CW, 0], ['.22', dk ? '#FCE7F3' : CW, dk ? 0.15 : 0.18], ['.5', dk ? '#FBCFE8' : CW, dk ? 0.2 : 0.22], ['.78', dk ? '#FCE7F3' : CW, dk ? 0.15 : 0.18], ['1', dk ? '#FCE7F3' : CW, 0]])];
  const fn: SvgNode[] = [S(SCANLINES, U(`${p}sl`), 0.42)];
  const phShift = fmt(Math.sin(ctx.ph * 1.5) * 1.2);
  if (mi === 1) {
    fn.push(
      P(`M6,${fmt(25 + phShift)}l6.8-1.2-.4,9.2-6.8,1.2Z`, cyan, cyan, 0.8, 0.2),
      S(`M7.4,${fmt(27.8 + phShift)}l3.8-.7M7.2,${fmt(30.5 + phShift)}l2.8-.5`, cyan, 0.9, 0.88),
      P(`M51.2,${fmt(23 - phShift)}l6.8,1.2-.4,9.2-6.8-1.2Z`, magenta, magenta, 0.8, 0.2),
      S(`M52.6,${fmt(25.8 - phShift)}l3.8.7M52.4,${fmt(28.5 - phShift)}l2.8.5`, magenta, 0.9, 0.88),
    );
  } else if (mi === 2) {
    const shD = 'M46,17.5l12-2-1.4,15.5-12,2Z';
    fn.push(P(shD, cyan, '', 0, 0.18), S(shD, cyan, 1.05), S('M47.6,20.5l7.8-1', magenta, 1), S('M47.4,24.2l7.2-1.1M47,27.8l5.8-.9', cyan, 0.9, 0.88));
  } else if (mi === 3) {
    fn.push(E(32, 48.2, 11.5, 2.1, '', CA, 1.2, 0.88), E(32, 43.8, 16, 2.6, '', CA, 0.9, 0.45));
  } else if (mi === 4) {
    fn.push(spk(12, 17, 0.78, magenta), spk(52, 15, 0.82, amber), spk(54, 31, 0.62, cyan), spk(11, 32, 0.58, cyan));
  } else if (mi === 5) {
    fn.push(S('M12,20h40M18,36h30', cyan, 1.05, 0.88), S('M14,29h36M16,14h20', '#FB7185', 1.05, 0.88));
  }
  return { back, front: { d: fd, n: fn } };
}

export function buildJoiScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { back, front } = buildJoiPhotoLayers(ctx);
  if (ctx.mi === 6) return back;
  const lift = ctx.mi === 4 ? -2 : ctx.mi === 3 ? -1 : ctx.wk ? -0.8 : 0;
  const tilt = ctx.mi === 2 ? R(3.5, 32, 26) : '';
  const tr = [lift ? T(0, lift) : '', tilt].filter(Boolean).join(' ');

  if (artUri) {
    const imgNodes: SvgNode[] = ctx.mi === 5
      ? [IMG(artUri, 2.5, 1.5, 56, 54, 0.48), IMG(artUri, 5.5, 1.5, 56, 54, 0.88)]
      : [IMG(artUri, 4, 1.5, 56, 54, 0.96, tr)];
    return { d: [...(back.d ?? []), ...(front.d ?? [])], n: [...back.n, ...imgNodes, ...front.n] };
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
