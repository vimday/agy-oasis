import { CA, CC, CG, CW, CY, E, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, clip, fmt, grad, sh, spk } from './companion-vector-ir.js';

const HAIR = 'M32,10.4C38.8,10.4 42.8,14.8 42.5,21.5 42.3,25.8 41.2,28.5 39.2,29.6L37.4,27.2C38.4,24.8 38.6,21 38,18.2 35.2,19 31,17.2 28.4,15.4 27,17.8 25.8,20.2 25.6,22.8 25.5,25 26,26.8 26.8,27.6L24.8,29.6C22.8,28.5 21.7,25.8 21.5,21.5 21.2,14.8 25.2,10.4 32,10.4Z';
const FACE = 'M26.2,19C26.2,15.4 28.8,14 32,14S37.8,15.4 37.8,19C37.8,23.6 35.6,28.2 32,28.8 28.4,28.2 26.2,23.6 26.2,19Z';
const NECK = 'M29.9,28h4.2v3.1h-4.2Z';
const COAT = 'M28.8,30.2L25.4,31.4C21.2,32.8 19.6,36.2 20,41.6 20.4,44.6 23.8,47.4 28.4,48.6L32,49.4 35.6,48.6C40.2,47.4 43.6,44.6 44,41.6 44.4,36.2 42.8,32.8 38.6,31.4L35.2,30.2 32,33.8Z';
const SIL = COAT + NECK + FACE + HAIR;

