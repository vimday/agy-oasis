import type { BeamPaletteKey, QuotaTone } from './types.js';

export type Rgba4 = readonly [number, number, number, number];

export const BEAM_PALETTES: Readonly<Record<Exclude<BeamPaletteKey, 'accent' | 'quota'>, readonly Rgba4[]>> = Object.freeze({
  oasis: [
    [0.24, 0.72, 0.58, 1],
    [0.32, 0.80, 0.74, 1],
    [0.44, 0.62, 0.92, 1],
    [0.24, 0.72, 0.58, 1],
  ],
  gemini: [
    [0.26, 0.52, 0.96, 1],
    [0.61, 0.45, 0.80, 1],
    [0.92, 0.26, 0.21, 1],
    [0.98, 0.55, 0.20, 1],
    [0.98, 0.74, 0.02, 1],
    [0.20, 0.66, 0.33, 1],
  ],
  aurora: [
    [0.16, 0.88, 0.62, 1],
    [0.15, 0.74, 0.98, 1],
    [0.46, 0.38, 0.98, 1],
    [0.86, 0.44, 0.98, 1],
  ],
  amber: [
    [0.85, 0.47, 0.08, 1],
    [0.96, 0.64, 0.14, 1],
    [0.98, 0.80, 0.32, 1],
    [0.88, 0.52, 0.12, 1],
  ],
  emerald: [
    [0.08, 0.58, 0.42, 1],
    [0.16, 0.76, 0.54, 1],
    [0.36, 0.88, 0.68, 1],
    [0.12, 0.66, 0.48, 1],
  ],
  prism: [
    [0.26, 0.52, 0.96, 1],
    [0.64, 0.42, 0.92, 1],
    [0.94, 0.36, 0.64, 1],
    [0.98, 0.66, 0.22, 1],
    [0.22, 0.78, 0.56, 1],
  ],
  monochrome: [
    [0.72, 0.74, 0.78, 0.55],
    [0.92, 0.93, 0.96, 1],
    [0.78, 0.80, 0.84, 0.85],
    [0.62, 0.64, 0.68, 0.45],
  ],
  colorful: [
    [0.20, 0.82, 0.44, 1],
    [0.18, 0.58, 0.95, 1],
    [0.68, 0.34, 0.95, 1],
    [0.98, 0.34, 0.64, 1],
    [0.98, 0.62, 0.22, 1],
  ],
  neon: [
    [0.00, 0.84, 0.98, 1],
    [0.28, 0.40, 1.00, 1],
    [0.82, 0.20, 0.98, 1],
    [0.98, 0.20, 0.58, 1],
  ],
});

export const BEAM_MONOCHROME_LIGHT: readonly Rgba4[] = Object.freeze([
  [0.34, 0.38, 0.44, 0.65],
  [0.24, 0.28, 0.34, 1],
  [0.42, 0.46, 0.50, 0.90],
  [0.30, 0.34, 0.40, 0.55],
]);

export const BEAM_QUOTA_PALETTES: Readonly<Record<QuotaTone, readonly Rgba4[]>> = Object.freeze({
  ok: [[0.05, 0.58, 0.53, 0.45], [0.06, 0.73, 0.51, 1], [0.20, 0.83, 0.60, 1], [0.06, 0.73, 0.51, 0.45]],
  warning: [[0.85, 0.47, 0.02, 0.45], [0.96, 0.62, 0.04, 1], [0.98, 0.75, 0.14, 1], [0.96, 0.62, 0.04, 0.45]],
  critical: [[0.86, 0.15, 0.15, 0.45], [0.94, 0.27, 0.27, 1], [0.97, 0.44, 0.44, 1], [0.94, 0.27, 0.27, 0.45]],
});

export const BEAM_VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';

