---
name: oasis-atelier
description: Customize Oasis for Antigravity and agy. Use for Zen, Studio and Stage, OKLCH themes, typing music, visualizers, packs, reactive rules, focus recaps and external workers.
---

# Oasis Atelier

Use the `oasis` MCP server (`oasis_status`, `oasis_open_cockpit`, `oasis_open_atelier`, `oasis_set_scene`, `oasis_focus_recap`, `oasis_create_pack`, `oasis_update_rules`, `oasis_search_history`). Before changing a setting, call `oasis_status` to check the active scene, mute state, theme, visualizer and track. Preserve existing preferences outside the requested change. After a write, check the result and report what changed and how to revert it. When opening the full Oasis side panel helps the user, surface the one-click pill `[Oasis](sidecar://agy-oasis/oasis/)`.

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
- Focus soundscapes (`agy-oasis piano ambient <off|brown-noise|rain-window|lofi-warmth>`) synthesize zero-asset procedural ambient audio with pitch-mapped stereo piano and sympathetic reverb, automatically silencing on mute or screen mirror.
- Track IDs are `clair-de-lune`, `nocturne`, `antigravity`, `gymnopedie`, `canon`, `fur-elise`, `moonlight`, `minuet`, `prelude-c` and `gnossienne`.
- Visualizer IDs are `band`, `caustic` (Caustic Loom), `kintsugi` (Kintsugi Seam), `murmur` (Starling Murmuration), `pendulum` (Pendulum Wave), `chladni` (Chladni Sand), `origami` (Kinetic Origami), `celestial`, `koi`, `arcade`, `ferro`, `melodyhop`, `duel`, `cyberrun`, `piano`, `spacewalk`, `cyberpunk`, `spectrum`, `pulse` and `off`. Choosing `off` hides the visualizer.

## Desktop Robot & Pet Companions

Oasis includes 6 Classic companions — Maltese (`pup`), Golden (`golden`), Blue Whale (`whale`), Rocky (`rocky`), Joi (`joi`), TARS (`tars`) — plus 4 original AI Personas — Claude-chan (`claude`), Gemini Twin-Star (`gemini`), ChatGPT White Dragon (`chatgpt`), Grok Midnight (`grok`). They react to session activity on the Composer Stage and the optional macOS floating panel. Import Confirmo (`8×7`), ChatGPT/Codex (`8×9` or `8×11` with `pet.json`) or `oasis-pet.json` packs under `$AGY_OASIS_HOME/pet-art/<slug>/` (default home `~/.gemini/oasis`).