export function buildJoiScene(ctx: VectorRenderCtx): VectorScene {
  const { mi, dk, dg, wk, pfx: p } = ctx;
  const gx = fmt(ctx.gx * 0.9 + (mi === 2 ? 0.9 : 0));

  const pal = (dk
    ? '#DDE,#89A,#567,#445,#456,#E0F2FE,#38BDF8,#FB7185,#A855F7,#E0F7FF,#F5D0FE,#0F172A'
    : '#EEF,#BBC,#789,#667,#678,#0369A1,#0284C7,#E11D48,#7C3AED,#F0F9FF,#FCE7F3,#0F172A').split(',');
  const coral = mi === 4 ? (dk ? CY : '#D97706') : pal[7];
  const mid = mi === 4 ? (dk ? '#FB7185' : '#EA580C') : pal[8];
  const cyan = pal[6];
  const rim = pal[5];
  const ink = pal[11];
  const rOp = dk ? 0.72 : 0.62;
  const led = mi === 5 ? '#E44' : mi === 3 ? CA : mi === 4 ? CG : CC;
  const lens = mi === 5 ? '#F77' : mi === 3 ? '#FB2' : mi === 4 ? CY : cyan;
  const pt = 'M41,55h0';

  const d: SvgNode[] = [grad(`${p}t`, 'd', [['0', pal[0]], ['1', pal[1]]]), grad(`${p}s`, 'h', [['0', pal[2]], ['.5', pal[1]], ['1', pal[3]]])];

  const disc = W([
    ...(dg ? [] : [sh(dk, 15.6)]),
    P('M17,53v2.6a15,2.6 0 0 0 30,0V53Z', U(`${p}s`), pal[4], 1.1),
    E(32, 53, 15, 2.6, U(`${p}t`), pal[4], 1),
    S('M20.5,51.6a12.5,1.8 0 0 1 23,0', CW, 0.8, 0.55),
    E(32, 53, 6.2, 1.3, '#122', '#445', 0.75),
    S('M29,53h6', lens, 1.4, mi === 6 ? 0.65 : 0.92),
    S('M22,55.5h0M24.4,55.7h0', '#234', 1.3, 0.7),
    S(pt, led, 4.2, 0.25), S(pt, led, 2.3),
  ]);

  if (mi === 6) {
    d.push(grad(`${p}g`, 'r', [['0', lens, 0.5], ['1', lens, 0]]));
    return { d, n: [disc, E(32, 51, 8.5, 1.3, U(`${p}g`)), S('M25,51h14', cyan, 1.25, 0.82), S('M28.5,48.5h7', coral, 0.85, 0.55)] };
  }

  let sd = '';
  for (let y = 13; y < 49; y += 3) sd += `M19,${y}h26`;
  const scan = S(sd, dk ? '#E0F2FE' : CW, 0.5, dk ? 0.22 : 0.28);

  d.push(
    grad(`${p}h`, 'd', [['0', cyan, 0.92], ['.52', mid, 0.88], ['1', coral, 0.82]]),
    grad(`${p}r`, 'd', [['0', mid, 0.96], ['1', coral, 0.92]]),
    grad(`${p}f`, 'v', [['0', pal[10], 0.94], ['1', pal[9], 0.97]]),
    grad(`${p}c`, 'v', [['0', cyan, dk ? 0.38 : 0.24], ['.55', mid, 0.1], ['1', coral, 0]]),
    clip(`${p}l`, SIL),
  );

  const lift = mi === 4 ? -3 : mi === 3 ? -1.4 : wk ? -1 : 0;
  const proj: SvgNode[] = [P('M26.5,52L19,28h26L37.5,52Z', U(`${p}c`))];

  if (mi === 5) {
    proj.push(
      P(SIL, cyan, '#7DF', 0.9, 0.78, T(-2.4)), P(SIL, '#F43F5E', '#FDA4AF', 0.9, 0.78, T(2.4)),
      W([scan], '', 0.9, `${p}l`),
      S('M16,24h32M22,40h24', cyan, 1, 0.85), S('M19,33h26M18,18h16', '#F43F5E', 1, 0.85),
      E(32, 9.6, 11.5, 2.3, '', '#F43F5E', 1.2, 0, R(14, 32, 9.6), '9 4 5 4'),
    );
  } else {
    const ht = mi === 2 ? R(5, 32, 28) : '';
    const faceEyes: SvgNode[] = mi === 4
      ? [
          S(`M${fmt(27.8 + gx)},22.4q1.4-1.7 2.8,0M${fmt(33.4 + gx)},22.4q1.4-1.7 2.8,0`, ink, 1.2, 0.9),
          S(`M${fmt(28 + gx)},23.8h.4M${fmt(35.6 + gx)},23.8h.4`, coral, 1.8, 0.36),
          S(`M${fmt(30.3 + gx)},25.4q1.7,1.3 3.4,0`, coral, 1.05, 0.9),
        ]
      : [
          ...(ctx.bl
            ? [S(`M${fmt(28 + gx)},22.2q1.3.9 2.6,0M${fmt(33.4 + gx)},22.2q1.3.9 2.6,0`, ink, 1.15, 0.85)]
            : [S(`M${fmt(29.2 + gx)},21.9h0M${fmt(34.8 + gx)},21.9h0`, ink, 2.05, 0.92), S(`M${fmt(29.5 + gx)},21.4h0M${fmt(35.1 + gx)},21.4h0`, CW, 0.75, 0.85)]),
          S(`M${fmt(28 + gx)},23.8h.4M${fmt(35.6 + gx)},23.8h.4`, coral, 1.8, 0.34),
          S(`M${fmt(30.7 + gx)},25.5q1.3.8 2.6,0`, ink, 0.9, 0.65),
        ];

    const bust: SvgNode[] = [
      P(COAT, U(`${p}h`)),
      P(NECK, U(`${p}f`)),
      W([P(FACE, U(`${p}f`)), ...faceEyes, P(HAIR, U(`${p}r`)), S(HAIR, rim, 0.85, rOp)], ht),
      S('M26.8,31L32,36.8L37.2,31M32,36.8v11', rim, 0.95, dk ? 0.72 : 0.65),
      S('M27.4,30.5L25.2,33.6M36.6,30.5L38.8,33.6', rim, 0.85, 0.55),
      S(COAT, rim, 0.9, rOp),
      W([scan], '', 0.92, `${p}l`),
    ];

    const tilt = mi === 3 ? 0 : mi === 2 ? 7 : -11;
    const trRad = (tilt * Math.PI) / 180;
    const ha = ctx.ph * 0.85;
    const lx = Math.cos(ha) * 13.2;
    const ly = Math.sin(ha) * 2.4;
    const bx = fmt(32 + lx * Math.cos(trRad) - ly * Math.sin(trRad));
    const by = fmt(10.6 + lx * Math.sin(trRad) + ly * Math.cos(trRad));
    proj.push(
      E(32, 10.6, 13.5, 2.5, '', mi === 4 ? coral : cyan, 1.15, 0.82, tilt ? R(tilt, 32, 10.6) : ''),
      W(bust, '', 0.96),
      S(`M${bx},${by}h0`, coral, 2.8),
    );

    if (mi === 1) {
      proj.push(
        P('M10.5,24l5.8-1.4-.5,10.2-5.8,1.4Z', cyan, cyan, 0.9, 0.22),
        S('M11.6,26.8l3.5-.8M11.4,29.6l2.6-.6', cyan, 1.05, 0.92),
        P('M47.8,22.4l5.8,1.2-.5,10-5.8-1.2Z', mid, coral, 0.9, 0.22),
        S('M49.1,25.5l3.3.7M49,28.2l2.4.5', coral, 1.05, 0.92),
        spk(32, 6.2, 0.72, cyan),
      );
    } else if (mi === 2) {
      const shD = 'M45.5,19l11.5-2-1.4,15-11.5,2Z';
      proj.push(P(shD, cyan, '', 0, 0.16), S(shD, cyan, 1.15), S('M47,22l7.5-1', coral, 1.1), S('M47,25.5l7-1.1M46.5,29l5.5-.9', cyan, 1, 0.88));
    } else if (mi === 3) {
      proj.push(E(32, 47.2, 10, 2.1, '', CA, 1.25, 0.88), E(32, 42.5, 14.5, 2.8, '', CA, 1, 0.45));
    } else if (mi === 4) {
      proj.push(spk(14.5, 17.5, 0.82, coral), spk(49.5, 16.5, 0.88, dk ? CY : '#D97706'), spk(51, 30, 0.65, cyan), spk(13.5, 30, 0.62, mid));
    }
  }
  return { d, n: [disc, W(proj, lift ? T(0, lift) : '')] };
}
