import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const dir = fileURLToPath(new URL('../packages/i18n/src/catalogs', import.meta.url));
const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
const CACHE_PATH = fileURLToPath(new URL('../node_modules/.cache/oasis-pack-v3.json', import.meta.url));
let diskCache = null;
let diskCacheDirty = false;

function loadPackCache() {
  if (diskCache) return diskCache;
  try {
    diskCache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    if (!diskCache || typeof diskCache !== 'object') diskCache = {};
  } catch {
    diskCache = {};
  }
  return diskCache;
}

export function flushPackCache() {
  if (!diskCacheDirty || !diskCache) return;
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    fs.writeFileSync(CACHE_PATH, JSON.stringify(diskCache));
    diskCacheDirty = false;
  } catch {}
}

// The browser bundles share one dictionary of message keys for both Oasis and
// Host catalogs. Pack by name, never by a translator's insertion order.
// English and generated zh-TW stay intact (identity host keys are deduplicated).
export function packValues(reference, translated, locale, kind = 'Oasis') {
  const keys = Object.keys(reference);
  if (keys.length !== Object.keys(translated).length ||
      keys.some(key => !Object.hasOwn(translated, key) || typeof translated[key] !== 'string')) {
    throw new Error(`${kind} translation keys do not match English for ${locale}`);
  }
  return keys.map(key => translated[key]);
}

const SEP = '\x1f';
const LZ_ESC = '`';
const LZ_ALPHA = Array.from({ length: 94 }, (_, i) => String.fromCharCode(0x21 + i))
  .filter((c) => c !== '"' && c !== "'" && c !== '\\' && c !== LZ_ESC)
  .join(''); // 90 safe 1-byte printable ASCII chars (no ", ', \, `)
const LZ_BASE = LZ_ALPHA.length; // 90
const LZ_MAX_DIST = LZ_BASE * LZ_BASE; // 8100 (4-byte token)
const LZ_LONG_DIST = 131072; // 6-byte token (` ` + d0 d1 d2 l)
const LZ_MIN_LEN = 2;
const LZ_MAX_LEN = LZ_BASE - 1 + LZ_MIN_LEN; // 91

function jsonCharBytes(str, idx) {
  const c = str.charCodeAt(idx);
  if (c === 0x60) return 2; // escaped ``
  if (c === 0x22 || c === 0x5c || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x08 || c === 0x0c) return 2;
  if (c < 0x20) return 1; // raw 1-byte control char under esbuild charset:'utf8' (e.g. \x1f SEP)
  if (c < 0x80) return 1;
  if (c < 0x800) return 2;
  if (c >= 0xd800 && c <= 0xdbff) return 2; // half of 4-byte surrogate pair
  if (c >= 0xdc00 && c <= 0xdfff) return 2;
  return 3;
}

function lz77Unpack(raw) {
  const idx = new Int8Array(128).fill(-1);
  for (let i = 0; i < LZ_BASE; i++) idx[LZ_ALPHA.charCodeAt(i)] = i;
  let o = '';
  for (let i = 0; i < raw.length; ) {
    if (raw[i] !== LZ_ESC) { o += raw[i++]; continue; }
    const n1 = raw[i + 1];
    if (n1 === LZ_ESC) { o += LZ_ESC; i += 2; continue; }
    let d, l;
    if (n1 === ' ') {
      d = (idx[raw.charCodeAt(i + 2)] * LZ_BASE + idx[raw.charCodeAt(i + 3)]) * LZ_BASE + idx[raw.charCodeAt(i + 4)] + 1;
      l = idx[raw.charCodeAt(i + 5)] + LZ_MIN_LEN;
      i += 6;
    } else {
      d = idx[raw.charCodeAt(i + 1)] * LZ_BASE + idx[raw.charCodeAt(i + 2)] + 1;
      l = idx[raw.charCodeAt(i + 3)] + LZ_MIN_LEN;
      i += 4;
    }
    const p = o.length - d;
    if (l <= d) o += o.slice(p, p + l);
    else for (let k = 0; k < l; k++) o += o[p + k];
  }
  return o;
}

function lz77Pack(raw) {
  const n = raw.length;
  // Prefix-sum of JSON-encoded literal UTF-8 bytes so savings are exact
  const pfx = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) pfx[i + 1] = pfx[i] + jsonCharBytes(raw, i);
  const buckets = new Map();
  const addPos = (pos) => {
    if (pos + 1 >= n) return;
    const k = (raw.charCodeAt(pos) << 16) ^ raw.charCodeAt(pos + 1);
    let arr = buckets.get(k);
    if (!arr) { arr = []; buckets.set(k, arr); }
    arr.push(pos);
    if (arr.length > 96) arr.shift();
  };
  const findBest = (pos) => {
    if (pos + LZ_MIN_LEN > n) return null;
    const k = (raw.charCodeAt(pos) << 16) ^ raw.charCodeAt(pos + 1);
    const arr = buckets.get(k);
    if (!arr) return null;
    const maxL = Math.min(LZ_MAX_LEN, n - pos);
    let bestLen = 0, bestDist = 0, bestSave = 0;
    for (let j = arr.length - 1; j >= 0; j--) {
      const cand = arr[j];
      const dist = pos - cand;
      if (dist > LZ_LONG_DIST) break;
      if (dist <= 0) continue;
      let len = 2;
      while (len < maxL && raw.charCodeAt(cand + len) === raw.charCodeAt(pos + len)) len++;
      const cost = dist <= LZ_MAX_DIST ? 4 : 6;
      const save = (pfx[pos + len] - pfx[pos]) - cost;
      if (save > bestSave) {
        bestSave = save;
        bestLen = len;
        bestDist = dist;
        if (len === maxL && dist <= LZ_MAX_DIST) break;
      }
    }
    return bestSave > 0 ? { len: bestLen, dist: bestDist, save: bestSave } : null;
  };
  const out = [];
  for (let i = 0; i < n; ) {
    const m = findBest(i);
    if (m) {
      addPos(i);
      const m2 = i + 1 < n ? findBest(i + 1) : null;
      if (m2 && m2.save >= m.save + 2) {
        const ch = raw[i];
        out.push(ch === LZ_ESC ? LZ_ESC + LZ_ESC : ch);
        i++;
        continue;
      }
      const d0 = m.dist - 1;
      if (m.dist <= LZ_MAX_DIST) {
        out.push(LZ_ESC, LZ_ALPHA[(d0 / LZ_BASE) | 0], LZ_ALPHA[d0 % LZ_BASE], LZ_ALPHA[m.len - LZ_MIN_LEN]);
      } else {
        const dHi = (d0 / LZ_MAX_DIST) | 0;
        const dRem = d0 % LZ_MAX_DIST;
        out.push(LZ_ESC, ' ', LZ_ALPHA[dHi], LZ_ALPHA[(dRem / LZ_BASE) | 0], LZ_ALPHA[dRem % LZ_BASE], LZ_ALPHA[m.len - LZ_MIN_LEN]);
      }
      for (let k = 1; k < m.len; k++) addPos(i + k);
      i += m.len;
    } else {
      addPos(i);
      const ch = raw[i];
      out.push(ch === LZ_ESC ? LZ_ESC + LZ_ESC : ch);
      i++;
    }
  }
  const encoded = out.join('');
  if (lz77Unpack(encoded) !== raw) throw new Error('Lossless LZ77 packer roundtrip mismatch');
  return encoded;
}

/** Lossless build-time LZ77 packer (base-90 safe printable ASCII); asserts bit-exact roundtrip. */
export function packLosslessString(raw, opts = {}) {
  const minGain = opts.minGain ?? 3;
  if (typeof raw !== 'string' || raw.length < 180) return { data: raw, dict: '' };

  const cache = loadPackCache();
  const hashKey = createHash('sha256')
    .update(`lz90v3:${minGain}\0${raw}`)
    .digest('hex')
    .slice(0, 24);
  const cached = cache[hashKey];
  if (cached && typeof cached.data === 'string' && typeof cached.dict === 'string') {
    return cached;
  }

  const encoded = lz77Pack(raw);
  const rawBytes = Buffer.byteLength(JSON.stringify(raw), 'utf8');
  const encBytes = Buffer.byteLength(JSON.stringify(encoded), 'utf8') + 10;
  const out = rawBytes - encBytes > minGain
    ? { data: encoded, dict: LZ_ESC }
    : { data: raw, dict: '' };
  cache[hashKey] = out;
  diskCacheDirty = true;
  return out;
}

