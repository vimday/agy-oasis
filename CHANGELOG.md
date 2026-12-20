# Changelog

All notable changes to **`agy-oasis`** (*Oasis System for Antigravity*) are documented in this file.

## Unreleased

- Overview pairs quota rings with a focus landscape that follows the host's light or dark theme. Search finds pages and sessions in both Studio layouts. Existing deep links still work.
- Trace a session into the latest 150 requests, filter by model and inspect a point on the linked cache and speed charts. Daily totals and the Markdown recap cover all requests since local midnight. Missing price and quota data stay visible as unknown.
- Quick Controls has four tabs. Browsing Usage, Zen, Studio and Stage leaves the current scene in place. Each tab links to the relevant Studio page.
- Appearance uses the host's color calculations across 12 curated OKLCH presets (adding Dracula, Tokyo Night, Nord, Catppuccin, and Gruvbox), upgraded mini-workbench swatch cards, live-gradient OKLCH sliders, undo, and per-file CSS drafts. Stage groups piano, sound and companion controls.
- WebDAV and usage sync save separately. Clearing a stored password requires confirmation. File previews support later pages and retain all columns.
- The CLI adds command-specific help, a responsive terminal view and plain-text output for pipes. Use `agy-oasis usage --today --source cli --by model` to rank today's CLI usage by estimated cost.
- App and CLI share incremental session and focus updates. Editing a rule preserves advanced actions and imported packs. Studio windows keep separate host connections.
- Run `npm run preview:studio` to generate `dist/studio-preview.html` with offline sample data.

## [1.0.0] — 2026-12-19 (Gold Master)

### Architecture & Native Runtime
- **Zero-Write Dual App + CLI Telemetry**: Read-only SQLite/WAL + Protobuf conversation decoder, `conversation_summaries.db` authoritative title & native subagent hierarchy resolver, monotonic-stack `transcript.jsonl` branch resolver, and incremental App + `agy` CLI + external ACP (`T3` / `Orca`) aggregation into a single WAL-mode `oasis.db` (`PRAGMA busy_timeout = 5000` + `SQLITE_BUSY` retry).
- **Sub-Millisecond Zero-Heap Native C11 Hook Probe (`agy-oasis-hook`)**: Single-pass depth-safe JSON extractor covering all 6 Antigravity lifecycle hooks (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop`), primary non-blocking `AF_UNIX SOCK_STREAM` (`hooks.sock`) with `EPROTOTYPE` `SOCK_DGRAM` fallback, loopback UDP (`$AGY_OASIS_UDP_PORT` / `$AGY_OASIS_HOME/udp.port`), Windows Named Pipe (`\\.\pipe\agy-oasis-hooks`), and lock-free `O_APPEND | O_NOFOLLOW` `spool.jsonl` (`0600`) fallback.
- **macOS Native Audio & Relay Companion (`OasisAudioCompanion`)**: Zero-dependency Swift CoreAudio Acoustic Grand Piano (`gs_instruments.dls` Program 0 + `.mediumRoom` reverb, chord velocity damping, AirPods hot-swap recovery, `3.2s` auto-pause to `0.0%` idle CPU), argv-safe notifications, CoreGraphics screen-mirror Auto-Zen detection, and lazy CPU `CGBitmapContext` floating micro-pill `NSPanel`.
- **Resilient Cross-Platform Build & Installers**: Windows Node 22.13+ safe `tsc` invocation via `process.execPath`, clean `dist/plugin/` staging, `--strict` builds by default, graceful `POST /api/shutdown` SQLite checkpoint wait before swap, POSIX `agy-node`-aware CLI wrapper (`~/.local/bin/agy-oasis`), and UTF-8 (no BOM) Windows `agy-oasis.cmd`.

### Visuals, Sensory Stage & Acoustics
- **Non-Invasive Defaults**: Out-of-the-box `applyToHost: false`, `translateHostUi: false`, and `locale: 'auto'` inheriting Antigravity's rendered Dark/Light polarity and UI language cleanly.
- **7 Curated WCAG AAA OKLCH Themes**: `mist`, `alabaster`, `moss`, `obsidian`, `vesper`, **`spacewalk`** (orbital midnight-indigo), and **`cyberpunk`** (neon-noir obsidian-violet), plus a sandboxed Custom CSS Theme Manager (`<= 256 KiB`, up to `50` themes) with mandatory `[data-has-browser-hole="true"]` transparency protection.
- **6 Zero-Idle Stage Visualizers**: 35-Key Sculpted Grand Piano (`piano`) with click/drag glissando & double-escapement hammer physics, **Spacewalk Starfield** (`spacewalk`), **Cyberpunk Neon Grid** (`cyberpunk`), 60-Bar Ripple Spectrum (`spectrum`), 2px Horizon Pulse (`pulse`), and `off`.
- **10-Piece Masterpiece Melody Mode & Concert Queue**: Key-independent note-by-note typing performance with full CJK IME support (zero false send triggers) across Chopin *Nocturne Op. 9 No. 2*, *Antigravity Zero-G Drift*, Debussy *Clair de Lune*, Satie *Gymnopédie No. 1* & *Gnossienne No. 1*, Pachelbel *Canon in D*, Beethoven *Für Elise* & *Moonlight Sonata*, and Bach *Minuet in G* & *Prelude in C Major*, supporting `repeat` and `queue` playback plus 1-bar preview.
- **Living Companions & Open Packs**: 5 built-in original procedural `pixel32` companions (`Nyx`, `Moss`, `Kanso`, `Lantern`, `Bonsai`), procedural Instrument archetypes (Orbital Core, Kanso Origami `cat`/`crane`/`fox`, Dot-Matrix Gauge, Progress Orb), and 5 Zod-validated hot-reloading Open Pack formats (`entity`, `sound`, `theme`, `scene`, `rules`).

### Productivity, Command Center & Power Systems
- **Global `/oasis` Command Center & Quick Command Palette (`Alt+Shift+K`)**: Native route & sidebar entry, compact narrow-pane Sidecar Aux dock (zero `plugin://` CORS 401s via inlined IIFE bundle), Daily Focus Recap Markdown copy/CLI command, and 13-language modular i18n.
- **Full Engineering Suite**: Multi-account OS Credential Vault with quota-aware auto-switch, Non-TUN HTTP `CONNECT` + `socks5/socks5h` proxy, SSH remote worker & WSL2 CDP bridge, 2-phase WebDAV config sync, 4-protocol AI Assistant, External Subagent Orchestrator (`Codex` / `Claude Code` / Custom API / Companion Mod + `agentapi` wakeup), pure-Node offline Office (`.xlsx`/`.csv`/`.docx`) & jailed HTML preview, and native Session Fork / Edit & Resend / Markdown Export.
