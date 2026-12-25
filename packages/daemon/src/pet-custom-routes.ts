import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { isValidCustomPetSlug } from '@agy-oasis/protocol';
import {
  importCustomPetFromBuffers, importCustomPetFromPath, importCustomPetFromZipBuffer, removeCustomPet,
  type CustomPetImportOptions,
} from '@agy-oasis/store';
import {
  clearDesktopPetArtCache, loadCustomDesktopPetFile, loadCustomDesktopPetSummaries,
} from './pet-assets.js';
import { readJsonBody, sendJson, type SidecarRouteContext } from './sidecar-routes.js';

const MAX_IMPORT_JSON_BYTES = Math.ceil(12 * 1024 * 1024 * 1.4) + 512 * 1024;
const BASE64_BODY_RE = /^[A-Za-z0-9+/=\s]+$/;

function parseImportOptions(raw: unknown): CustomPetImportOptions {
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const fmt = o.format === 'confirmo' || o.format === 'codex8x9' || o.format === 'codex8x11' || o.format === 'custom' || o.format === 'auto' ? o.format : undefined;
  const ck = o.chromakey === 'auto' || o.chromakey === 'magenta' || o.chromakey === 'none' ? o.chromakey : undefined;
  const blend = o.blendMode === 'crisp' || o.blendMode === 'crossfade' ? o.blendMode : undefined;
  const phys = o.physics === 'chibi' || o.physics === 'anime' || o.physics === 'realistic' || o.physics === 'rigid' ? o.physics : undefined;
  return {
    ...(typeof o.id === 'string' && o.id.trim() ? { id: o.id.trim() } : {}),
    ...(typeof o.name === 'string' && o.name.trim() ? { name: o.name.trim() } : {}),
    ...(typeof o.zhName === 'string' && o.zhName.trim() ? { zhName: o.zhName.trim() } : {}),
    ...(fmt ? { format: fmt } : {}),
    ...(ck ? { chromakey: ck } : {}),
    ...(blend ? { blendMode: blend } : {}),
    ...(phys ? { physics: phys } : {}),
    ...(typeof o.cols === 'number' && Number.isInteger(o.cols) && o.cols >= 1 && o.cols <= 32 ? { cols: o.cols } : {}),
    ...(typeof o.rows === 'number' && Number.isInteger(o.rows) && o.rows >= 1 && o.rows <= 32 ? { rows: o.rows } : {}),
    ...(typeof o.fps === 'number' && Number.isFinite(o.fps) && o.fps >= 1 && o.fps <= 30 ? { fps: o.fps } : {}),
  };
}

