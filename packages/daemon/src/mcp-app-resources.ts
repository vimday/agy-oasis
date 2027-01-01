import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OASIS_CARD_MIME_TYPE, OASIS_CARD_RESOURCE_URI, renderOasisMcpAppHtml } from './mcp-app-card.js';

export { OASIS_CARD_MIME_TYPE, OASIS_CARD_RESOURCE_URI, renderOasisMcpAppHtml };

export const OASIS_COCKPIT_RESOURCE_URI = 'ui://oasis/cockpit.html' as const;
export const OASIS_ATELIER_RESOURCE_URI = 'ui://oasis/atelier.html' as const;

export type OasisMcpAppView = 'card' | 'cockpit' | 'atelier';

const MAX_MCP_APP_HTML_BYTES = 10 * 1024 * 1024;
const htmlFileCache = new Map<string, { mtimeMs: number; size: number; html: string }>();

const CARD_RESOURCE_META = {
  ui: { prefersBorder: false },
  'com.google.antigravity/ui': { scrollable: false },
} as const;

const PANE_RESOURCE_META = {
  ui: { prefersBorder: false },
} as const;

export interface OasisMcpAppResourceDef {
  readonly view: OasisMcpAppView;
  readonly uri: string;
  readonly name: string;
  readonly description: string;
  readonly mimeType: typeof OASIS_CARD_MIME_TYPE;
  readonly envVar: string;
  readonly fileName: string;
  readonly _meta: Record<string, unknown>;
}

export const OASIS_MCP_APP_RESOURCES: readonly OasisMcpAppResourceDef[] = [
  {
    view: 'card',
    uri: OASIS_CARD_RESOURCE_URI,
    name: 'Oasis Atelier Card',
    description: 'Interactive inline Oasis status, scene switcher, quota headroom, and focus recap card.',
    mimeType: OASIS_CARD_MIME_TYPE,
    envVar: 'OASIS_APP_CARD_HTML',
    fileName: 'card.html',
    _meta: CARD_RESOURCE_META,
  },
  {
    view: 'cockpit',
    uri: OASIS_COCKPIT_RESOURCE_URI,
    name: 'Oasis Cockpit',
    description: 'Live Mission Control side pane for App+CLI sessions, 5h/7d quotas, focus progress, and external workers.',
    mimeType: OASIS_CARD_MIME_TYPE,
    envVar: 'OASIS_APP_COCKPIT_HTML',
    fileName: 'cockpit.html',
    _meta: PANE_RESOURCE_META,
  },
  {
    view: 'atelier',
    uri: OASIS_ATELIER_RESOURCE_URI,
    name: 'Oasis Atelier',
    description: 'Visual OKLCH theme browser (42 families) and editorial craft controls with instant server persistence.',
    mimeType: OASIS_CARD_MIME_TYPE,
    envVar: 'OASIS_APP_ATELIER_HTML',
    fileName: 'atelier.html',
    _meta: PANE_RESOURCE_META,
  },
];

function readBoundedHtmlFile(filePath: string): string | null {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_MCP_APP_HTML_BYTES) return null;
    const cached = htmlFileCache.get(filePath);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return cached.html;
    const html = fs.readFileSync(filePath, 'utf8');
    if (htmlFileCache.size >= 16) {
      const oldest = htmlFileCache.keys().next().value;
      if (oldest !== undefined) htmlFileCache.delete(oldest);
    }
    htmlFileCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, html });
    return html;
  } catch {
    return null;
  }
}

function renderFallbackPaneHtml(title: string, view: OasisMcpAppView): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title}</title><style>:root{color-scheme:light dark}body{margin:0;padding:16px;font-family:var(--font-sans,system-ui,sans-serif);background:var(--color-background-primary,#111318);color:var(--color-text-primary,#e6eaf2)}</style></head><body><h3>${title}</h3><p>Rebuild Oasis (<code>npm run build</code>) to load the bundled ${view} MCP App.</p></body></html>`;
}

/**
 * Loads the self-contained HTML for an Oasis MCP App view:
 * 1. Dev override env var (`OASIS_APP_{CARD,COCKPIT,ATELIER}_HTML`)
 * 2. Built `dist/ui/<view>.html` adjacent to bundled `mcp-server.mjs` or `dist/plugin/dist/ui/`
 * 3. Built-in inline fallback so unit tests and dev runs never return empty HTML.
 */
export function readMcpAppHtml(view: OasisMcpAppView, env: NodeJS.ProcessEnv = process.env): string {
  const def = OASIS_MCP_APP_RESOURCES.find((r) => r.view === view);
  if (!def) return renderOasisMcpAppHtml();

  const overridePath = env[def.envVar]?.trim();
  if (overridePath) {
    const custom = readBoundedHtmlFile(path.resolve(overridePath));
    if (custom) return custom;
  }

  const baseDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(baseDir, 'ui', def.fileName),
    path.join(baseDir, '../dist/ui', def.fileName),
    path.join(baseDir, '../../dist/ui', def.fileName),
    path.join(baseDir, '../../../dist/plugin/dist/ui', def.fileName),
  ];
  for (const candidate of candidates) {
    const html = readBoundedHtmlFile(candidate);
    if (html) return html;
  }

  if (view === 'card') return renderOasisMcpAppHtml();
  return renderFallbackPaneHtml(def.name, view);
}

export function listMcpAppResources() {
  return OASIS_MCP_APP_RESOURCES.map(({ uri, name, description, mimeType, _meta }) => ({
    uri,
    name,
    description,
    mimeType,
    _meta,
  }));
}

export function readMcpAppResourceByUri(
  uri: string,
  env: NodeJS.ProcessEnv = process.env,
): { uri: string; mimeType: typeof OASIS_CARD_MIME_TYPE; text: string; _meta: Record<string, unknown> } | null {
  const def = OASIS_MCP_APP_RESOURCES.find((r) => r.uri === uri);
  if (!def) return null;
  return {
    uri: def.uri,
    mimeType: def.mimeType,
    text: readMcpAppHtml(def.view, env),
    _meta: def._meta,
  };
}
