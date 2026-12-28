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

function findUnusedPackTokens(str) {
  const used = new Set();
  for (let i = 0; i < str.length; i++) used.add(str.charCodeAt(i));
  const toks = [];
  for (let c = 0x21; c <= 0x7e; c++) {
    if (c === 0x22 || c === 0x5c || c === 0x27) continue; // skip " \ '
    if (!used.has(c)) toks.push(String.fromCharCode(c));
  }
  // Unused 2-byte UTF-8 Latin Extended-B + IPA + Greek + Cyrillic Supp/Armenian ranges for high-gain packing
  for (const [lo, hi] of [[0x0180, 0x02af], [0x0370, 0x03ff], [0x0500, 0x058f]]) {
    for (let c = lo; c <= hi; c++) {
      if (!used.has(c)) toks.push(String.fromCharCode(c));
    }
  }
  return toks;
}

/** Lossless build-time dictionary packer using unused 1/2-byte UTF-8 tokens; asserts bit-exact roundtrip. */
export function packLosslessString(raw, opts = {}) {
  const maxEntries = opts.maxEntries ?? 220;
  const maxLen = opts.maxLen ?? 24;
  const minCount = opts.minCount ?? 2;
  const minGain = opts.minGain ?? 3;
  const splitSep = opts.splitSep ?? SEP;
  if (typeof raw !== 'string' || raw.length < 400) return { data: raw, dict: '' };
  if (raw.includes(SEP) && splitSep !== SEP) return { data: raw, dict: '' };

  const cache = loadPackCache();
  const hashKey = createHash('sha256')
    .update(`${maxEntries}:${maxLen}:${minCount}:${minGain}:${splitSep}\0${raw}`)
    .digest('hex')
    .slice(0, 24);
  const cached = cache[hashKey];
  if (cached && typeof cached.data === 'string' && typeof cached.dict === 'string') {
    return cached;
  }

  const tokens = findUnusedPackTokens(raw);
  if (tokens.length === 0) return { data: raw, dict: '' };
  let cur = raw;
  const entries = [];
  for (const tok of tokens) {
    if (entries.length >= maxEntries) break;
    const tokBytes = Buffer.byteLength(tok, 'utf8');
    const freq = new Map();
    const parts = splitSep ? cur.split(splitSep) : [cur];
    const lens = splitSep
      ? [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]
      : [4, 6, 8, 10, 12, 16, 20, 26];
    for (const seg of parts) {
      if (seg.length < 2) continue;
      for (const len of lens) {
        if (len > maxLen || len > seg.length) break;
        for (let i = 0; i <= seg.length - len; i++) {
          const sub = seg.slice(i, i + len);
          if (sub.includes(SEP)) continue;
          freq.set(sub, (freq.get(sub) ?? 0) + 1);
        }
      }
    }
    let bestSub = '';
    let bestGain = minGain;
    for (const [sub, count] of freq) {
      if (count < minCount) continue;
      const bLen = Buffer.byteLength(sub, 'utf8');
      if (bLen <= tokBytes + 1) continue;
      if ((bLen - tokBytes) * count - (bLen + tokBytes + 1) <= bestGain) continue;
      const realCount = cur.split(sub).length - 1;
      if (realCount < minCount) continue;
      const gain = (bLen - tokBytes) * realCount - (bLen + tokBytes + 1);
      if (gain > bestGain) { bestGain = gain; bestSub = sub; }
    }
    if (!bestSub) break;
    cur = cur.split(bestSub).join(tok);
    entries.push(tok + bestSub);
  }
  if (entries.length === 0) return { data: raw, dict: '' };
  const dict = entries.join(SEP);
  // Build-time mathematical roundtrip proof
  let check = cur;
  for (let i = entries.length - 1; i >= 0; i--) check = check.split(entries[i][0]).join(entries[i].slice(1));
  if (check !== raw) throw new Error('Lossless catalog packer roundtrip mismatch');
  const out = { data: cur, dict };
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
  const packedKeysP = packLosslessString(packedKeys, { maxEntries: 120, maxLen: 20 });
  const packedValsP = packLosslessString(packedValsRaw, { maxEntries: 180, maxLen: 24 });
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
          "      const st = { n: p[0].split(',').map(Number), v: Number(p[1]) };",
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
  const metaPath = path.join(ROOT_DIR, 'packages/theme-engine/src/presets-meta.ts');
  if (fs.existsSync(metaPath)) {
    const res = await build({
      entryPoints: [metaPath], bundle: true, write: false,
      format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
    });
    const mod = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].contents).toString('base64'));
    if (Array.isArray(mod.THEME_PRESETS) && mod.THEME_PRESETS.length > 0) {
      const rawJson = JSON.stringify(mod.THEME_PRESETS);
      const packed = packLosslessString(rawJson, { maxEntries: 220, maxLen: 26, splitSep: '' });
      const expr = packed.dict
        ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`
        : JSON.stringify(rawJson);
      out.set(metaPath, [
        "import { __u } from 'oasis:unpack';",
        `export const THEME_PRESETS = /* @__PURE__ */ Object.freeze(JSON.parse(${expr}));`,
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
    if (typeof mod.STUDIO_STYLES === 'string' && mod.STUDIO_STYLES.length > 0) {
      const { code } = await transform(mod.STUDIO_STYLES, { loader: 'css', minify: true, target: ['chrome126'] });
      const minCss = code.trim();
      const packed = packLosslessString(minCss, { maxEntries: 380, maxLen: 28, minCount: 2, minGain: 6, splitSep: '' });
      const expr = packed.dict
        ? `__u(${JSON.stringify(packed.data)},${JSON.stringify(packed.dict)})`
        : JSON.stringify(minCss);
      out.set(studioStylesPath, [
        "import { __u } from 'oasis:unpack';",
        `export const STUDIO_STYLES = /* @__PURE__ */ ${expr};`,
        'export const STUDIO_CSS = STUDIO_STYLES;',
      ].join('\n'));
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
      const hp = packLosslessString(hostKeys.join(SEP), { maxEntries: 90, maxLen: 20 });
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
  for (const [locale, { oasis, host }] of Object.entries(catalogs)) {
    if (locale === 'en' || locale === 'zh-TW') continue;
    const oasisRaw = encodeCompact(catalogs.en.oasis, packValues(catalogs.en.oasis, oasis, locale, 'Oasis'));
    const hostRaw = encodeCompact(catalogs.en.host, packValues(catalogs.en.host, host, locale, 'Host'));
    const oasisPacked = typeof oasisRaw === 'string' ? packLosslessString(oasisRaw, { maxEntries: 380, maxLen: 24 }) : { data: oasisRaw, dict: '' };
    const hostPacked = typeof hostRaw === 'string' ? packLosslessString(hostRaw, { maxEntries: 240, maxLen: 24 }) : { data: hostRaw, dict: '' };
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
      builder.onResolve({ filter: /^oasis:(?:(?:host-)?messages|unpack)$/ }, ({ path: p }) => ({ path: p, namespace: 'oasis' }));
      builder.onLoad({ filter: /^oasis:unpack$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          export function __u(raw, dict) {
            if (!dict) return raw;
            const d = dict.split('\\x1f');
            let s = raw;
            for (let i = d.length - 1; i >= 0; i--) s = s.split(d[i][0]).join(d[i].slice(1));
            return s;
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
      builder.onLoad({ filter: /[\\/](?:power-labels|general-labels|update-labels|piano-palettes-(?:dark|light)|piano-repertoire-[ab]|pet-quips-data|presets-meta|styles)\.ts$/ }, ({ path: file }) => {
        if (extraModules.has(file)) return { contents: extraModules.get(file), resolveDir: path.dirname(file) };
      });
    },
  };
}