- Run `agy-oasis pet status` to inspect current companion settings, bond level, and custom roster.
- Run `agy-oasis pet on [pup|golden|whale|rocky|joi|tars|claude|gemini|chatgpt|grok|custom:<slug>]` or `agy-oasis pet off` to toggle the floating desktop companion.
- Run `agy-oasis pet whale --style chibi` to select the Chibi Whale sailor with her blue plush toy. Use `agy-oasis pet whale --style auto` to restore mood-based outfits.
- Drag the body on macOS to reposition. Steps continue during movement and settle on pause or release. Maltese, Golden, Whale, Joi, TARS and all 4 AI Personas (`claude`, `gemini`, `chatgpt`, `grok`) face forward (`stroll`), and Rocky moves sideways (`chase`). Community packs need `walk` or both `walkleft` and `walkright` to walk during a drag.
- Tap a sleeping dog to wake it or a paw to high-five while idle. Tap the head or body for a greeting on supported built-in looks, including Chibi Whale. Replacement portraits keep ordinary touch responses. Pair a custom Maltese, Golden, Whale, Joi or Rocky portrait with its own `pet-art/<id>/walk.png` or `walk.webp`.
- Joi’s Coat, Cyber and Billboard outfits have dedicated 72-frame walks (9×8, 352 px, 24 fps), while Rain, Noir, Sync and Concerned borrow the bundled Coat walk and restore on landing. Use `agy-oasis pet on joi --style hologram` to select Hologram.
- With the bundled (or local) transparent still and clips, `agy-oasis pet on joi --style auto` shows Hologram once for about 24 seconds after 2.5 seconds of continuous Waiting, and once for about 12 seconds after 45 seconds of continuous Idle. Only a tap starts a reply; choosing another outfit, Quick Play, Walk, or rapid taps exits cleanly. Zen, Sleep, Error and Reduce Motion suppress automatic appearances.
- For a transparent macOS portrait, put `pet-art/joi/hologram.webp` and two HEVC clips with alpha, `pet-local/joi-idle.mov` and `pet-local/joi-talk.mov` (320–1280 × 320–720, aspect 0.8–2.0, 0.5–16 s, ≤ 64 MiB each), under `$AGY_OASIS_HOME`. Drag to reposition without changing outfits. Tap for one reply, then resume the muted loop. Reduce Motion keeps the portrait still. With no MOV pair, the matching still and legacy `pet-local/joi-projection.mp4` (1080×1080, up to 6 s) still work.
- In Studio, select Hologram and use **Choose local video** for a single movie or the pair `idle.mp4` and `talk.mp4` (1280×640 H.264, RGB on the left, grayscale alpha on the right). The temporary selection survives switching between Hologram and Auto. The separate macOS **Joi Local Video** menu remembers a local MP4, MOV or M4V path in `pet-local/joi.path`. Unlinking keeps the source. Keep private clips and soundtracks out of releases and offline previews, including `--full-motion`.
- Run `agy-oasis pet import <path> [--id <slug>] [--name "<Name>"]`, `agy-oasis pet list`, or `agy-oasis pet remove <id>` to import or manage Confirmo, Codex/ChatGPT, or custom `oasis-pet.json` sprite atlases (PNG, WebP, ZIP, or folder).
- Run `agy-oasis pet character <id>`, `agy-oasis pet style <id>`, `agy-oasis pet size <sm|md|lg|xl>`, `agy-oasis pet anchor <bottomRight|bottomLeft|topRight>`, `agy-oasis pet --roam|--no-roam` (gentle autonomous walking with stride-locked frames), `agy-oasis pet --smart-presence|--no-smart-presence` (auto Edge Peek when Antigravity is focused), `agy-oasis pet stroll|chase|trick|dance|chat`, `agy-oasis pet --market [--price-only]` (opt-in glass market ticker), or `agy-oasis pet say "<text>"`. Drag onto any visible window's top edge to **Perch** (zero Screen Recording permission) or onto an outer screen edge for **Edge Peek 2.0**; multi-agent orbital satellite dots show concurrent subagents/workers with one-click focus.
- Configure everything visually inside **Modes → Desktop Robot & Companions**, including live sprite-sheet preview, drag-and-drop custom atlas import, and one-click **Sync to Composer Stage**.
- From the source tree, run `npm run preview:studio -- --full-motion` for `dist/studio-preview-full.html` with greetings. The smaller default preview retains walking, waking and regular taps.

## Themes

Oasis follows the host language and color scheme initially. Host recoloring and translation are opt-in. Open **Appearance** and choose **Compare** to preview a palette. **Cancel** discards it. **Apply** saves it.

Use `agy-oasis theme <preset>` to choose one of 42 APCA-W3 + OKLCH palettes (organized into 4 aesthetic schools) without changing the host switch. Oasis ships **28 flagship zero-CDP native themes** bundled inside the main plugin (`Settings → Appearance → Preset`), plus **56 total zero-CDP native themes** covering all 42 families across the standalone `agy-oasis-themes` (32) + `agy-oasis-themes-editions` (24) Marketplace packs, and opt-in `agy-oasis theme native-export [preset] [--mode dark|light|both] [--dir <path>]` to export any custom OKLCH palette as a standalone native Antigravity Theme Plugin.

