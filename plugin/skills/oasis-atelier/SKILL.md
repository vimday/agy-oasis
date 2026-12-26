---
name: oasis-atelier
description: Customize Oasis for Antigravity and agy. Use for Zen, Studio and Stage, OKLCH themes, typing music, visualizers, packs, reactive rules, focus recaps and external workers.
---

# Oasis Atelier

Use the `oasis` MCP server. Before changing a setting, call `oasis_status` to check the active scene, mute state, theme, visualizer and track. Preserve existing preferences outside the requested change. After a write, check the result and report what changed and how to revert it.

## Modes and sound

Use `oasis_set_scene` with the lowercase `scene` ID. Pass a boolean `muted` only to override the preset’s sound setting.

| Mode | ID | Preset | Quick Controls |
| :--- | :--- | :--- | :--- |
| Zen | `zen` | Quiet focus. Hide progress effects and companions. Mute sound. | Toggle mirroring auto-mute and, when telemetry is enabled, focus tracking. |
| Studio · default | `studio` | Track progress, generation speed and cache activity with Vibe Band (`band`), a progress orb and perimeter ring. Mute sound. | Choose a visualizer. |
| Stage | `stage` | Play as you type with keys, companion and border effects. Turn on felt piano sound. | Choose a piece or **Key-Mapped** for free play. |

Open **Quick Controls** with `Alt+Shift+O` to switch modes, toggle sound, check quota or navigate to a page. Use **Modes** for detailed settings and **Restore mode defaults**. Reapplying a preset resets its effects and sound state, retaining track and volume. To change sound alone, use `Alt+Shift+M` or `agy-oasis piano mute` / `agy-oasis piano unmute`. Automatic muting during screen mirroring is on by default.

Use `agy-oasis scene` to inspect the current mode and `agy-oasis tui` for interactive controls. In the TUI, press `1`, `2` or `3` to switch to Zen, Studio or Stage.

### Typing music

Run `agy-oasis piano <option>` to change one setting. New installations start with `melody`, Debussy’s *Clair de Lune* (`clair-de-lune`) and `repeat`. Selecting a track returns typing to `melody`.

- Typing options are `melody` for advancing a piece and `keymap` for free play. Playback options are `repeat` and `queue`.
- Track IDs are `clair-de-lune`, `nocturne`, `antigravity`, `gymnopedie`, `canon`, `fur-elise`, `moonlight`, `minuet`, `prelude-c` and `gnossienne`.
- Visualizer IDs are `band`, `caustic` (Caustic Loom), `kintsugi` (Kintsugi Seam), `murmur` (Starling Murmuration), `pendulum` (Pendulum Wave), `chladni` (Chladni Sand), `origami` (Kinetic Origami), `celestial`, `koi`, `arcade`, `ferro`, `melodyhop`, `duel`, `cyberrun`, `piano`, `spacewalk`, `cyberpunk`, `spectrum`, `pulse` and `off`. Choosing `off` hides the visualizer.

## Desktop Robot & Pet Companions

Oasis includes six multi-frame animated desktop companions with 70 high-resolution poses and skins — **Maltese** (`pup`, 线条小狗·小白), **Golden** (`golden`, 线条小狗·小金毛), **Blue Whale** (`whale`, DeepSeek 蓝鲸娘 / 蓝色大肥鱼), **Rocky** (`rocky`, Project Hail Mary Eridian), **Joi** (`joi`, Blade Runner 2049 grounded cinema companion), and **TARS** (`tars`, Interstellar 4-slab tactical monolith) — plus **open community atlas import** supporting **Confirmo (`8×7`, auto `#FF00FF` chromakey + de-spill)**, **ChatGPT/Codex (`8×9`/`8×11` + `pet.json`)**, and **`oasis-pet.json`** packages under `~/.gemini/oasis/pet-art/<slug>/`. Companions react live to Antigravity thinking, tool use, streaming, approval gates, errors, completion, and multi-agent subagents across both the Composer Stage (`vector:pup|golden|whale|rocky|joi|tars`) and the optional native macOS Metal 3.0 floating companion (`NSPanel`, strict `0.0%` idle CPU/GPU).

