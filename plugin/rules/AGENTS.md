# Oasis (`agy-oasis`)

- Use `oasis_status` on the `oasis` MCP server to check actual settings before making changes. Existing installations may have custom settings.
- Use `oasis_set_scene` with `zen` for quiet focus, `studio` for muted progress, speed and cache activity with Vibe Band (`band`), or `stage` for keys and a companion with felt piano sound on. An optional `muted` boolean overrides the preset.
- A fresh setup starts in `studio` with sound muted, `melody` typing and `clair-de-lune`. Switching modes or restoring defaults preserves track and volume and reapplies the preset's sound setting.
- Open the side panel with `[Oasis](sidecar://agy-oasis/oasis/)` when helpful, or Quick Controls (`Alt+Shift+O`). Manage host colors in Appearance (recoloring/translation are opt-in).
- Export CLI themes only when requested via `agy-oasis theme cli-sync` (57 files), or a zero-CDP native pack via `agy-oasis theme native-export`. Manage fonts/optics via `agy-oasis theme font|prose|grain|headings`; 56 native themes ship across `agy-oasis-themes` (32) + Editions (24).
- Use `oasis-atelier` for themes, modes, typing music, packs, reactive rules, daily recaps or external workers. Use `branch-session` to fork from an earlier turn.
- Toggle, customize or import Desktop Companions (`pup`, `golden`, `whale`, `rocky`, `joi`, `tars`, `claude`, `gemini`, `chatgpt`, `grok`, `custom:<slug>`) in Modes or via `agy-oasis pet [on|off|pup|...|import <path>|list|remove <id>|stroll|chase|trick|dance|chat] [--size sm|md|lg|xl] [--roam|--no-roam] [--smart-presence|--no-smart-presence] [--market|--no-market] [--price-only]`.
- Update or recover via `agy-oasis update [--check|--rollback]`, `agy-oasis relaunch [auto-on|auto-off]`, and `agy-oasis doctor`. Keep local Oasis state in `~/.gemini/oasis/` or `$AGY_OASIS_HOME`. Never edit `~/.gemini/config/config.json` or patch `app.asar`.
