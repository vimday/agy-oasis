import { CA, CC, CG, CR, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

// Authentic Interstellar TARS (Brushed-Titanium Articulated 4-Slab Tactical Monolith):
// Precision Braun / Teenage Engineering hardware silhouette with glowing micro-OLED screen
// and warm amber Cue Light LED — crisp on both Dark and Light polarity.
export function buildTarsPhotoLayers(ctx: VectorRenderCtx): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const pulse = fmt(Math.sin(ph * 2.0) * 1.1);
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const amber = dk ? '#F59E0B' : '#D97706';

  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 16 : mi === 4 ? 22 : 18)];
  if (dk) {
    bd.push(grad(`${p}tg`, 'r', [['0', '#38BDF8', 0.22], ['.65', '#64748B', 0.08], ['1', '#64748B', 0]]));
    bn.push(E(32, 34, 24, 21, U(`${p}tg`)));
  }

  const fn: SvgNode[] = mi === 6
    ? [S('M36.5,24.5h0', amber, 2.2, 0.72), S(ZZ, dk ? '#CBD5E1' : '#475569', 1.5, 0.86, T(3, -5))]
    : mi === 1
      ? [
          S(`M10,${fmt(21 + pulse * 0.6)}h6.5M10,${fmt(24.5 + pulse * 0.6)}h4.2`, cyan, 1.35, 0.88),
          S(`M48.5,${fmt(16 - pulse * 0.6)}h5.5M50.5,${fmt(19.5 - pulse * 0.6)}h3.5`, amber, 1.35, 0.88),
        ]
      : mi === 2
        ? [
            S(`M46,${fmt(17 + pulse * 0.7)}h11`, cyan, 1.4, 0.92),
            S(`M48,${fmt(20.5 + pulse * 0.7)}h8M47,${fmt(24 + pulse * 0.7)}h9.5`, cyan, 1.0, 0.58),
          ]
        : mi === 3
          ? [
              S('M49.5,14.5h0', amber, 4.6, 0.28),
              S('M49.5,14.5h0', amber, 2.2, 0.96),
              S('M49.5,10v2M54,14.5h-2M49.5,19v-2M45,14.5h2', amber, 1.0, 0.75),
            ]
          : mi === 4
            ? [spk(11, 13, 0.82, cyan), spk(53, 12, 0.85, CG), spk(54, 26, 0.65, amber)]
            : mi === 5
              ? [S('M50,12v5.5M50,20.2h0', CR, 1.85), S('M11.5,15.5l3,3m0-3-3,3', amber, 1.45)]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildTarsScene(ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { mi, dk, dg, wk, pfx: p } = ctx;
  const { back, front } = buildTarsPhotoLayers(ctx);
  const tr = mi === 6 ? T(0, 5) : dg ? T(0, -2) : mi === 1 ? R(wk ? 4 : -4, 32, 34) : mi === 2 ? R(5, 32, 34) : mi === 4 ? T(0, -3) : mi === 5 ? R(-5, 32, 34) : '';

  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 3, 2, 58, 58, mi === 6 ? 0.88 : 1, tr), ...front.n] };
  }

  // Crisp 4-slab brushed-titanium SVG monolith fallback when artUri is omitted
  const out = dk ? '#0F172A' : '#1E293B';
  const gid = `${p}tm`;
  const cyan = dk ? '#38BDF8' : '#0284C7';
  const amber = '#F59E0B';
  const splay = mi === 4 ? 14 : mi === 5 ? 9 : mi === 1 ? 7 : 0;
  const slabs: SvgNode[] = [
    P('M17,12h6.8v41h-6.8Z', U(gid), out, 1.1, 1, splay ? R(-splay, 21, 30) : ''),
    P('M24.6,10.5h7v43h-7Z', U(gid), out, 1.1),
    P('M32.4,10.5h7v43h-7Z', U(gid), out, 1.1),
    P('M40.2,12h6.8v41h-6.8Z', U(gid), out, 1.1, 1, splay ? R(splay, 43, 30) : ''),
    P('M25.8,17.5h12.4v6.2h-12.4Z', '#0B1016', '#475569', 0.7),
    ...(mi === 6 ? [S('M35.5,20.6h0', amber, 1.8, 0.75)] : [S('M27.4,20.6h6.4', mi === 5 ? CR : mi === 4 ? CG : cyan, 1.25), S('M36,20.6h0', amber, 1.8)]),
  ];
  return {
    d: [...(back.d ?? []), grad(gid, 'd', [['0', dk ? '#A8B3C2' : '#94A3B8'], ['1', dk ? '#475569' : '#334155']])],
    n: [...back.n, W(slabs, tr), ...front.n],
  };
}