export const BEAM_FRAG_SRC = `
precision highp float;
const float PI = 3.14159265359;
uniform vec2 u_res;
uniform float u_dpr;
uniform vec2 u_size;
uniform float u_pad;
uniform float u_radius;
uniform float u_phase;
uniform float u_arc;
uniform float u_glow;
uniform float u_thickness;
uniform float u_intensity;
uniform float u_fade;
uniform float u_dark;
uniform vec4 u_colors[8];
uniform int u_count;
float sdRoundedBox(vec2 p, vec2 hs, float r) {
  vec2 q = abs(p) - (hs - r);
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}
float perimeterParam(vec2 p, vec2 hs, float r) {
  vec2 ih = max(hs - r, vec2(0.0));
  float q = PI * r * 0.5;
  float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
  float baseBL = ih.y + q + 2.0 * ih.x;
  float baseL = baseBL + q;
  float baseTL = baseL + 2.0 * ih.y;
  float baseTR = baseTL + q + 2.0 * ih.x;
  vec2 ap = abs(p);
  float s;
  if (ap.x > ih.x && ap.y > ih.y) {
    vec2 v = ap - ih;
    float ang = atan(v.y, v.x);
    if (p.x >= 0.0 && p.y >= 0.0) s = ih.y + r * ang;
    else if (p.x < 0.0 && p.y >= 0.0) s = baseBL + r * (PI * 0.5 - ang);
    else if (p.x < 0.0) s = baseTL + r * ang;
    else s = baseTR + r * (PI * 0.5 - ang);
  } else if ((hs.x - ap.x) < (hs.y - ap.y)) {
    if (p.x >= 0.0) s = p.y >= 0.0 ? p.y : L + p.y;
    else s = baseL + (ih.y - p.y);
  } else {
    if (p.y >= 0.0) s = ih.y + q + (ih.x - p.x);
    else s = baseTL + q + (p.x + ih.x);
  }
  return fract(s / max(L, 0.001));
}
vec4 getColor(int idx) {
  if (idx <= 0) return u_colors[0];
  if (idx == 1) return u_colors[1];
  if (idx == 2) return u_colors[2];
  if (idx == 3) return u_colors[3];
  if (idx == 4) return u_colors[4];
  if (idx == 5) return u_colors[5];
  if (idx == 6) return u_colors[6];
  return u_colors[7];
}
vec4 samplePalette(float t) {
  if (u_count <= 1) return u_colors[0];
  float x = clamp(t, 0.0, 1.0) * float(u_count - 1);
  int i = int(floor(x));
  if (i > u_count - 2) i = u_count - 2;
  vec4 a = getColor(i);
  vec4 b = getColor(i + 1);
  float f = x - float(i);
  vec3 lin = mix(pow(max(a.rgb, vec3(0.0)), vec3(2.2)), pow(max(b.rgb, vec3(0.0)), vec3(2.2)), f);
  return vec4(pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2)), mix(a.a, b.a, f));
}
vec2 boundaryPoint(float s, vec2 hs, float r) {
  vec2 ih = max(hs - r, vec2(0.0));
  float q = PI * r * 0.5;
  float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
  float rr = max(r, 0.001);
  s = s - L * floor(s / max(L, 0.001));
  float l = ih.y;
  if (s < l) return vec2(hs.x, s); s -= l;
  l = q; if (s < l) { float a = s / rr; return vec2(ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
  l = 2.0 * ih.x; if (s < l) return vec2(ih.x - s, hs.y); s -= l;
  l = q; if (s < l) { float a = PI * 0.5 + s / rr; return vec2(-ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
  l = 2.0 * ih.y; if (s < l) return vec2(-hs.x, ih.y - s); s -= l;
  l = q; if (s < l) { float a = PI + s / rr; return vec2(-ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
  l = 2.0 * ih.x; if (s < l) return vec2(-ih.x + s, -hs.y); s -= l;
  l = q; if (s < l) { float a = PI * 1.5 + s / rr; return vec2(ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
  return vec2(hs.x, -ih.y + s);
}
vec4 orbitGlowBlobs(vec2 p, float absSd, vec2 hs, float r, float sigmaBase) {
  vec2 ih = max(hs - r, vec2(0.0));
  float q = PI * r * 0.5;
  float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
  float delta = u_arc * L / 48.0;
  float sigmaN = max(sigmaBase, 0.5);
  float sigmaT = max(sigmaN, 0.72 * delta);
  if (absSd > 3.0 * sigmaN) return vec4(0.0);
  float inv2t2 = 0.5 / (sigmaT * sigmaT);
  float inv2n2 = 0.5 / (sigmaN * sigmaN);
  float norm = delta / (sigmaT * 2.50663);
  float start = 1.0 - u_arc;
  vec4 acc = vec4(0.0);
  float dn2 = absSd * absSd;
  for (int k = 0; k < 48; k++) {
    float t = (float(k) + 0.5) / 48.0;
    float sp = fract(start + t * u_arc + u_phase);
    vec2 pt = boundaryPoint(sp * L, hs, r);
    vec2 dv = p - pt;
    float dt2 = max(0.0, dot(dv, dv) - dn2);
    float g = exp(-(dt2 * inv2t2 + dn2 * inv2n2));
    if (g < 0.003) continue;
    float bell = pow(sin(PI * t), 1.6);
    vec4 c4 = samplePalette(t);
    float v = g * norm * bell * clamp(c4.a, 0.0, 1.0);
    acc += vec4(c4.rgb * v, v);
  }
  return acc;
}
void main() {
  if (u_fade <= 0.001) { gl_FragColor = vec4(0.0); return; }
  vec2 pos = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 hs = u_size * 0.5;
  float r = min(u_radius, min(hs.x, hs.y));
  vec2 p = pos - (vec2(u_pad) + hs);
  float thickness = clamp(u_thickness, 0.25, 2.0);
  float sd = sdRoundedBox(p, hs, r);
  if (sd > u_pad) { gl_FragColor = vec4(0.0); return; }
  float distIn = max(0.0, -sd);
  float outsideMask = 1.0 - smoothstep(0.0, min(max(u_pad - 0.4, 0.5), 4.4 * thickness), max(0.0, sd));
  float insideMask = smoothstep(min(u_pad, 2.4 * thickness), -0.4 * thickness, sd);
  vec4 acc = vec4(0.0);
  float aParam = perimeterParam(p, hs, r);
  float tt = (fract(aParam - u_phase) - (1.0 - u_arc)) / u_arc;
  if (tt >= 0.0) {
    float profile = pow(sin(PI * clamp(tt, 0.0, 1.0)), 1.2);
    float crispInner = 0.45 * thickness;
    float crisp = mix(1.12, 1.0, u_dark) * (1.0 - smoothstep(crispInner, max(crispInner + 0.55, 2.05 * thickness), abs(sd))) * smoothstep(max(0.75, 2.1 * thickness), -0.2 * thickness, sd);
    float halo = mix(0.46, 0.62, u_dark) * exp(-distIn / max(u_glow * 0.14, 0.25)) * outsideMask;
    vec4 c4 = samplePalette(tt);
    float w = (crisp + halo) * profile * clamp(c4.a, 0.0, 1.0);
    acc += vec4(c4.rgb * w, w);
  }
  vec4 blobs = orbitGlowBlobs(p, abs(sd), hs, r, max(u_glow, 0.001) * 0.72);
  acc += mix(0.32, 0.54, u_dark) * max(insideMask, 0.24 * outsideMask) * blobs;
  if (acc.a <= 0.0001) { gl_FragColor = vec4(0.0); return; }
  float alpha = clamp(acc.a * u_intensity * u_fade, 0.0, 1.0);
  gl_FragColor = vec4((acc.rgb / acc.a) * alpha, alpha);
}
`;

