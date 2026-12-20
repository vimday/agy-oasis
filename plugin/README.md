# Oasis for Antigravity

Homepage & source: [https://github.com/vimday/agy-oasis](https://github.com/vimday/agy-oasis)

Oasis brings Antigravity Desktop and `agy` CLI sessions together in a zero-intrusion **Quiet Luxury `studio`** default (`applyToHost: false`, `translateHostUi: false`, `locale: 'auto'`, `muted: true`, `0%` idle CPU) with Horizon Pulse, Perimeter Ring, Progress Orb, and 1-click Felt Piano Nocturne ready. Open the Oasis side panel or press `Alt+Shift+K` to find a page. Use `Alt+Shift+O` for the 4-tab **Quick Controls** (`Usage | Zen | Studio | Stage`) and `Alt+Shift+M` to toggle sound.

## Start in Studio

- **Overview** shows quota resets in local time and compares weekly headroom to an even pace. Use the attention filter to find waiting sessions or a subagent that needs help.
- **Usage** shows model totals and recent requests. Select a day in the calendar to save a 1600 × 840 PNG with only the date, focus time and turns. Markdown recaps and request exports include additional details.
- **Appearance** lets you compare 14 curated OKLCH themes before applying one. Host recoloring and host UI translation are opt-in.
- **Stage** controls scenes, the piano, visualizers and melodies. The `/oasis-atelier` skill also handles packs, rules and recaps.

## Installation and data

For full documentation, offline preview, and build instructions, visit [https://github.com/vimday/agy-oasis](https://github.com/vimday/agy-oasis). The installer stages the built `dist/plugin/` directory and preserves local state and packs under `~/.gemini/oasis/` unless `AGY_OASIS_HOME` is set.

The package includes six lifecycle hooks, an auxiliary pane, a local sidecar and a stdio MCP server exposing 9 tools (`oasis_*` and `external_*`). The `/branch-session` skill starts a branch from an earlier turn.
