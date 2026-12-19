import type { ProgressOrbMode } from './types.js';

export const ORB_PARTICLE_COUNT = 128;

interface OrbSeed {
  fx: number;
  fy: number;
  fz: number;
  fth: number;
  row: number;
  col: number;
  latPhi: number;
  latTh: number;
  h1: number;
  h2: number;
  h3: number;
  nodePhi: number;
  nodeTh: number;
}

export interface OrbParticle {
  x: number;
  y: number;
  z: number;
  a: number;
  r: number;
}

export interface OrbChannels {
  edge: number;
  check: number;
  stop: number;
  err: number;
}

const ORB_SEEDS: readonly OrbSeed[] = (() => {
  const out: OrbSeed[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  const rings = 8;
  const perRing = 16;
  for (let i = 0; i < ORB_PARTICLE_COUNT; i++) {
    const fy = 1 - ((i + 0.5) / ORB_PARTICLE_COUNT) * 2;
    const fr = Math.sqrt(Math.max(0, 1 - fy * fy));
    const fth = ga * i;
    const row = Math.floor(i / perRing);
    const col = i % perRing;
    out.push({
      fx: Math.cos(fth) * fr,
      fy,
      fz: Math.sin(fth) * fr,
      fth,
      row,
      col,
      latPhi: ((row + 0.8) / (rings + 0.6)) * Math.PI,
      latTh: (col / perRing) * Math.PI * 2,
      h1: ((i * 37 + 13) % 97) / 97,
      h2: ((i * 53 + 29) % 89) / 89,
      h3: ((i * 71 + 7) % 83) / 83,
      nodePhi: Math.acos(1 - (2 * ((i % 26) + 0.5)) / 26),
      nodeTh: Math.PI * (1 + Math.sqrt(5)) * (i % 26),
    });
  }
  return out;
})();

function rot3(x: number, y: number, z: number, ax: number, ay: number): [number, number, number] {
  const ca = Math.cos(ay);
  const sa = Math.sin(ay);
  const x1 = x * ca + z * sa;
  const z1 = -x * sa + z * ca;
  const cb = Math.cos(ax);
  const sb = Math.sin(ax);
  return [x1, y * cb - z1 * sb, y * sb + z1 * cb];
}

export function orbParticleTarget(mode: ProgressOrbMode, i: number, t: number): OrbParticle {
  const s = ORB_SEEDS[i];
  if (mode === 'done' || mode === 'complete' || mode === 'stopped' || mode === 'error') {
    const ang = (i / ORB_PARTICLE_COUNT) * Math.PI * 2 - Math.PI / 2;
    const jitter = mode === 'error' ? (((i * 3) % 5) - 2) * 0.045 : 0;
    const visible = i % 3 === 0;
    const rad = 1.02 + jitter;
    const [x, y, z] = rot3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0, 0.12, -0.08);
    return { x, y, z, a: visible ? (mode === 'stopped' ? 0.52 : 0.78) : 0, r: visible ? 0.78 : 0.4 };
  }
  if (mode === 'idle') {
    const ang = (i / ORB_PARTICLE_COUNT) * Math.PI * 2;
    return { x: Math.cos(ang) * 0.94, y: Math.sin(ang) * 0.94, z: 0, a: i % 4 === 0 ? 0.42 : 0, r: 0.72 };
  }
  if (mode === 'breathing') {
    const b = Math.sin(t * 1.9);
    const outer = i < 84;
    const idx = outer ? i : i - 84;
    const cnt = outer ? 84 : 44;
    const ang = (idx / cnt) * Math.PI * 2 + (outer ? t * 0.22 : -t * 0.3);
    const rad = outer ? 0.98 + b * 0.07 : 0.66 - b * 0.05;
    const [x, y, z] = rot3(Math.cos(ang) * rad, Math.sin(ang) * rad, Math.sin(ang * 2) * 0.06, 0.12, Math.sin(t * 0.5) * 0.12);
    return { x, y, z, a: idx % 2 === 0 ? (outer ? 0.82 : 0.42) : 0, r: outer ? 0.74 : 0.6 };
  }
  if (mode === 'solving') {
    const rowDir = s.row % 2 === 0 ? 1 : -1;
    const th = s.latTh + t * 0.42 * rowDir + Math.max(0, Math.sin(t * 0.85)) * 0.55 * rowDir;
    const sp = Math.sin(s.latPhi);
    const [x, y, z] = rot3(sp * Math.cos(th), Math.cos(s.latPhi), sp * Math.sin(th), 0.32, t * 0.38);
    return { x, y, z, a: 0.84, r: 0.72 };
  }
  if (mode === 'searching') {
    const [x, y, z] = rot3(s.fx, s.fy, s.fz, 0.26, t * 0.52);
    const scan = (t * 2.1) % (Math.PI * 2);
    const ang = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
    let diff = Math.abs(ang - scan);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const beam = Math.max(0, 1 - diff / 0.52);
    return { x, y, z, a: 0.36 + beam * 0.64, r: 0.62 + beam * 0.44 };
  }
  if (mode === 'composing') {
    const col = i % 16;
    const row = Math.floor(i / 16);
    const u = (col / 16) * Math.PI * 2 + t * 0.42;
    const v = ((row + 0.6) / 8.2) * Math.PI;
    const sp = Math.sin(v);
    const wave = Math.sin(u * 2 - t * 2.8 + row * 0.65);
    const rad = 0.98 + wave * 0.11 * sp;
    const [x, y, z] = rot3(sp * Math.cos(u) * rad, Math.cos(v) * rad, sp * Math.sin(u) * rad, 0.26, t * 0.32);
    const crest = 0.5 + 0.5 * wave;
    return { x, y, z, a: 0.32 + crest * 0.66, r: 0.62 + crest * 0.3 };
  }
  if (mode === 'working') {
    const phi0 = Math.acos(Math.max(-1, Math.min(1, s.fy)));
    const th = s.fth + t * (0.9 + 0.55 * Math.sin(phi0 * 2 - t * 1.2));
    const phi = Math.max(0.14, Math.min(Math.PI - 0.14, phi0 + Math.sin(t * 1.7 + s.h1 * 6.283) * 0.16));
    const sp = Math.sin(phi);
    const rad = 0.96 + 0.06 * Math.sin(t * 2.4 + s.h2 * 6.283);
    const [x, y, z] = rot3(sp * Math.cos(th) * rad, Math.cos(phi) * rad, sp * Math.sin(th) * rad, 0.24, t * 0.45);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + s.h3 * 6.283);
    return { x, y, z, a: 0.34 + pulse * 0.62, r: 0.6 + pulse * 0.34 };
  }
  if (i < 26) {
    const phi = s.nodePhi + Math.sin(t * (0.24 + s.h1 * 0.3) + s.h2 * 6.283) * 0.22;
    const th = s.nodeTh + t * (0.28 + s.h3 * 0.26);
    const [x, y, z] = rot3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th), 0.22, t * 0.22);
    return { x, y, z, a: 0.94, r: 0.86 };
  }
  const [x, y, z] = rot3(s.fx * 0.96, s.fy * 0.96, s.fz * 0.96, 0.22, t * 0.26);
  return { x, y, z, a: 0.2, r: 0.52 };
}

