import {
  DESKTOP_PET_CHARACTERS,
  DESKTOP_PET_SIZES,
  DesktopPetCharacterSchema,
  DesktopPetSizeSchema,
  type DesktopPetAnchor,
  type DesktopPetConfig,
  type DesktopPetSize,
  type OasisConfigPatch,
  type SensoryConfig,
} from '@agy-oasis/protocol';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';
import { fitHelp } from './usage.js';

const CLI_PET_ANCHORS = ['bottomRight', 'bottomLeft', 'topRight'] as const;
type CliPetAnchor = (typeof CLI_PET_ANCHORS)[number];

interface ParsedPetArgs {
  target?: string;
  size?: DesktopPetSize;
  anchor?: CliPetAnchor;
  error?: string;
}

function isCliPetAnchor(value: string): value is CliPetAnchor {
  return (CLI_PET_ANCHORS as readonly string[]).includes(value);
}

function parsePetArgs(args: readonly string[]): ParsedPetArgs {
  const out: ParsedPetArgs = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i]!;
    if (token === '--size' || token.startsWith('--size=')) {
      const raw = token === '--size' ? (args[++i] ?? '') : token.slice('--size='.length);
      const parsed = DesktopPetSizeSchema.safeParse(raw);
      if (!parsed.success) return { error: `Invalid size "${raw}". Choose: ${DESKTOP_PET_SIZES.join(' | ')}` };
      out.size = parsed.data;
    } else if (token === '--anchor' || token.startsWith('--anchor=')) {
      const raw = token === '--anchor' ? (args[++i] ?? '') : token.slice('--anchor='.length);
      if (!isCliPetAnchor(raw)) {
        return { error: `Invalid anchor "${raw}". Choose: ${CLI_PET_ANCHORS.join(' | ')}` };
      }
      out.anchor = raw;
    } else if (!out.target) {
      out.target = token;
    } else {
      return { error: `Unexpected argument: ${token}` };
    }
  }
  return out;
}

function formatLine(text: string, io: CliIo, width: number): string {
  return (io.terminal?.isTTY ? fitHelp(text, width) : text) + '\n';
}

export async function cmdPet(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = io.env ?? process.env;
  const width = io.terminal?.columns || Number(env.COLUMNS) || 80;
  const parsed = parsePetArgs(args);
  if (parsed.error) {
    io.stderr(`${parsed.error}\n`);
    return 1;
  }

  const { target, size, anchor } = parsed;
  const inApp = flags.has('--in-app');
  const hasMutationFlag = Boolean(size || anchor || inApp);
  const isMac = process.platform === 'darwin';

  if (target === 'status' && hasMutationFlag) {
    io.stderr('Cannot combine "status" with --size, --anchor, or --in-app.\n');
    return 1;
  }

  const ctx = openSettingsContext(env);
  try {
    if ((!target && !hasMutationFlag) || target === 'status') {
      const cfg = ctx.settings.getConfig();
      const pet = cfg.desktopPet;
      const inAppActive = cfg.sensory.entityMode === 'companion' && cfg.sensory.activeEntityPackId === `vector:${pet.character}`;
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
          `Floating     ${pet.enabled ? 'On' : 'Off'}${isMac ? '' : ' (macOS only)'}`,
          `Size         ${pet.size}`,
          `Anchor       ${pet.anchor}`,
          `Composer     ${inAppActive ? `Active (vector:${pet.character})` : cfg.sensory.activeEntityPackId ?? cfg.sensory.entityMode}`,
        ];
        io.stdout(fitHelp(lines.join('\n'), width) + '\n');
      } else {
        io.stdout(
          `enabled=${pet.enabled} character=${pet.character} size=${pet.size} anchor=${pet.anchor} alwaysOnTop=${pet.alwaysOnTop} inApp=${inAppActive}\n`,
        );
      }
      return 0;
    }

    const desktopPetPatch: Partial<DesktopPetConfig> = {};
    const sensoryPatch: Partial<SensoryConfig> = {};

    if (target === 'on') {
      desktopPetPatch.enabled = true;
    } else if (target === 'off') {
      desktopPetPatch.enabled = false;
    } else if (target) {
      const charParsed = DesktopPetCharacterSchema.safeParse(target);
      if (!charParsed.success) {
        io.stderr(`Invalid pet option "${target}". Use: status | on | off | ${DESKTOP_PET_CHARACTERS.join(' | ')}\n`);
        return 1;
      }
      desktopPetPatch.character = charParsed.data;
    }

    if (size) desktopPetPatch.size = size;
    if (anchor) {
      desktopPetPatch.anchor = anchor as DesktopPetAnchor;
      desktopPetPatch.x = null;
      desktopPetPatch.y = null;
    }
    if (inApp) {
      const activeChar = desktopPetPatch.character ?? ctx.settings.getConfig().desktopPet.character;
      sensoryPatch.entityMode = 'companion';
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
    await notifySettingsChange(io, '/api/settings', legacyBody);

    const pet = next.desktopPet;
    const inAppActive = next.sensory.entityMode === 'companion' && next.sensory.activeEntityPackId === `vector:${pet.character}`;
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
      }) + '\n');
      return 0;
    }

    let message: string;
    if (target === 'on') {
      message = isMac
        ? `Oasis desktop pet enabled (${pet.character}, ${pet.size}, ${pet.anchor})`
        : `Oasis desktop pet preference saved (${pet.character}) · floating window requires macOS; use "agy-oasis pet ${pet.character} --in-app" for Composer Stage`;
    } else if (target === 'off') {
      message = 'Oasis desktop pet disabled';
    } else if (target) {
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
