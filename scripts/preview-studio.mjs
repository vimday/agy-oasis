import { build, transform } from 'esbuild';
import { browserCatalogs } from './browser-catalogs.mjs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

function createStaticCssMinifyPlugin() {
  const STATIC_TPL_RE = /((?:export\s+)?const\s+[A-Z0-9_]+\s*=\s*)`([^`\\]*)`/g;
  return {
    name: 'agy-oasis-minify-static-css',
    setup(b) {
      b.onLoad({ filter: /[\\/]packages[\\/]studio-ui[\\/]src[\\/]styles[^\\/]*\.ts$/ }, async (a) => {
        const src = await readFile(a.path, 'utf8');
        if (src.includes('${')) return undefined;
        let changed = false;
        let out = '';
        let lastIndex = 0;
        for (const m of src.matchAll(STATIC_TPL_RE)) {
          const { code } = await transform(m[2], { loader: 'css', minify: true, target: ['chrome126'] });
          out += src.slice(lastIndex, m.index) + m[1] + JSON.stringify(code.trim());
          lastIndex = m.index + m[0].length;
          changed = true;
        }
        if (!changed) return undefined;
        return { contents: out + src.slice(lastIndex), loader: 'ts', resolveDir: path.dirname(a.path) };
      });
    },
  };
}

// The stage entry normally gets its browser-only protocol alias from the plugin build.
const browserProtocol = './packages/protocol/src/browser.ts';
const { outputFiles } = await build({
  plugins: [await browserCatalogs(), createStaticCssMinifyPlugin()],
  entryPoints: ['scripts/preview/StudioPreview.tsx'],
  tsconfig: 'tsconfig.base.json',
  alias: { '@agy-oasis/protocol/browser': browserProtocol, '@agy-oasis/protocol': browserProtocol },
  bundle: true, write: false, minify: true, format: 'iife', charset: 'utf8', platform: 'browser', target: ['chrome126', 'es2023'],
});
const code = outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const previewPetArt = {};
const previewPetPoses = {};
const previewPetQuips = {};
// The portable preview uses the ordinary tap response. Keep optional
// greeting sheets in the local full preview, outside the 8 MiB transport.
const fullMotion = process.argv.includes('--full-motion');
const AI_PREVIEW_IDS = new Set(['claude', 'gemini', 'chatgpt', 'grok']);
for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars', 'claude', 'gemini', 'chatgpt', 'grok']) {
  const poses = {};
  const dir = path.join('plugin/assets/pet', id);
  try {
    for (const file of (await readdir(dir)).sort()) {
      if (file === 'companion.json') {
        const raw = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
        if (raw?.quips) previewPetQuips[id] = raw.quips;
        continue;
      }
      const m = /^([a-z][a-z0-9_]*)\.(webp|png)$/.exec(file);
      if (!m || m[1] === 'atlas' || m[1] === 'rig' || m[1].startsWith('rig_') || m[1] === 'body_main' || m[1] === 'tail_back') continue;
      if (AI_PREVIEW_IDS.has(id) && !fullMotion && m[1] !== 'idle') continue;
      if (m[1] === 'hologram' && !fullMotion) continue;
      const extraWalk = m[1] === 'walk' && (id === 'golden' || id === 'whale');
      if (extraWalk || m[1] === 'greet' || m[1].startsWith('greet_') || m[1].startsWith('walk_')) {
        if (!fullMotion || m[2] !== 'webp' || ((m[1] === 'greet_chibi' || m[1] === 'walk_chibi') && id !== 'whale')) continue;
      }
      const buf = await readFile(path.join(dir, file));
      const mime = m[2] === 'webp' ? 'image/webp' : 'image/png';
      poses[m[1]] = `data:${mime};base64,${buf.toString('base64')}`;
    }
  } catch {}
  if (Object.keys(poses).length) {
    previewPetPoses[id] = poses;
  } else {
    try {
      const buf = await readFile(path.join('plugin/assets/pet', `${id}.png`));
      previewPetArt[id] = `data:image/png;base64,${buf.toString('base64')}`;
    } catch {}
  }
}
const petArtBoot = `window.__OASIS_PREVIEW_PET_POSES__=${JSON.stringify(previewPetPoses)};window.__OASIS_PREVIEW_PET_ART__=Object.assign(Object.fromEntries(Object.entries(window.__OASIS_PREVIEW_PET_POSES__).map(([k,v])=>[k,v.idle||v.coat||v.billboard])),${JSON.stringify(previewPetArt)});window.__OASIS_PREVIEW_PET_QUIPS__=${JSON.stringify(previewPetQuips)};`;
const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Oasis · Interactive Preview</title>
<style>
body { margin:0; background:#0c1314; }
body:has(.preview-controls[data-mode="light"]) { background:#e5ece9; }
#preview { height:100dvh; display:flex; align-items:center; flex-direction:column; }
#preview .preview-controls { display:flex; width:100%; flex-wrap:wrap; align-items:center; justify-content:center;
  box-sizing:border-box; font:12px/1.5 system-ui; padding:11px; gap:9px; background:#101c1e; color:#9ed7ca; border-bottom:1px solid #ffffff15; }
#preview .preview-controls select { color-scheme:dark; background:#1b2c2e; color:#e3eeeb; font:inherit;
  border:1px solid #ffffff22; border-radius:7px; padding:5px 7px; cursor:pointer; }
#preview .preview-controls strong { margin-right:6px; letter-spacing:.02em; }
#preview .preview-controls[data-mode="light"] { background:#f9fbfa; color:#185447; border-color:#0001; }
#preview .preview-controls[data-mode="light"] select { color-scheme:light; background:#fff; color:#24463f; border-color:#d8e4df; }
#preview .preview-quick { display:inline-flex; align-items:center; gap:6px; min-height:30px; border:1px solid currentColor;
  padding:5px 10px; font:inherit; font-weight:550; background:none; color:inherit; cursor:pointer; border-radius:7px; }
#preview .preview-quick:hover,#preview .preview-quick[aria-expanded="true"] { background:color-mix(in srgb, currentColor 12%, transparent); }
#preview .preview-quick-host { position:absolute; width:0; height:0; }
#preview .preview-frame { flex:1; min-height:0; max-width:100%; box-shadow:0 0 0 1px #ffffff18; }
#preview .oasis-shell { height:100%; }
</style></head><body><div id="preview"></div><script>${petArtBoot}${code}</script></body></html>`;
if (process.argv.includes('--stdout')) {
  process.stdout.write(html);
} else {
  await mkdir('dist', { recursive: true });
  const output = fullMotion ? 'dist/studio-preview-full.html' : 'dist/studio-preview.html';
  await writeFile(output, html);
  console.log(`Wrote ${output} (offline sample data)`);
}
