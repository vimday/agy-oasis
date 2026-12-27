#!/usr/bin/env node
/**
 * Deterministic generator for calibrated 256x256 linear RGBA8 `rig.png` maps
 * across all 6 built-in agy-oasis desktop companions.
 *
 * Channel convention (unpremultiplied linear `.rgba8Unorm`):
 *   R = 2.5D spatial depth map (128 neutral, >128 closer head/torso)
 *   G = secondary organic sway weights (ears, tail, ahoge/hair tips, coat hem, waving claw)
 *   B = torso breath inflation envelope
 *   A = ground pin mask (255 = strictly anchored 0.0px to floor contact shadow)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PET_DIR = path.join(ROOT, 'plugin', 'assets', 'pet');
const SIZE = 256;

const clamp01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const ellipse = (u, v, cx, cy, rx, ry, power = 2.0) => {
  const d = Math.hypot((u - cx) / rx, (v - cy) / ry);
  if (d >= 1) return 0;
  return Math.pow(1 - d * d, power);
};
const gauss = (u, v, cx, cy, sx, sy) =>
  Math.exp(-0.5 * (((u - cx) / sx) ** 2 + ((v - cy) / sy) ** 2));

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const dst = y * (stride + 1);
    raw[dst] = 0; // filter None
    rgba.copy(raw, dst + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const SPECS = {
  pup(u, v) {
    const a = smoothstep(0.88, 0.96, v);
    const r = clamp01(0.46 + 0.38 * gauss(u, v, 0.463, 0.354, 0.22, 0.20) + 0.20 * gauss(u, v, 0.495, 0.640, 0.24, 0.20) * (1 - a));
    const earL = ellipse(u, v, 0.312, 0.142, 0.108, 0.106, 1.5);
    const earR = ellipse(u, v, 0.748, 0.196, 0.112, 0.118, 1.5);
    const g = clamp01(Math.max(earL, earR) * 0.96);
    const b = clamp01(gauss(u, v, 0.495, 0.640, 0.22, 0.16) * (1 - a));
    return [r, g, b, a];
  },
  golden(u, v) {
    const a = smoothstep(0.87, 0.96, v);
    const r = clamp01(0.46 + 0.38 * gauss(u, v, 0.497, 0.381, 0.22, 0.19) + 0.20 * gauss(u, v, 0.465, 0.690, 0.24, 0.19) * (1 - a));
    const earL = ellipse(u, v, 0.248, 0.145, 0.128, 0.116, 1.45) * (1 - smoothstep(0.255, 0.305, v));
    const earR = ellipse(u, v, 0.812, 0.320, 0.132, 0.104, 1.45);
    const tail = ellipse(u, v, 0.125, 0.802, 0.072, 0.076, 1.35);
    const g = clamp01(Math.max(earL, earR, tail * 0.92) * 0.96);
    const b = clamp01(gauss(u, v, 0.465, 0.690, 0.23, 0.16) * (1 - a));
    return [r, g, b, a];
  },
  whale(u, v) {
    const a = smoothstep(0.87, 0.95, v);
    const r = clamp01(0.46 + 0.40 * gauss(u, v, 0.426, 0.178, 0.13, 0.11) + 0.24 * gauss(u, v, 0.435, 0.375, 0.16, 0.16) * (1 - a));
    const ahoge = ellipse(u, v, 0.425, 0.055, 0.050, 0.044, 1.3);
    const hairR = ellipse(u, v, 0.560, 0.355, 0.080, 0.148, 1.5);
    // Strictly below raised waving hand & sailor sleeve (v <= 0.39 untouched!)
    const hairLLow = ellipse(u, v, 0.285, 0.448, 0.068, 0.056, 1.4) * smoothstep(0.385, 0.420, v);
    const skirtHem = ellipse(u, v, 0.420, 0.558, 0.115, 0.045, 1.6) * 0.42;
    const g = clamp01(Math.max(ahoge * 0.96, hairR * 0.86, hairLLow * 0.78, skirtHem));
    const b = clamp01(gauss(u, v, 0.430, 0.355, 0.13, 0.10) * (1 - a));
    return [r, g, b, a];
  },
  rocky(u, v) {
    // 3-point multi-depth ground pin for Canon 5-legged Rocky (front-left v=.94, far-left (.11,.63), far-right (.89,.65))
    const pinFrontL = smoothstep(0.86, 0.95, v);
    const pinFarL = ellipse(u, v, 0.110, 0.634, 0.105, 0.075, 1.3) * 0.96;
    const pinFarR = ellipse(u, v, 0.887, 0.649, 0.095, 0.075, 1.3) * 0.96;
    const a = clamp01(Math.max(pinFrontL, pinFarL, pinFarR));
    const r = clamp01(0.46 + 0.38 * gauss(u, v, 0.498, 0.455, 0.21, 0.15) + 0.20 * gauss(u, v, 0.498, 0.560, 0.20, 0.14) * (1 - a));
    // Waving front-right 3-fingered claw at (.745, .600), strictly isolated from planted far-right foot at u >= .835!
    const claw = ellipse(u, v, 0.745, 0.595, 0.088, 0.092, 1.4) * smoothstep(0.640, 0.680, u) * (1 - smoothstep(0.815, 0.848, u)) * (1 - a);
    const g = clamp01(claw * 0.94);
    const b = clamp01(gauss(u, v, 0.498, 0.470, 0.19, 0.13) * (1 - a));
    return [r, g, b, a];
  },
  joi(u, v) {
    const a = smoothstep(0.90, 0.97, v);
    const r = clamp01(
      0.46
      + 0.38 * gauss(u, v, 0.508, 0.095, 0.09, 0.08)
      + 0.24 * gauss(u, v, 0.505, 0.285, 0.13, 0.14)
      + 0.12 * gauss(u, v, 0.505, 0.490, 0.14, 0.13) * (1 - a),
    );
    // Strictly coat hem v[0.42..0.60] (ZERO knee/boot sway at v >= 0.62!) + outer bob tips (ZERO face/collar!)
    const hemBand = smoothstep(0.41, 0.50, v) * (1 - smoothstep(0.580, 0.612, v));
    const hemSides = ellipse(u, v, 0.435, 0.525, 0.068, 0.095, 1.35) + ellipse(u, v, 0.568, 0.525, 0.056, 0.092, 1.35);
    const hairTips = Math.max(
      ellipse(u, v, 0.456, 0.128, 0.020, 0.030, 1.4),
      ellipse(u, v, 0.558, 0.128, 0.020, 0.030, 1.4),
    ) * (1 - smoothstep(0.148, 0.162, v)) * 0.78;
    const g = clamp01(Math.max(clamp01(hemSides) * hemBand * 0.88, hairTips));
    const b = clamp01(gauss(u, v, 0.505, 0.275, 0.095, 0.085) * (1 - a));
    return [r, g, b, a];
  },
  tars(u, v) {
    const a = smoothstep(0.89, 0.96, v);
    const r = clamp01(0.46 + 0.34 * gauss(u, v, 0.500, 0.460, 0.24, 0.30) * (1 - a));
    const b = clamp01(gauss(u, v, 0.500, 0.480, 0.22, 0.30) * (1 - a));
    return [r, 0, b, a];
  },
};

function makeJoiOutfitRig(headU, torsoU, hemLo, hemMid, hemHi, hemSpanL, hemSpanR) {
  return (u, v) => {
    const a = smoothstep(0.90, 0.97, v);
    const r = clamp01(
      0.46
      + 0.38 * gauss(u, v, headU, 0.095, 0.09, 0.08)
      + 0.24 * gauss(u, v, torsoU, 0.285, 0.13, 0.14)
      + 0.12 * gauss(u, v, torsoU, hemMid, 0.14, 0.14) * (1 - a),
    );
    const hemBand = smoothstep(hemLo, hemLo + 0.09, v) * (1 - smoothstep(hemHi - 0.032, hemHi, v));
    const hemSides = ellipse(u, v, torsoU - hemSpanL, hemMid, 0.072, 0.105, 1.35)
      + ellipse(u, v, torsoU + hemSpanR, hemMid, 0.068, 0.105, 1.35);
    const hairTips = Math.max(
      ellipse(u, v, headU - 0.056, 0.128, 0.020, 0.030, 1.4),
      ellipse(u, v, headU + 0.056, 0.128, 0.020, 0.030, 1.4),
    ) * (1 - smoothstep(0.148, 0.162, v)) * 0.78;
    const g = clamp01(Math.max(clamp01(hemSides) * hemBand * 0.86, hairTips));
    const b = clamp01(gauss(u, v, torsoU, 0.275, 0.095, 0.085) * (1 - a));
    return [r, g, b, a];
  };
}

const EXTRA_RIGS = {
  'joi/rig_rain.png': makeJoiOutfitRig(0.548, 0.540, 0.44, 0.555, 0.67, 0.082, 0.080),
  'joi/rig_noir.png': makeJoiOutfitRig(0.499, 0.499, 0.52, 0.655, 0.77, 0.068, 0.068),
  'joi/rig_sync.png': makeJoiOutfitRig(0.519, 0.523, 0.52, 0.665, 0.79, 0.092, 0.092),
  'joi/rig_billboard.png': makeJoiOutfitRig(0.484, 0.496, 0.43, 0.535, 0.64, 0.074, 0.070),
  'joi/rig_cyber.png': makeJoiOutfitRig(0.509, 0.509, 0.41, 0.520, 0.62, 0.070, 0.062),
  'whale/rig_chibi.png'(u, v) {
    const a = smoothstep(0.86, 0.94, v);
    const r = clamp01(0.46 + 0.40 * gauss(u, v, 0.480, 0.305, 0.18, 0.15) + 0.22 * gauss(u, v, 0.475, 0.560, 0.16, 0.15) * (1 - a));
    const ahoge = ellipse(u, v, 0.462, 0.088, 0.056, 0.052, 1.3);
    const tail = ellipse(u, v, 0.700, 0.665, 0.135, 0.115, 1.4) * smoothstep(0.54, 0.61, u) * (1 - a);
    const hairR = ellipse(u, v, 0.645, 0.435, 0.068, 0.105, 1.5);
    const g = clamp01(Math.max(ahoge * 0.96, tail * 0.92, hairR * 0.78));
    const b = clamp01(gauss(u, v, 0.475, 0.555, 0.13, 0.10) * (1 - a));
    return [r, g, b, a];
  },
};

function writeRig(relPath, evalFn) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  let rMin = 255, rMax = 0, gMax = 0, aBottomMax = 0;
  for (let y = 0; y < SIZE; y++) {
    const v = (y + 0.5) / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const u = (x + 0.5) / SIZE;
      const [rf, gf, bf, af] = evalFn(u, v);
      const R = Math.round(clamp01(rf) * 255);
      const G = Math.round(clamp01(gf) * 255);
      const B = Math.round(clamp01(bf) * 255);
      const A = Math.round(clamp01(af) * 255);
      const o = (y * SIZE + x) * 4;
      rgba[o] = R; rgba[o + 1] = G; rgba[o + 2] = B; rgba[o + 3] = A;
      if (R < rMin) rMin = R;
      if (R > rMax) rMax = R;
      if (G > gMax) gMax = G;
      if (y >= 242 && A > aBottomMax) aBottomMax = A;
    }
  }
  const outPath = path.join(PET_DIR, relPath);
  const png = encodePngRgba(SIZE, SIZE, rgba);
  fs.writeFileSync(outPath, png);
  console.log(`${relPath} -> ${png.length} B | R:${rMin}..${rMax} (span=${rMax - rMin}) | maxG:${gMax} | bottomA:${aBottomMax}`);
}

for (const [id, evalFn] of Object.entries(SPECS)) writeRig(`${id}/rig.png`, evalFn);
for (const [relPath, evalFn] of Object.entries(EXTRA_RIGS)) writeRig(relPath, evalFn);