export function resolveBeamColors(
  paletteKey: BeamPaletteKey,
  quotaTone?: QuotaTone,
  accentRgb: readonly [number, number, number] = [0.26, 0.52, 0.96],
  isDark = true,
  themeStops?: readonly Rgba4[],
): readonly Rgba4[] {
  if (paletteKey === 'quota' && quotaTone && BEAM_QUOTA_PALETTES[quotaTone]) {
    return BEAM_QUOTA_PALETTES[quotaTone];
  }
  if (paletteKey === 'oasis' && themeStops && themeStops.length >= 2) {
    return themeStops;
  }
  if (paletteKey === 'accent' || paletteKey === 'quota') {
    const [r, g, b] = accentRgb;
    const hi: [number, number, number] = isDark
      ? [Math.min(1, r * 1.18 + 0.12), Math.min(1, g * 1.18 + 0.12), Math.min(1, b * 1.18 + 0.12)]
      : [Math.max(0, r * 0.84), Math.max(0, g * 0.84), Math.max(0, b * 0.84)];
    return [[r, g, b, 0.32], [r, g, b, 1], [hi[0], hi[1], hi[2], 1], [r, g, b, 0.32]];
  }
  if (paletteKey === 'monochrome' && !isDark) return BEAM_MONOCHROME_LIGHT;
  return BEAM_PALETTES[paletteKey] ?? BEAM_PALETTES.oasis;
}
