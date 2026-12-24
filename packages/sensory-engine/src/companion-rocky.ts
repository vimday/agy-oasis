import { CA, CC, CG, CR, E, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

type Leg = readonly [number, number, number, number, number, number];
const mir = (l: Leg): Leg => [64 - l[0], l[1], 64 - l[2], l[3], 64 - l[4], l[5]];
const L0: Leg = [20, 36, 11, 44, 13, 57];
const L1: Leg = [24, 38, 19, 48, 22, 57];
const BASE: readonly Leg[] = [L0, L1, [32, 38, 32, 49, 32, 57], mir(L1), mir(L0)];
const SHELL = 'M32,12L48,21 44,38 20,38 16,21Z';
const HEX = 'M32,20L38,24 38,31 32,35 26,31 26,24Z';
const FACETS = ['M16,21L32,12v8l-6,4Z', 'M32,12l16,9-10,3-6-4Z', 'M48,21l-4,17-6-7v-7Z', 'M44,38H20l6-7 6,4 6-4Z', 'M20,38l-4-17 10,3v7Z'] as const;
const COLS = ['#E5B26B', CA, CC, CA, CG, CR, '#E5B26B'] as const;

function legsFor(mi: number, dg: boolean, wk: boolean): Leg[] {
  if (mi >= 5 || dg) {
    return BASE.map(([hx, hy, kx, ky, fx, fy]) =>
      mi === 6 ? [hx, hy + 12, (hx + kx) / 2, 53, 32 + (fx - 32) * 0.85, 57]
        : mi === 5 ? [hx, hy + 3, kx + Math.sign(fx - 32) * 2, ky + 2, 32 + (fx - 32) * 1.3, 57]
          : [hx, hy - 2, (hx + kx) / 2, ky, fx, fy + 2],
    );
  }
  const L = [...BASE];
  if (mi === 1) { L[1] = [24, 37, 20, 44, 26, 47]; L[3] = [40, 37, 46, 41, 50, 39]; }
  else if (mi === 3) L[4] = [44, 35, 52, 32, 54, 24];
  else if (mi === 4) { L[0] = [20, 32, 10, 30, 9, 22]; L[1] = [24, 34, 19, 45, 22, 54]; L[2] = [32, 34, 32, 47, 32, 57]; L[3] = mir(L[1]); L[4] = mir(L[0]); }
  else if (wk) { L[1] = [24, 38, 19, 46, 22, 55]; L[4] = [44, 36, 53, 42, 51, 55]; }
  return L;
}

export function buildRockyScene(ctx: VectorRenderCtx): VectorScene {
  const { mi, dk, dg, wk } = ctx;
  const [br, out, st, f0, f1, f2] = (dk
    ? '#D4A86A,#111319,#454A58,#5A6070,#494E5C,#2B2F39'
    : '#B88E5B,#181B22,#3E4350,#4F535E,#434855,#282C35').split(',');
  const fc = [f0, f1, f2, '#21232A', '#363942'];
  const col = COLS[mi] ?? '#E5B26B';
  const gid = `${ctx.pfx}rc`;
  const gx = ctx.gx * 1.1;

  const dot = (c: string, w: number, op?: number): SvgNode => S('M32,27.5h0', c, w, op);
  const ring = (r: number, da?: string): SvgNode => E(32, 27.5, r, r, '', col, 1.4, 0, '', da);
  const eq = fmt(Math.sin(ctx.ph * 2.1) * 1.4);
  const core: SvgNode[] = mi === 6 ? [dot('#D97736', 3.4, 0.72)]
    : mi === 5 ? [S('M27,25l10,5', '#E55', 1.7), S('M28,30l3-3 2,2 3-4', '#FAA', 1.3)]
      : mi === 4 ? [S('M27,28q2.5-4 5,0t5,0', col, 1.8), dot('#DFD', 2.6)]
        : mi === 1 ? [S(`M29,${fmt(25 - eq)}v${fmt(5 + eq * 2)}m1.5,${fmt(-6 + eq)}v${fmt(7 - eq)}m3,${fmt(-6 - eq)}v${fmt(6 + eq)}m1.5,${fmt(-5 + eq)}v${fmt(4 - eq)}`, col, 1.3), S('M32,23v9', CC, 1.4)]
          : mi === 2 ? [ring(3.3), dot('#DEF', 2.6)]
            : mi === 3 ? [ring(3.6, '3.5 2'), dot('#FEC', 3.2)]
              : ctx.bl ? [S('M29,27v1.5M35,27v1.5', col, 1.4), S('M32,26v3', '#FFFBEB', 1.5)]
                : [S('M29,25v5M35,25v5', col, 1.4), S('M32,24v7', '#FFFBEB', 1.5)];

  const tr = mi === 6 ? T(0, 13) : dg ? T(0, -2) : mi === 1 ? R(-4) : mi === 2 ? R(12) : mi === 4 ? T(0, -4) : mi === 5 ? `${T(0, 2.5)} ${R(-5)}` : '';
  const carapace = W([
    ...(dk ? [S(SHELL, '#D4A86A', 3.6, 0.28)] : []),
    ...FACETS.map((d, i) => P(d, fc[i])),
    S('M32,12v8M48,21l-10,3M44,38l-6-7M20,38l6-7M16,21l10,3', br, 1.15),
    S(SHELL, out, 1.9), P(HEX, U(gid), br, 1.45),
    W(core, gx && mi < 4 ? T(fmt(gx)) : ''),
  ], tr);

  const tri = 'M52,11l5.5,9h-11Z';
  const props: SvgNode[] = mi === 6 ? [S(ZZ, br, 1.5, 0.85)]
    : mi === 1 ? [S('M49,39l5-5m0-2l3-.6.6,3-2.6,1', '#CDE', 1.8), spk(53, 27, 0.9, CA), S('M47,30h0', CC, 2)]
      : mi === 2 ? [S('M49,15a7,7 0 0 1 5,8', CC, 1.4, 0.9), S('M51,11a12,12 0 0 1 8,12M54,8a16,16 0 0 1 8,16', CC, 1.2, 0.55)]
        : mi === 3 ? [E(54, 23, 3.5, 3.5, '', CA, 1.4, 0.92), E(54, 23, 7, 7, '', CA, 1.1, 0.48)]
          : mi === 4 ? [S('M50,17V10l6-1.5v7', CG, 1.6), S('M49,17.5h0M55,16h0', CG, 3.4), spk(11, 14, 0.8, br)]
            : mi === 5 ? [P(tri, CR, '', 0, 0.2), S(`${tri}M52,14v2.5M52,18.4h0`, CR, 1.5)]
              : [];

  const legs = legsFor(mi, dg, wk);
  const legGroup = (back: boolean): SvgNode => {
    let lp = '';
    let fp = '';
    let rp = '';
    const h = back ? 1.2 : 1.5;
    for (let i = 0; i < 5; i++) {
      if ((i === 2) !== back) continue;
      const [hx, hy, kx, ky, fx, fy] = legs[i];
      lp += `M${fmt(hx)},${fmt(hy)}L${fmt(kx)},${fmt(ky)}L${fmt(fx)},${fmt(fy)}`;
      fp += `M${fmt(fx - h)},${fmt(fy + 0.7)}h${h * 2}`;
      rp += `M${fmt(kx)},${fmt(ky)}h0`;
    }
    return W([S(lp, out, back ? 3.6 : 4.2), S(lp, st, back ? 1.9 : 2.3), S(fp, br, 1.5), S(rp, out, back ? 3.2 : 3.8), S(rp, br, back ? 2 : 2.5)], '', back ? 0.78 : 0);
  };

  return {
    d: [grad(gid, 'r', [['0', col, mi === 6 ? 0.35 : 0.45], ['1', '#12151E', 0.96]])],
    n: [...(dg ? [] : [sh(dk, mi === 6 ? 18 : mi === 5 ? 23 : 19.5)]), legGroup(true), legGroup(false), carapace, ...props],
  };
}
