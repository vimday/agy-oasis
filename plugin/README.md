# Oasis for Antigravity

Oasis brings Antigravity Desktop and `agy` CLI sessions into one workspace. Select **Oasis** in the sidebar or press `Alt+Shift+K` to find a page.

## Choose a mode

- **Zen** hides progress animations and companions, and mutes sound while you read or write.
- **Studio** is the default. Enjoy slow, playful musical typing with **Melody Hop** (`melodyhop`) + warm Felt Piano Nocturne chimes, progress orb, and generation speed at strict `0%` idle CPU (auto-mutes during screen mirroring; press `Alt+Shift+M` to mute anytime).
- **Stage** displays keys and a companion, and turns on felt piano sounds as you type.

Press `Alt+Shift+O` for zero-scroll Bento **Quick Controls**: a 3-column panoramic **Zen / Studio / Stage** mode switcher, sound toggle, inline 2×2 mode-contextual quick settings (Visualizer, Host Theme, Perimeter Ring, Mirror Auto-Zen, Focus Timer, Companion, Sound, Play Style, and Track — 1 click away without opening Sidecar or Dashboard), compact quota KPIs, and a single-row navigation footer. Click a mode to apply it, or use arrow keys and `Enter` to switch. Press `Alt+Shift+M` to toggle sound without changing the mode.

## Explore Oasis

- **Overview** shows quota resets in local time and compares weekly headroom to an even pace. Use the attention filter to find waiting sessions or a subagent that needs help.
- **Usage** shows model totals and recent requests. Select a day in the calendar to save a 1600 × 840 PNG with only the date, focus time and turns. Markdown recaps and request exports include additional details.
- **Appearance** lets you compare 14 curated OKLCH themes and apply them in lockstep across Antigravity's main page, Oasis Dashboard (`/oasis`), and Sidecar. Host recoloring and host UI translation are opt-in.
- **Modes** controls sound, companions and all 10 zero-idle visualizers (`melodyhop`, `band`, `duel`, `cyberrun`, `piano`, `spacewalk`, `cyberpunk`, `spectrum`, `pulse`, `off`). Choose **Restore mode defaults** to reset a customized preset. Switching modes and restoring defaults keep your track and volume.

In a terminal, run `agy-oasis scene` for the current mode and `agy-oasis tui` for interactive controls. The TUI shows pending changes. Use `1`, `2` and `3` for Zen, Studio and Stage respectively. The `/oasis-atelier` skill also handles packs, rules and recaps.

## Installation and data

For full documentation, offline preview, and build instructions, visit [https://github.com/vimday/agy-oasis](https://github.com/vimday/agy-oasis). The installer stages the built `dist/plugin/` directory and preserves local state and packs under `~/.gemini/oasis/` unless `AGY_OASIS_HOME` is set.

The package includes six lifecycle hooks, an auxiliary pane, a local sidecar and a stdio MCP server exposing 9 tools (`oasis_*` and `external_*`). The `/branch-session` skill starts a branch from an earlier turn.
