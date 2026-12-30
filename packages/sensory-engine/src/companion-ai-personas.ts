import { CR, CW, E, IMG, P, R, S, type SvgNode, T, U, type VectorRenderCtx, type VectorScene, W, ZZ, fmt, grad, sh, spk } from './companion-vector-ir.js';

export type AiPersonaCompanionId = 'claude' | 'gemini' | 'chatgpt' | 'grok';

const AI_PALETTE: Readonly<Record<AiPersonaCompanionId, { readonly primary: string; readonly glow: string; readonly darkGlow: string; readonly ink: string }>> = {
  claude: { primary: '#D97757', glow: '#F5B89E', darkGlow: '#D97757', ink: '#2B2118' },
  gemini: { primary: '#6B7CFF', glow: '#38BDF8', darkGlow: '#8A2BE2', ink: '#171936' },
  chatgpt: { primary: '#10A37F', glow: '#34D399', darkGlow: '#10A37F', ink: '#202123' },
  grok: { primary: '#E2E8F0', glow: '#94A3B8', darkGlow: '#F5DC8B', ink: '#0B0C10' },
};

export function buildAiPersonaPhotoLayers(
  id: AiPersonaCompanionId,
  ctx: VectorRenderCtx,
): { readonly back: VectorScene; readonly front: VectorScene } {
  const { mi, dk, dg, ph, pfx: p } = ctx;
  const bob = fmt(Math.sin(ph * 1.9) * 1.3);
  const pal = AI_PALETTE[id];
  const pri = dk ? pal.glow : pal.primary;
  const sec = dk ? pal.darkGlow : pal.glow;

  const bd: SvgNode[] = [];
  const bn: SvgNode[] = dg ? [] : [sh(dk, mi === 6 ? 20 : mi === 4 ? 19 : 17)];
  if (dk) {
    bd.push(grad(`${p}ag`, 'r', [['0', pal.darkGlow, 0.24], ['.65', pal.glow, 0.08], ['1', pal.glow, 0]]));
    bn.push(E(32, 35, 25, 21, U(`${p}ag`)));
  }

  const fn: SvgNode[] = mi === 6
    ? [S(ZZ, dk ? pal.glow : pal.ink, 1.45, 0.88, T(3, -5))]
    : mi === 1
      ? [spk(13, fmt(14 - bob * 0.6), 0.72, pri), spk(52, fmt(18 + bob * 0.6), 0.58, sec)]
      : mi === 2
        ? [spk(51, fmt(14 + bob * 0.5), 0.74, pri)]
        : mi === 3
          ? [E(51, fmt(15 + bob * 0.6), 2.4, 2.4, '', pri, 1.2, 0.88), E(50.3, fmt(14.3 + bob * 0.6), 0.8, 0.8, CW, '', 0, 0.85)]
          : mi === 4
            ? [spk(11, 13, 0.84, pri), spk(53, 12, 0.88, sec)]
            : mi === 5
              ? [P('M52,11c1.8,2.6 2.2,4.4 0,6.2c-2.2,-1.8 -1.8,-3.6 0,-6.2Z', pri, pal.ink, 0.85), S('M11,15l3,3m0-3-3,3', CR, 1.55)]
              : [];
  return { back: { d: bd, n: bn }, front: { n: fn } };
}

export function buildAiPersonaScene(id: AiPersonaCompanionId, ctx: VectorRenderCtx, artUri?: string): VectorScene {
  const { mi, dg, wk, pfx: p } = ctx;
  const { back, front } = buildAiPersonaPhotoLayers(id, ctx);
  const tr = mi === 6 ? T(0, 5) : dg ? T(0, -2.5) : mi === 1 ? R(wk ? 2.5 : -2.5, 32, 34) : mi === 4 ? T(0, -3) : mi === 5 ? R(-3.5, 32, 34) : '';
  if (artUri) {
    return { d: back.d, n: [...back.n, IMG(artUri, 2, 1, 60, 60, mi === 6 ? 0.92 : 1, tr), ...front.n] };
  }
  const pal = AI_PALETTE[id];
  const gid = `${p}ab`;
  return {
    d: [...(back.d ?? []), grad(gid, 'd', [['0', pal.glow], ['1', pal.primary]])],
    n: [...back.n, W([E(32, 34, 15, 16, U(gid), pal.ink, 1.5), spk(32, 34, 1.4, CW)], tr), ...front.n],
  };
}
