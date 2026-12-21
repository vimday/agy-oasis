---
name: oasis-atelier
description: Design and apply Oasis OKLCH themes (14 presets synced across Host, Dashboard & Sidecar), Zen, Studio and Stage modes, 10 zero-idle visualizers (led by Melody Hop `melodyhop`, Vibe Coding Band `band` & Shadow Brawl `duel`), 10-piece Masterpiece Melody & Concert Queue settings, Non-TUN Proxy, reactive hook rules, Open Packs, Daily Focus Recaps, and external subagent orchestration using the oasis MCP server.
---

# Oasis Atelier

Use this skill when the user asks to customize Antigravity with Oasis (`agy-oasis`), create or switch OKLCH themes, choose stage visualizers or Masterpiece Melody pieces, configure reactive hook rules, install Open Packs, generate a Daily Focus Recap, or coordinate external subagent workers.

## Modes

Oasis is the workspace. Zen, Studio and Stage are presets available in the same workspace. Keep their lowercase scene IDs in CLI and MCP requests.

| Preset | ID | Behavior |
| :--- | :--- | :--- |
| Zen | `zen` | Focus quietly. Hide progress animations and companions, and mute sound. |
| Studio (default) | `studio` | Track work with **Melody Hop** (`melodyhop`) musical stepping-stones, warm Felt Piano Nocturne typing, progress orb, perimeter ring and speed indicator at `0%` idle CPU (auto-mutes on screen mirror). |
| Stage | `stage` | Play while typing. Turn on the keyboard, companion, border effects and felt piano sound. |

Use zero-scroll Bento **Quick Controls** (`Alt+Shift+O`) for the 3-column panoramic mode switcher, mute toggle, inline 2×2 mode-contextual quick settings (Visualizer, Host Theme, Perimeter Ring, Mirror Auto-Zen, Focus Timer, Living Stage/Companion, Sound, Play Style, and Track — 1 click away without opening Sidecar or Dashboard), compact quota KPIs, and single-row page footer. Arrow keys move focus. Press `Enter` to switch. Use **Modes** for full sound, effects, companions and **Restore mode defaults**. Switching modes or restoring defaults retains volume and track but reapplies the preset’s mute setting.

In an interactive terminal, `agy-oasis scene` shows the current mode and sound status. `agy-oasis tui` shows pending changes. Press `1`, `2` or `3` for Zen, Studio or Stage.

## Built-In Defaults & Catalogs

- Oasis follows the host language and color scheme (`locale: 'auto'`, `applyToHost: false`, `translateHostUi: false`). The initial typing mode is `melody` with the `nocturne` track.
- **4 Light OKLCH Presets**: `mist`, `alabaster`, `latte` (Catppuccin Latte), and `solarized` (Solarized Light).
- **10 Dark OKLCH Presets**: `moss`, `obsidian`, `vesper`, `spacewalk`, `cyberpunk`, `dracula`, `tokyonight`, `nord`, `catppuccin`, and `gruvbox`.
- To preview a theme without saving, open **Appearance** in Oasis, start **Compare** and choose a candidate. Press `Esc` to cancel or **Apply** to save.
- For a focus card, select a date in the **Usage** calendar, open **Focus card**, choose **Dawn**, **Sunset**, or **Night**, and save the `1600 × 840` PNG locally. The MCP recap is a separate, more detailed report.
- **10 zero-idle visualizer choices** include `melodyhop` (**Melody Hop**, default in Studio — slow, playful musical stepping-stones driven by real Masterpiece Melody pitches, soft Felt Piano chimes, calm AI lanterns, and direct click-to-play with strict `0%` idle CPU), `band` (**Vibe Band** — 4-piece Vibe Coding live ensemble with Synth-Coder, Lead Guitar, Bass, and Drums, spotlight solos, click-to-solo, and 8-beat Encore drops at `0%` idle CPU), `duel` (**Shadow Brawl** — 4-fighter 2v2 Wuxia squad melee with katana/daggers/spear combos, Qi wave parries, and 4-way mid-air clash ultimates at `0%` idle CPU), `cyberrun` (**Vector Runner** — interactive line-art cyberpunk runner), `piano` (35-key sculpted grand piano), `spacewalk` (starfield), `cyberpunk` (neon grid), `spectrum` (60-bar ripple), `pulse` (borderless horizon line), and `off`.
- **10 Masterpiece Melody Tracks** (`melody` typing mode w/ full CJK IME support, `keymap` chromatic mode, `repeat` or `queue` Concert Queue): `nocturne` (Chopin Op. 9 No. 2), `antigravity` (Zero-G Drift), `clair-de-lune` (Debussy), `gymnopedie` (Satie No. 1), `canon` (Pachelbel), `fur-elise` (Beethoven), `moonlight` (Beethoven), `minuet` (Bach), `prelude-c` (Bach), `gnossienne` (Satie No. 1).
- Press `Alt+Shift+K` for the command palette, `Alt+Shift+M` for sound and `Alt+Shift+E` for prompt enhancement.

## Available `oasis` MCP Tools (9 Tools)

### Oasis Workspace & Packs (`oasis_*`)
- Use `oasis_status` to check the current mode, mute state, theme preset, piano settings, active session count, pack count and focus time.
- Call `oasis_set_scene` with `scene` set to `zen`, `studio` or `stage` to apply a mode. The optional `muted` value overrides the preset’s mute setting.
- `oasis_create_pack`: Validate and install a sandboxed Open Pack (`entity`, `sound`, `theme`, `scene`, or `rules`) into `~/.gemini/oasis/packs/` with hot reload.
- `oasis_update_rules`: Save declarative hook-to-action rules (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop`) with cooldowns and quiet hours (`packId`, `name`, `rules`).
- `oasis_focus_recap`: Return daily Focus Chronometer stats, Terrarium progression, and App+CLI token/cost recap (`days: 1..90`; renders inline via `ui://oasis/card.html` when supported).

### External Subagent Orchestration (`external_*`)
- `external_list_workers`: Inspect configured external subagent backends (Codex, Claude Code, Custom API, Companion) and active or recent worker sessions (optional `conversationId`).
- `external_ask`: Send a fast single-turn `prompt` to an external subagent backend (optional `target`, `systemPrompt`, `reasoningEffort`, `cwd`).
- `external_worker_run`: Start or inspect a tracked background external subagent worker session (`target`, `prompt`, `sessionId`, `conversationId`, `waitOnly`, `waitMs`, `cwd`).
- `external_wait_workers`: Await completion (`until: 'any' | 'all'`, `waitMs`) of a batch of external subagent worker `members`.

## Workflow

1. Call `oasis_status` first to inspect the current mode, mute state and theme settings.
2. For custom OKLCH themes, use balanced parameters (`surfaceHue`, `surfaceChroma <= 0.04`, `accentHue`, `accentChroma`, `warmth`, `contrast >= 1.0`) and save via `oasis_create_pack` (`kind: "theme"`).
3. For reactive rules, set sensible `cooldownMs >= 3000` and avoid noisy triggers during quiet hours.
4. Keep all pack asset paths strictly relative (never absolute paths, `..`, or Windows reserved device names).
5. Never touch `~/.gemini/config/config.json` or `app.asar`. Report the installed pack ID or applied settings and how to revert cleanly.
