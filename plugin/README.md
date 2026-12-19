# Oasis (`agy-oasis`)

**Oasis System for Antigravity** — Native zero-idle plugin for Antigravity Desktop App and `agy` CLI featuring non-invasive Dark/Light polarity & auto host language defaults (`applyToHost: false`, `translateHostUi: false`, `locale: 'auto'`), 7 WCAG AAA OKLCH themes (including **Spacewalk** and **Cyberpunk**), 6 stage visualizers (**35-Key Grand Piano**, **Spacewalk Starfield**, **Cyberpunk Neon Grid**, **60-Bar Spectrum**, **2px Horizon Pulse**, **Off**), a **10-piece Masterpiece Melody** typing engine with Concert Queue & full CJK IME support, a **Global `/oasis` Command Center**, Quick Command Palette (`Alt+Shift+K`), Daily Focus Recap, and full engineering power services.

## Included Components

- **6 Lifecycle Hooks (`hooks.json`)**: `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `PostInvocation`, `Stop` — fail-open with sub-millisecond native C probe (`AF_UNIX SOCK_STREAM` / Named Pipe / UDP / `0600` `spool.jsonl`) and zero-dep JS fallback.
- **Sidecar Aux Pane (`sidecars/oasis/sidecar.json`)**: Live Companion, multi-source App + CLI + ACP Dashboard, OKLCH & Acoustic Atelier, Daily Focus Recap, and 6-tab Power Settings.
- **Thin Stdio MCP Server (`mcp_config.json` -> `oasis`)**: `oasis_*` Atelier tools + `ui://oasis/card.html` inline MCP App cards + `external_*` Subagent tools, with seamless headless `agy` CLI fallback.
- **Skills**: `/oasis-atelier` (themes, visualizers, melodies, packs, rules, PrismPet batch import, Daily Focus Recap) and `/branch-session` (native turn branching).

> Install from the built `dist/plugin/` directory using `./scripts/install.sh` (macOS/Linux/WSL2) or `.\scripts\install.ps1` (Windows). User state and packs live in `~/.gemini/oasis/` (`$AGY_OASIS_HOME`); never touches `~/.gemini/config/config.json` or `app.asar`.
