import { CA, CC, CW, E, P, R, S, type SvgNode, T, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, sh, spk } from './companion-vector-ir.js';

// Authentic Korean "线条小狗" (Moonlab Studio style): Maltese (小白) + Golden Retriever (小金毛) duo!
const INK = '#1B1817';
const K = (d: string, f?: string, w = 2.0, tr?: string): SvgNode => P(d, f, INK, w, 0, tr);
const D = (d: string, w = 1.4): SvgNode => S(d, INK, w);
const CH = (a: number, b: number, y: number, op = 0.62): SvgNode => S(`M${a},${y}h.9M${b},${y}h.9`, '#F89B8B', 2.4, op);
const HRT = (x: number, y: number, s = 1, f = '#F45D6B'): SvgNode =>
  P('M0,2.5C-3.4,.3-3.4-3-.9-3c.6,0 .9.5 .9,1 0-.5.3-1 .9-1 2.5,0 2.5,3.3-.9,5.5Z', f, INK, 0.9, 0, `${T(x, y)} scale(${s})`);

// Golden Retriever (小金毛) right-back companion: larger, warm golden ochre, gentle floppy ears
const GH = 'M31,24C31,16.5 36.2,13.5 42.5,13.5S54,16.5 54,24c.5,6.8-3.6,10.8-11.5,10.8S30.5,30.8 31,24Z';
const GEL = 'M32.4,19c-4,1.2-6,6.2-4.6,10.4 .8,2.2 3.1,1.6 4.1-.8 .8-2 .9-5.2 .5-9.6Z';
const GER = 'M52.6,19c4.2,1.2 6.4,6.4 4.8,10.8-.9,2.4-3.3,1.8-4.2-.8-.8-2-.9-5.4-.6-10Z';
const GB = 'M33.5,34c-1.8,5-1.6,15 0,20 2.8,1.8 14.5,1.8 17.6,0 1.8-4.5 1.8-14.5 0-20Z';

// Maltese (小白) front-left marshmallow white puppy: rounder, expressive, energetic
const WH = 'M11.5,31.5C11.5,25 16,22.2 22,22.2s10.5,2.8 10.5,9.3c.6,6.2-3.2,9.8-10.5,9.8S10.9,37.7 11.5,31.5Z';
const WEL = 'M12.6,27c-3.8,1-5.8,5.6-4.4,9.4 .8,2 2.9,1.5 3.7-.7 .7-1.8 .9-4.6 .7-8.7Z';
const WER = 'M31.4,27c3.8,1 5.6,5.6 4.2,9.4-.7,2-2.8,1.5-3.6-.7-.7-1.8-.8-4.6-.6-8.7Z';
const WEU = 'M13.2,26c-2.6-6.6-6.8-6.4-7.4-2.2 0,2.4 2.4,5.6 5.8,5.6Z';
const WB = 'M14.2,40.8c-1.5,4-1.4,11.8 0,15.4 2.4,1.4 12.6,1.4 15.2,0 1.5-3.6 1.5-11.4 0-15.4Z';

