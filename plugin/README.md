# Oasis for Antigravity

Oasis brings Antigravity Desktop and `agy` CLI sessions into one workspace. Select **Oasis** in the sidebar or press `Alt+Shift+K` to find a page.

## Choose a mode

- **Zen** hides progress animations and companions, and mutes sound while you read or write.
- **Studio** is the default. Follow task progress and generation speed without sound.
- **Stage** displays keys and a companion, and turns on felt piano sounds as you type.

Press `Alt+Shift+O` for **Quick Controls**. Check quota, toggle sound, switch modes or open the full page from one panel. Click a mode to apply it. With the keyboard, use the arrow keys to move focus and `Enter` to switch. Press `Alt+Shift+M` to toggle sound without changing the mode.

## Explore Oasis

- **Overview** shows quota resets in local time and compares weekly headroom to an even pace. Use the attention filter to find waiting sessions or a subagent that needs help.
- **Usage** shows model totals and recent requests. Select a day in the calendar to save a 1600 × 840 PNG with only the date, focus time and turns. Markdown recaps and request exports include additional details.
- **Appearance** lets you compare 14 curated OKLCH themes before applying one. Host recoloring and host UI translation are opt-in.
- **Modes** controls sound, visual effects and companions. Choose **Restore mode defaults** to reset a customized preset. Switching modes and restoring defaults keep your track and volume. Both actions enable sound when the selected preset is Stage.

In a terminal, run `agy-oasis scene` for the current mode and `agy-oasis tui` for interactive controls. The TUI shows pending changes. Use `1`, `2` and `3` for Zen, Studio and Stage respectively. The `/oasis-atelier` skill also handles packs, rules and recaps.

## Installation and data

For full documentation, offline preview, and build instructions, visit [https://github.com/vimday/agy-oasis](https://github.com/vimday/agy-oasis). The installer stages the built `dist/plugin/` directory and preserves local state and packs under `~/.gemini/oasis/` unless `AGY_OASIS_HOME` is set.

The package includes six lifecycle hooks, an auxiliary pane, a local sidecar and a stdio MCP server exposing 9 tools (`oasis_*` and `external_*`). The `/branch-session` skill starts a branch from an earlier turn.
