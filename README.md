# Oasis (`agy-oasis`)

<p align="center"><img src="./plugin/assets/logo.svg" width="92" height="92" alt="Oasis logo" /></p>

**[English](./README.md)** · **[简体中文](./README.zh-CN.md)** · **[Changelog](./CHANGELOG.md)**

> **Oasis System for Antigravity** — A native, zero-idle plugin suite for **Antigravity Desktop App** and **`agy` CLI** uniting zero-write multi-source telemetry, non-invasive OKLCH theming, a 10-piece Masterpiece Melody grand piano & living stage, a Global `/oasis` Command Center, and full engineering power tools.

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](./LICENSE)
[![Node >= 22.14.0](https://img.shields.io/badge/Node-%3E%3D22.14.0-339933.svg)](https://nodejs.org/)
[![Antigravity Plugin](https://img.shields.io/badge/Antigravity-Native%20Plugin-4FD1B8.svg)](./plugin/plugin.json)

---

## Philosophy & Zero-Idle Architecture

**Refined Living Desk Instrument** — calm architectural restraint out of the box, expressive sensory delight and deep power systems on demand:

- **Non-Invasive Native Defaults**: Ships with `applyToHost: false`, `translateHostUi: false`, and `locale: 'auto'` — automatically matching Antigravity's rendered Dark/Light polarity and UI language without altering host chrome unless you explicitly opt in.
- **Strict Zero-Idle Budget**: Every Canvas, WebGL1, and SVG visual stops cleanly at **`0 fps`** upon settle, blur, or tab hide; sidebar beams are pure CSS GPU-composited (`0` JS `rAF` loops); WebAudio suspends after `3.0s` of silence, and the optional macOS CoreAudio sampler pauses after `3.2s` (`0.0%` idle CPU).
- **100% Native Plugin Surfaces**: Built strictly on Antigravity's 6 official lifecycle hooks, Sidecar Aux Pane, and Thin Stdio MCP Bridge (with inline `ui://oasis/card.html` MCP App cards). Never patches `app.asar` and never reads or writes `~/.gemini/config/config.json`.

---

## Highlights

### 1. Progressive Scene Presets (`Zen` / `Studio` / `Stage`)

| Preset | Purpose | Stage & Visuals | Acoustics | Telemetry & HUD |
| :--- | :--- | :--- | :--- | :--- |
| **`zen`** *(default)* | Quiet focus desk | Native host polarity + subtle context horizon arc + calm instrument core | Muted (`0` audio noise) | Context `ctx%` pill, `5h/7d` dual-ring quota + 7-day pace marker, `/compact` |
| **`studio`** | Precision workbench | 3D Particle Progress Orb, 60-bar Ripple Spectrum, CSS Sidebar Running Beam, daily Terrarium | Felt Piano / Kalimba / Tactile / Soft Rain + Masterpiece Melody | Live decode TPS & cache-hit sparklines + Composer Git Branch/Worktree bar |
| **`stage`** | Full expressive stage | 35-Key Sculpted 3D Grand Piano, Spacewalk Starfield or Cyberpunk Neon Grid, WebGL1 SDF Border Beam, Living Companions (`Nyx`, `Moss`, `Kanso`, `Lantern`, `Bonsai`) & custom Open Packs | Full WebAudio + optional macOS CoreAudio `gs_instruments.dls` Grand Piano | Complete Global `/oasis` Command Center + Right Overview Panel |

### 2. 14 Curated OKLCH Themes & 6 Stage Visualizers

- **14 WCAG AAA-Verified OKLCH Themes** (5-tier elevation scales binding Host/shadcn, Tailwind v4, Onyx/SDK, and VSCode/Monaco token families while strictly preserving `:not([data-has-browser-hole="true"])`):
  - **4 Light**: `mist` (Warm Paper Mist), `alabaster` (Warm Ceramic), `latte` (Catppuccin Latte), `solarized` (Solarized Light)
  - **10 Dark**: `moss` (Pine Dark), `obsidian` (Deep Night), `vesper` (Indigo Nocturne), `spacewalk` (Orbital Midnight-Indigo), `cyberpunk` (Neon-Noir Obsidian-Violet), `dracula` (Dracula), `tokyonight` (Tokyo Night), `nord` (Nord), `catppuccin` (Catppuccin Mocha), `gruvbox` (Gruvbox Dark)
  - Plus a disk-backed Custom CSS Theme Manager (`<= 256 KiB` per theme, up to `50` user themes, hot-reloaded).
- **6 Stage Visualizers**: **35-Key Grand Piano** (`piano`), **Spacewalk Starfield** (`spacewalk`), **Cyberpunk Neon Grid** (`cyberpunk`), **60-Bar Spectrum** (`spectrum`), **2px Horizon Pulse** (`pulse`), and **Off** (`off`).

### 3. 10-Piece Masterpiece Melody Mode & Concert Queue

Play effortlessly as you type in **Masterpiece Melody** mode (`melody`, default — every keystroke advances the next musical note/chord with full **CJK IME composition support** and zero accidental send triggers) or switch to chromatic **Key-Mapped** (`keymap`) QWERTY piano layout. Choose **Loop Piece** (`repeat`) or **Concert Queue** (`queue`) across 10 curated works, with instant 1-bar preview:

| Track ID | Piece |
| :--- | :--- |
| `nocturne` *(default)* | Chopin — Nocturne Op. 9 No. 2 |
| `antigravity` | Antigravity — Zero-G Drift |
| `clair-de-lune` | Debussy — Clair de Lune |
| `gymnopedie` | Satie — Gymnopédie No. 1 |
| `canon` | Pachelbel — Canon in D |
| `fur-elise` | Beethoven — Für Elise |
| `moonlight` | Beethoven — Moonlight Sonata |
| `minuet` | Bach — Minuet in G |
| `prelude-c` | Bach — Prelude in C Major |
| `gnossienne` | Satie — Gnossienne No. 1 |

### 4. Oasis Studio and shortcuts

Select **Oasis** in the Antigravity sidebar to open `/oasis`. The full window and the sidecar share four views and a settings menu. In a narrow pane, use the dropdown under **Settings** to switch categories.

| View | What you can do |
| :--- | :--- |
| **Overview** | Check quota, context, subagents and active App, CLI and ACP sessions. The focus landscape adapts to the active OKLCH theme's polarity and accent colors, growing pines on the island as your focus level rises. |
| **Usage** | Compare today's token share by model, filter recent requests by model/source/anomaly, sort by **Newest**, **Cost**, **Tokens**, **TTFT**, or **TPS**, and export the filtered view as **CSV** or **JSON**. Linked cache and decode-speed sparklines feature dashed 50%/100% guides and a scrub crosshair; with a chart focused, press `Enter` to inspect the selected request. |
| **Appearance** | Filter **14 curated OKLCH presets** (4 Light including Catppuccin Latte & Solarized Light; 10 Dark including Dracula, Tokyo Night, Nord, Catppuccin Mocha & Gruvbox) with **All / Light / Dark** pills, zero-write hover/focus live preview, mini-workbench swatches, live-gradient sliders, and undo. Turn on the host theme switch to apply them in Antigravity. Each CSS file keeps its draft while you switch pages in the same window. Save before closing. |
| **Stage** | Choose a scene, play the piano, adjust sound and visuals, and select a companion. |
| **Settings** | Set language, currency and footer controls under **General**. Manage accounts, proxy, sync, AI agents, files, packs, automation and diagnostics. WebDAV and usage sync save independently. Leaving the password blank keeps the stored password. |

**Trace a session.** Search by title, model or session ID. Expand a session in **Overview** and select **View requests** when available. Filter the latest 150 requests by source, model or anomaly. Select **Back to session** to return.

**Review the day.** Select a date on the 35-day heatmap to see focus time and turns. Today's totals and the Markdown recap cover all requests recorded since local midnight, regardless of filters. Get the recap with `agy-oasis recap` or the MCP tool `oasis_focus_recap`.

- Search also finds features such as `WebDAV` and `CSS`. Use `↑` / `↓` to choose a result, `Enter` to open it and `Esc` to clear the search.
- Click the footer quota indicator or press `Alt+Shift+O` for **Usage**, **Zen**, **Studio** and **Stage**. Use `←` / `→` to browse without switching scenes. Select **Use** to apply a scene, or follow the link at the bottom to its Studio page.
- Use the command palette (`⌥⇧K` on macOS / `Alt+Shift+K` elsewhere) to jump straight into recent sessions on open, switch App conversations, run `/compact` or export Markdown. Press `Alt+Shift+M` to toggle sound and `Alt+Shift+E` to enhance a prompt.

**Try Studio offline.** After `npm install`, run `npm run preview:studio` and open `dist/studio-preview.html` in a browser. Compare light and dark modes at full width or in a 360 px or 280 px sidebar. The demo uses sample data and requires no plugin installation.

### 5. Unified App + `agy` CLI Dual Runtime

| Environment | Data Sources (Read-Only) | Hook Transport | MCP Execution | Shared State |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity Desktop App** | `~/.gemini/antigravity/` (SQLite/WAL + Protobuf + `conversation_summaries.db`) | Native `<1ms` C Hook (`AF_UNIX SOCK_STREAM` `hooks.sock` / Named Pipe, `EPROTOTYPE` dgram & `udp.port` fallbacks) -> Sidecar | Thin MCP relays live calls to Sidecar | `~/.gemini/oasis/` (`$AGY_OASIS_HOME`) |
| **`agy` CLI (Desktop closed)** | `~/.gemini/antigravity-cli/` + ACP (`T3` / `Orca` / custom) | Lock-free `O_APPEND` -> `spool.jsonl` (`0600`) | Thin MCP runs headless in-process against `oasis.db` + drains `spool.jsonl` | `~/.gemini/oasis/oasis.db` (WAL) |

### 6. Open Pack Ecosystem & Power Systems

- **5 Sandboxed Hot-Reloaded Open Pack Formats** under `~/.gemini/oasis/packs/`: `entity` (custom companions extending the 5 built-in procedural companions `Nyx`, `Moss`, `Kanso`, `Lantern`, `Bonsai`), `sound`, `theme`, `scene`, and `rules` (declarative 6-hook event-to-action DSL with cooldowns & quiet hours).
- **13-Language Modular i18n**: `en`, `zh-CN`, `zh-TW`, `fr`, `ja`, `ko`, `de`, `es`, `ru`, `vi`, `pt-BR`, `tr`, `th` with reversible `TreeWalker` translation (`en` / `translateHostUi: false` keeps `0` observers attached).
- **Engineering Power Suite**: Multi-account OS Credential Vault (macOS Keychain, Windows CredMan/DPAPI, Linux Secret Service, SSH remote) with quota-aware auto-switch, Non-TUN HTTP `CONNECT` + `socks5`/`socks5h` proxy, SSH remote worker & WSL2 CDP relay, 2-phase WebDAV config sync, 4-protocol AI Assistant (`openai`, `openai-responses`, `anthropic`, `gemini`), External Subagent Orchestrator (`Codex`, `Claude Code`, Custom API, Companion Mods + `agentapi` wakeup), offline Office (`.xlsx`/`.csv`/`.docx`) & jailed HTML preview, and native Session Fork / Edit & Resend / Markdown Export.

---

## Installation

Oasis requires **Node.js >= 22.14.0**. The installers also check Antigravity’s bundled `agy-node`.

> **Important**: Always install from the built **`dist/plugin/`** bundle via `scripts/install.sh` or `scripts/install.ps1` (do not copy the unbuilt `plugin/` source directory directly).

### macOS / Linux / WSL2

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
# Builds native C hook (and macOS CoreAudio companion on Darwin), bundles dist/plugin/ with --strict,
# stages safely outside plugins/, upgrades hooks.json, and installs ~/.local/bin/agy-oasis:
./scripts/install.sh
```

### Windows (PowerShell 5.1+)

```powershell
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
# Builds native C hook (when cl/clang/gcc is available), bundles dist\plugin\ with --strict,
# installs into $HOME\.gemini\config\plugins\agy-oasis, and creates UTF-8 agy-oasis.cmd:
.\scripts\install.ps1
```

Verify the installed bundle with Antigravity's strict validator:

```bash
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

---

## `agy-oasis` CLI Reference

Run `agy-oasis --help` to browse commands by task (pass global `--no-color` or set `NO_COLOR=1` to disable ANSI styling). For options, use `agy-oasis <command> --help` or `agy-oasis help <command>`. Try `agy-oasis piano --help` to see the available tracks and visualizers.

| Command | Description |
| :--- | :--- |
| `agy-oasis status [--json]` | Print a one-line shell summary. JSON includes both quota windows. |
| `agy-oasis tui [--once] [--no-color]` | Watch context, quota and activity with live terminal resize redraw. Press `1` / `2` / `3` for Zen / Studio / Stage, `m` for sound, `r` to force-refresh, and `q` to quit. Use `--once` for a snapshot. Pipes receive a single plain-text frame. |
| `agy-oasis scene [zen\|studio\|stage]` | Show or switch progressive scene preset |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | Show or set effective UI language across 13 locales |
| `agy-oasis piano [option] [--json]` | Choose a track, typing mode, loop or visualizer. Use `mute` or `unmute` for sound. |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | List/select any of the 14 OKLCH presets or toggle host theme injection |
| `agy-oasis recap [--json]` | Output today's paste-ready Markdown Daily Focus Recap (or structured JSON) |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--json]` | Report tokens, cache hits and estimated cost. Use `--today` for the local day or `--days N` for a rolling window of N × 24 hours (default 7 days). |
| `agy-oasis journal [--days N] [--json]` | Show focus time and activity for N local calendar days including today (default 7). |
| `agy-oasis packs [--json]` | List and validate installed packs. Use `agy-oasis packs import-prismpet [dir]` to import sprites. |
| `agy-oasis completion <zsh\|bash\|fish>` | Print shell tab-completion script for zsh, bash, or fish |
| `agy-oasis install` | Run the platform installer |
| `agy-oasis uninstall [--purge]` | Uninstall plugin (add `--purge` to also delete `~/.gemini/oasis/`) |
| `agy-oasis doctor [--verbose] [--json]` | Check Node, the database, hooks and sidecar. Use `-v` for live diagnostics. |
| `agy-oasis validate [dir] [--json]` | Run strict plugin manifest & bundle validation |

To see which models accounted for today's CLI spend, run `agy-oasis usage --today --source cli --by model`. For a 30-day breakdown by source, run `agy-oasis usage --days 30 --by source --json`. Groups are ranked by estimated cost, then token count. The `--source` filter accepts `app`, `cli`, `t3`, `orca`, `acp` or `ssh`.

---

## Security & Privacy Guardrails

1. **Zero-Write Host Telemetry**: Antigravity conversation DBs open strictly read-only (`?mode=ro&immutable=1` when no WAL; bounded `<= 64 MiB` temp snapshot when WAL > 0).
2. **Zero Host Mutation**: Never patches `app.asar`, never reads or writes `~/.gemini/config/config.json`, and never calls restricted Language Server write RPCs.
3. **Least-Privilege Localhost**: Sidecar binds exclusively to `127.0.0.1`, verifies `X-Sidecar-Token` with `crypto.timingSafeEqual`, and enforces `0600` permissions on `server_info.json`, `hooks.sock`, `udp.port`, `spool.jsonl`, and `oasis.db` (`0700` dirs).
4. **Hardened Input & Asset Boundaries**: Zod validation on all RPC/HTTP/Pack/Hook inputs; `realpath` confinement + `O_NOFOLLOW` TOCTOU guards; zero `eval`, `new Function`, or untrusted `innerHTML`; secrets stay in OS keychains only.

---

## Uninstallation

```bash
# macOS / Linux / WSL2 (preserves ~/.gemini/oasis data & packs)
./scripts/uninstall.sh
# Also purge ~/.gemini/oasis
./scripts/uninstall.sh --purge
```

```powershell
# Windows PowerShell
.\scripts\uninstall.ps1
.\scripts\uninstall.ps1 -Purge
```

---

## Development & Verification

```bash
npm run typecheck          # Full monorepo TypeScript strict check
npm run build:native       # Build native C hook & macOS Swift companion
npm run build              # Strict zero-dep esbuild pipeline -> dist/plugin/
npm run check:hygiene      # Verify LOC caps, bundle budgets & AGENTS.md size
npm test                   # Run full test suite (node --test tests)
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio     # Generate offline dist/studio-preview.html demo
```

## License

[MIT](./LICENSE)
