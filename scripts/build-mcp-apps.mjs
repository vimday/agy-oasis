/**
 * Builds self-contained SEP-1865 + Antigravity `ui://` MCP App HTML documents
 * (`dist/plugin/dist/ui/{card,cockpit,atelier}.html`) and stages the pure
 * cross-platform `dist/marketplace-core/` Marketplace submission bundle.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const MCP_APP_SPECS = [
  { name: 'card', title: 'Oasis Atelier Card', entry: 'packages/studio-ui/src/mcp-apps/card-app.tsx', file: 'card.html' },
  { name: 'cockpit', title: 'Oasis Cockpit', entry: 'packages/studio-ui/src/mcp-apps/cockpit-app.tsx', file: 'cockpit.html' },
  { name: 'atelier', title: 'Oasis Atelier', entry: 'packages/studio-ui/src/mcp-apps/atelier-app.tsx', file: 'atelier.html' },
];

const MAX_APP_HTML_BYTES = 1024 * 1024; // 1 MiB internal ceiling (10x stricter than Antigravity's 10 MiB cap)

/**
 * Strips 39 unused `zod/v4/locales/*` language packs (~113 KB per MCP App HTML)
 * pulled in by `@modelcontextprotocol/ext-apps`'s dynamic `import("zod/v4")`,
 * while keeping 100% of the official SDK and default English validation intact.
 */