- Dual-Polarity Flagships (14) are `prism` (Oasis Prism · cool-porcelain `#F5F8FA` + Zeiss sapphire `#1B5DAF` / velvet obsidian-blue `#111419` + platinum-ice `#83C2E8`), `celadon` (Song Ru-ware porcelain `#F0F5F5` + agate celadon / shadow-celadon ink glaze `#10171A` + Kintsugi gold), `aperture` (Leica silver-magnesium `#F4F4F2` / darkroom matte black `#111214` + surgical Leica crimson), `atelier`, `folio`, `inkslate`, `nocturne`, `monolith` (Linear/Geist cold monochrome `#0D0E0F`/`#F9FAFB`), `kanso` (Kinfolk dry-garden `#F7F4EF`/`#171412` + Kyoto moss-jade), `ocean` (monolithic flat `#0F111A`/`#FAFAFA` + Material teal), `flexoki` (seamless archival ink paper `#FFFCF0`/`#131211`), `kanagawa` (seamless velvet sumi-midnight `#13141B` with warm Fuji silk ink / Lotus paper), `rams` (Braun matte stone `#F1F1EE`/`#18191C` + Braun Orange), and `velvet` (seamless satin anthracite-velvet `#121317` with brushed rose-cashmere `#D4B49C` / gallery silk-linen `#F8F6F3` with smoked rosewood).
- Light Editorial presets (9) are `mist`, `alabaster`, `latte`, `solarized`, `sakura`, `porcelain`, `matcha`, `washi` and `travertine`.
- Flat & Luxury Dark presets (4) are `onyx`, `palenight`, `oceanic` and `darker`.
- Classic Dark presets (15) are `moss`, `obsidian`, `vesper`, `spacewalk`, `cyberpunk`, `dracula`, `tokyonight`, `nord`, `catppuccin`, `gruvbox`, `rosepine`, `carbon`, `verdigris`, `bordeaux` and `titanium`.
- Open **Craft & Atmosphere** in **Appearance** (or use CLI `agy-oasis theme prose <minimal|balanced|editorial>`, `agy-oasis theme grain <on|off>`, `agy-oasis theme headings <on|off>`) to adjust 4-way **Surface** (`Layered` / `Hairline` / `Framed` / `Flat`), 3-way **Overlay Glass** (`Opaque` / `Subtle` / `Liquid`), 3-way **Ambient Wash** (`Off` / `Subtle` / `Luminous`), 3-way **Syntax Style** (`Preset` / `Calm` / `Mono`), 3-way **Prose Optics** (`Minimal` / `Balanced` / `Editorial`), 0-FPS **Matte Micro-Grain**, **Editorial Display Headings**, **Polarity**, **Warmth**, **Surface Tint**, **Corner Radius**, one-line `oasis1:` Share/Import codes, and 1-click **Export Theme Config** (`Ghostty` / `VS Code` / `CSS Vars`), or live-preview themes with arrow keys in Command Palette (`Esc` reverts without writing).
- Use `agy-oasis theme font|fonts [status|import-ghostty|host-on|host-off|ui-on|ui-off|reset|<12 presets>]` to configure Ghostty/Neovim ligature pairings (`fira-maple`, `ibm-plex-cn`, `wenkai-studio`, `hiragino-editorial`, `swiss-workbench`, `editorial-book`, `apple-studio`, `maple-cn`, `jetbrains-mono`, `monaspace`, `iosevka`, `native`).

The switch in **Appearance** controls host colors. The equivalent CLI commands are `agy-oasis theme host-on` and `agy-oasis theme host-off`.

For terminal themes, use `agy-oasis theme cli-sync` only when the user wants to export palettes (exports all 42 presets, 14 adaptive dark flagships, and live **Oasis Current** — 57 files total). In `agy`, run `/theme` to choose **Oasis Current** or a fixed preset. Report any skipped files and preserve user edits. Run `agy-oasis theme cli-stop` to pause updates while keeping exports.

## Packs and rules

- Call `oasis_create_pack` with a `pack` manifest of kind `entity`, `sound`, `theme`, `scene` or `rules`. Use relative asset paths without parent traversal or Windows reserved device names. Report the installed pack ID.
- For custom themes, start with low surface chroma and check text contrast in the preview.
- Use `oasis_update_rules` with `rules`, `packId` and `name`. Choose the relevant hook from `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation` and `Stop`. Supports `minDurationMs`, `minCtxPct`, `hasError`, cooldowns, quiet hours, and SSRF-safe HTTPS `webhook` actions (Slack / Feishu / Discord / generic JSON).
- Run `agy-oasis update --rollback` to atomically restore the previous installed plugin version if needed.
- Store packs in the Oasis data directory, normally `~/.gemini/oasis/packs/`. Never edit `~/.gemini/config/config.json` or patch `app.asar`.

## Focus, usage and history search

Use `oasis_focus_recap` with an optional `days` value from 1 to 90 for focus, turns, token usage and estimated costs. Use `oasis_search_history` (or `agy-oasis search <query>`) with optional `scope` (`all`, `transcript`, `artifact`, `code`, `command`) and `limit` to search local Antigravity App and CLI transcripts and artifacts without cloud calls. For a shareable PNG, select a date in **Usage**, choose **Focus card**, pick **Dawn**, **Sunset** or **Night**, and save locally. The card includes only the date, focus time and turns.

## Updates and recovery

- Run `agy-oasis update --check` to inspect GitHub Releases (`--channel stable|beta`), `agy-oasis update` for SHA-256 + Ed25519 verified atomic installation, or `agy-oasis update --rollback` to restore the prior installed version.
- Run `agy-oasis relaunch` to restart Antigravity with CDP and saved proxy settings, or `agy-oasis relaunch auto-on` / `auto-off` to toggle opt-in recovery after Antigravity App upgrades.
- Run `agy-oasis doctor --json` to inspect runtime, hooks, sidecar, native binaries, CDP hub health, and update status.

## External workers

For a requested external task, inspect configured backends with `external_list_workers`. Send only the necessary context to the selected provider.

- Use `external_ask` with a `prompt` for a single turn.
- Use `external_worker_run` to start a tracked task or inspect it by `sessionId`.
- Use `external_wait_workers` with `members` and `until` set to `any` or `all` to wait for a group.