export async function handleCustomPetRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  ctx: SidecarRouteContext,
): Promise<boolean> {
  if (req.method === 'GET' && url.pathname === '/api/pet/custom') {
    const pets = loadCustomDesktopPetSummaries(ctx.paths);
    sendJson(res, 200, { ok: true, pets });
    return true;
  }

  if (req.method === 'POST' && (url.pathname === '/api/pet/custom/import' || url.pathname === '/api/pet/import')) {
    try {
      const body = await readJsonBody(req, MAX_IMPORT_JSON_BYTES);
      const petArtRoot = join(ctx.paths.oasisHome, 'pet-art');
      const opts = parseImportOptions(body.options ?? body);
      let imported;
      const rawB64 = typeof body.atlasBase64 === 'string' && body.atlasBase64.trim()
        ? body.atlasBase64 : (typeof body.dataBase64 === 'string' && body.dataBase64.trim() ? body.dataBase64 : '');
      if (typeof body.sourcePath === 'string' && body.sourcePath.trim()) {
        imported = importCustomPetFromPath(petArtRoot, body.sourcePath.trim(), opts);
      } else if (rawB64) {
        const cleanB64 = rawB64.replace(/^data:[^,]*;base64,/i, '').trim();
        if (!cleanB64 || !BASE64_BODY_RE.test(cleanB64)) {
          sendJson(res, 400, { ok: false, error: 'Invalid base64 image payload' });
          return true;
        }
        const buf = Buffer.from(cleanB64, 'base64');
        const rawName = (typeof body.filename === 'string' && body.filename.trim() ? body.filename
          : typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName : 'custom.png').trim();
        const isZip = rawName.toLowerCase().endsWith('.zip') || (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04);
        if (isZip) {
          imported = importCustomPetFromZipBuffer(petArtRoot, rawName, buf, opts);
        } else {
          const manifestJson = typeof body.manifestJson === 'string' && body.manifestJson.trim() ? body.manifestJson : undefined;
          const codexPetJson = typeof body.codexPetJson === 'string' && body.codexPetJson.trim() ? body.codexPetJson : undefined;
          imported = importCustomPetFromBuffers(petArtRoot, { filename: rawName, atlasBuffer: buf, manifestJson, codexPetJson }, opts);
        }
      } else {
        sendJson(res, 400, { ok: false, error: 'Provide dataBase64, atlasBase64, or sourcePath' });
        return true;
      }
      clearDesktopPetArtCache();
      const summary = loadCustomDesktopPetSummaries(ctx.paths).find((p) => p.id === imported.id) ?? null;
      if (body.select === true) ctx.settings.updateConfig({ desktopPet: { character: imported.characterId, style: 'auto' } });
      ctx.scheduleBroadcastDiff();
      ctx.broadcastStage();
      sendJson(res, 200, {
        ok: true, id: imported.id, characterId: imported.characterId, pet: summary,
        manifest: imported.manifest, chromakeyApplied: imported.manifest.chromakeyApplied === 'magenta',
      });
    } catch (err) {
      const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 400;
      sendJson(res, status, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  const delMatch = req.method === 'DELETE' ? /^\/api\/pet\/custom\/([a-z0-9][a-z0-9_-]{0,47})$/.exec(url.pathname) : null;
  if (delMatch) {
    const slug = delMatch[1]!;
    if (!isValidCustomPetSlug(slug)) {
      sendJson(res, 400, { ok: false, error: 'Invalid custom pet id' });
      return true;
    }
    const petArtRoot = join(ctx.paths.oasisHome, 'pet-art');
    const removed = removeCustomPet(petArtRoot, slug);
    if (!removed) {
      sendJson(res, 404, { ok: false, error: 'Custom pet not found' });
      return true;
    }
    clearDesktopPetArtCache();
    ctx.onCustomPetDeleted?.(`custom:${slug}`);
    if (ctx.settings.getConfig().desktopPet.character === `custom:${slug}`) {
      ctx.settings.updateConfig({ desktopPet: { character: 'pup', style: 'auto' } });
    }
    ctx.scheduleBroadcastDiff();
    ctx.broadcastStage();
    sendJson(res, 200, { ok: true, id: slug, removed: slug });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/pet-art') {
    const rawChar = (url.searchParams.get('char') ?? '').trim().toLowerCase();
    if (rawChar.startsWith('custom:')) {
      const slug = rawChar.slice(7);
      const summary = isValidCustomPetSlug(slug) ? loadCustomDesktopPetSummaries(ctx.paths).find((p) => p.id === slug) : null;
      if (!summary) { sendJson(res, 404, { ok: false, error: 'Custom pet not found' }); return true; }
      const atlas = loadCustomDesktopPetFile(slug, 'atlas', ctx.paths);
      const preview = loadCustomDesktopPetFile(slug, 'preview', ctx.paths);
      sendJson(res, 200, {
        ok: true, char: rawChar, kind: 'custom-atlas', pet: summary,
        ...(atlas ? { atlas: atlas.dataUri } : {}),
        ...(preview ? { preview: preview.dataUri } : {}),
        poses: { ...(atlas ? { atlas: atlas.dataUri } : {}), ...(preview ? { preview: preview.dataUri } : {}) },
      });
      return true;
    }
  }
  return false;
}
