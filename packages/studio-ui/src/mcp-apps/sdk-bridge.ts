import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol';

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
  autoResize?: boolean;
  onToolInput?: (args: Record<string, unknown>) => void;
  onToolResult?: (data: Record<string, unknown>, rawText?: string, isError?: boolean) => void;
  onToolCancelled?: (reason?: string) => void;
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
  if (ctx.styles?.variables) {
    const present: Record<string, string> = {};
    for (const [k, v] of Object.entries(ctx.styles.variables)) {
      if (v == null) document.documentElement.style.removeProperty(k);
      else present[k] = v;
    }
    if (Object.keys(present).length > 0) applyHostStyleVariables(present);
  }
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const tid = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (v) => { clearTimeout(tid); resolve(v); },
      (e) => { clearTimeout(tid); reject(e); },
    );
  });
}

function extractToolText(result: { content?: Array<{ type?: string; text?: string }> }): string {
  if (!Array.isArray(result.content)) return '';
  return result.content
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text!)
    .join('\n');
}

function mergeHostContext(prev: OasisHostContext, delta: OasisHostContext): OasisHostContext {
  let mergedVars: Record<string, string | undefined> | undefined;
  if (prev.styles?.variables || delta.styles?.variables) {
    mergedVars = { ...(prev.styles?.variables ?? {}) };
    for (const [k, v] of Object.entries(delta.styles?.variables ?? {})) {
      if (v === undefined) delete mergedVars[k];
      else mergedVars[k] = v;
    }
  }
  const mergedStyles = prev.styles || delta.styles
    ? {
        ...(prev.styles ?? {}),
        ...(delta.styles ?? {}),
        ...(mergedVars ? { variables: mergedVars } : {}),
        ...(prev.styles?.css || delta.styles?.css
          ? { css: { ...(prev.styles?.css ?? {}), ...(delta.styles?.css ?? {}) } }
          : {}),
      }
    : undefined;
  return { ...prev, ...delta, ...(mergedStyles ? { styles: mergedStyles } : {}) };
}

/**
 * Connects a Preact view to the Antigravity / SEP-1865 host via the official
 * `@modelcontextprotocol/ext-apps` SDK. Registers all handlers BEFORE `connect()`
 * so no initial tool input/result notification is missed.
 */
export function connectOasisMcpApp(appName: string, callbacks: OasisAppCallbacks): OasisAppClient {
  const app = new App({ name: appName, version: OASIS_PROTOCOL_VERSION }, {}, { autoResize: callbacks.autoResize !== false });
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
    const text = extractToolText(result as { content?: Array<{ type?: string; text?: string }> });
    callbacks.onToolResult?.(sc, text, Boolean(result?.isError));
  };

  app.ontoolcancelled = (params) => {
    callbacks.onToolCancelled?.(typeof params?.reason === 'string' ? params.reason : undefined);
  };

  app.onhostcontextchanged = (ctx) => {
    const delta = (ctx ?? {}) as OasisHostContext;
    cachedCtx = mergeHostContext(cachedCtx, delta);
    applyContextStyles(delta);
    callbacks.onHostContext?.(cachedCtx);
  };

  if (typeof window === 'undefined' || !window.parent || window.parent === window) {
    queueMicrotask(() => callbacks.onStandalone?.());
  } else {
    void withTimeout(app.connect(), 8000, 'MCP App connect')
      .then(() => {
        cachedCaps = (app.getHostCapabilities() as OasisHostCapabilities | undefined) ?? {};
        const initialCtx = (app.getHostContext() as OasisHostContext | undefined) ?? {};
        cachedCtx = mergeHostContext(initialCtx, cachedCtx);
        applyContextStyles(cachedCtx);
        callbacks.onConnected?.(cachedCaps, cachedCtx);
      })
      .catch(() => {
        app.ontoolinput = undefined;
        app.ontoolresult = undefined;
        app.ontoolcancelled = undefined;
        app.onhostcontextchanged = undefined;
        callbacks.onStandalone?.();
      });
  }

  return {
    app,
    getCapabilities: () => cachedCaps,
    getContext: () => cachedCtx,
    async callTool<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}) {
      try {
        const res = await withTimeout(app.callServerTool({ name, arguments: args }), 20_000, `Tool ${name}`);
        const text = extractToolText(res as { content?: Array<{ type?: string; text?: string }> });
        if (res.isError) return { ok: false, error: text || `Tool ${name} failed` };
        const data = (res.structuredContent && typeof res.structuredContent === 'object'
          ? res.structuredContent
          : {}) as T;
        return { ok: true, data, text };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || '');
        return { ok: false, error: msg || `Tool ${name} failed` };
      }
    },
    async sendChatMessage(text: string): Promise<boolean> {
      if (!cachedCaps.message) return false;
      try {
        const res = await withTimeout(app.sendMessage({ role: 'user', content: [{ type: 'text', text }] }), 15_000, 'sendMessage');
        return !res.isError;
      } catch {
        return false;
      }
    },
    async attachContextPill(opts: { label: string; description?: string; text: string }): Promise<boolean> {
      if (!cachedCaps.updateModelContext) return false;
      try {
        await withTimeout(app.updateModelContext({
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
        }), 15_000, 'updateModelContext');
        return true;
      } catch {
        return false;
      }
    },
  };
}
