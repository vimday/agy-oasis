# Oasis (`agy-oasis`)

<p align="center"><img src="./plugin/assets/logo.svg" width="92" height="92" alt="Oasis logo" /></p>

**[English](./README.md)** · **[简体中文](./README.zh-CN.md)** · **[Changelog](./CHANGELOG.md)**

> **Oasis System for Antigravity** — A native, zero-idle plugin suite for **Antigravity Desktop App** and **`agy` CLI** uniting zero-write multi-source telemetry, non-invasive OKLCH theming, a 10-piece Masterpiece Melody grand piano & living stage, a Global `/oasis` Command Center, and full engineering power tools.

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](./LICENSE)
[![Node >= 22.13](https://img.shields.io/badge/Node-%3E%3D22.13-339933.svg)](https://nodejs.org/)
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

### 2. 7 Curated OKLCH Themes & 6 Stage Visualizers

- **7 WCAG AAA-Verified OKLCH Themes** (5-tier elevation scales binding Host/shadcn, Tailwind v4, Onyx/SDK, and VSCode/Monaco token families while strictly preserving `:not([data-has-browser-hole="true"])`):
  - Light: `mist` (Warm Paper Mist), `alabaster` (Warm Ceramic)
  - Dark: `moss` (Pine Dark), `obsidian` (Deep Night), `vesper` (Indigo Nocturne), **`spacewalk`** (Orbital Midnight-Indigo), **`cyberpunk`** (Neon-Noir Obsidian-Violet)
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

### 4. Global `/oasis` Command Center, Command Palette & Daily Focus Recap

- **Global `/oasis` Command Center**: Native sidebar entry & route aggregating live App + `agy` CLI + external ACP sessions, active subagents, activity heatmap, searchable Request Explorer, OKLCH Atelier, Acoustic Playground, and Power Systems.
- **Quick Command Palette (`Alt+Shift+K`)**: Instant keyboard launcher for switching scenes, themes, visualizers, melody tracks, locale, `/compact`, Markdown export, and Daily Focus Recap.
- **Daily Focus Recap**: One-click **Copy Daily Recap** (in `/oasis`, Companion, MCP `oasis_focus_recap`, or `agy-oasis recap`) emitting clean paste-ready Markdown with focus minutes, streak, tokens, cost reference, and `5h/7d` quota headroom.
- **Keyboard Shortcuts**: `Alt+Shift+K` Quick Command Palette · `Alt+Shift+O` Oasis Popover · `Alt+Shift+M` Mute / Unmute · `Alt+Shift+E` Prompt Enhancer.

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

Prerequisites: **Node.js >= 22.13** (the installers also auto-detect Antigravity's bundled `agy-node`).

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

After installing, run `agy-oasis <command>` (installed to `~/.local/bin/agy-oasis`, automatically bound to your detected Node 22.13+ or `agy-node` runtime):

| Command | Description |
| :--- | :--- |
| `agy-oasis status [--json]` | Compact statusline for `tmux` / `zsh` / Ghostty (`scene`, `ctx%`, `5h/7d` quota) |
| `agy-oasis tui [--once]` | Live ANSI terminal dashboard (orb state, active sessions, context, quota) |
| `agy-oasis scene [zen\|studio\|stage]` | Show or switch progressive scene preset |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | Show or set effective UI language across 13 locales |
| `agy-oasis piano [melody\|keymap\|<track>\|repeat\|queue\|piano\|spectrum\|pulse\|spacewalk\|cyberpunk\|off\|mute\|unmute]` | Configure piano typing mode, 10 masterpiece tracks, playback loop/queue, stage visualizer, or audio mute |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | List/select any of the 7 OKLCH presets or toggle host theme injection |
| `agy-oasis recap [--json]` | Output today's paste-ready Markdown Daily Focus Recap (or structured JSON) |
| `agy-oasis usage [--days N] [--json]` | Multi-source App + CLI + ACP token, cache-hit, and 16-currency cost summary |
| `agy-oasis journal [--days N] [--json]` | Focus Chronometer history & daily Terrarium milestones |
| `agy-oasis packs [import-prismpet <dir>]` | List and validate installed Oasis Open Packs under `~/.gemini/oasis/packs/`, or import PrismPet sprites |
| `agy-oasis install` | Run the platform installer |
| `agy-oasis uninstall [--purge]` | Uninstall plugin (add `--purge` to also delete `~/.gemini/oasis/`) |
| `agy-oasis doctor [--json]` | Verify Node runtime, `oasis.db`, `hooks.sock` / `spool.jsonl`, CDP, and native probes |
| `agy-oasis validate [dir] [--json]` | Run strict plugin manifest & bundle validation |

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
npm test                   # Run full test suite (node --test tests/*.test.mjs)
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
```

## License

[MIT](./LICENSE)
