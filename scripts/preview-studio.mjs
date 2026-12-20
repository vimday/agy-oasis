import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['scripts/preview/StudioPreview.tsx'],
  tsconfig: 'tsconfig.base.json',
  bundle: true, write: false, minify: true, format: 'iife', platform: 'browser', target: 'es2022',
});
const code = outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Oasis Studio · 离线预览</title>
<style>
body { margin:0; background:#101413; }
#preview { height:100dvh; display:flex; align-items:center; flex-direction:column; }
#preview .preview-controls { display:flex; width:100%; flex-wrap:wrap; align-items:center; justify-content:center;
  font:13px/1.4 system-ui; padding:10px; gap:8px; background:#161d1b; color:#90d9c6; border-bottom:1px solid #ffffff18; }
#preview .preview-controls select { color-scheme:dark; background:#25302d; color:#e3eeeb; font:inherit;
  border:1px solid #ffffff22; border-radius:7px; padding:5px 7px; cursor:pointer; }
#preview .preview-frame { flex:1; min-height:0; max-width:100%; box-shadow:0 0 0 1px #ffffff18; }
#preview .oasis-shell { height:100%; }
</style></head><body><div id="preview"></div><script>${code}</script></body></html>`;
await mkdir('dist', { recursive: true });
await writeFile('dist/studio-preview.html', html);
console.log('Wrote dist/studio-preview.html (offline sample data)');
