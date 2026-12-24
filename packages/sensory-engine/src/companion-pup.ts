import { CA, CC, CW, E, P, R, S, type SvgNode, T, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, sh, spk } from './companion-vector-ir.js';

const HEAD = 'M20,24C20,17 25,14 32,14s12,3 12,10c1,7-3,12-12,12S19,31 20,24Z';
const EL = 'M21,19c-5,1-8,7-6,12 1,3 4,2 5-1 1-2 1-6 1-11Z';
const ER = 'M43,19c5,1 8,7 6,12-1,3-4,2-5-1-1-2-1-6-1-11Z';
const EU = 'M22,18c-3-8-8-8-9-3 0,3 3,7 7,7Z';
const BD = 'M23,35c-2,5-2,16 0,19 3,2 15,2 18,0 2-3 2-14 0-19Z';
const LB = 'M17,57c-3,0-4-6-1-11 4-7 15-8 26-6 6,1 10,6 9,12-1,4-4,5-9,5Z';
const LH = 'M14,46c0-6 4-8 10-8s9,3 9,8c0,6-3,10-9,10s-10-4-10-10Z';
const INK = '#1C1917';
const K = (d: string, f?: string, tr?: string): SvgNode => P(d, f, INK, 2.1, 0, tr);
const D = (d: string, w = 1.4): SvgNode => S(d, INK, w);
const BL = (a: number, b: number, y: number, op: number): SvgNode => S(`M${a},${y}h1M${b},${y}h1`, '#F59B82', 2.6, op);
const paw = (x: number, y: number, h: number): string => `M${x},${y}v${h}a2.3,1.7 0 0 0 4.6,0v-${h}`;

export function buildPupScene(ctx: VectorRenderCtx): VectorScene {
  const { mi, dk, dg, wk } = ctx;
  const [f, sd, di, rm] = (dk ? '#F2EEE6,#E2DACB,#A8A,#CDE' : '#FAF8F4,#ECE6DA,#575,#345').split(',');
  const halo = (d: string, tr?: string): SvgNode => S(d, '#FAF8F4', 4.4, 0.36, tr);

  if (mi === 6) {
    return {
      n: [
        sh(dk, 19), ...(dk ? [halo(LB + LH)] : []),
        K(LB, f), P('M28,54q11,2 19-1-2,3-13,3Z', sd),
        P('M46,53c3-2 3-7-1-7-2,0-4,2-2,4', f, INK, 1.4),
        K(`${LH}M18,55a2.5,2 0 0 0 5,2M25,55a2.5,2 0 0 0 5,2`, f),
        K('M28,40c5,1 7,6 5,10-1,2-4,1-4-2Z', sd),
        BL(18.5, 27.5, 49, 0.65), D('M19,47q2,2 3,0M25,47q2,2 3,0'), D('M23.5,49h1', 2.2),
        S(ZZ, dk ? '#BDF' : '#567', 1.6),
      ],
    };
  }

  const c = mi === 4;
  const e = mi === 5;
  const w = mi === 1;
  const lift = c ? -4 : dg ? -3 : 0;
  const wag = Math.sin(ctx.ph * 6.3) * 1.4;
  const tail = e ? 'M41,48q5,2 6,5' : c || w ? `M41,47Q49,43 ${fmt(50 + wag)},37` : `M41,48Q48,46 ${fmt(48 + wag * 0.5)},40`;
  const gx = ctx.gx * 1.6;
  const eL = mi === 3 ? EU : EL;
  const tL = c ? R(20, 21, 19) : e ? R(-14, 21, 20) : '';
  const tR = c ? R(-20, 43, 19) : e ? R(14, 43, 20) : '';

  const face: SvgNode[] = c ? [D('M25,27q2-3 4,0M35,27q2-3 4,0', 1.7)]
    : e ? [D('M25,24l3,3m0-3-3,3M36,24l3,3m0-3-3,3')]
      : ctx.bl ? [D('M25,26q2,1 4,0M35,26q2,1 4,0')]
        : [D('M27,26h0M37,26h0', dg ? 4.2 : 3.6), S('M26.4,25.4h0M36.4,25.4h0', f, 1), ...(w ? [D('M25,23l3,1M39,23l-3,1')] : [])];

  face.push(
    D('M31.5,29h1', 2.2),
    ...(c ? [D('M30,31q1,1.5 2,0 1,1.5 2,0'), P('M31,32a1,1.3 0 0 0 2,0Z', '#F76', INK, 1)]
      : e ? [D('M30,32q1-1 2,0t2,0')]
        : mi === 3 ? [E(32, 32, 1, 1, '', INK, 1.4)]
          : [D(w ? 'M30,31q2,1 4,0' : 'M30,31q1,1.3 2,0 1,1.3 2,0')]),
  );

  const head = W([
    ...(dk ? [halo(eL, tL), halo(ER, tR), halo(HEAD)] : []),
    K(eL, sd, tL), K(ER, sd, tR), K(HEAD, f),
    BL(22.5, 40.5, 29, dk ? 0.68 : 0.6), W(face, gx ? T(fmt(gx)) : ''),
  ], mi === 2 ? R(14, 32, 32) : w ? R(-5, 32, 36) : '');

  const alt = Math.round(ctx.ph) % 2 !== 0;
  const paws: SvgNode[] = w ? [K(paw(24, alt ? 48 : 50, 4) + paw(35, alt ? 50 : 48, 4), f)]
    : dg ? [K(paw(24, 52, 6) + paw(35, 52, 6), f)]
      : [P('M21,55a2,2 0 0 0 3,3M43,55a2,2 0 0 1-3,3', f, INK, 1.4), K(paw(24, wk ? 50 : 52, 4) + paw(35, 52, 4), f)];

  const props: SvgNode[] = w ? [P('M15,55H49L48,58H16Z', dk ? '#2C2A28' : '#E7E3DB', di, 1.3), S('M21,56.5h4m3,0h8m3,0h4', di, 1.1), spk(52, 36, 1, CA), S('M46,45l2-1', CA, 1.3)]
    : mi === 2 ? [S('M50,30h0', CC, 10.4, 0.18), E(50, 30, 5.4, 5.4, '', rm, 1.7), S('M47,27a3.6,3.6 0 0 1 4-1', CW, 1.1, 0.85), S('M54,34l4,4', rm, 2.2), S('M47,30h5', INK, 1.1, 0.55)]
      : mi === 3 ? [S('M48,14c0-2.6 5-2.6 5,.3 0,2-2.5,2.3-2.5,4.3M50.5,22h0', CA, 2.2)]
        : c ? [P('M50,19c-5-3-5-8-1.5-8 1,0 1.5.8 1.5,1.5 0-.7.5-1.5 1.5-1.5 3.5,0 3.5,5-1.5,8Z', '#F56'), spk(13, 16, 0.8, CA)]
          : e ? [S('M51,11v7M51,22h0', '#D54', 2.4)]
            : [];

  return {
    n: [
      ...(dg ? [] : [sh(dk, c ? 10 : 13.5)]),
      W([
        ...(dk ? [halo(tail + BD)] : []),
        K(tail), ...(c ? [S('M52,38q2,2 0,5M46,36q-1,2 0,4', dk ? '#DDD' : '#777', 1.2)] : []),
        K(BD, f), P('M25,50q7,4 14,0-1,5-7,5s-6-1-7-5Z', sd), ...paws, head,
      ], lift ? T(0, lift) : ''),
      ...props,
    ],
  };
}
