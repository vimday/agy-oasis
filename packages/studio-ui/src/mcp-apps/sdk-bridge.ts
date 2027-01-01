import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol';
import { z } from 'zod/v4';

export type McpAppLang = 'en' | 'zh-CN' | 'zh-TW';

export interface OasisHostCapabilities {
  serverTools?: unknown;
  message?: unknown;
  updateModelContext?: unknown;
  openLinks?: unknown;
}

export interface OasisHostContext {
  theme?: 'light' | 'dark';
  locale?: string;
  timeZone?: string;
  styles?: {
    variables?: Record<string, string | undefined>;
    css?: { fonts?: string };
  };
}

export interface OasisAppCallbacks {
  onToolInput?: (args: Record<string, unknown>) => void;
  onToolResult?: (data: Record<string, unknown>, rawText?: string) => void;
  onHostContext?: (ctx: OasisHostContext) => void;
  onConnected?: (caps: OasisHostCapabilities, ctx: OasisHostContext) => void;
  onStandalone?: () => void;
}

export interface OasisAppClient {
  readonly app: App;
  getCapabilities(): OasisHostCapabilities;
  getContext(): OasisHostContext;
  callTool<T = Record<string, unknown>>(
    name: string,
    args?: Record<string, unknown>,
  ): Promise<{ ok: boolean; data?: T; text?: string; error?: string }>;
  sendChatMessage(text: string): Promise<boolean>;
  attachContextPill(opts: { label: string; description?: string; text: string }): Promise<boolean>;
  openWorkspaceFile(filePath: string): Promise<boolean>;
}

export function detectAppLang(raw?: unknown, hostLocale?: string): McpAppLang {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const source = !s || s === 'auto'
    ? (hostLocale || (typeof navigator !== 'undefined' ? navigator.language : 'en')).toLowerCase()
    : s;
  if (source.startsWith('zh')) {
    return /tw|hk|mo|hant/.test(source) ? 'zh-TW' : 'zh-CN';
  }
  return 'en';
}

export function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function fmtTokens(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function applyContextStyles(ctx: OasisHostContext | undefined): void {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

function extractToolText(result: { content?: Array<{ type?: string; text?: string }> }): string {
  if (!Array.isArray(result.content)) return '';
  return result.content
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text!)
    .join('\n');
}

function encodeFilePath(raw: string): string {
  return encodeURI(raw).replaceAll('#', '%23').replaceAll('?', '%3F');
}

function toFileUri(rawPath: string): string | null {
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('file://')) return trimmed;
  if (trimmed.startsWith('/')) return `file://${encodeFilePath(trimmed)}`;
  if (/^[A-Za-z]:[\\/]/.test(trimmed)) return `file:///${encodeFilePath(trimmed.replaceAll('\\', '/'))}`;
  return null;
}

const TOGGLE_AUX_RESULT = z.object({ isError: z.boolean().optional() }).passthrough();

/**
 * Connects a Preact view to the Antigravity / SEP-1865 host via the official
 * `@modelcontextprotocol/ext-apps` SDK. Registers all handlers BEFORE `connect()`
 * so no initial tool input/result notification is missed.
 */
export function connectOasisMcpApp(appName: string, callbacks: OasisAppCallbacks): OasisAppClient {
  const app = new App({ name: appName, version: OASIS_PROTOCOL_VERSION }, {}, { autoResize: true });
  let cachedCaps: OasisHostCapabilities = {};
  let cachedCtx: OasisHostContext = {};

  app.ontoolinput = (params) => {
    const args = params?.arguments && typeof params.arguments === 'object'
      ? (params.arguments as Record<string, unknown>)
      : {};
    callbacks.onToolInput?.(args);
  };

  app.ontoolresult = (result) => {
    const sc = result?.structuredContent && typeof result.structuredContent === 'object'
      ? (result.structuredContent as Record<string, unknown>)
      : {};
    callbacks.onToolResult?.(sc, extractToolText(result as { content?: Array<{ type?: string; text?: string }> }));
  };

  app.onhostcontextchanged = (ctx) => {
    cachedCtx = { ...cachedCtx, ...(ctx as OasisHostContext) };
    applyContextStyles(cachedCtx);
    callbacks.onHostContext?.(cachedCtx);
  };

  if (typeof window === 'undefined' || !window.parent || window.parent === window) {
    queueMicrotask(() => callbacks.onStandalone?.());
  } else {
    void app
      .connect()
      .then(() => {
        cachedCaps = (app.getHostCapabilities() as OasisHostCapabilities | undefined) ?? {};
        cachedCtx = (app.getHostContext() as OasisHostContext | undefined) ?? {};
        applyContextStyles(cachedCtx);
        callbacks.onConnected?.(cachedCaps, cachedCtx);
      })
      .catch(() => {
        callbacks.onStandalone?.();
      });
  }

  return {
    app,
    getCapabilities: () => cachedCaps,
    getContext: () => cachedCtx,
    async callTool<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}) {
      try {
        const res = await app.callServerTool({ name, arguments: args });
        const text = extractToolText(res as { content?: Array<{ type?: string; text?: string }> });
        if (res.isError) return { ok: false, error: text || `Tool ${name} failed` };
        const data = (res.structuredContent && typeof res.structuredContent === 'object'
          ? res.structuredContent
          : {}) as T;
        return { ok: true, data, text };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
    async sendChatMessage(text: string): Promise<boolean> {
      if (!cachedCaps.message) return false;
      try {
        const res = await app.sendMessage({ role: 'user', content: [{ type: 'text', text }] });
        return !res.isError;
      } catch {
        return false;
      }
    },
    async attachContextPill(opts: { label: string; description?: string; text: string }): Promise<boolean> {
      if (!cachedCaps.updateModelContext) return false;
      try {
        await app.updateModelContext({
          content: [
            {
              type: 'text',
              text: opts.text,
              _meta: {
                'com.google.antigravity/ui': {
                  label: opts.label,
                  ...(opts.description ? { description: opts.description } : {}),
                },
              },
            },
          ],
        });
        return true;
      } catch {
        return false;
      }
    },
    async openWorkspaceFile(filePath: string): Promise<boolean> {
      const uri = toFileUri(filePath);
      if (!uri) return false;
      try {
        const proto = app as unknown as {
          request?: (req: { method: string; params: Record<string, unknown> }, schema: unknown) => Promise<{ isError?: boolean }>;
        };
        if (typeof proto.request !== 'function') return false;
        const res = await proto.request(
          { method: 'com.google.antigravity/toggle-aux-pane', params: { tabType: 'fileView', uri } },
          TOGGLE_AUX_RESULT,
        );
        return !res?.isError;
      } catch {
        return false;
      }
    },
  };
}
