---
name: oasis-atelier
description: Design and apply Oasis OKLCH themes (14 presets including Spacewalk & Cyberpunk), Zen/Studio/Stage scenes, 6 stage visualizers, 10-piece Masterpiece Melody & Concert Queue settings, reactive hook rules, Open Packs (entity/sound/theme/scene/rules), Daily Focus Recaps, and external subagent orchestration using the oasis MCP server.
---

# Oasis Atelier

Use this skill when the user asks to customize Antigravity with Oasis (`agy-oasis`), create or switch OKLCH themes, choose stage visualizers or Masterpiece Melody pieces, configure reactive hook rules, install Open Packs, generate a Daily Focus Recap, or coordinate external subagent workers.

## Built-In Defaults & Catalogs

- **Quiet Luxury `studio` Default (Zero-Intrusion, `0%` Idle CPU)**: `scene: 'studio'`, `applyToHost: false`, `translateHostUi: false`, `locale: 'auto'`, `muted: true` (1-click Felt Piano Nocturne ready via `acousticEngine: 'felt'`, `pianoTypingMode: 'melody'`, `pianoMelodyTrack: 'nocturne'`), borderless Horizon Pulse (`pianoMode: 'pulse'`), architectural Perimeter Ring (`perimeterRingEnabled: true`), Progress Orb (`progress-orb`), and `fpsCap: 0`.
- **4 Light OKLCH Presets**: `mist`, `alabaster`, `latte` (Catppuccin Latte), and `solarized` (Solarized Light).
- **10 Dark OKLCH Presets**: `moss`, `obsidian`, `vesper`, `spacewalk`, `cyberpunk`, `dracula`, `tokyonight`, `nord`, `catppuccin`, and `gruvbox`.
- To preview a theme without saving, open **Appearance** in Studio, start **Compare**, and choose the candidate (`Esc` cancels; **Apply** saves).
- For a focus card, select a date in the **Usage** calendar, open **Focus card**, choose **Dawn**, **Sunset**, or **Night**, and save the `1600 × 840` PNG locally. The MCP recap is a separate, more detailed report.
- **6 Stage Visualizers**: `piano` (35-key sculpted grand piano), `spacewalk` (starfield), `cyberpunk` (neon grid), `spectrum` (60-bar ripple), `pulse` (borderless horizon line), `off`.
- **10 Masterpiece Melody Tracks** (`melody` typing mode w/ full CJK IME support, `keymap` chromatic mode, `repeat` or `queue` Concert Queue): `nocturne` (Chopin Op. 9 No. 2), `antigravity` (Zero-G Drift), `clair-de-lune` (Debussy), `gymnopedie` (Satie No. 1), `canon` (Pachelbel), `fur-elise` (Beethoven), `moonlight` (Beethoven), `minuet` (Bach), `prelude-c` (Bach), `gnossienne` (Satie No. 1).
- **Quick Shortcuts**: `Alt+Shift+K` Quick Command Palette, `Alt+Shift+O` Quick Controls (4-tab `Usage | Zen | Studio | Stage` popover), `Alt+Shift+M` Mute/Unmute, `Alt+Shift+E` Prompt Enhancer.

## Available `oasis` MCP Tools (9 Tools)

### Oasis Workspace & Packs (`oasis_*`)
- `oasis_status`: Inspect current scene preset (`zen` | `studio` | `stage`), active App+CLI sessions, installed packs, rules, focus chronometer, and `5h`/`7d` quota headroom (renders inline via `ui://oasis/card.html` when supported).
- `oasis_set_scene`: Switch progressive scene preset (`zen`, `studio`, or `stage`) and optionally toggle `muted`.
- `oasis_create_pack`: Validate and install a sandboxed Open Pack (`entity`, `sound`, `theme`, `scene`, or `rules`) into `~/.gemini/oasis/packs/` with hot reload.
- `oasis_update_rules`: Save declarative hook-to-action rules (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop`) with cooldowns and quiet hours (`packId`, `name`, `rules`).
- `oasis_focus_recap`: Return daily Focus Chronometer stats, Terrarium progression, and App+CLI token/cost recap (`days: 1..90`; renders inline via `ui://oasis/card.html` when supported).

### External Subagent Orchestration (`external_*`)
- `external_list_workers`: Inspect configured external subagent backends (Codex, Claude Code, Custom API, Companion) and active or recent worker sessions (optional `conversationId`).
- `external_ask`: Send a fast single-turn `prompt` to an external subagent backend (optional `target`, `systemPrompt`, `reasoningEffort`, `cwd`).
- `external_worker_run`: Start or inspect a tracked background external subagent worker session (`target`, `prompt`, `sessionId`, `conversationId`, `waitOnly`, `waitMs`, `cwd`).
- `external_wait_workers`: Await completion (`until: 'any' | 'all'`, `waitMs`) of a batch of external subagent worker `members`.

## Workflow

1. Call `oasis_status` first to inspect the user's current scene, host polarity, and telemetry.
2. For custom OKLCH themes, use balanced parameters (`surfaceHue`, `surfaceChroma <= 0.04`, `accentHue`, `accentChroma`, `warmth`, `contrast >= 1.0`) and save via `oasis_create_pack` (`kind: "theme"`).
3. For reactive rules, set sensible `cooldownMs >= 3000` and avoid noisy triggers during quiet hours.
4. Keep all pack asset paths strictly relative (never absolute paths, `..`, or Windows reserved device names).
5. Never touch `~/.gemini/config/config.json` or `app.asar`. Report the installed pack ID or applied settings and how to revert cleanly.
