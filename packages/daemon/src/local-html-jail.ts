import type { IncomingMessage, ServerResponse } from 'node:http';
import { createLocalHtmlPreviewStore, type LocalHtmlPreviewStore } from '@agy-oasis/power-services';

/**
 * Jailed local HTML preview store serving verified static files under `/local-html/<token>/...`.
 * Delegates 100% to the single canonical `createLocalHtmlPreviewStore` in `@agy-oasis/power-services`
 * (dotfile blocking, BigInt TOCTOU identity checks, `O_NOFOLLOW`, workspace confinement, and XML/SVG/HTML CSP sandbox).
 */
export class LocalHtmlPreviewJail {
  private readonly store: LocalHtmlPreviewStore;

  constructor(opts: { ttlMs?: number; maxBytes?: number; maxEntries?: number } = {}) {
    this.store = createLocalHtmlPreviewStore({
      ttlMs: opts.ttlMs,
      maxFileBytes: opts.maxBytes,
      maxEntries: opts.maxEntries,
    });
  }

  register(rawPath: string, opts: { allowedRoots?: readonly string[] } = {}): { token: string; entryFile: string; urlPath: string } {
    return this.store.register(rawPath, opts);
  }

  revoke(token: string): boolean {
    return this.store.revoke(token);
  }

  clear(): void {
    this.store.clear();
  }

  handleRequest(req: IncomingMessage, res: ServerResponse, isEnabled: () => boolean): boolean {
    return this.store.handleRequest(req, res, isEnabled);
  }
}
