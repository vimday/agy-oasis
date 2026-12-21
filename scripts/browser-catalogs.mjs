import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const dir = fileURLToPath(new URL('../packages/i18n/src/catalogs', import.meta.url));

// The browser bundles share one dictionary of message keys. Pack by name, never
// by a translator's insertion order. English and generated zh-TW stay unchanged.
export function packValues(reference, translated, locale) {
  const keys = Object.keys(reference);
  if (keys.length !== Object.keys(translated).length ||
      keys.some(key => !Object.hasOwn(translated, key) || typeof translated[key] !== 'string')) {
    throw new Error(`Oasis translation keys do not match English for ${locale}`);
  }
  return keys.map(key => translated[key]);
}

export async function browserCatalogs() {
  const result = await build({
    entryPoints: [path.join(dir, 'index.ts')], bundle: true, write: false,
    format: 'esm', platform: 'node', target: 'node22', charset: 'utf8',
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64');
  const { MESSAGE_CATALOGS: catalogs } = await import(url);
  const modules = new Map();
  for (const [locale, { oasis }] of Object.entries(catalogs)) {
    if (locale === 'en' || locale === 'zh-TW') continue;
    const values = packValues(catalogs.en.oasis, oasis, locale);
    const name = locale.toUpperCase().replaceAll('-', '_');
    modules.set(path.join(dir, locale + '.ts'), [
      "import { expand } from 'oasis:messages';",
      `export { ${name}_HOST } from './host/${locale}.js';`,
      `export const ${name}_OASIS = expand(${JSON.stringify(values)});`,
    ].join('\n'));
  }
  return {
    name: 'oasis-browser-catalogs',
    setup(builder) {
      builder.onResolve({ filter: /^oasis:messages$/ }, () => ({ path: 'expand', namespace: 'oasis' }));
      builder.onLoad({ filter: /^expand$/, namespace: 'oasis' }, () => ({
        resolveDir: dir,
        contents: `
          import { EN_OASIS_MESSAGES } from './keys.js';
          const keys = Object.keys(EN_OASIS_MESSAGES);
          export function expand(values) {
            const table = {};
            for (let i = 0; i < keys.length; i++) table[keys[i]] = values[i];
            return Object.freeze(table);
          }
        `,
      }));
      builder.onLoad({ filter: /[\\/]catalogs[\\/][^\\/]+\.ts$/ }, ({ path: file }) => {
        if (modules.has(file)) return { contents: modules.get(file), resolveDir: dir };
      });
    },
  };
}
