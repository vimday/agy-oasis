# Oasis for Antigravity

Open **Oasis** in the Antigravity sidebar to track Desktop, `agy` CLI, ACP, and worker conversations, monitor dual-window quota burn-rate ETA, customize perceptual themes & typography, and summon living desktop companions.

## Choose a mode

Press `Alt+Shift+O` (`⌥⇧O`) to open **Quick Controls**. Click a mode or use the arrow keys and `Enter`.

| Mode | Preset | Quick adjustment |
| :--- | :--- | :--- |
| **Zen** | Keep context & quota visible; hide ambient stages and companions; keep sound muted. | Toggle screen-mirroring auto-mute or local focus tracking. |
| **Studio** *(default)* | Track progress, speed & cache activity with **Vibe Band** (`band`). Sound starts muted. | Switch between 20 borderless visualizers. |
| **Stage** | Raise the 3D felt piano & companion. **Felt piano sound turns on.** | Pick from 10 built-in pieces or play freely in Key-Mapped mode. |

The opening piece is Debussy’s *Clair de Lune*. Press `Alt+Shift+M` to toggle sound. In **Modes**, choose **Restore mode defaults** to reset a customized preset while keeping your selected piece and volume.

## Explore the workspace

- **Overview** groups active and waiting sessions across Desktop, CLI, Subagents, and External Workers into Mission Lanes, tracks 5h/7d quota burn-rate ETA, and pins optional live market tickers.
- **Usage** summarizes recent requests, model totals, cache/context advisories, and exports 100% local `1600×840` **Focus Cards** (date, focus time, and turn count only).
- **Appearance** compares **42 OKLCH palettes** (28 flagship zero-CDP native themes built in + 56 total across `agy-oasis-themes` & Editions under **Settings → Appearance → Preset**) alongside Editorial Dual-Tone Prose Optics, optional 0-FPS matte grain, display headings, and 12 local font suites. Host theming and UI translation stay off by default.
- **Native MCP Apps** provide inline **Oasis Atelier Card** (`oasis_status`), side-pane **Oasis Cockpit** (`oasis_open_cockpit`), and side-pane **Oasis Atelier** (`oasis_open_atelier`) directly inside Antigravity.
- **Modes** configures sound, 20 borderless composer stages, and **10 built-in desktop companions** (6 Classics + 4 AI Personas: `Claude`, `Gemini`, `ChatGPT`, `Grok`) plus drag-and-drop Confirmo / Codex pack import.

## Use the terminal

Run `agy-oasis scene` to check your mode or `agy-oasis tui` for the live terminal cockpit (`1`/`2`/`3` modes, `m` sound, `q` quit).

Export terminal palettes anytime with `agy-oasis theme cli-sync`, then run `/theme` in `agy` to pick **Oasis Current** or any fixed preset (`agy-oasis theme cli-stop` pauses updates).

## Install, update & privacy

Follow the [installation guide](https://github.com/vimday/agy-oasis#quick-install) or [中文说明](https://github.com/vimday/agy-oasis/blob/main/README.zh-CN.md). Check for SHA-256 + Ed25519 verified updates inside **System Health → Version & Updates** or via `agy-oasis update`. Run `agy-oasis doctor` to verify installation health.

All telemetry stays local in `~/.gemini/oasis/` (`AGY_OASIS_HOME` overrides). WebDAV sync, AI Assist, remote workers, host theming, and automatic relaunch start disabled by default. Use `/oasis-atelier` for packs, rules, and focus recaps, and `/branch-session` to branch from an earlier turn.