export function buildPupScene(ctx: VectorRenderCtx): VectorScene {
  const { mi, dk, dg } = ctx;
  const wFill = dk ? '#FAF8F4' : '#FFFFFF';
  const wShade = dk ? '#EAE3D6' : '#F2ECE2';
  const gFill = dk ? '#EDB96D' : '#F2BC6B';
  const gEar = dk ? '#D79542' : '#DC9940';
  const gBelly = '#F8DDA7';
  const halo = (d: string, tr?: string): SvgNode => S(d, '#FAF8F4', 4.4, 0.34, tr);

  // Sleep (休眠): 小白 marshmallow loaf fast asleep on top of warm curled-up 小金毛!
  if (mi === 6) {
    const gLoaf = 'M12,56.5c-3.5,0-4.5-6.5-1-12.5 5.2-8.2 21-9.5 35-7 7.5,1.4 11.5,7.2 10.2,13.5-1.2,4.5-5,6-11.2,6Z';
    const gHead = 'M39.5,47.5c0-5.8 4.2-8.4 10-8.4s9.4,3.4 9.4,8.4c0,5.6-3.4,9-9.4,9s-10-3.4-10-9Z';
    const wLoaf = 'M15,43.5c-2.2,0-3-4.6-.6-8.4 3.4-5.2 12.4-6 20-4.4 4.8,1 7.2,4.6 6.4,8.6-.7,3-3,4.2-6.8,4.2Z';
    const wHead = 'M13.2,37c0-4.6 3.2-6.6 7.8-6.6s7.2,2.6 7.2,6.6c0,4.5-2.6,7.2-7.2,7.2s-7.8-2.7-7.8-7.2Z';
    return {
      n: [
        sh(dk, 23),
        ...(dk ? [halo(gLoaf + gHead + wLoaf + wHead)] : []),
        K(gLoaf, gFill), P('M20,53.5q14,2 25-1-3,3.2-16,3.2Z', gEar, '', 0, 0.45),
        K(gHead, gFill), K('M46.5,41c4.5,1 6.4,5.4 4.8,9-1,2-3.4,1.2-3.8-1.5Z', gEar),
        CH(42.5, 51, 50.5, 0.55), D('M43.2,48q1.6,1.6 3,0M49,48q1.6,1.6 3,0'), D('M47,50h.8', 2),
        K(wLoaf, wFill), K(wHead, wFill), K('M22.5,32.5c3.4,.8 4.8,4.2 3.6,7-.8,1.5-2.6,.9-2.9-1.2Z', wShade),
        CH(15.6, 22.8, 39.2, 0.65), D('M16.2,37.2q1.4,1.4 2.6,0M21.2,37.2q1.4,1.4 2.6,0'), D('M19.5,39h.8', 1.9),
        S(ZZ, dk ? '#CBD5E1' : '#57534E', 1.5),
      ],
    };
  }

  const c = mi === 4; // complete / happy hug!
  const e = mi === 5; // error: 小白 dizzy, 小金毛 comforts!
  const w = mi === 1; // working: 小白 types, 小金毛 cheers w/ coffee!
  const rd = mi === 2; // reading: magnifying glass + curious lean!
  const wt = mi === 3; // waiting: ear up + `?`
  const lift = c ? -3.2 : dg ? -2.5 : 0;
  const wag = fmt(Math.sin(ctx.ph * 6.3) * 1.6);
  const gx = fmt(ctx.gx * 1.2);
  const alt = Math.round(ctx.ph) % 2 !== 0;

  // Golden Retriever (小金毛) face & posture
  const gFace: SvgNode[] = c
    ? [D('M36.8,24.8q2-2.8 4,0M44.5,24.8q2-2.8 4,0', 1.6), D('M42.2,27.2h.9', 2.2), D('M40.2,29.2q2.4,2.2 4.8,0')]
    : ctx.bl
      ? [D('M37,24.6q1.8,1 3.6,0M44.8,24.6q1.8,1 3.6,0'), D('M42.2,27.2h.9', 2.2), D('M40.6,29.2q2,1.2 4,0')]
      : [
          D('M38.5,24.5h0M46.5,24.5h0', 3.4), S('M38,23.9h0M46,23.9h0', CW, 0.9),
          ...(e ? [D('M37,22.4l3-1M48,22.4l-3-1', 1.2)] : []),
          D('M42.2,27.2h.9', 2.2), D(e ? 'M40.6,29.8q2-1 4,0' : 'M40.2,29.2q1.2,1.4 2.4,0 1.2,1.4 2.4,0'),
        ];

  const gTilt = c ? R(-7, 42, 34) : rd ? R(-10, 42, 34) : e ? R(-9, 42, 34) : '';
  const gTail = `M51,47Q58,44 ${fmt(59.5 + wag)},38`;
  const golden: SvgNode[] = [
    ...(dk ? [halo(gTail + GB + GEL + GER + GH, gTilt)] : []),
    K(gTail, '', 2.2),
    K(GB, gFill), P('M37.5,43c2.5,1.2 7.5,1.2 10,0 .8,5-1,9.5-5,9.5s-5.8-4.5-5-9.5Z', gBelly),
    W([K(GEL, gEar), K(GER, gEar), K(GH, gFill), CH(34.5, 49.5, 27.6, 0.45), W(gFace, gx ? T(gx) : '')], gTilt),
    ...(w
      ? [P('M49.5,41h6.5v6.5a2.5,2.5 0 0 1-2.5,2.5h-1.5a2.5,2.5 0 0 1-2.5-2.5Z', '#FAF8F4', INK, 1.4), S('M56,43c2.2,0 2.2,4 0,4M51.5,38.5q.8-1.4 0-2.6M54,38.5q.8-1.4 0-2.6', '#A8A29E', 1.1)]
      : e
        ? [K('M35,38q-5-1-8,2', gFill, 1.9)]
        : [K('M36,52v4a2,1.5 0 0 0 4,0v-4M45,52v4a2,1.5 0 0 0 4,0v-4', gFill, 1.8)]),
  ];

  // Maltese (小白) face & posture
  const wFace: SvgNode[] = c
    ? [D('M16.8,31.8q1.7-2.6 3.4,0M24,31.8q1.7-2.6 3.4,0', 1.6), D('M21.6,34h.8', 2.1), D('M19.8,35.8q1.1,1.3 2.2,0 1.1,1.3 2.2,0'), P('M21,36.8a1,1.2 0 0 0 2,0Z', '#F87171', INK, 0.9)]
    : e
      ? [D('M17,30l2.6,2.6m0-2.6-2.6,2.6M24.4,30l2.6,2.6m0-2.6-2.6,2.6', 1.3), D('M21.6,34h.8', 2.1), D('M19.8,36.6q1.2-1 2.2,0t2.2,0')]
      : ctx.bl
        ? [D('M17,31.6q1.6,1 3.2,0M24,31.6q1.6,1 3.2,0'), D('M21.6,34h.8', 2.1), D('M20.2,36q1.8,1 3.6,0')]
        : [
            D('M18.4,31.6h0M25.6,31.6h0', dg ? 3.8 : 3.3), S('M17.9,31h0M25.1,31h0', CW, 0.85),
            ...(w ? [D('M16.6,29l2.8,1M27.4,29l-2.8,1', 1.3)] : []),
            D('M21.6,34h.8', 2.1),
            ...(wt ? [E(22, 36.4, 1, 1, '', INK, 1.3)] : [D(w ? 'M20,36q2,1 4,0' : 'M19.8,35.8q1.1,1.3 2.2,0 1.1,1.3 2.2,0')]),
          ];

  const wShift = c ? T(3.2, -1) : '';
  const wTilt = c ? R(7, 22, 38) : rd ? R(10, 22, 38) : w ? R(-4, 22, 40) : '';
  const wTail = e ? 'M14,50q-4,1-5,4' : `M14,49Q7.5,47 ${fmt(6.5 - wag * 0.7)},42`;
  const wPaws: SvgNode[] = w
    ? [K(`M16.5,${alt ? 49 : 51}v4a1.8,1.4 0 0 0 3.6,0v-4M24.2,${alt ? 51 : 49}v4a1.8,1.4 0 0 0 3.6,0v-4`, wFill, 1.8)]
    : [K('M16.5,52.5v3.8a1.9,1.4 0 0 0 3.8,0v-3.8M24.2,52.5v3.8a1.9,1.4 0 0 0 3.8,0v-3.8', wFill, 1.8)];

  const maltese: SvgNode[] = [
    ...(dk ? [halo(wTail + WB + (wt ? WEU : WEL) + WER + WH, wTilt)] : []),
    K(wTail, '', 2),
    K(WB, wFill), P('M16,52q6,3 12,0-1,4-6,4s-5-1-6-4Z', wShade),
    ...wPaws,
    W([K(wt ? WEU : WEL, wShade), K(WER, wShade), K(WH, wFill), CH(14.5, 29, 34.4, 0.68), W(wFace, gx ? T(gx) : '')], wTilt),
  ];

  // Mood props cleanly framed around the duo
  const props: SvgNode[] = w
    ? [
        P('M6.5,54H33.5L32.2,57.5H7.8Z', dk ? '#334155' : '#E2E8F0', INK, 1.3),
        S('M12,55.8h4m3,0h6m3,0h3', dk ? '#94A3B8' : '#64748B', 1.1),
        spk(8, 22, 0.8, CA),
      ]
    : rd
      ? [S('M9,42h0', CC, 9.6, 0.2), E(9, 42, 4.8, 4.8, '', dk ? '#CBD5E1' : '#334155', 1.6), S('M12.5,45.5l3.5,3.5', dk ? '#CBD5E1' : '#334155', 2)]
      : wt
        ? [S('M27,9.5c0-2.5 5-2.5 5,.3 0,1.9-2.4,2.2-2.4,4M29.6,17h0', CA, 2.1)]
        : c
          ? [HRT(28, 13, 1.15), HRT(17, 17, 0.72, '#FB7185'), spk(55, 14, 0.75, CA)]
          : e
            ? [S('M27,10v6.5M27,19.5h0', '#E11D48', 2.3), P('M11,22c-1.8,2.2-1.8,4 0,4s1.8-1.8 0-4Z', '#38BDF8', INK, 0.8)]
            : [];

  return {
    n: [
      ...(dg ? [] : [sh(dk, c ? 19 : 22)]),
      W([...golden, W(maltese, wShift)], lift ? T(0, lift) : ''),
      ...props,
    ],
  };
}
