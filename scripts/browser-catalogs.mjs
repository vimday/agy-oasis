import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const dir = fileURLToPath(new URL('../packages/i18n/src/catalogs', import.meta.url));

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
  // Unused 2-byte UTF-8 IPA Extension symbols (U+0250..U+02AF) for high-gain multi-byte locales
  for (let c = 0x0250; c <= 0x02af; c++) {
    if (!used.has(c)) toks.push(String.fromCharCode(c));
  }
  return toks;
}

/** Lossless build-time dictionary packer using unused 1/2-byte UTF-8 tokens; asserts bit-exact roundtrip. */
function packLosslessString(raw) {
  if (typeof raw !== 'string' || raw.length < 400) return { data: raw, dict: '' };
  const tokens = findUnusedPackTokens(raw);
  if (tokens.length === 0) return { data: raw, dict: '' };
  let cur = raw;
  const entries = [];
  for (const tok of tokens) {
    if (entries.length >= 64) break;
    const tokBytes = Buffer.byteLength(tok, 'utf8');
    const freq = new Map();
    const parts = cur.split(SEP);
    for (const seg of parts) {
      if (seg.length < 3) continue;
      const maxL = Math.min(16, seg.length);
      for (let len = 3; len <= maxL; len++) {
        for (let i = 0; i <= seg.length - len; i++) {
          const sub = seg.slice(i, i + len);
          if (sub.includes(SEP)) continue;
          freq.set(sub, (freq.get(sub) ?? 0) + 1);
        }
      }
    }
    let bestSub = '';
    let bestGain = 10;
    for (const [sub, count] of freq) {
      if (count < 3) continue;
      const bLen = Buffer.byteLength(sub, 'utf8');
      if (bLen <= tokBytes + 1) continue;
      const realCount = cur.split(sub).length - 1;
      if (realCount < 3) continue;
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
  return { data: cur, dict };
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
  const packedVals = entries.map(([, v]) => v).join(SEP);
  return [
    "export { EN_HOST_MESSAGES } from './host-keys.js';",
    'export const EN_OASIS_MESSAGES = /* @__PURE__ */ (() => {',
    `  const p = ${JSON.stringify(prefixes.join(SEP))}.split('\\x1f');`,
    `  const c = ${JSON.stringify(CODES)};`,
    `  const ks = ${JSON.stringify(packedKeys)}.split('\\x1f');`,
    `  const vs = ${JSON.stringify(packedVals)}.split('\\x1f');`,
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

export async function browserCatalogs() {
  const result = await build({
    entryPoints: [path.join(dir, 'index.ts')], bundle: true, write: false,
    format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64');
  const { MESSAGE_CATALOGS: catalogs } = await import(url);
  const modules = new Map();
  const enOasisPacked = buildPackedEnOasisModule(catalogs.en.oasis);
  if (enOasisPacked) modules.set(path.join(dir, 'keys.ts'), enOasisPacked);
  const hostEntries = Object.entries(catalogs.en.host);
  if (hostEntries.every(([k, v]) => k === v)) {
    const hostKeys = hostEntries.map(([k]) => k);
    const hostExpr = hostKeys.every((k) => !k.includes(SEP))
      ? `${JSON.stringify(hostKeys.join(SEP))}.split('\\x1f')`
      : JSON.stringify(hostKeys);
    modules.set(path.join(dir, 'host-keys.ts'), [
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
    const oasisPacked = typeof oasisRaw === 'string' ? packLosslessString(oasisRaw) : { data: oasisRaw, dict: '' };
    const hostPacked = typeof hostRaw === 'string' ? packLosslessString(hostRaw) : { data: hostRaw, dict: '' };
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
  return {
    name: 'oasis-browser-catalogs',
    setup(builder) {
      builder.onResolve({ filter: /^oasis:(?:host-)?messages$/ }, ({ path: p }) => ({ path: p, namespace: 'oasis' }));
      builder.onLoad({ filter: /^oasis:messages$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          import { EN_OASIS_MESSAGES } from './keys.js';
          export function fromRef(ref, keys, values, dict) {
            let raw = values;
            if (typeof raw === 'string' && dict) {
              const d = dict.split('\\x1f');
              for (let i = d.length - 1; i >= 0; i--) raw = raw.replaceAll(d[i][0], d[i].slice(1));
            }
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
    },
  };
}