const stripZodLocalesPlugin = {
  name: 'strip-zod-v4-locales',
  setup(build) {
    build.onLoad({ filter: /[\\/]zod[\\/]v4[\\/]locales[\\/]index\.js$/ }, () => ({
      contents: 'export { default as en } from "./en.js";\n',
      loader: 'js',
    }));
    // `toJSONSchema` (~11.5 KiB) is server-only and never called by `@modelcontextprotocol/ext-apps` in MCP App views.
    build.onLoad({ filter: /[\\/]zod[\\/]v4[\\/]core[\\/]to-json-schema\.js$/ }, () => ({
      contents: 'export class JSONSchemaGenerator {}\nexport function toJSONSchema() { throw new Error("toJSONSchema unavailable in MCP App view"); }\n',
      loader: 'js',
    }));
  },
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db' || entry.name.startsWith('._')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

export async function buildMcpAppViews({ root, distPluginDir, browserAlias }) {
  const stylesPath = path.join(root, 'packages', 'studio-ui', 'src', 'mcp-apps', 'mcp-app-styles.ts');
  const stylesBuilt = await esbuild.build({
    entryPoints: [stylesPath],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
  });
  const stylesMod = await import(`data:text/javascript;base64,${Buffer.from(stylesBuilt.outputFiles[0].text, 'utf8').toString('base64')}`);
  const minCss = (await esbuild.transform(stylesMod.MCP_APP_BASE_CSS, { loader: 'css', minify: true, target: ['chrome126'] })).code.trim();

  const uiOutDir = path.join(distPluginDir, 'dist', 'ui');
  ensureDir(uiOutDir);

  const built = [];
  for (const spec of MCP_APP_SPECS) {
    const entryAbs = path.join(root, spec.entry);
    const res = await esbuild.build({
      charset: 'utf8',
      bundle: true,
      platform: 'browser',
      target: ['chrome126', 'es2023'],
      format: 'iife',
      jsx: 'automatic',
      jsxImportSource: 'preact',
      minify: true,
      legalComments: 'none',
      sourcemap: false,
      write: false,
      entryPoints: [entryAbs],
      plugins: [browserAlias, stripZodLocalesPlugin],
      logLevel: 'warning',
    });
    const jsCode = res.outputFiles[0].text;
    if (/\bfrom\s*["']node:|\brequire\s*\(\s*["']node:/.test(jsCode)) {
      throw new Error(`MCP App ${spec.name} leaked a node:* import`);
    }
    const safeCss = minCss.replace(/<\/style/gi, '<\\/style');
    const safeJs = jsCode.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${spec.title}</title><style>${safeCss}</style></head><body><div id="app"></div><script>${safeJs}</script></body></html>`;
    const bytes = Buffer.byteLength(html, 'utf8');
    if (bytes > MAX_APP_HTML_BYTES) {
      throw new Error(`MCP App ${spec.file} exceeds 1 MiB ceiling (${(bytes / 1024).toFixed(1)} KB)`);
    }
    const outPath = path.join(uiOutDir, spec.file);
    fs.writeFileSync(outPath, html, 'utf8');
    built.push({ name: `mcp-app-${spec.name}`, out: path.relative(root, outPath), bytes, kb: Number((bytes / 1024).toFixed(1)) });
  }
  return built;
}

/**
 * Emits `dist/marketplace-core/` — a pure cross-platform, zero-native-binary,
 * zero-CDP Marketplace plugin bundling the MCP Apps suite, 28 native themes,
 * skills, rules, and slim 3-event lifecycle hooks (`SessionStart`, `PostInvocation`, `Stop`).
 */
export function stageMarketplaceCore({ root, pluginSrcDir, distPluginDir, outDir }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  ensureDir(outDir);

  const srcManifest = JSON.parse(fs.readFileSync(path.join(pluginSrcDir, 'plugin.json'), 'utf8'));
  const coreManifest = {
    ...srcManifest,
    suggestedPrompts: [
      'Open Oasis Cockpit to inspect live sessions, 5h/7d quota headroom, and today focus progress.',
      'Open Oasis Atelier to browse all 42 OKLCH theme families and configure chat bubbles and prose optics.',
      'Give me a 7-day Oasis focus recap and switch to Zen mode.',
    ],
  };
  fs.writeFileSync(path.join(outDir, 'plugin.json'), JSON.stringify(coreManifest, null, 2) + '\n', 'utf8');

  // MCP config using official ${PLUGIN_ROOT} expansion
  fs.copyFileSync(path.join(pluginSrcDir, 'mcp_config.json'), path.join(outDir, 'mcp_config.json'));

  // Slim 3-event hooks.json (eliminates per-tool-call spawn latency while keeping turn/session telemetry accurate)
  const slimHooks = {
    'agy-oasis-telemetry': {
      enabled: true,
      SessionStart: [{ type: 'command', command: 'node ./hooks/hook-fallback.mjs', timeout: 5 }],
      PostInvocation: [{ type: 'command', command: 'node ./hooks/hook-fallback.mjs', timeout: 5 }],
      Stop: [{ type: 'command', command: 'node ./hooks/hook-fallback.mjs', timeout: 5 }],
    },
  };
  fs.writeFileSync(path.join(outDir, 'hooks.json'), JSON.stringify(slimHooks, null, 2) + '\n', 'utf8');

  ensureDir(path.join(outDir, 'hooks'));
  fs.copyFileSync(path.join(distPluginDir, 'hooks', 'hook-fallback.mjs'), path.join(outDir, 'hooks', 'hook-fallback.mjs'));

  ensureDir(path.join(outDir, 'dist', 'ui'));
  fs.copyFileSync(path.join(distPluginDir, 'dist', 'mcp-server.mjs'), path.join(outDir, 'dist', 'mcp-server.mjs'));
  copyDirRecursive(path.join(distPluginDir, 'dist', 'ui'), path.join(outDir, 'dist', 'ui'));

  copyDirRecursive(path.join(distPluginDir, 'themes'), path.join(outDir, 'themes'));
  copyDirRecursive(path.join(pluginSrcDir, 'skills'), path.join(outDir, 'skills'));

  // Marketplace-Core-specific AGENTS.md & oasis-atelier SKILL.md (pure MCP Apps + native themes, zero broken sidecar/CLI commands)
  ensureDir(path.join(outDir, 'rules'));
  fs.writeFileSync(path.join(outDir, 'rules', 'AGENTS.md'), [
    '# Oasis (`agy-oasis`)',
    '',
    '- Use `oasis_status` on the `oasis` MCP server to inspect active settings, sessions, and today focus before making changes.',
    '- Use `oasis_open_cockpit` to open the **Oasis Cockpit** side pane (live sessions, 5h/7d quotas, focus progress, 7d usage, external workers).',
    '- Use `oasis_open_atelier` to open the **Oasis Atelier** side pane (42 OKLCH theme families, 5 chat bubble styles, prose optics, instant persistence).',
    '- Use `oasis_set_scene` (`zen`, `studio`, `stage`, optional `muted`), `oasis_focus_recap`, `oasis_create_pack`, `oasis_update_rules`, and `oasis_search_history` for automated workflows.',
    '- Apply any of the 28 bundled native UI themes in **Settings > Appearance > Preset** without CDP injection.',
    '- Keep Oasis state isolated in `~/.gemini/oasis/` or `$AGY_OASIS_HOME`; never mutate host configuration or application bundles.',
  ].join('\n') + '\n', 'utf8');

  const coreAtelierSkill = path.join(outDir, 'skills', 'oasis-atelier', 'SKILL.md');
  if (fs.existsSync(coreAtelierSkill)) {
    fs.writeFileSync(coreAtelierSkill, [
      '---',
      'name: oasis-atelier',
      'description: Manage Oasis scenes, 28 native Antigravity themes, 42 OKLCH Atelier presets, reactive rules, packs, and daily focus recaps via Oasis MCP Apps.',
      '---',
      '',
      '# Oasis Atelier (Marketplace Core)',
      '',
      '1. Call `oasis_status` to inspect current Oasis settings and session state.',
      '2. Call `oasis_open_cockpit` to open the **Oasis Cockpit** side pane for live sessions, quotas, and focus metrics.',
      '3. Call `oasis_open_atelier` to open the **Oasis Atelier** side pane for 42 OKLCH theme families, bubble styles, and prose optics.',
      '4. Call `oasis_set_scene` (`zen` / `studio` / `stage`), `oasis_focus_recap`, `oasis_create_pack`, or `oasis_update_rules` to automate workspace state.',
      '5. For zero-CDP native host styling, select any of the 28 bundled Oasis themes in **Settings > Appearance > Preset**.',
    ].join('\n') + '\n', 'utf8');
  }

  const coreBranchSkill = path.join(outDir, 'skills', 'branch-session', 'SKILL.md');
  if (fs.existsSync(coreBranchSkill)) {
    fs.writeFileSync(coreBranchSkill, [
      '---',
      'name: branch-session',
      'description: Create a new Antigravity conversation branched cleanly from the full local transcript through a selected turn.',
      '---',
      '',
      '# Session Branching',
      '',
      'When the user invokes `/branch-session` or asks to branch or fork the current conversation from an earlier turn:',
      '',
      '1. Use Antigravity\'s native **Fork conversation** action in the conversation menu, which invokes Antigravity\'s native `ForkConversation` operation against the current workspace.',
      '2. Return the new conversation ID to the user. A native fork preserves stored steps, generation metadata, and tool calls/outputs without sending a new prompt to the model.',
      '3. Do not substitute a manual markdown summary, replayed prompt, or `startConversation` for a true conversation fork.',
      '',
      'A forked conversation shares the current workspace files and does not revert files or create a separate Git worktree.',
    ].join('\n') + '\n', 'utf8');
  }

  const logoSrc = path.join(pluginSrcDir, 'assets', 'logo.svg');
  if (fs.existsSync(logoSrc)) {
    ensureDir(path.join(outDir, 'assets'));
    fs.copyFileSync(logoSrc, path.join(outDir, 'assets', 'logo.svg'));
  }

  const readme = [
    '# Oasis for Antigravity (Marketplace Core)',
    '',
    'Zero-CDP, cross-platform Antigravity plugin pairing **3 native `ui://` MCP Apps** with **28 OKLCH native themes**, **slim 3-event telemetry**, and **daily focus recaps**.',
    '',
    '## Included Native Surfaces',
    '- **Oasis Atelier Card** (`ui://oasis/card.html`): Inline chat status, scene switcher, quota headroom & 7-day recap.',
    '- **Oasis Cockpit** (`ui://oasis/cockpit.html`): Side-pane Mission Control for live sessions, 5h/7d quotas, focus progress, and external workers.',
    '- **Oasis Atelier** (`ui://oasis/atelier.html`): Side-pane browser for all 42 OKLCH theme families, 5 chat bubble styles, and prose optics.',
    '- **28 Native Themes**: Adaptive dark & light flagships in **Settings > Appearance > Preset**.',
    '',
    'For the full desktop experience (Vibe Band, 16 visualizers, acoustic felt piano, 10 animated desktop companions, and CDP stage host styling), install the Desktop Atelier release from [github.com/vimday/agy-oasis](https://github.com/vimday/agy-oasis).',
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(outDir, 'README.md'), readme, 'utf8');

  let totalBytes = 0;
  let fileCount = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { totalBytes += fs.statSync(p).size; fileCount += 1; }
    }
  };
  walk(outDir);
  return {
    dir: path.relative(root, outDir),
    fileCount,
    bytes: totalBytes,
    mb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
  };
}
