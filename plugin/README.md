# Oasis for Antigravity

Open **Oasis** in the Antigravity sidebar to see which Desktop and `agy` conversations need a reply, check quota resets and inspect model usage.

## Choose a mode

Press `Alt+Shift+O` to open **Quick Controls**. Click a mode or use the arrow keys and `Enter`. The panel also shows sound, available quota and shortcuts to workspace pages.

| Mode | Preset | Quick adjustment |
| :--- | :--- | :--- |
| **Zen** | Hide progress effects and companions. Mute sound. | Toggle automatic muting during screen mirroring or, with telemetry enabled, focus tracking. |
| **Studio** · default | Follow progress, speed and cache activity with Vibe Band (`band`). Sound starts muted. | Choose a visualizer. |
| **Stage** | Show the keys and companion. **Felt piano sound turns on.** | Pick a piece or choose **Key-Mapped** to play freely. |

The first piece is Debussy’s *Clair de Lune*. Use `Alt+Shift+M` to toggle sound. In **Modes**, choose **Restore mode defaults** to reset a customized mode. Switching modes or restoring defaults keeps your piece and volume and applies the preset’s sound setting.

## Explore the workspace

- **Overview** groups active sessions and shows quota resets in local time when available. Choose **Needs attention** to find waiting sessions and subagents that need help.
- **Usage** shows recent requests and model totals. Select a date and save a **Focus card** with just the date, focus time and turn count. Request exports contain more detail, so review them before sharing.
- **Appearance** lets you compare 42 OKLCH palettes (plus 28 built-in native Antigravity themes under **Settings > Appearance > Preset**). Turn on the host theme switch here for full typography, surface & syntax styling. Host theming and translation are off by default.
- **Modes** holds the full controls for sound, effects and companions.

## Use the terminal

Run `agy-oasis scene` to see your current mode or `agy-oasis tui` to monitor activity. Press `1`, `2` or `3` for Zen, Studio or Stage. Press `m` for sound and `q` to quit.

To export terminal palettes, run `agy-oasis theme cli-sync` once. Then run `/theme` in `agy` and choose **Oasis Current** to follow changes or a fixed preset. Run `agy-oasis theme cli-stop` to pause updates and keep the files.

## Install or upgrade

Follow the [source and installation instructions](https://github.com/vimday/agy-oasis#installation) or [中文说明](https://github.com/vimday/agy-oasis/blob/main/README.zh-CN.md). To upgrade, update your checkout, run `npm ci` and repeat the installer. Settings, history and packs are kept in `~/.gemini/oasis/` by default. Set `AGY_OASIS_HOME` to use another data directory.

Oasis does not restart Antigravity automatically by default. If desktop controls are missing, save your work and check the relaunch options in **Diagnostics**. Run `agy-oasis doctor` to check your installation.

Local telemetry and focus tracking start enabled. WebDAV and usage sync start disabled. The `/oasis-atelier` skill handles packs, rules and focus recaps. Use `/branch-session` to branch from an earlier turn.