function encodeCompact(reference, values) {
  const refValues = Object.values(reference);
  const compact = values.map((val, i) => (val === refValues[i] ? 0 : val));
  if (values.every((v) => v !== '' && !v.includes(SEP))) {
    return compact.map((v) => (v === 0 ? '' : v)).join(SEP);
  }
  return compact;
}

function buildPackedEnOasisModule(oasisCatalog) {
  const entries = Object.entries(oasisCatalog);
  if (entries.some(([k, v]) => k.includes(SEP) || v.includes(SEP))) return null;
  const counts = new Map();
  for (const [k] of entries) {
    const dot2 = k.indexOf('.', k.indexOf('.') + 1);
    if (dot2 > 0) {
      const p = k.slice(0, dot2 + 1);
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
  }
  const prefixes = [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 62)
    .map(([p]) => p);
  const CODES = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const codeByPrefix = new Map(prefixes.map((p, i) => [p, CODES[i]]));
  const packedKeys = entries.map(([k]) => {
    const dot2 = k.indexOf('.', k.indexOf('.') + 1);
    const p = dot2 > 0 ? k.slice(0, dot2 + 1) : '';
    const code = codeByPrefix.get(p);
    return code ? code + k.slice(p.length) : '!' + k;
  }).join(SEP);
  const packedValsRaw = entries.map(([, v]) => v).join(SEP);
  const packedKeysP = packLosslessString(packedKeys, { maxEntries: 220, maxLen: 24 });
  const packedValsP = packLosslessString(packedValsRaw, { maxEntries: 460, maxLen: 28 });
  const keysExpr = packedKeysP.dict
    ? `__u(${JSON.stringify(packedKeysP.data)},${JSON.stringify(packedKeysP.dict)}).split('\\x1f')`
    : `${JSON.stringify(packedKeysP.data)}.split('\\x1f')`;
  const valsExpr = packedValsP.dict
    ? `__u(${JSON.stringify(packedValsP.data)},${JSON.stringify(packedValsP.dict)}).split('\\x1f')`
    : `${JSON.stringify(packedValsP.data)}.split('\\x1f')`;
  return [
    "import { __u } from 'oasis:unpack';",
    "export { EN_HOST_MESSAGES } from './host-keys.js';",
    'export const EN_OASIS_MESSAGES = /* @__PURE__ */ (() => {',
    `  const p = ${JSON.stringify(prefixes.join(SEP))}.split('\\x1f');`,
    `  const c = ${JSON.stringify(CODES)};`,
    `  const ks = ${keysExpr};`,
    `  const vs = ${valsExpr};`,
    '  const table = {};',
    '  for (let i = 0; i < ks.length; i++) {',
    '    const raw = ks[i];',
    "    const k = raw[0] === '!' ? raw.slice(1) : p[c.indexOf(raw[0])] + raw.slice(1);",
    '    table[k] = vs[i];',
    '  }',
    '  return Object.freeze(table);',
    '})();',
  ].join('\n');
}

async function buildPackedLabelModules(locales) {
  const specs = [
    { rel: 'packages/studio-ui/src/components/power-labels.ts', fn: 'getPowerDiagLabels' },
    { rel: 'packages/studio-ui/src/components/general-labels.ts', fn: 'getGeneralUiLabels' },
    { rel: 'packages/studio-ui/src/components/update-labels.ts', fn: 'getUpdateUiLabels' },
  ];
  const out = new Map();
  for (const spec of specs) {
    const abs = path.join(ROOT_DIR, spec.rel);
    if (!fs.existsSync(abs)) continue;
    const res = await build({
      entryPoints: [abs], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const getter = mod[spec.fn];
    if (typeof getter !== 'function') continue;
    const enObj = getter('en');
    const fields = Object.keys(enObj);
    const locList = ['en', ...locales.filter((l) => l !== 'en')];
    const rows = [];
    for (const loc of locList) {
      const obj = getter(loc);
      for (const f of fields) {
        const val = String(obj?.[f] ?? enObj[f] ?? '');
        rows.push(loc !== 'en' && val === enObj[f] ? '' : val);
      }
    }
    if (rows.some((r) => r.includes(SEP))) continue;
    const packed = packLosslessString(rows.join(SEP), { maxEntries: 180, maxLen: 24 });
    const rowsExpr = packed.dict
      ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f')`
      : `${JSON.stringify(packed.data)}.split('\\x1f')`;
    out.set(abs, [
      "import { __u } from 'oasis:unpack';",
      `const F = ${JSON.stringify(fields)};`,
      `const L = ${JSON.stringify(locList)};`,
      'let cache = null;',
      'function table() {',
      '  if (cache) return cache;',
      `  const r = ${rowsExpr};`,
      '  const out = {}; const en = {}; const n = F.length;',
      '  for (let i = 0; i < n; i++) en[F[i]] = r[i];',
      '  out.en = Object.freeze(en);',
      '  for (let li = 1; li < L.length; li++) {',
      '    const o = {}; const base = li * n;',
      '    for (let i = 0; i < n; i++) o[F[i]] = r[base + i] || en[F[i]];',
      '    out[L[li]] = Object.freeze(o);',
      '  }',
      '  return (cache = out);',
      '}',
      `export function ${spec.fn}(locale) {`,
      "  const t = table(); return t[locale] ?? t[locale.split('-')[0] ?? 'en'] ?? t.en;",
      '}',
    ].join('\n'));
  }
  for (const [rel, sym] of [
    ['packages/sensory-engine/src/piano-palettes-dark.ts', 'DARK_PIANO_PALETTES'],
    ['packages/sensory-engine/src/piano-palettes-light.ts', 'LIGHT_PIANO_PALETTES'],
  ]) {
    const palPath = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(palPath)) continue;
    const res = await build({
      entryPoints: [palPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const pal = mod[sym];
    if (pal && typeof pal === 'object') {
      const slugs = Object.keys(pal);
      const fields = Object.keys(pal[slugs[0]]);
      const vals = [];
      for (const s of slugs) for (const f of fields) vals.push(String(pal[s][f]));
      if (!vals.some((v) => v.includes(SEP))) {
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 200, maxLen: 26 });
        const valsExpr = packed.dict
          ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f')`
          : `${JSON.stringify(packed.data)}.split('\\x1f')`;
        out.set(palPath, [
          "import { __u } from 'oasis:unpack';",
          `export const ${sym} = /* @__PURE__ */ (() => {`,
          `  const S = ${JSON.stringify(slugs)}, F = ${JSON.stringify(fields)}, V = ${valsExpr};`,
          '  const o = {}; const n = F.length;',
          '  for (let i = 0; i < S.length; i++) {',
          '    const p = {}; const b = i * n;',
          '    for (let j = 0; j < n; j++) p[F[j]] = V[b + j];',
          '    o[S[i]] = p;',
          '  }',
          '  return Object.freeze(o);',
          '})();',
        ].join('\n'));
      }
    }
  }
  const quipPath = path.join(ROOT_DIR, 'packages/studio-ui/src/components/pet-quips-data.ts');
  if (fs.existsSync(quipPath)) {
    const res = await build({
      entryPoints: [quipPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const extra = mod.STUDIO_PET_QUIPS_EXTRA;
    if (extra && typeof extra === 'object') {
      const chars = Object.keys(extra);
      const keys = Object.keys(extra[chars[0]]);
      const vals = [];
      for (const ch of chars) for (const k of keys) vals.push(String(extra[ch][k][0]), String(extra[ch][k][1]));
      if (!vals.some((v) => v.includes(SEP))) {
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 200, maxLen: 26 });
        const valsExpr = packed.dict
          ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f')`
          : `${JSON.stringify(packed.data)}.split('\\x1f')`;
        out.set(quipPath, [
          "import { __u } from 'oasis:unpack';",
          'export const STUDIO_PET_QUIPS_EXTRA = /* @__PURE__ */ (() => {',
          `  const C = ${JSON.stringify(chars)}, K = ${JSON.stringify(keys)}, V = ${valsExpr};`,
          '  const o = {}; const n = K.length * 2;',
          '  for (let i = 0; i < C.length; i++) {',
          '    const r = {}; const b = i * n;',
          '    for (let j = 0; j < K.length; j++) r[K[j]] = [V[b + j * 2], V[b + j * 2 + 1]];',
          '    o[C[i]] = r;',
          '  }',
          '  return Object.freeze(o);',
          '})();',
        ].join('\n'));
      }
    }
  }
  for (const [rel, sym] of [
    ['packages/sensory-engine/src/piano-repertoire-a.ts', 'REPERTOIRE_PART_A'],
    ['packages/sensory-engine/src/piano-repertoire-b.ts', 'REPERTOIRE_PART_B'],
    ['packages/sensory-engine/src/piano-repertoire-c.ts', 'REPERTOIRE_PART_C'],
  ]) {
    const repPath = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(repPath)) continue;
    const res = await build({
      entryPoints: [repPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const rep = mod[sym];
    if (rep && typeof rep === 'object') {
      const ids = Object.keys(rep);
      const trackRows = [];
      for (const id of ids) {
        const t = rep[id];
        const stepStrs = t.steps.map((s) => {
          const base = `${s.n.join(',')}:${s.v}`;
          const r = s.r !== undefined ? String(s.r) : '';
          const d = s.d !== undefined ? String(s.d) : '';
          const g = s.g !== undefined ? String(s.g) : '';
          return (r || d || g) ? `${base}:${r}:${d}:${g}` : base;
        });
        trackRows.push([t.id, t.i18nKey, String(t.tonicBassMidi), String(t.previewStepCount), stepStrs.join(';')].join('|'));
      }
      const rawRep = trackRows.join(SEP);
      if (!rawRep.includes('\x1e')) {
        const packed = packLosslessString(rawRep, { maxEntries: 260, maxLen: 26 });
        const expr = packed.dict
          ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f')`
          : `${JSON.stringify(packed.data)}.split('\\x1f')`;
        out.set(repPath, [
          "import { __u } from 'oasis:unpack';",
          `export const ${sym} = /* @__PURE__ */ (() => {`,
          `  const R = ${expr}; const o = {};`,
          '  for (let i = 0; i < R.length; i++) {',
          "    const [id, i18nKey, bass, prev, rawSteps] = R[i].split('|');",
          "    const steps = Object.freeze(rawSteps.split(';').map((s) => {",
          "      const p = s.split(':');",
          "      const st = { n: p[0] ? p[0].split(',').map(Number) : [], v: Number(p[1]) };",
          '      if (p[2]) st.r = Number(p[2]);',
          '      if (p[3]) st.d = Number(p[3]);',
          '      if (p[4]) st.g = Number(p[4]);',
          '      return st;',
          '    }));',
          '    o[id] = Object.freeze({ id, i18nKey, tonicBassMidi: Number(bass), previewStepCount: Number(prev), steps });',
          '  }',
          '  return Object.freeze(o);',
          '})();',
        ].join('\n'));
      }
    }
  }
  const assertNoDelim = (label, values, ...delims) => {
    for (const v of values) {
      if (typeof v !== 'string') continue;
      for (const d of delims) {
        if (v.includes(d)) throw new Error(`browser-catalogs ${label} delimiter collision (${JSON.stringify(d)})`);
      }
    }
  };
  const assertPackedRefs = (label, block, tail, names) => {
    const declared = [...block.matchAll(/^(?:export\s+)?(?:const|let|function)\s+([A-Za-z_$][\w$]*)\b/gm)].map((m) => m[1]);
    const missing = declared.filter((id) => !names.includes(id) && new RegExp(`\\b${id}\\b`).test(tail));
    if (missing.length) {
      throw new Error(`browser-catalogs ${label} pack omitted referenced symbol(s): ${missing.join(', ')}`);
    }
  };
  const assertExportParity = (label, srcSlice, expectedExports) => {
    const found = [...srcSlice.matchAll(/^export\s+(?:const|let|function)\s+([A-Za-z_$][\w$]*)\b/gm)].map((m) => m[1]);
    const missing = found.filter((id) => !expectedExports.includes(id));
    if (missing.length) {
      throw new Error(`browser-catalogs ${label} omitted exported symbol(s): ${missing.join(', ')}`);
    }
  };
  const splitStaticTemplate = (body) => {
    if (body.includes('\\')) return null;
    const parts = [];
    let i = 0;
    let litStart = 0;
    while (i < body.length) {
      if (body[i] === '$' && body[i + 1] === '{') {
        if (i > litStart) parts.push({ interp: false, text: body.slice(litStart, i) });
        let depth = 1;
        let j = i + 2;
        while (j < body.length && depth > 0) {
          if (body[j] === '{') depth += 1;
          else if (body[j] === '}') depth -= 1;
          j += 1;
        }
        if (depth !== 0) return null;
        parts.push({ interp: true, text: body.slice(i + 2, j - 1) });
        i = j;
        litStart = j;
      } else {
        i += 1;
      }
    }
    if (litStart < body.length) parts.push({ interp: false, text: body.slice(litStart) });
    return parts;
  };
  const metaPath = path.join(ROOT_DIR, 'packages/theme-engine/src/presets-meta.ts');
  if (fs.existsSync(metaPath)) {
    const res = await build({
      entryPoints: [metaPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    if (Array.isArray(mod.THEME_PRESETS) && mod.THEME_PRESETS.length > 0) {
      const allowedPresetKeys = new Set(['id', 'name', 'zhName', 'description', 'mode', 'school', 'beamPaletteId', 'seed', 'adaptive', 'seeds', 'flat']);
      const allowedSeedKeys = new Set(['mode', 'surfaceHue', 'surfaceChroma', 'baseL', 'stepDeltaL', 'accentHue', 'accentChroma', 'warmth', 'contrast', 'radiusScale', 'fontWeightScale', 'accentL', 'inkWarmth']);
      for (const p of mod.THEME_PRESETS) {
        const extraP = Object.keys(p).filter((k) => !allowedPresetKeys.has(k));
        if (extraP.length) throw new Error(`browser-catalogs presets-meta.ts unexpected preset key(s) on ${p.id}: ${extraP.join(', ')}`);
        for (const s of [p.seed, p.seeds?.light, p.seeds?.dark].filter(Boolean)) {
          const extraS = Object.keys(s).filter((k) => !allowedSeedKeys.has(k));
          if (extraS.length) throw new Error(`browser-catalogs presets-meta.ts unexpected seed key(s) on ${p.id}: ${extraS.join(', ')}`);
          if ((s.radiusScale ?? 1) !== 1 || (s.fontWeightScale ?? 1) !== 1) throw new Error(`browser-catalogs presets-meta.ts non-unit radiusScale/fontWeightScale on ${p.id}`);
        }
        if (p.seeds && (p.mode !== 'light' || JSON.stringify(p.seeds.light) !== JSON.stringify(p.seed))) {
          throw new Error(`browser-catalogs presets-meta.ts adaptive preset ${p.id} must use light default matching seeds.light`);
        }
        assertNoDelim(`presets-meta.ts (${p.id})`, [p.id, p.name, p.zhName, p.description, p.school, p.beamPaletteId], SEP, '\x1e');
      }
      const encSeed = (s) => [s.surfaceHue, s.surfaceChroma, s.baseL, s.stepDeltaL, s.accentHue, s.accentChroma, s.warmth, s.contrast, s.accentL ?? '', s.inkWarmth ?? ''].join(',');
      const rows = mod.THEME_PRESETS.map((p) => [
        p.id, p.name, p.zhName, p.description, p.mode === 'dark' ? '1' : '0', p.school, p.beamPaletteId,
        p.flat ? '1' : '', encSeed(p.seed), p.seeds?.dark ? encSeed(p.seeds.dark) : '',
      ].join('\x1e'));
      const rawRows = rows.join(SEP);
      const packed = packLosslessString(rawRows, { maxEntries: 380, maxLen: 30 });
      const expr = packed.dict
        ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f')`
        : `${JSON.stringify(rawRows)}.split('\\x1f')`;
      out.set(metaPath, [
        "import { __u } from 'oasis:unpack';",
        'export const THEME_PRESETS = /* @__PURE__ */ Object.freeze((() => {',
        "  const ds = (r, mode) => { const v = r.split(','), o = { mode, surfaceHue: +v[0], surfaceChroma: +v[1], baseL: +v[2], stepDeltaL: +v[3], accentHue: +v[4], accentChroma: +v[5], warmth: +v[6], contrast: +v[7], radiusScale: 1, fontWeightScale: 1 }; if (v[8]) o.accentL = +v[8]; if (v[9]) o.inkWarmth = +v[9]; return Object.freeze(o); };",
        `  return (${expr}).map((row) => {`,
        "    const [id, name, zhName, description, m, school, beamPaletteId, fl, s0, sd] = row.split('\\x1e');",
        "    const mode = m === '1' ? 'dark' : 'light'; const seed = ds(s0, mode);",
        '    const p = { id, name, zhName, description, mode, school, beamPaletteId, seed };',
        "    if (sd) { p.adaptive = true; p.seeds = Object.freeze({ light: seed, dark: ds(sd, 'dark') }); }",
        "    if (fl) p.flat = true;",
        '    return Object.freeze(p);',
        '  });',
        '})());',
        'export const THEME_PRESET_IDS = /* @__PURE__ */ Object.freeze(THEME_PRESETS.map((p) => p.id));',
        'export const THEME_PRESET_MAP = /* @__PURE__ */ Object.freeze(Object.fromEntries(THEME_PRESETS.map((p) => [p.id, p])));',
        'export const PRESET_SEEDS = /* @__PURE__ */ Object.freeze(Object.fromEntries(THEME_PRESETS.map((p) => [p.id, p.seed])));',
        "export const isThemePresetId = (id) => typeof id === 'string' && Object.hasOwn(THEME_PRESET_MAP, id);",
        'export const getThemePreset = (id) => (isThemePresetId(id) ? THEME_PRESET_MAP[id] : THEME_PRESET_MAP.atelier);',
        'export const listThemePresets = () => THEME_PRESETS;',
      ].join('\n'));
    }
  }
  const studioStylesPath = path.join(ROOT_DIR, 'packages/studio-ui/src/styles.ts');
  if (fs.existsSync(studioStylesPath)) {
    const res = await build({
      entryPoints: [studioStylesPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const coreCss = typeof mod.STUDIO_CORE_STYLES === 'string' ? mod.STUDIO_CORE_STYLES : mod.STUDIO_STYLES;
    if (typeof coreCss === 'string' && coreCss.length > 0) {
      const { code } = await transform(coreCss, { loader: 'css', minify: true, target: ['chrome126'] });
      const minCss = code.trim();
      const packed = packLosslessString(minCss, { maxEntries: 620, maxLen: 30, minCount: 2, minGain: 6, splitSep: '' });
      const expr = packed.dict
        ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`
        : JSON.stringify(minCss);
      const hasSplit = typeof mod.STUDIO_CORE_STYLES === 'string';
      out.set(studioStylesPath, [
        "import { __u } from 'oasis:unpack';",
        ...(hasSplit ? ["import { SCENE_PICKER_STYLES } from './styles-scenes.js';"] : []),
        `export const STUDIO_CORE_STYLES = /* @__PURE__ */ (${expr});`,
        `export const STUDIO_STYLES = /* @__PURE__ */ (STUDIO_CORE_STYLES${hasSplit ? ' + SCENE_PICKER_STYLES' : ''});`,
        'export const STUDIO_CSS = STUDIO_STYLES;',
      ].join('\n'));
    }
  }
  const packTsStaticTemplates = async (rel, constNames, minifyCss = false) => {
    const abs = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(abs)) return;
    let src = fs.readFileSync(abs, 'utf8');
    let changed = false;
    let usedUnpack = false;
    for (const name of constNames) {
      const re = new RegExp(`((?:export\\s+)?const\\s+${name}\\s*=\\s*)\`([\\s\\S]*?)\`;`);
      const m = re.exec(src);
      if (!m) continue;
      const parts = splitStaticTemplate(m[2]);
      if (!parts) continue;
      const exprs = [];
      let localChanged = false;
      for (const item of parts) {
        if (item.interp) {
          exprs.push(`(${item.text})`);
          continue;
        }
        let part = item.text;
        if (minifyCss && part.trim().length > 0) {
          const opens = (part.match(/\{/g) || []).length;
          const closes = (part.match(/\}/g) || []).length;
          if (opens === closes && opens > 0) {
            try {
              const min = (await transform(part, { loader: 'css', minify: true, target: ['chrome126'] })).code.trim();
              if (min.length < part.length) {
                part = min;
                localChanged = true;
              }
            } catch {}
          }
        }
        if (part.length >= 450) {
          const packed = packLosslessString(part, { maxEntries: 240, maxLen: 30, minCount: 2, minGain: 6, splitSep: '' });
          if (packed.dict) {
            exprs.push(`__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`);
            localChanged = true;
            usedUnpack = true;
          } else {
            exprs.push(JSON.stringify(part));
          }
        } else {
          exprs.push(JSON.stringify(part));
        }
      }
      if (localChanged) {
        src = src.slice(0, m.index) + `${m[1]}/* @__PURE__ */ (${exprs.join(' + ')});` + src.slice(m.index + m[0].length);
        changed = true;
      }
    }
    if (changed) out.set(abs, usedUnpack ? `import { __u } from 'oasis:unpack';\n${src}` : src);
  };
  await packTsStaticTemplates('packages/studio-ui/src/styles-scenes.ts', ['SCENE_PICKER_STYLES'], true);
  // Share one cross-module LZ77 dictionary across all stage-ui-only CSS templates.
  const stageCssSpecs = [
    ['packages/stage-ui/src/shadow-theme.ts', ['SHADOW_POLARITY_CSS']],
    ['packages/stage-ui/src/modules/scene-popover-styles.ts', ['POPOVER_CSS']],
    ['packages/stage-ui/src/modules/footer-hud-styles.ts', ['HUD_CSS', 'CTX_POP_CSS']],
    ['packages/stage-ui/src/modules/command-palette-view.tsx', ['COMMAND_PALETTE_CSS']],
    ['packages/stage-ui/src/modules/overview-panel-views.tsx', ['OVERVIEW_CSS', 'PIN_BTN_CSS']],
  ];
  const stageChunks = [];
  const stageEdits = [];
  for (const [rel, names] of stageCssSpecs) {
    const abs = path.join(ROOT_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    let src = fs.readFileSync(abs, 'utf8');
    let fileUsed = false;
    for (const name of names) {
      const re = new RegExp(`((?:export\\s+)?const\\s+${name}\\s*=\\s*)\`([\\s\\S]*?)\`;`);
      const m = re.exec(src);
      if (!m) continue;
      const parts = splitStaticTemplate(m[2]);
      if (!parts) continue;
      const exprs = [];
      let localUsed = false;
      for (const item of parts) {
        if (item.interp) { exprs.push(`(${item.text})`); continue; }
        let part = item.text;
        const opens = (part.match(/\{/g) || []).length, closes = (part.match(/\}/g) || []).length;
        if (opens === closes && opens > 0) {
          try { const min = (await transform(part, { loader: 'css', minify: true, target: ['chrome126'] })).code.trim(); if (min.length < part.length) part = min; } catch {}
        }
        if (part.length >= 160 && !part.includes(SEP)) {
          const idx = stageChunks.length;
          stageChunks.push(part);
          exprs.push(`__SC[${idx}]!`);
          localUsed = true;
        } else {
          exprs.push(JSON.stringify(part));
        }
      }
      if (localUsed) {
        src = src.slice(0, m.index) + `${m[1]}/* @__PURE__ */ (${exprs.join(' + ')});` + src.slice(m.index + m[0].length);
        fileUsed = true;
      }
    }
    if (fileUsed) stageEdits.push([abs, `import { __SC } from 'oasis:stage-css';\n${src}`]);
  }
  if (stageChunks.length > 0) {
    const sp = packLosslessString(stageChunks.join(SEP), { maxEntries: 420, maxLen: 30 });
    if (sp.dict) {
      out.set('oasis:stage-css', `import { __u } from 'oasis:unpack';\nexport const __SC = /* @__PURE__ */ __u(${JSON.stringify(sp.data)},${JSON.stringify(sp.dict)}).split('\\x1f');`);
      for (const [abs, code] of stageEdits) out.set(abs, code);
    }
  }
  await packTsStaticTemplates('packages/sensory-engine/src/perimeter-ring.ts', ['PERIMETER_RING_CSS'], true);
  await packTsStaticTemplates('packages/sensory-engine/src/living-stage-dom.ts', ['LIVING_STAGE_BASE_CSS'], true);
  await packTsStaticTemplates('packages/sensory-engine/src/living-stage-play.ts', ['STAGE_PLAY_CSS'], true);
  await packTsStaticTemplates('packages/sensory-engine/src/sidebar-beam.ts', ['SIDEBAR_BEAM_STATIC_CSS'], true);
  await packTsStaticTemplates('packages/sensory-engine/src/webgl-border-beam-shaders.ts', ['BEAM_FRAG_SRC'], false);
  await packTsStaticTemplates('packages/theme-engine/src/host-css-layers.ts', ['THEME_DIFF_AND_DIALOG_CSS'], false);
  const cssCompPath = path.join(ROOT_DIR, 'packages/theme-engine/src/css-compiler.ts');
  if (fs.existsSync(cssCompPath)) {
    let src = fs.readFileSync(cssCompPath, 'utf8');
    const names = ['THEME_BASE_CSS', 'THEME_CARDS_CSS', 'THEME_SYNTAX_CSS'];
    const parts = [];
    let okAll = true;
    for (const name of names) {
      const m = new RegExp(`const\\s+${name}\\s*=\\s*\`([\\s\\S]*?)\`;`).exec(src);
      if (!m || m[1].includes('${') || m[1].includes('\\') || m[1].includes(SEP)) { okAll = false; break; }
      parts.push({ name, body: m[1], full: m[0] });
    }
    if (okAll) {
      const packed = packLosslessString(parts.map((p) => p.body).join(SEP), { maxEntries: 360, maxLen: 30 });
      if (packed.dict) {
        src = src.replace(parts[0].full, () => `const __TCSS = /* @__PURE__ */ (() => __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f'))();\nconst THEME_BASE_CSS = /* @__PURE__ */ (() => __TCSS[0]!)();`);
        src = src.replace(parts[1].full, () => 'const THEME_CARDS_CSS = /* @__PURE__ */ (() => __TCSS[1]!)();');
        src = src.replace(parts[2].full, () => 'const THEME_SYNTAX_CSS = /* @__PURE__ */ (() => __TCSS[2]!)();');
        out.set(cssCompPath, `import { __u } from 'oasis:unpack';\n${src}`);
      }
    }
  }
  const vecCompPath = path.join(ROOT_DIR, 'packages/sensory-engine/src/vector-companions.ts');
  if (fs.existsSync(vecCompPath)) {
    const src = fs.readFileSync(vecCompPath, 'utf8');
    const qm = /const QUIPS:[\s\S]*?= \{[\s\S]*?\n\};/.exec(src);
    if (qm) {
      const moodsMatch = /const MOODS\s*=\s*'([^']+)'\.split\(' '\)/.exec(src);
      if (!moodsMatch) throw new Error('browser-catalogs vector-companions.ts missing MOODS declaration');
      assertPackedRefs('vector-companions.ts', qm[0], src.slice(0, qm.index) + src.slice(qm.index + qm[0].length), ['QUIPS']);
      const res = await build({
        entryPoints: [vecCompPath], bundle: true, write: false,
        format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
      });
      const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
      const ids = mod.VECTOR_COMPANION_IDS;
      const moods = moodsMatch[1].split(' ');
      if (Array.isArray(ids) && typeof mod.getVectorCompanionQuipPool === 'function') {
        const rows = [];
        for (const id of ids) {
          for (const lang of ['en', 'zh-CN']) {
            const pools = moods.map((m) => {
              const items = mod.getVectorCompanionQuipPool(id, m, lang);
              assertNoDelim(`vector-companions.ts (${id}/${m}/${lang})`, items, SEP, '|', ';');
              return items.join('|');
            });
            rows.push(pools.join(';'));
          }
        }
        const packed = packLosslessString(rows.join(SEP), { maxEntries: 220, maxLen: 26 });
        if (packed.dict) {
          const replacement = `const QUIPS: Readonly<Record<VectorCompanionId, readonly [string, string]>> = /* @__PURE__ */ (() => {\n  const I = ${JSON.stringify(ids)}, R = __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f'), o: Record<string, readonly [string, string]> = {};\n  for (let i = 0; i < I.length; i++) o[I[i]!] = [R[i * 2]!, R[i * 2 + 1]!];\n  return o as Readonly<Record<VectorCompanionId, readonly [string, string]>>;\n})();`;
          out.set(vecCompPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, qm.index)}${replacement}${src.slice(qm.index + qm[0].length)}`);
        }
      }
    }
  }
  const presetSynPath = path.join(ROOT_DIR, 'packages/theme-engine/src/preset-syntax.ts');
  if (fs.existsSync(presetSynPath)) {
    let src = fs.readFileSync(presetSynPath, 'utf8');
    const res = await build({
      entryPoints: [presetSynPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const cssKeys = ['THEME_EDITORIAL_CSS', 'THEME_FLAT_CSS', 'THEME_HAIRLINE_CSS', 'THEME_FRAMED_CSS', 'THEME_SPATIAL_GLASS_CSS', 'THEME_SPATIAL_FLAT_CSS'];
    if (cssKeys.every((k) => typeof mod[k] === 'string')) {
      const idx = src.indexOf('/**\n * Editorial Markdown');
      const dStart = src.indexOf('const CURATED_DARK:');
      const dEnd = src.indexOf('\nconst MATERIAL_SYN_IDS');
      if (idx <= 0) throw new Error('browser-catalogs preset-syntax.ts missing Editorial Markdown slice marker');
      assertExportParity('preset-syntax.ts', src.slice(idx), cssKeys);
      let prefix = src.slice(0, idx);
      if (dStart > 0 && dEnd > dStart && dEnd < idx) {
        const synBlock = src.slice(dStart, dEnd);
        assertPackedRefs('preset-syntax.ts (curated)', synBlock, src.slice(0, dStart) + src.slice(dEnd), ['CURATED_DARK', 'CURATED_LIGHT']);
        const synFn = "const syn=(s)=>{const p=s.split(',');return p.join(',');};";
        const rawBlock = synBlock.replace(/:\s*Readonly<Record<string,\s*SyntaxTokens>>/g, '');
        const cMod = await import('data:text/javascript;base64,' + Buffer.from(`${synFn}\n${rawBlock}\nexport { CURATED_DARK, CURATED_LIGHT };`).toString('base64'));
        const encodeMap = (m) => Object.entries(m).map(([k, v]) => {
          assertNoDelim(`preset-syntax.ts (${k})`, [k], SEP, ';', ':');
          assertNoDelim(`preset-syntax.ts (${k})`, [v], SEP, ';');
          return `${k}:${v}`;
        }).join(';');
        const synBlobs = [encodeMap(cMod.CURATED_DARK), encodeMap(cMod.CURATED_LIGHT)];
        const synPacked = packLosslessString(synBlobs.join(SEP), { maxEntries: 200, maxLen: 26 });
        const synArrExpr = synPacked.dict
          ? `/* @__PURE__ */ (() => __u(${JSON.stringify(synPacked.data)},${JSON.stringify(synPacked.dict)}).split('\\x1f'))()`
          : `/* @__PURE__ */ (() => ${JSON.stringify(synBlobs.join(SEP))}.split('\\x1f'))()`;
        const unpackCurated = [
          `const __SYN = ${synArrExpr};`,
          "const __synMap = (raw: string): Readonly<Record<string, SyntaxTokens>> => Object.fromEntries(raw.split(';').map((e) => { const i = e.indexOf(':'); return [e.slice(0, i), syn(e.slice(i + 1))]; }));",
          'const CURATED_DARK: Readonly<Record<string, SyntaxTokens>> = /* @__PURE__ */ (() => __synMap(__SYN[0]!))();',
          'const CURATED_LIGHT: Readonly<Record<string, SyntaxTokens>> = /* @__PURE__ */ (() => __synMap(__SYN[1]!))();',
        ].join('\n');
        prefix = prefix.slice(0, dStart) + unpackCurated + prefix.slice(dEnd);
      }
      const cssBlobs = cssKeys.map((k) => mod[k]);
      assertNoDelim('preset-syntax.ts (host css)', cssBlobs, SEP);
      const cssPacked = packLosslessString(cssBlobs.join(SEP), { maxEntries: 380, maxLen: 30 });
      if (cssPacked.dict) {
        out.set(presetSynPath, [
          "import { __u } from 'oasis:unpack';",
          prefix,
          `const __CSS = /* @__PURE__ */ (() => __u(${JSON.stringify(cssPacked.data)},${JSON.stringify(cssPacked.dict)}).split('\\x1f'))();`,
          ...cssKeys.map((k, i) => `export const ${k} = /* @__PURE__ */ (() => __CSS[${i}]!)();`),
        ].join('\n'));
      }
    }
  }
  const typoPath = path.join(ROOT_DIR, 'packages/theme-engine/src/typography.ts');
  if (fs.existsSync(typoPath)) {
    let src = fs.readFileSync(typoPath, 'utf8');
    const sIdx = src.indexOf("const NO_ICO = '");
    const eIdx = src.indexOf('\nexport function compileTypographyRules(');
    if (sIdx > 0 && eIdx > sIdx) {
      const block = src.slice(sIdx, eIdx);
      const tail = src.slice(eIdx);
      const names = [
        'CODE_SURFACES', 'CODE_DESCENDANTS', 'UI_LIGATURE_SURFACES',
        'COMMENT_ITALIC_SEL', 'KEYWORD_ITALIC_SEL', 'THOUGHT_CURSIVE_SEL', 'THOUGHT_CURSIVE_INNER_SEL',
      ];
      assertPackedRefs('typography.ts', block, tail, names);
      const evalCode = `${block}\nexport { ${names.join(', ')} };`;
      const mod = await import('data:text/javascript;base64,' + Buffer.from(evalCode).toString('base64'));
      const vals = names.map((n) => mod[n]);
      if (vals.every((v) => typeof v === 'string' && !v.includes(SEP))) {
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 160, maxLen: 26 });
        if (packed.dict) {
          const decls = [
            `const __TY = /* @__PURE__ */ __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f');`,
            ...names.map((n, i) => `const ${n} = __TY[${i}]!;`),
          ].join('\n');
          out.set(typoPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, sIdx)}${decls}${tail}`);
        }
      }
    }
  }
  const bandQuipsPath = path.join(ROOT_DIR, 'packages/sensory-engine/src/band-quips.ts');
  if (fs.existsSync(bandQuipsPath)) {
    const src = fs.readFileSync(bandQuipsPath, 'utf8');
    const sIdx = src.indexOf('const BANTER_EN = (');
    const eIdx = src.indexOf('\nexport const isBandZhLocale');
    if (sIdx > 0 && eIdx > sIdx) {
      const block = src.slice(sIdx, eIdx);
      const tail = src.slice(eIdx);
      const names = ['BANTER_EN', 'BANTER_ZH', 'BANTER_ZH_TW', 'QUIPS_EN', 'QUIPS_ZH', 'QUIPS_ZH_TW'];
      assertPackedRefs('band-quips.ts', block, tail, names);
      const evalCode = `${block}\nexport { ${names.join(', ')} };`;
      const mod = await import('data:text/javascript;base64,' + Buffer.from(evalCode).toString('base64'));
      const vals = names.map((n) => {
        if (!Array.isArray(mod[n])) return null;
        assertNoDelim(`band-quips.ts (${n})`, mod[n], SEP, ';');
        return mod[n].join(';');
      });
      if (vals.every((v) => typeof v === 'string' && !v.includes(SEP))) {
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 180, maxLen: 26 });
        if (packed.dict) {
          const decls = [
            `const __BQ = /* @__PURE__ */ __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f');`,
            ...names.map((n, i) => `const ${n} = __BQ[${i}]!.split(';');`),
          ].join('\n');
          out.set(bandQuipsPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, sIdx)}${decls}${src.slice(eIdx)}`);
        }
      }
    }
  }
  const microPath = path.join(ROOT_DIR, 'packages/studio-ui/src/components/pet-quips-micro-studio.ts');
  if (fs.existsSync(microPath)) {
    const src = fs.readFileSync(microPath, 'utf8');
    const sIdx = src.indexOf('const MICRO_GESTURE_TEXT:');
    const eIdx = src.indexOf('\nexport function stageHint(');
    if (sIdx > 0 && eIdx > sIdx) {
      const slice = src.slice(sIdx, eIdx);
      assertPackedRefs('pet-quips-micro-studio.ts', slice, src.slice(0, sIdx) + src.slice(eIdx), ['MICRO_GESTURE_TEXT']);
      const rawBlock = slice.replace(/:\s*Readonly<Record<string,\s*readonly\s*\[string,\s*string\]>>/, '');
      const mod = await import('data:text/javascript;base64,' + Buffer.from(`${rawBlock}\nexport { MICRO_GESTURE_TEXT };`).toString('base64'));
      const rec = mod.MICRO_GESTURE_TEXT;
      if (rec && typeof rec === 'object') {
        const ks = Object.keys(rec);
        const vals = [];
        for (const k of ks) vals.push(k, rec[k][0], rec[k][1]);
        assertNoDelim('pet-quips-micro-studio.ts', vals, SEP);
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 180, maxLen: 26 });
        if (packed.dict) {
          const repl = [
            'const MICRO_GESTURE_TEXT: Readonly<Record<string, readonly [string, string]>> = /* @__PURE__ */ (() => {',
            `  const V = __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f'), o: Record<string, readonly [string, string]> = {};`,
            '  for (let i = 0; i < V.length; i += 3) o[V[i]!] = [V[i + 1]!, V[i + 2]!];',
            '  return o;',
            '})();',
          ].join('\n');
          out.set(microPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, sIdx)}${repl}${src.slice(eIdx)}`);
        }
      }
    }
  }
  const themeDescPath = path.join(ROOT_DIR, 'packages/studio-ui/src/components/theme-descriptions.ts');
  if (fs.existsSync(themeDescPath)) {
    const src = fs.readFileSync(themeDescPath, 'utf8');
    const sIdx = src.indexOf('const ZH_CN_THEME_DESCS:');
    const eIdx = src.indexOf('\nexport function resolveLocalizedThemeDescription(');
    if (sIdx > 0 && eIdx > sIdx) {
      const slice = src.slice(sIdx, eIdx);
      assertPackedRefs('theme-descriptions.ts', slice, src.slice(0, sIdx) + src.slice(eIdx), ['ZH_CN_THEME_DESCS']);
      const rawBlock = slice.replace(/:\s*Readonly<Record<ThemePresetId,\s*string>>/, '');
      const mod = await import('data:text/javascript;base64,' + Buffer.from(`${rawBlock}\nexport { ZH_CN_THEME_DESCS };`).toString('base64'));
      const rec = mod.ZH_CN_THEME_DESCS;
      if (rec && typeof rec === 'object') {
        const ks = Object.keys(rec);
        const vals = ks.map((k) => rec[k]);
        assertNoDelim('theme-descriptions.ts', [...ks, ...vals], SEP);
        const packed = packLosslessString(vals.join(SEP), { maxEntries: 160, maxLen: 26 });
        if (packed.dict) {
          const repl = [
            'const ZH_CN_THEME_DESCS: Readonly<Record<ThemePresetId, string>> = /* @__PURE__ */ Object.freeze((() => {',
            `  const K = ${JSON.stringify(ks)}, V = __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f'), o: Record<string, string> = {};`,
            '  for (let i = 0; i < K.length; i++) o[K[i]!] = V[i]!;',
            '  return o as Record<ThemePresetId, string>;',
            '})());',
          ].join('\n');
          out.set(themeDescPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, sIdx)}${repl}${src.slice(eIdx)}`);
        }
      }
    }
  }
  const typoPresetPath = path.join(ROOT_DIR, 'packages/theme-engine/src/typography-presets.ts');
  if (fs.existsSync(typoPresetPath)) {
    const src = fs.readFileSync(typoPresetPath, 'utf8');
    const res = await build({
      entryPoints: [typoPresetPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    const pStart = src.indexOf('export const TYPOGRAPHY_PRESETS:');
    const pEnd = src.indexOf('\nconst CJK_RANGE =');
    const fnStart = src.indexOf('\nexport function buildEditorialCjkFontFace(');
    if (pStart > 0 && pEnd > pStart && fnStart > pEnd && Array.isArray(mod.TYPOGRAPHY_PRESETS) && typeof mod.buildEditorialCjkFontFace === 'function') {
      assertExportParity('typography-presets.ts', src.slice(pStart), ['TYPOGRAPHY_PRESETS', 'buildEditorialCjkFontFace']);
      const allowedTpKeys = new Set(['id', 'name', 'zhName', 'description', 'uiFontFamily', 'monoFontFamily', 'italicFontFamily', 'fontFeatures', 'ligatures', 'italicComments', 'italicKeywords', 'fontThicken', 'editorialHeadings']);
      for (const p of mod.TYPOGRAPHY_PRESETS) {
        const extra = Object.keys(p).filter((k) => !allowedTpKeys.has(k));
        if (extra.length) throw new Error(`browser-catalogs typography-presets.ts unexpected key(s) on ${p.id}: ${extra.join(', ')}`);
      }
      const rows = mod.TYPOGRAPHY_PRESETS.map((p) => {
        const bits = (p.ligatures ? 1 : 0) | (p.italicComments ? 2 : 0) | (p.italicKeywords ? 4 : 0) | (p.fontThicken ? 8 : 0) | (p.editorialHeadings ? 16 : 0);
        const cols = [p.id, p.name, p.zhName, p.description, p.uiFontFamily ?? '', p.monoFontFamily, p.italicFontFamily, p.fontFeatures, String(bits)];
        assertNoDelim(`typography-presets.ts (${p.id})`, cols, SEP, '\x1e');
        return cols.join('\x1e');
      });
      const tpPacked = packLosslessString(rows.join(SEP), { maxEntries: 200, maxLen: 26 });
      const ffRaw = mod.buildEditorialCjkFontFace();
      const ffPacked = packLosslessString(ffRaw, { maxEntries: 200, maxLen: 30 });
      if (tpPacked.dict && ffPacked.dict) {
        const tpRepl = [
          'export const TYPOGRAPHY_PRESETS: readonly TypographyPreset[] = /* @__PURE__ */ Object.freeze((() => {',
          `  return __u(${JSON.stringify(tpPacked.data)},${JSON.stringify(tpPacked.dict)}).split('\\x1f').map((r) => {`,
          "    const [id, name, zhName, description, ui, mono, ital, ff, bStr] = r.split('\\x1e');",
          '    const b = Number(bStr);',
          '    const o: Record<string, unknown> = { id, name, zhName, description, monoFontFamily: mono, italicFontFamily: ital, fontFeatures: ff, ligatures: Boolean(b & 1), italicComments: Boolean(b & 2), italicKeywords: Boolean(b & 4), fontThicken: Boolean(b & 8) };',
          '    if (ui) o.uiFontFamily = ui;',
          '    if (b & 16) o.editorialHeadings = true;',
          '    return Object.freeze(o) as unknown as TypographyPreset;',
          '  });',
          '})());',
        ].join('\n');
        const ffRepl = [
          `const __CJK_FF = /* @__PURE__ */ (() => __u(${JSON.stringify(ffPacked.data)},${JSON.stringify(ffPacked.dict)}))();`,
          'export function buildEditorialCjkFontFace(): string { return __CJK_FF; }',
        ].join('\n');
        out.set(typoPresetPath, `import { __u } from 'oasis:unpack';\n${src.slice(0, pStart)}${tpRepl}\n${ffRepl}\n`);
      }
    }
  }
  const zhTwUtilPath = path.join(ROOT_DIR, 'packages/i18n/src/zh-tw.ts');
  if (fs.existsSync(zhTwUtilPath)) {
    const src = fs.readFileSync(zhTwUtilPath, 'utf8');
    const pm = /const ZH_TW_PHRASE_DATA = '([^']+)';/.exec(src);
    const cm = /const ZH_TW_CHAR_PAIRS = '([^']+)';/.exec(src);
    if (pm && cm) {
      assertNoDelim('zh-tw.ts', [pm[1], cm[1]], SEP);
      const packed = packLosslessString(`${pm[1]}${SEP}${cm[1]}`, { maxEntries: 180, maxLen: 26 });
      if (packed.dict) {
        let next = src.replace(pm[0], () => `const __ZHTW = /* @__PURE__ */ (() => __u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)}).split('\\x1f'))();\nconst ZH_TW_PHRASE_DATA = __ZHTW[0]!;`);
        next = next.replace(cm[0], () => 'const ZH_TW_CHAR_PAIRS = __ZHTW[1]!;');
        out.set(zhTwUtilPath, `import { __u } from 'oasis:unpack';\n${next}`);
      }
    }
  }
  return out;
}

export async function browserCatalogs() {
  const result = await build({
    entryPoints: [path.join(dir, 'index.ts')], bundle: true, write: false,
    format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64');
  const { MESSAGE_CATALOGS: catalogs } = await import(url);
  const modules = new Map();
  const extraModules = await buildPackedLabelModules(Object.keys(catalogs));
  const enOasisPacked = buildPackedEnOasisModule(catalogs.en.oasis);
  if (enOasisPacked) modules.set(path.join(dir, 'keys.ts'), enOasisPacked);
  // The same host status patterns occur in every translation. Ship their
  // sources once, with no extra parser or decompressor in the renderer.
  const sources = [...new Set(Object.values(catalogs).flatMap(c => c.patterns.map(([source]) => source)))];
  const patLocales = Object.keys(catalogs);
  const patCanPack = !sources.some((s) => s.includes(SEP))
    && patLocales.every((loc) => catalogs[loc].patterns.every(([, ...rest]) => rest.every((v) => v !== undefined)));
  const patRows = patCanPack
    ? patLocales.map((loc) =>
      catalogs[loc].patterns.map(([source, ...rest]) => {
        const enc = rest.map((v) => (typeof v === 'string' && !v.startsWith('\x1c') ? v : `\x1c${JSON.stringify(v)}`));
        return `${sources.indexOf(source)}\x1e${enc.join('\x1e')}`;
      }).join('\x1d'),
    )
    : [];
  if (patCanPack && !patRows.some((r) => r.includes(SEP))) {
    const srcP = packLosslessString(sources.join(SEP), { maxEntries: 120, maxLen: 24 });
    const patP = packLosslessString(patRows.join(SEP), { maxEntries: 220, maxLen: 24 });
    const srcExpr = srcP.dict ? `__u(${JSON.stringify(srcP.data)},${JSON.stringify(srcP.dict)}).split('\\x1f')` : `${JSON.stringify(srcP.data)}.split('\\x1f')`;
    const patExpr = patP.dict ? `__u(${JSON.stringify(patP.data)},${JSON.stringify(patP.dict)}).split('\\x1f')` : `${JSON.stringify(patP.data)}.split('\\x1f')`;
    modules.set(path.join(dir, 'patterns.ts'), [
      "import { __u } from 'oasis:unpack';",
      'export const LOCALE_PATTERNS = /* @__PURE__ */ (() => {',
      `  const S = ${srcExpr}, L = ${JSON.stringify(patLocales)}, P = ${patExpr}, o = {};`,
      '  for (let i = 0; i < L.length; i++) {',
      "    o[L[i]] = Object.freeze(P[i] ? P[i].split('\\x1d').map((r) => { const a = r.split('\\x1e'); return [S[Number(a[0])], ...a.slice(1).map((x) => (x.charCodeAt(0) === 28 ? JSON.parse(x.slice(1)) : x))]; }) : []);",
      '  }',
      '  return Object.freeze(o);',
      '})();',
    ].join('\n'));
  } else {
    const patterns = Object.entries(catalogs).map(([locale, catalog]) => {
      const rows = catalog.patterns.map(([source, ...rest]) =>
        `[sources[${sources.indexOf(source)}],${rest.map(value => JSON.stringify(value)).join(',')}]`);
      return `${JSON.stringify(locale)}:Object.freeze([${rows.join(',')}])`;
    });
    modules.set(path.join(dir, 'patterns.ts'), `
      const sources = ${JSON.stringify(sources)};
      export const LOCALE_PATTERNS = Object.freeze({${patterns.join(',')}});
    `);
  }
  const hostEntries = Object.entries(catalogs.en.host);
  if (hostEntries.every(([k, v]) => k === v)) {
    const hostKeys = hostEntries.map(([k]) => k);
    let hostExpr = JSON.stringify(hostKeys);
    if (hostKeys.every((k) => !k.includes(SEP))) {
      const hp = packLosslessString(hostKeys.join(SEP), { maxEntries: 180, maxLen: 24 });
      hostExpr = hp.dict
        ? `__u(${JSON.stringify(hp.data)},${JSON.stringify(hp.dict)}).split('\\x1f')`
        : `${JSON.stringify(hp.data)}.split('\\x1f')`;
    }
    modules.set(path.join(dir, 'host-keys.ts'), [
      "import { __u } from 'oasis:unpack';",
      'export const EN_HOST_MESSAGES = /* @__PURE__ */ (() => {',
      `  const keys = ${hostExpr};`,
      '  const table = {};',
      '  for (let i = 0; i < keys.length; i++) table[keys[i]] = keys[i];',
      '  return Object.freeze(table);',
      '})();',
    ].join('\n'));
  }
  const twPath = path.join(ROOT_DIR, 'packages/i18n/src/zh-tw.ts');
  let twToZhTw = null;
  if (fs.existsSync(twPath)) {
    const res = await build({
      entryPoints: [twPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    twToZhTw = mod.toZhTw;
  }
  for (const [locale, { oasis, host }] of Object.entries(catalogs)) {
    if (locale === 'en') continue;
    if (locale === 'zh-TW') {
      if (typeof twToZhTw === 'function') {
        const cnOasis = catalogs['zh-CN'].oasis;
        const cnHost = catalogs['zh-CN'].host;
        const packDelta = (src, dst) => {
          const pairs = [];
          for (const [k, v] of Object.entries(dst)) {
            if (twToZhTw(src[k]) !== v) {
              if (k.includes(SEP) || k.includes('\x1e') || v.includes(SEP) || v.includes('\x1e')) {
                throw new Error(`browser-catalogs zh-TW.ts delimiter collision on key ${k}`);
              }
              pairs.push(`${k}\x1e${v}`);
            }
          }
          const raw = pairs.join(SEP);
          const p = packLosslessString(raw, { maxEntries: 120, maxLen: 24 });
          return p.dict ? `/* @__PURE__ */ __u(${JSON.stringify(p.data)},${JSON.stringify(p.dict)})` : JSON.stringify(p.data);
        };
        const oExpr = packDelta(cnOasis, oasis);
        const hExpr = packDelta(cnHost, host);
        modules.set(path.join(dir, 'zh-TW.ts'), [
          "import { __u } from 'oasis:unpack';",
          "import { convertRecordToZhTw } from '../zh-tw.js';",
          "import { ZH_CN_HOST, ZH_CN_OASIS } from './zh-CN.js';",
          "const d = (s) => { const o = {}; if (!s) return o; for (const p of s.split('\\x1f')) { const i = p.indexOf('\\x1e'); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); } return o; };",
          `export const ZH_TW_OASIS = /* @__PURE__ */ convertRecordToZhTw(ZH_CN_OASIS, /* @__PURE__ */ d(${oExpr}));`,
          `export const ZH_TW_HOST = /* @__PURE__ */ convertRecordToZhTw(ZH_CN_HOST, /* @__PURE__ */ d(${hExpr}));`,
        ].join('\n'));
      }
      continue;
    }
    const oasisRaw = encodeCompact(catalogs.en.oasis, packValues(catalogs.en.oasis, oasis, locale, 'Oasis'));
    const hostRaw = encodeCompact(catalogs.en.host, packValues(catalogs.en.host, host, locale, 'Host'));
    const oasisPacked = typeof oasisRaw === 'string' ? packLosslessString(oasisRaw, { maxEntries: 660, maxLen: 26 }) : { data: oasisRaw, dict: '' };
    const hostPacked = typeof hostRaw === 'string' ? packLosslessString(hostRaw, { maxEntries: 360, maxLen: 26 }) : { data: hostRaw, dict: '' };
    const name = locale.toUpperCase().replaceAll('-', '_');
    const oasisArgs = oasisPacked.dict ? `${JSON.stringify(oasisPacked.data)},${JSON.stringify(oasisPacked.dict)}` : JSON.stringify(oasisPacked.data);
    const hostArgs = hostPacked.dict ? `${JSON.stringify(hostPacked.data)},${JSON.stringify(hostPacked.dict)}` : JSON.stringify(hostPacked.data);
    modules.set(path.join(dir, locale + '.ts'), [
      "import { expand } from 'oasis:messages';",
      `export { ${name}_HOST } from './host/${locale}.js';`,
      `export const ${name}_OASIS = /* @__PURE__ */ expand(${oasisArgs});`,
    ].join('\n'));
    modules.set(path.join(dir, 'host', locale + '.ts'), [
      "import { expandHost } from 'oasis:host-messages';",
      `export const ${name}_HOST = /* @__PURE__ */ expandHost(${hostArgs});`,
    ].join('\n'));
  }
  flushPackCache();
  return {
    name: 'oasis-browser-catalogs',
    setup(builder) {
      builder.onResolve({ filter: /^oasis:(?:(?:host-)?messages|unpack|stage-css)$/ }, ({ path: p }) => ({ path: p, namespace: 'oasis' }));
      builder.onLoad({ filter: /^oasis:stage-css$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: extraModules.get('oasis:stage-css') || 'export const __SC = [];',
      }));
      builder.onLoad({ filter: /^oasis:unpack$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          const __A = ${JSON.stringify(LZ_ALPHA)};
          const __I = new Int8Array(128).fill(-1);
          for (let i = 0; i < __A.length; i++) __I[__A.charCodeAt(i)] = i;
          export function __u(raw, dict) {
            if (!dict) return raw;
            let o = '';
            for (let i = 0; i < raw.length; ) {
              if (raw[i] !== ${JSON.stringify(LZ_ESC)}) { o += raw[i++]; continue; }
              const n1 = raw[i + 1];
              if (n1 === ${JSON.stringify(LZ_ESC)}) { o += ${JSON.stringify(LZ_ESC)}; i += 2; continue; }
              let d, l;
              if (n1 === ' ') {
                d = (__I[raw.charCodeAt(i + 2)] * ${LZ_BASE} + __I[raw.charCodeAt(i + 3)]) * ${LZ_BASE} + __I[raw.charCodeAt(i + 4)] + 1;
                l = __I[raw.charCodeAt(i + 5)] + ${LZ_MIN_LEN};
                i += 6;
              } else {
                d = __I[raw.charCodeAt(i + 1)] * ${LZ_BASE} + __I[raw.charCodeAt(i + 2)] + 1;
                l = __I[raw.charCodeAt(i + 3)] + ${LZ_MIN_LEN};
                i += 4;
              }
              const p = o.length - d;
              if (l <= d) o += o.slice(p, p + l);
              else for (let k = 0; k < l; k++) o += o[p + k];
            }
            return o;
          }
        `,
      }));
      builder.onLoad({ filter: /^oasis:messages$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          import { __u } from 'oasis:unpack';
          import { EN_OASIS_MESSAGES } from './keys.js';
          export function fromRef(ref, keys, values, dict) {
            const raw = typeof values === 'string' && dict ? __u(values, dict) : values;
            const arr = typeof raw === 'string' ? raw.split('\\x1f') : raw;
            const table = {};
            for (let i = 0; i < keys.length; i++) {
              const k = keys[i], v = arr[i];
              table[k] = (v === 0 || v === '') ? ref[k] : v;
            }
            return Object.freeze(table);
          }
          let keys;
          export function expand(values, dict) {
            return fromRef(EN_OASIS_MESSAGES, keys || (keys = Object.keys(EN_OASIS_MESSAGES)), values, dict);
          }
        `,
      }));
      builder.onLoad({ filter: /^oasis:host-messages$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          import { EN_HOST_MESSAGES } from './host-keys.js';
          import { fromRef } from 'oasis:messages';
          let keys;
          export function expandHost(values, dict) {
            return fromRef(EN_HOST_MESSAGES, keys || (keys = Object.keys(EN_HOST_MESSAGES)), values, dict);
          }
        `,
      }));
      builder.onLoad({ filter: /[\\/]catalogs[\\/](?:host[\\/])?[^\\/]+\.ts$/ }, ({ path: file }) => {
        if (modules.has(file)) return { contents: modules.get(file), resolveDir: dir };
      });
      builder.onLoad({ filter: /[\\/](?:power-labels|general-labels|update-labels|piano-palettes-(?:dark|light)|piano-repertoire-[abc]|pet-quips-data|pet-quips-micro-studio|presets-meta|preset-syntax|theme-descriptions|typography-presets|css-compiler|host-css-layers|typography|sidebar-beam|perimeter-ring|living-stage-dom|living-stage-play|band-quips|webgl-border-beam-shaders|vector-companions|shadow-theme|scene-popover-styles|footer-hud-styles|command-palette-view|overview-panel-views|styles-scenes|styles)\.tsx?$|[\\/]i18n[\\/]src[\\/]zh-tw\.ts$/ }, ({ path: file }) => {
        if (extraModules.has(file)) {
          const loader = file.endsWith('.tsx')
            ? 'tsx'
            : /(?:pet-quips-micro-studio|preset-syntax|theme-descriptions|typography-presets|zh-tw|css-compiler|host-css-layers|typography|sidebar-beam|perimeter-ring|living-stage-dom|living-stage-play|band-quips|webgl-border-beam-shaders|vector-companions|shadow-theme|scene-popover-styles|footer-hud-styles|styles-scenes)\.ts$/.test(file)
              ? 'ts' : 'js';
          return { contents: extraModules.get(file), resolveDir: path.dirname(file), loader };
        }
      });
    },
  };
}
