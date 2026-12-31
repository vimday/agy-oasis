import {
  DESKTOP_PET_CHARACTERS,
  DESKTOP_PET_SIZES,
  DESKTOP_PET_STYLES,
  DESKTOP_PET_TEMPERAMENTS,
  DesktopPetCharacterSchema,
  DesktopPetSizeSchema,
  DesktopPetStyleSchema,
  DesktopPetTemperamentSchema,
  type DesktopPetAnchor,
  type DesktopPetCharacter,
  type DesktopPetConfig,
  type DesktopPetSize,
  type DesktopPetStyle,
  type DesktopPetTemperament,
  type OasisConfigPatch,
  type SensoryConfig,
} from '@agy-oasis/protocol';
import { readLiveServerInfo } from '@agy-oasis/daemon';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';
import { cmdPetCustomAction, type CustomPetCliFlags } from './commands-pet-custom.js';
import { fitHelp } from './usage.js';

const CLI_PET_ANCHORS = ['bottomRight', 'bottomLeft', 'topRight'] as const;
type CliPetAnchor = (typeof CLI_PET_ANCHORS)[number];

interface ParsedPetArgs {
  target?: string;
  extra: string[];
  size?: DesktopPetSize;
  style?: DesktopPetStyle;
  temperament?: DesktopPetTemperament;
  anchor?: CliPetAnchor;
  custom: CustomPetCliFlags;
  error?: string;
}

const isCliPetAnchor = (value: string): value is CliPetAnchor => (CLI_PET_ANCHORS as readonly string[]).includes(value);

function parsePetArgs(args: readonly string[]): ParsedPetArgs {
  const out: ParsedPetArgs = { extra: [], custom: {} };
  for (let i = 0; i < args.length; i++) {
    const token = args[i]!;
    if (token === '--size' || token.startsWith('--size=')) {
      const raw = token === '--size' ? (args[++i] ?? '') : token.slice('--size='.length);
      const parsed = DesktopPetSizeSchema.safeParse(raw);
      if (!parsed.success) return { extra: [], custom: {}, error: `Invalid size "${raw}". Choose: ${DESKTOP_PET_SIZES.join(' | ')}` };
      out.size = parsed.data;
    } else if (token === '--style' || token.startsWith('--style=')) {
      const raw = token === '--style' ? (args[++i] ?? '') : token.slice('--style='.length);
      const parsed = DesktopPetStyleSchema.safeParse(raw);
      if (!parsed.success) return { extra: [], custom: {}, error: `Invalid style "${raw}". Choose: ${DESKTOP_PET_STYLES.join(' | ')}` };
      out.style = parsed.data;
    } else if (token === '--temperament' || token.startsWith('--temperament=')) {
      const raw = token === '--temperament' ? (args[++i] ?? '') : token.slice('--temperament='.length);
      const parsed = DesktopPetTemperamentSchema.safeParse(raw);
      if (!parsed.success) return { extra: [], custom: {}, error: `Invalid temperament "${raw}". Choose: ${DESKTOP_PET_TEMPERAMENTS.join(' | ')}` };
      out.temperament = parsed.data;
    } else if (token === '--anchor' || token.startsWith('--anchor=')) {
      const raw = token === '--anchor' ? (args[++i] ?? '') : token.slice('--anchor='.length);
      if (!isCliPetAnchor(raw)) {
        return { extra: [], custom: {}, error: `Invalid anchor "${raw}". Choose: ${CLI_PET_ANCHORS.join(' | ')}` };
      }
      out.anchor = raw;
    } else if (token === '--id' || token.startsWith('--id=')) {
      out.custom.id = token === '--id' ? (args[++i] ?? '') : token.slice('--id='.length);
    } else if (token === '--name' || token.startsWith('--name=')) {
      out.custom.name = token === '--name' ? (args[++i] ?? '') : token.slice('--name='.length);
    } else if (token === '--physics' || token.startsWith('--physics=')) {
      const raw = token === '--physics' ? (args[++i] ?? '') : token.slice('--physics='.length);
      if (raw !== 'chibi' && raw !== 'anime' && raw !== 'realistic' && raw !== 'rigid') {
        return { extra: [], custom: {}, error: `Invalid physics "${raw}". Choose: chibi | anime | realistic | rigid` };
      }
      out.custom.physics = raw;
    } else if (token === '--blend' || token.startsWith('--blend=')) {
      const raw = token === '--blend' ? (args[++i] ?? '') : token.slice('--blend='.length);
      if (raw !== 'crisp' && raw !== 'crossfade') {
        return { extra: [], custom: {}, error: `Invalid blend "${raw}". Choose: crisp | crossfade` };
      }
      out.custom.blend = raw;
    } else if (!out.target) {
      out.target = token;
    } else {
      out.extra.push(token);
    }
  }
  return out;
}

