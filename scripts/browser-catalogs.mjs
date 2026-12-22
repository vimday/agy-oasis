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

function compactWithRef(reference, values) {
  const refValues = Object.values(reference);
  return values.map((val, i) => (val === refValues[i] ? 0 : val));
}

export async function browserCatalogs() {
  const result = await build({
    entryPoints: [path.join(dir, 'index.ts')], bundle: true, write: false,
    format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64');
  const { MESSAGE_CATALOGS: catalogs } = await import(url);
  const modules = new Map();
  const hostEntries = Object.entries(catalogs.en.host);
  if (hostEntries.every(([k, v]) => k === v)) {
    const hostKeys = hostEntries.map(([k]) => k);
    modules.set(path.join(dir, 'host-keys.ts'), [
      'export const EN_HOST_MESSAGES = /* @__PURE__ */ (() => {',
      `  const keys = ${JSON.stringify(hostKeys)};`,
      '  const table = {};',
      '  for (let i = 0; i < keys.length; i++) table[keys[i]] = keys[i];',
      '  return Object.freeze(table);',
      '})();',
    ].join('\n'));
  }
  for (const [locale, { oasis, host }] of Object.entries(catalogs)) {
    if (locale === 'en' || locale === 'zh-TW') continue;
    const oasisValues = compactWithRef(catalogs.en.oasis, packValues(catalogs.en.oasis, oasis, locale, 'Oasis'));
    const hostValues = compactWithRef(catalogs.en.host, packValues(catalogs.en.host, host, locale, 'Host'));
    const name = locale.toUpperCase().replaceAll('-', '_');
    modules.set(path.join(dir, locale + '.ts'), [
      "import { expand } from 'oasis:messages';",
      `export { ${name}_HOST } from './host/${locale}.js';`,
      `export const ${name}_OASIS = /* @__PURE__ */ expand(${JSON.stringify(oasisValues)});`,
    ].join('\n'));
    modules.set(path.join(dir, 'host', locale + '.ts'), [
      "import { expandHost } from 'oasis:host-messages';",
      `export const ${name}_HOST = /* @__PURE__ */ expandHost(${JSON.stringify(hostValues)});`,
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
          export function fromRef(ref, keys, values) {
            const table = {};
            for (let i = 0; i < keys.length; i++) {
              const k = keys[i];
              table[k] = values[i] === 0 ? ref[k] : values[i];
            }
            return Object.freeze(table);
          }
          let keys;
          export function expand(values) {
            return fromRef(EN_OASIS_MESSAGES, keys || (keys = Object.keys(EN_OASIS_MESSAGES)), values);
          }
        `,
      }));
      builder.onLoad({ filter: /^oasis:host-messages$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          import { EN_HOST_MESSAGES } from './host-keys.js';
          import { fromRef } from 'oasis:messages';
          let keys;
          export function expandHost(values) {
            return fromRef(EN_HOST_MESSAGES, keys || (keys = Object.keys(EN_HOST_MESSAGES)), values);
          }
        `,
      }));
      builder.onLoad({ filter: /[\\/]catalogs[\\/](?:host[\\/])?[^\\/]+\.ts$/ }, ({ path: file }) => {
        if (modules.has(file)) return { contents: modules.get(file), resolveDir: dir };
      });
    },
  };
}
