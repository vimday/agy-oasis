---
name: oasis-atelier
description: Design and apply Oasis OKLCH themes (including Spacewalk & Cyberpunk), Zen/Studio/Stage scenes, 6 stage visualizers, 10-piece Masterpiece Melody & Concert Queue settings, reactive hook rules, entity/sound packs, PrismPet batch imports, and Daily Focus Recaps using the oasis MCP server.
---

# Oasis Atelier

Use this skill when the user asks to customize Antigravity with Oasis (`agy-oasis`), create or switch OKLCH themes, choose stage visualizers or Masterpiece Melody pieces, configure reactive hook rules, batch-import PrismPet sprites, or generate a Daily Focus Recap.

## Built-In Defaults & Catalogs

- **Non-Invasive Defaults**: `applyToHost: false`, `translateHostUi: false`, `locale: 'auto'` (inherits Antigravity's native Dark/Light polarity and rendered language unless opted in).
- **7 Curated OKLCH Themes**: `mist`, `alabaster`, `moss`, `obsidian`, `vesper`, `spacewalk` (orbital midnight-indigo), `cyberpunk` (neon-noir obsidian-violet).
- **6 Stage Visualizers**: `piano` (35-key sculpted grand piano), `spacewalk` (starfield), `cyberpunk` (neon grid), `spectrum` (60-bar ripple), `pulse` (2px horizon line), `off`.
- **10 Masterpiece Melody Tracks** (`melody` typing mode w/ full CJK IME support, `keymap` chromatic mode, `repeat` or `queue` Concert Queue): `nocturne` (Chopin Op. 9 No. 2), `antigravity` (Zero-G Drift), `clair-de-lune` (Debussy), `gymnopedie` (Satie No. 1), `canon` (Pachelbel), `fur-elise` (Beethoven), `moonlight` (Beethoven), `minuet` (Bach), `prelude-c` (Bach), `gnossienne` (Satie No. 1).
- **Quick Shortcuts**: `Alt+Shift+K` Quick Command Palette, `Alt+Shift+O` Oasis Popover, `Alt+Shift+M` Mute/Unmute, `Alt+Shift+E` Prompt Enhancer.

## Available `oasis` MCP Tools

- `oasis_status`: Inspect active scene (`zen` | `studio` | `stage`), daemon/CLI mode, active sessions, context window, and `5h`/`7d` quota headroom.
- `oasis_set_scene`: Switch between `zen`, `studio`, and `stage`.
- `oasis_create_pack`: Validate and install a sandboxed Open Pack (`theme`, `scene`, `rules`, `sound`, or `entity`) into `~/.gemini/oasis/packs/` with hot reload.
- `oasis_update_rules`: Add, toggle, or replace declarative hook-to-action rules (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop`) with cooldowns and quiet hours.
- `oasis_import_prismpet`: Batch-import PrismPet sprite species and props into validated Oasis `EntityPack` assets.
- `oasis_focus_recap`: Generate a Daily Focus Recap with focus chronometer, Terrarium milestone, token/cache efficiency, and `5h`/`7d` quota burn (renders inline via `ui://oasis/card.html` when supported).

## Workflow

1. Call `oasis_status` first to inspect the user's current scene, host polarity, and telemetry.
2. For custom OKLCH themes, use balanced parameters (`surfaceHue`, `surfaceChroma <= 0.04`, `accentHue`, `accentChroma`, `warmth`, `contrast >= 1.0`) and save via `oasis_create_pack` (`kind: "theme"`).
3. For reactive rules, set sensible `cooldownMs >= 3000` and avoid noisy triggers during quiet hours.
4. Keep all pack asset paths strictly relative (never absolute paths, `..`, or Windows reserved device names).
5. Never touch `~/.gemini/config/config.json` or `app.asar`. Report the installed pack ID or applied settings and how to revert cleanly.