- Run `agy-oasis pet status` to inspect current companion settings, bond level, and custom roster.
- Run `agy-oasis pet on [pup|golden|whale|rocky|joi|tars|custom:<slug>]` or `agy-oasis pet off` to toggle the floating desktop companion.
- Run `agy-oasis pet whale --style chibi` to select the Chibi Whale sailor with her blue plush toy. Use `agy-oasis pet whale --style auto` to restore mood-based outfits.
- Golden stays seated and can high-five. Tap either sleeping dog to wake it. Maltese, Joi and Rocky have built-in walks. All seven Joi outfits share one black-coat walk and retain their own hand interactions. Use `stroll` for forward approaches and `chase` for lateral companions such as Rocky. A compatible local `pet-art/<id>/walk.png` or `walk.webp` can override the built-in take.
- Run `agy-oasis pet import <path> [--id <slug>] [--name "<Name>"]`, `agy-oasis pet list`, or `agy-oasis pet remove <id>` to import or manage Confirmo, Codex/ChatGPT, or custom `oasis-pet.json` sprite atlases (PNG, WebP, ZIP, or folder).
- Run `agy-oasis pet character <id>`, `agy-oasis pet style <id>`, `agy-oasis pet size <sm|md|lg|xl>`, `agy-oasis pet anchor <bottomRight|bottomLeft|topRight>`, `agy-oasis pet --roam|--no-roam` (gentle autonomous walking with stride-locked frames), `agy-oasis pet --smart-presence|--no-smart-presence` (auto Edge Peek when Antigravity is focused), `agy-oasis pet stroll|chase|trick|dance|chat`, `agy-oasis pet --market [--price-only]` (opt-in glass market ticker), or `agy-oasis pet say "<text>"`. Drag onto any visible window's top edge to **Perch** (zero Screen Recording permission) or onto an outer screen edge for **Edge Peek 2.0**; multi-agent orbital satellite dots show concurrent subagents/workers with one-click focus.
- Configure everything visually inside **Modes → Desktop Robot & Companions**, including live sprite-sheet preview, drag-and-drop custom atlas import, and one-click **Sync to Composer Stage**.

## Themes

Oasis follows the host language and color scheme initially. Host recoloring and translation are opt-in. Open **Appearance** and choose **Compare** to preview a palette. **Cancel** discards it. **Apply** saves it.

Use `agy-oasis theme <preset>` to choose one of 24 OKLCH palettes without changing the host switch.

- Light presets (9) are `mist`, `alabaster`, `latte`, `solarized`, `sakura`, `porcelain`, `matcha`, `washi` and `travertine`.
- Dark presets (15) are `moss`, `obsidian`, `vesper`, `spacewalk`, `cyberpunk`, `dracula`, `tokyonight`, `nord`, `catppuccin`, `gruvbox`, `rosepine`, `carbon`, `verdigris`, `bordeaux` and `titanium`.

The switch in **Appearance** controls host colors. The equivalent CLI commands are `agy-oasis theme host-on` and `agy-oasis theme host-off`.

For terminal themes, use `agy-oasis theme cli-sync` only when the user wants to export palettes. In `agy`, run `/theme` to choose **Oasis Current** or a fixed preset. Report any skipped files and preserve user edits. Run `agy-oasis theme cli-stop` to pause updates while keeping exports.

## Packs and rules

- Call `oasis_create_pack` with a `pack` manifest of kind `entity`, `sound`, `theme`, `scene` or `rules`. Use relative asset paths without parent traversal or Windows reserved device names. Report the installed pack ID.
- For custom themes, start with low surface chroma and check text contrast in the preview.
- Use `oasis_update_rules` with `rules`, `packId` and `name`. Choose the relevant hook from `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` and `Stop`. Use cooldowns and quiet hours to limit repeated notifications.
- Store packs in the Oasis data directory, normally `~/.gemini/oasis/packs/`. Never edit `~/.gemini/config/config.json` or patch `app.asar`.

## Focus and usage

Use `oasis_focus_recap` with an optional `days` value from 1 to 90 for focus, turns, token usage and estimated costs. For a shareable PNG, select a date in **Usage**, choose **Focus card**, pick **Dawn**, **Sunset** or **Night**, and save locally. The card includes only the date, focus time and turns.

## External workers

For a requested external task, inspect configured backends with `external_list_workers`. Send only the necessary context to the selected provider.

- Use `external_ask` with a `prompt` for a single turn.
- Use `external_worker_run` to start a tracked task or inspect it by `sessionId`.
- Use `external_wait_workers` with `members` and `until` set to `any` or `all` to wait for a group.