const formatLine = (text: string, io: CliIo, width: number): string =>
  (io.terminal?.isTTY ? fitHelp(text, width) : text) + '\n';

const emitError = (io: CliIo, flags: Set<string>, message: string): number => {
  if (flags.has('--json')) io.stdout(JSON.stringify({ ok: false, error: message }) + '\n');
  else io.stderr(`${message}\n`);
  return 1;
};

async function dispatchLivePetEvent(
  env: NodeJS.ProcessEnv,
  body: { kind: 'speech' | 'poke' | 'stroll' | 'chase' | 'trick' | 'spin' | 'treat' | 'dance' | 'chat'; quip?: string; durationMs?: number },
): Promise<{ ok: boolean; handled?: boolean; quip?: string; convertedTo?: string; note?: string; error?: string }> {
  const live = readLiveServerInfo(env);
  if (!live) return { ok: false, error: 'Oasis Sidecar is not running. Start Antigravity first.' };
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/pet/event`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
      body: JSON.stringify(body), signal: AbortSignal.timeout(2000), redirect: 'error',
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; handled?: boolean; quip?: string; convertedTo?: string; note?: string; error?: string };
    if (!res.ok || data.ok !== true) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, handled: Boolean(data.handled), ...(typeof data.quip === 'string' ? { quip: data.quip } : {}), ...(typeof data.convertedTo === 'string' ? { convertedTo: data.convertedTo } : {}), ...(typeof data.note === 'string' ? { note: data.note } : {}) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function cmdPet(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const width = io.terminal?.columns || Number(env.COLUMNS) || 80;
  const parsed = parsePetArgs(args);
  if (parsed.error) return emitError(io, flags, parsed.error);

  const { target, extra } = parsed;
  let { size, style, anchor } = parsed;
  const { temperament } = parsed;
  const inApp = flags.has('--in-app');
  const marketOn = flags.has('--market');
  const marketOff = flags.has('--no-market');
  const priceOnlyOn = flags.has('--price-only');
  const priceOnlyOff = flags.has('--no-price-only');
  const roamOn = flags.has('--roam');
  const roamOff = flags.has('--no-roam');
  const smartOn = flags.has('--smart-presence');
  const smartOff = flags.has('--no-smart-presence');
  if (marketOn && marketOff) return emitError(io, flags, 'Cannot combine --market with --no-market.');
  if (priceOnlyOn && priceOnlyOff) return emitError(io, flags, 'Cannot combine --price-only with --no-price-only.');
  if (roamOn && roamOff) return emitError(io, flags, 'Cannot combine --roam with --no-roam.');
  if (smartOn && smartOff) return emitError(io, flags, 'Cannot combine --smart-presence with --no-smart-presence.');
  const hasMutationFlag = Boolean(size || style || temperament || anchor || inApp || marketOn || marketOff || priceOnlyOn || priceOnlyOff || roamOn || roamOff || smartOn || smartOff);
  const isMac = process.platform === 'darwin';

  if (target === 'import' || target === 'list' || target === 'remove') {
    if (hasMutationFlag) return emitError(io, flags, `Cannot combine "${target}" with companion settings flags.`);
    return cmdPetCustomAction(target, extra, flags, parsed.custom, io, width);
  }

  if (target === 'status' && (hasMutationFlag || extra.length > 0)) {
    return emitError(io, flags, 'Cannot combine "status" with extra arguments or mutation flags.');
  }

  const livePlayActions = new Set(['say', 'poke', 'stroll', 'chase', 'trick', 'dance', 'spin', 'treat', 'chat']);
  if (target && livePlayActions.has(target)) {
    if (hasMutationFlag) return emitError(io, flags, `Cannot combine "${target}" with --style, --size, --anchor, or --in-app.`);
    const quip = extra.join(' ').replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 64);
    if (target === 'say' && !quip) return emitError(io, flags, 'Pass a message to display, e.g. agy-oasis pet say "Amaze!"');
    if (target !== 'say' && target !== 'chat' && extra.length > 0) return emitError(io, flags, `Unexpected argument: ${extra[0]}`);
    const kind = (target === 'say' ? 'speech' : target) as 'speech' | 'poke' | 'stroll' | 'chase' | 'trick' | 'spin' | 'treat' | 'dance' | 'chat';
    const sent = await dispatchLivePetEvent(env, { kind, ...(quip ? { quip } : {}) });
    if (!sent.ok) return emitError(io, flags, sent.error || 'Failed to send desktop pet event.');
    const spoken = sent.quip || quip;
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ ok: true, kind: target, handled: sent.handled, ...(spoken ? { quip: spoken } : {}), ...(sent.convertedTo ? { convertedTo: sent.convertedTo } : {}), ...(sent.note ? { note: sent.note } : {}) }) + '\n');
    } else {
      const actionLabels: Record<string, string> = {
        say: `Oasis desktop pet says: "${spoken}"`,
        chat: spoken ? `Oasis desktop pet says: "${spoken}"` : 'Oasis desktop pet shared a random thought!',
        poke: 'Poked Oasis desktop pet!',
        stroll: 'Oasis desktop pet started strolling!',
        chase: sent.note ?? 'Oasis desktop pet is chasing your cursor!',
        trick: 'Triggered Oasis desktop pet signature trick!',
        dance: 'Oasis desktop pet started a celebration dance!',
        spin: 'Oasis desktop pet did a happy spin!',
        treat: 'Tossed a treat to Oasis desktop pet!',
      };
      io.stdout(formatLine(actionLabels[target] ?? `Triggered Oasis desktop pet (${target})!`, io, width));
    }
    return 0;
  }

  const ctx = openSettingsContext(env);
  try {
    if ((!target && !hasMutationFlag) || target === 'status') {
      const cfg = ctx.settings.getConfig();
      const pet = cfg.desktopPet;
      const inAppActive = (cfg.sensory.entityMode === 'companion' || cfg.sensory.entityMode === 'hybrid')
        && cfg.sensory.activeEntityPackId === `vector:${pet.character}`;
      if (flags.has('--json')) {
        io.stdout(JSON.stringify({
          desktopPet: pet,
          entityMode: cfg.sensory.entityMode,
          activeEntityPackId: cfg.sensory.activeEntityPackId,
          inAppActive,
          floatingSupported: isMac,
        }, null, 2) + '\n');
      } else if (io.terminal?.isTTY) {
        const lines = [
          `Companion    ${pet.character}`,
          `Style        ${pet.style}`,
          `Floating     ${pet.enabled ? 'On' : 'Off'}${isMac ? '' : ' (macOS only)'}`,
          `Size         ${pet.size}`,
          `Temperament  ${pet.temperament}`,
          `Anchor       ${pet.anchor}`,
          `Roam         ${pet.autonomousRoam ? 'On' : 'Off'}`,
          `Smart Pres.  ${pet.smartPresence ? 'On' : 'Off'}`,
          `Market       ${pet.showMarketTicker ? (pet.marketPriceOnly ? 'On (Price only)' : 'On') : 'Off'}`,
          `Composer     ${inAppActive ? `Active (vector:${pet.character})` : cfg.sensory.activeEntityPackId ?? cfg.sensory.entityMode}`,
        ];
        io.stdout(fitHelp(lines.join('\n'), width) + '\n');
      } else {
        io.stdout(
          `enabled=${pet.enabled} character=${pet.character} style=${pet.style} size=${pet.size} temperament=${pet.temperament} anchor=${pet.anchor} alwaysOnTop=${pet.alwaysOnTop} autonomousRoam=${pet.autonomousRoam} smartPresence=${pet.smartPresence} showMarketTicker=${pet.showMarketTicker} marketPriceOnly=${pet.marketPriceOnly} inApp=${inAppActive}\n`,
        );
      }
      return 0;
    }

    const desktopPetPatch: Partial<DesktopPetConfig> = {};
    const sensoryPatch: Partial<SensoryConfig> = {};
    let chosenChar: DesktopPetCharacter | undefined;

    if (target === 'on') {
      if (extra.length > 1) return emitError(io, flags, `Unexpected argument: ${extra[1]}`);
      desktopPetPatch.enabled = true;
      if (extra[0]) {
        const ch = DesktopPetCharacterSchema.safeParse(extra[0]);
        if (!ch.success) return emitError(io, flags, `Invalid character "${extra[0]}". Choose: ${DESKTOP_PET_CHARACTERS.join(' | ')}`);
        chosenChar = ch.data;
        desktopPetPatch.character = ch.data;
      }
    } else if (target === 'off') {
      if (extra.length > 0) return emitError(io, flags, `Unexpected argument: ${extra[0]}`);
      desktopPetPatch.enabled = false;
    } else if (target === 'character') {
      if (extra.length !== 1) return emitError(io, flags, `Pass a character: ${DESKTOP_PET_CHARACTERS.join(' | ')}`);
      const ch = DesktopPetCharacterSchema.safeParse(extra[0]);
      if (!ch.success) return emitError(io, flags, `Invalid character "${extra[0]}". Choose: ${DESKTOP_PET_CHARACTERS.join(' | ')}`);
      chosenChar = ch.data;
      desktopPetPatch.character = ch.data;
    } else if (target === 'style') {
      if (extra.length !== 1) return emitError(io, flags, `Pass a style: ${DESKTOP_PET_STYLES.join(' | ')}`);
      const st = DesktopPetStyleSchema.safeParse(extra[0]);
      if (!st.success) return emitError(io, flags, `Invalid style "${extra[0]}". Choose: ${DESKTOP_PET_STYLES.join(' | ')}`);
      style = st.data;
    } else if (target === 'size') {
      if (extra.length !== 1) return emitError(io, flags, `Pass a size: ${DESKTOP_PET_SIZES.join(' | ')}`);
      const sz = DesktopPetSizeSchema.safeParse(extra[0]);
      if (!sz.success) return emitError(io, flags, `Invalid size "${extra[0]}". Choose: ${DESKTOP_PET_SIZES.join(' | ')}`);
      size = sz.data;
    } else if (target === 'anchor') {
      if (extra.length !== 1) return emitError(io, flags, `Pass an anchor: ${CLI_PET_ANCHORS.join(' | ')}`);
      if (!isCliPetAnchor(extra[0]!)) return emitError(io, flags, `Invalid anchor "${extra[0]}". Choose: ${CLI_PET_ANCHORS.join(' | ')}`);
      anchor = extra[0] as CliPetAnchor;
    } else if (target) {
      if (extra.length > 0) return emitError(io, flags, `Unexpected argument: ${extra[0]}`);
      const charParsed = DesktopPetCharacterSchema.safeParse(target);
      if (!charParsed.success) {
        return emitError(io, flags, `Invalid pet option "${target}". Use: status | on | off | character | style | size | anchor | say | chat | poke | stroll | chase | trick | dance | spin | treat | ${DESKTOP_PET_CHARACTERS.join(' | ')}`);
      }
      chosenChar = charParsed.data;
      desktopPetPatch.character = charParsed.data;
    }

    if (size) desktopPetPatch.size = size;
    if (style) desktopPetPatch.style = style;
    if (temperament) desktopPetPatch.temperament = temperament;
    if (marketOn) desktopPetPatch.showMarketTicker = true;
    if (marketOff) desktopPetPatch.showMarketTicker = false;
    if (priceOnlyOn) desktopPetPatch.marketPriceOnly = true;
    if (priceOnlyOff) desktopPetPatch.marketPriceOnly = false;
    if (roamOn) desktopPetPatch.autonomousRoam = true;
    if (roamOff) desktopPetPatch.autonomousRoam = false;
    if (smartOn) desktopPetPatch.smartPresence = true;
    if (smartOff) desktopPetPatch.smartPresence = false;
    if (anchor) {
      desktopPetPatch.anchor = anchor as DesktopPetAnchor;
      desktopPetPatch.x = null;
      desktopPetPatch.y = null;
    }
    if (inApp) {
      const cur = ctx.settings.getConfig();
      const activeChar = chosenChar ?? cur.desktopPet.character;
      if (String(activeChar).startsWith('custom:')) {
        return emitError(io, flags, 'Custom sprite-sheet companions run in the floating desktop companion and cannot be bound as vector Composer Stage packs.');
      }
      sensoryPatch.entityMode = cur.sensory.entityMode === 'hybrid' ? 'hybrid' : 'companion';
      sensoryPatch.activeEntityPackId = `vector:${activeChar}`;
    }

    const configPatch: OasisConfigPatch = {
      ...(Object.keys(desktopPetPatch).length ? { desktopPet: desktopPetPatch } : {}),
      ...(Object.keys(sensoryPatch).length ? { sensory: sensoryPatch } : {}),
    };
    const next = ctx.settings.updateConfig(configPatch);
    const legacyBody: Record<string, unknown> = {
      ...(Object.keys(desktopPetPatch).length ? { desktopPet: desktopPetPatch } : {}),
      ...(sensoryPatch.entityMode !== undefined ? { entityMode: sensoryPatch.entityMode } : {}),
      ...(sensoryPatch.activeEntityPackId !== undefined ? { activeEntityPackId: sensoryPatch.activeEntityPackId } : {}),
    };
    const liveSidecar = Boolean(readLiveServerInfo(env));
    await notifySettingsChange(io, '/api/settings', legacyBody);

    const pet = next.desktopPet;
    const inAppActive = (next.sensory.entityMode === 'companion' || next.sensory.entityMode === 'hybrid')
      && next.sensory.activeEntityPackId === `vector:${pet.character}`;
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({
        ok: true,
        desktopPet: pet,
        ...(Object.keys(sensoryPatch).length ? {
          entityMode: next.sensory.entityMode,
          activeEntityPackId: next.sensory.activeEntityPackId,
        } : {}),
        inAppActive,
        floatingSupported: isMac,
        sidecarRunning: liveSidecar,
      }) + '\n');
      return 0;
    }

    let message: string;
    if (target === 'on') {
      const offlineNote = isMac && !liveSidecar ? ' · starts floating once Antigravity Sidecar is running' : '';
      message = isMac
        ? `Oasis desktop pet enabled (${pet.character}, ${pet.size}, ${pet.anchor})${offlineNote}`
        : `Oasis desktop pet preference saved (${pet.character}) · floating window requires macOS; use "agy-oasis pet ${pet.character} --in-app" for Composer Stage`;
    } else if (target === 'off') {
      message = 'Oasis desktop pet disabled';
    } else if (chosenChar) {
      if (inApp) {
        message = `Oasis companion set to ${pet.character} (active on Composer Stage)`;
      } else if (!pet.enabled) {
        message = isMac
          ? `Oasis desktop pet set to ${pet.character} · run "agy-oasis pet on" to float or pass --in-app for Composer Stage`
          : `Oasis desktop pet set to ${pet.character} · floating window requires macOS; pass --in-app for Composer Stage`;
      } else {
        message = `Oasis desktop pet set to ${pet.character} (${pet.size}, ${pet.anchor})`;
      }
    } else {
      message = `Oasis desktop pet updated (${pet.character}, ${pet.size}, ${pet.anchor}${inApp ? ', active on Composer Stage' : ''})`;
    }
    io.stdout(formatLine(message, io, width));
    return 0;
  } finally {
    ctx.db.close();
  }
}