export function drawMorphOrb(
  ctx: CanvasRenderingContext2D,
  size: number,
  particles: readonly OrbParticle[],
  channels: OrbChannels,
  t: number,
  isDark: boolean,
  tiltX = 0,
  tiltY = 0,
  accentRgb?: readonly [number, number, number],
): void {
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.39;
  const fov = 3.4;
  const unit = size / 44;
  const mono = accentRgb ?? (isDark ? [244, 244, 246] : [24, 24, 27]);
  const rgba = (a: number) => `rgba(${mono[0]},${mono[1]},${mono[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  ctx.clearRect(0, 0, size, size);
  const projected = particles.map((p) => {
    const [rx, ry, rz] = tiltX || tiltY ? rot3(p.x, p.y, p.z, tiltX, tiltY) : [p.x, p.y, p.z];
    const s = fov / (fov - rz);
    return { sx: cx + rx * R * s, sy: cy + ry * R * s, z: rz, s, d: (rz + 1) * 0.5, a: p.a, r: p.r };
  });

  if (channels.edge > 0.01) {
    ctx.lineWidth = Math.max(0.55, unit * 0.6);
    const nodeCount = Math.min(26, particles.length);
    const activeEdges: Array<[typeof projected[number], typeof projected[number]]> = [];
    for (let i = 0; i < nodeCount; i++) {
      const a0 = particles[i];
      const pa = projected[i];
      for (let j = i + 1; j < nodeCount; j++) {
        const b0 = particles[j];
        const dist = Math.hypot(a0.x - b0.x, a0.y - b0.y, a0.z - b0.z);
        if (dist < 0.95) {
          const pb = projected[j];
          const fade = (1 - dist / 0.95) * (0.2 + 0.8 * ((pa.d + pb.d) * 0.5)) * channels.edge;
          ctx.strokeStyle = rgba(fade * (isDark ? 0.46 : 0.36));
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
          if (activeEdges.length < 4 && fade > 0.22) activeEdges.push([pa, pb]);
        }
      }
    }
    for (let k = 0; k < activeEdges.length; k++) {
      const [pa, pb] = activeEdges[k];
      const u = (t * 0.85 + k * 0.33) % 1;
      ctx.fillStyle = rgba(0.9 * channels.edge);
      ctx.beginPath();
      ctx.arc(pa.sx + (pb.sx - pa.sx) * u, pa.sy + (pb.sy - pa.sy) * u, Math.max(0.75, unit * 0.95), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  projected.sort((a, b) => a.z - b.z);
  for (const p of projected) {
    if (p.a < 0.015) continue;
    ctx.fillStyle = rgba(p.a * (0.16 + 0.84 * Math.pow(p.d, 1.15)) * (isDark ? 0.96 : 0.88));
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, Math.max(0.45, p.r * unit * p.s), 0, Math.PI * 2);
    ctx.fill();
  }

  if (channels.check > 0.02 || channels.stop > 0.02 || channels.err > 0.02) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.65, size * 0.042);
    if (channels.check > 0.02) {
      ctx.strokeStyle = rgba(0.88 * channels.check);
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.12, cy + size * 0.01);
      ctx.lineTo(cx - size * 0.03, cy + size * 0.1);
      ctx.lineTo(cx + size * 0.13, cy - size * 0.09);
      ctx.stroke();
    }
    if (channels.stop > 0.02) {
      ctx.fillStyle = rgba(0.68 * channels.stop);
      const sq = size * 0.15;
      ctx.beginPath();
      ctx.roundRect(cx - sq / 2, cy - sq / 2, sq, sq, size * 0.032);
      ctx.fill();
    }
    if (channels.err > 0.02) {
      ctx.strokeStyle = rgba(0.88 * channels.err);
      ctx.fillStyle = rgba(0.88 * channels.err);
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.12);
      ctx.lineTo(cx, cy + size * 0.03);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + size * 0.11, Math.max(1.1, size * 0.026), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
