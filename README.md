# Oasis for Antigravity

[简体中文](./README.zh-CN.md) · [Try offline](#try-offline) · [Install](#installation) · [Workspace](#oasis-workspace) · [Modes](#modes-and-sound) · [CLI](#agy-oasis-cli-reference) · [Privacy](#data-and-privacy) · [Changelog](./CHANGELOG.md)

Oasis brings your Antigravity Desktop and `agy` conversations together. Find sessions waiting for a reply, check when quota resets and see which models account for your usage.

![Illustrations of the Zen, Studio and Stage modes in Oasis](./docs/assets/oasis-modes.png)

| Mode | When to use it | What changes |
| :--- | :--- | :--- |
| **Zen** | Read or write in peace | Keep context and quota visible. Hide progress effects and companions. Sound stays off. |
| **Studio** · default | Follow an agent at work | Watch Vibe Band, a progress orb, generation speed and cache activity. Sound stays off. |
| **Stage** | Play as you type | Bring up the keyboard and companion. **Felt piano sound turns on.** |

Press `Alt+Shift+O` to switch modes without leaving your conversation. Your sessions, usage history and color palette stay in place.

## Try offline

Get the source and install dependencies with Node.js 22.14.0 or later and npm.

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm ci
```

For a browser demo, run `npm run preview:studio` and open `dist/studio-preview.html`. This page runs offline with sample data. No plugin installation is needed.

Try **Quick Controls** in the toolbar, switch to Zen and compare the layout at 360 px and full width. Use the toolbar to change languages, switch between light and dark themes or see how the workspace looks without data or telemetry. Reload to reset the demo.

## Installation

**macOS release candidate.** On macOS 13 or later, extract the ZIP and run `./install.sh` in the extracted folder. You need Node.js 22.14.0 or later or a compatible `agy-node`. Run `./uninstall.sh` to remove the plugin. The native tools use ad hoc signatures. Apple has not notarized this local build.

From the [prepared checkout](#try-offline), run the installer for your system. You can skip the browser demo.

| Platform | Command |
| :--- | :--- |
| macOS, Linux, WSL2 | `./scripts/install.sh` |
| Windows PowerShell 5.1+ | `.\scripts\install.ps1` |

The installer builds `dist/plugin/`, checks a staged copy and installs it in `~/.gemini/config/plugins/agy-oasis/`. It runs strict validation if `agy` is on your `PATH`. Add `~/.local/bin` to your `PATH` if needed, then run `agy-oasis doctor` to check the installation.

**First launch.** Open Antigravity and select Oasis in the sidebar. If Antigravity was already running, save your work and reopen it. If desktop shortcuts or the quota indicator are missing, open **Diagnostics** in the Oasis side panel and check the CDP connection. Save your work before choosing **Relaunch with CDP** or **Relaunch with Proxy**.

Oasis leaves automatic relaunch off by default. Set `AGY_OASIS_AUTO_RELAUNCH=1` in the host environment to allow a relaunch during startup when needed. `AGY_OASIS_NO_AUTO_RELAUNCH=1` takes precedence and blocks automatic relaunch.

**Upgrade.** Update the checkout, run `npm ci` and repeat the same installer. Your settings, history and packs stay in `~/.gemini/oasis/` by default. If you want the new preset settings, open **Modes** and use **Restore mode defaults** when available.

You can also verify the installed bundle directly with `agy`.

```bash
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

## Oasis workspace

**Oasis** in the sidebar opens `/oasis`. Click the footer quota indicator or press `Alt+Shift+O` for **Quick Controls**. Switch modes, toggle sound, check 5-hour and 7-day quotas or jump to a workspace page. Use the arrow keys to focus a mode and `Enter` to apply it.

The controls below the mode picker follow your task.

- **Zen** lets you toggle automatic muting during screen mirroring and, when telemetry is enabled, the focus timer.
- **Studio** lets you choose a visualizer from a list.
- **Stage** lets you pick a piece or select **Key-Mapped** to play freely.

| Group | Where to go |
| :--- | :--- |
| **Workspace** | **Overview** shows quota, focus, sessions and subagents. **Usage** covers requests and daily totals. Edit themes in **Appearance** and sound, effects and companions in **Modes**. |
| **Tools** | Preview files, manage packs and edit automation rules. |
| **Connections** | Manage accounts, proxy, sync and AI agents. WebDAV and usage sync save separately. An empty password field keeps the stored password. |
| **Settings** | Set language, currency and footer controls under **General**, or open **Diagnostics**. |

In the narrow sidecar, open **Settings** for a grouped list of tools, connections and settings. It remembers the last page you visited in that list.

### Check sessions and quota

In **Overview**, choose **Needs attention** to find waiting sessions and sessions with a waiting or failed subagent. The filter appears when there’s a match.

Quota windows and local reset times appear when available. The weekly pace indicator compares the remaining 7-day quota with the balance you would have if you used the same amount each day.

### Save a focus card

![Oasis Sunset focus card showing sample focus time, turn count and date](./docs/assets/oasis-dusk-en.png)

In **Usage**, click a date on the 35-day heatmap or use the arrow keys. Choose **Focus card**, pick **Dawn**, **Sunset** or **Night**, then **Save PNG**. Oasis creates a 1600 × 840 image locally from that day’s date, focus time and turn count. It leaves out conversation titles, prompts, model names and costs.

Choosing a date changes the card. Today’s totals and Markdown recap still cover the local day since midnight, independent of request filters. Overlapping typing, hook and request activity counts once. Delayed requests count toward the day they occurred. Get the recap with `agy-oasis recap` or the MCP tool `oasis_focus_recap`.

### Trace a session’s recent requests

Expand a session in **Overview** and choose **View requests** when available. Usage searches the latest 150 requests. Filter by model, source or anomaly, then sort the list by time, cost, tokens, time to first token or speed. The cache and speed charts keep the latest 32 matching requests in time order. Focus either chart and use the arrow keys, then press `Enter` to inspect the request. **Export** includes all matching rows across pages in the selected order, as CSV or JSON. Choose **Clear filters** to return to the heatmap.

### Compare themes

Press `/` outside a text field in Oasis. Search by feature, session title, model, session ID or theme name. Use `↑` / `↓` to choose a result, `Enter` to open it and `Esc` to clear the search. Search for `attention`, `focus card` or `compare` to open the filter, the card editor or theme comparison directly. Opening a theme such as `latte` shows a preview.

In **Appearance**, choose **Compare** to pin your current colors and try another palette. **Apply** saves the change and **Cancel** discards it. Outside comparison mode, selecting a swatch saves it immediately. The **Apply Oasis theme to Antigravity host** switch controls whether Antigravity adopts the colors. It starts off. Each CSS file keeps its own draft until you close Oasis.

### Shortcuts

- `Alt+Shift+K` (`⌥⇧K` on macOS) opens the command palette for sessions, `/compact` and Markdown export. **Recently visited** remembers the last three Oasis pages opened from this palette. It keeps only page IDs in memory.
- `Alt+Shift+M` toggles sound. `Alt+Shift+E` opens prompt enhancement.

## Modes and sound

Open **Modes** to adjust sound, effects and companions. Zen puts focus time first in Overview. Studio starts muted with **Vibe Band** (`band`), the progress orb and perimeter ring. Stage opens the piano preview first. To try the keyboard in another mode, press `/`, search for `piano` and press `Enter`.

When a mode shows **Customized**, choose **Restore mode defaults** on this page to reapply its preset. Switching modes or restoring defaults keeps your track and volume. It reapplies the preset’s sound setting, so **Stage turns sound on**. Use `Alt+Shift+M` to mute. With **Mirror Auto-Zen** enabled, sound stays off while Oasis detects screen mirroring.

The visualizer options are `band`, `celestial`, `koi`, `arcade`, `ferro`, `melodyhop`, `duel`, `cyberrun`, `piano`, `spacewalk`, `cyberpunk`, `spectrum`, `pulse` and `off`. Sound choices include felt piano, kalimba, tactile sounds, rain and the optional macOS grand piano.

In a narrow pane, the piano becomes a two-row, two-octave keyboard. Drag across keys to play a run. Use `←` / `→` to move by one note and `↑` / `↓` to change octaves.

### Piano tracks

In `melody` mode, typing advances a piece one note or chord at a time, including input through a CJK IME. Use `keymap` for a chromatic QWERTY keyboard. Preview one bar, loop a piece (`repeat`) or play through the ten tracks (`queue`).

| Track ID | Piece |
| :--- | :--- |
| `nocturne` | Chopin — Nocturne Op. 9 No. 2 |
| `antigravity` | Antigravity — Zero-G Drift |
| `clair-de-lune` *(default)* | Debussy — Clair de Lune |
| `gymnopedie` | Satie — Gymnopédie No. 1 |
| `canon` | Pachelbel — Canon in D |
| `fur-elise` | Beethoven — Für Elise |
| `moonlight` | Beethoven — Moonlight Sonata |
| `minuet` | Bach — Minuet in G |
| `prelude-c` | Bach — Prelude in C Major |
| `gnossienne` | Satie — Gnossienne No. 1 |

## Theme presets

**Appearance** includes 16 OKLCH presets. Use the same IDs with `agy-oasis theme`.

- **Light** · `mist`, `alabaster`, `latte`, `solarized`, `sakura`
- **Dark** · `moss`, `obsidian`, `vesper`, `spacewalk`, `cyberpunk`, `dracula`, `tokyonight`, `nord`, `catppuccin`, `gruvbox`, `rosepine`

### Use these colors in the agy terminal

1. Run `agy-oasis theme cli-sync` to export the 16 presets and **Oasis Current** to `~/.gemini/antigravity-cli/themes/` by default. Installation alone leaves these files untouched.
2. In `agy`, run `/theme`. Choose **Oasis Current** to follow palette changes or choose a fixed preset. Exporting themes leaves your active terminal selection alone.
3. To pause updates and keep the files, run `agy-oasis theme cli-stop`. Run `agy-oasis theme cli-sync` again to resume. Oasis skips conflicting files you’ve edited and reports them during export.

## `agy-oasis` CLI Reference

Run `agy-oasis --help` to browse commands by task. Use `--no-color` or set `NO_COLOR=1` to disable ANSI styling. For options, use `agy-oasis <command> --help` or `agy-oasis help <command>`.

In an interactive terminal, `agy-oasis scene` shows the current mode, sound status and the three presets. Run `agy-oasis scene zen` to focus or `agy-oasis scene studio` to show progress again. Piping `agy-oasis scene` returns only the mode ID. The interactive TUI indicates when a mode, sound or refresh action is pending.

| Command | Description |
| :--- | :--- |
| `agy-oasis status [--json]` | Print a one-line shell summary. JSON includes both quota windows. |
| `agy-oasis tui [--once] [--no-color]` | Watch context, quota and activity with live terminal resize redraw. Press `1` / `2` / `3` for Zen / Studio / Stage, `m` for sound, `r` to force-refresh, and `q` to quit. Use `--once` for a snapshot. Pipes receive a single plain-text frame. |
| `agy-oasis scene [zen\|studio\|stage] [--json]` | Show the mode or apply a preset. Reapplying restores defaults. Applying `stage` turns on sound. |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | View or set the interface language. |
| `agy-oasis piano [option] [--json]` | Choose a track, typing mode, loop or visualizer. Picking a track switches typing to `melody`. Use `mute` or `unmute` for sound. |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | List or choose a palette. Selecting a preset preserves the host switch. Use `host-on` to apply the palette to Antigravity or `host-off` to restore native styling. |
| `agy-oasis theme cli-sync` / `agy-oasis theme cli-stop` | [Enable or pause terminal theme updates](#use-these-colors-in-the-agy-terminal). |
| `agy-oasis recap [--json]` | Print today’s focus recap in Markdown or JSON. |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | Review tokens, cache hits and estimated cost. [Compare periods](#usage-comparisons) with `--compare`. |
| `agy-oasis journal [--days N] [--json]` | Show focus time and activity for N local calendar days including today (default 7). |
| `agy-oasis packs [--json]` | List and validate installed packs. Use `agy-oasis packs import-prismpet [dir]` to import sprites. |
| `agy-oasis completion <zsh\|bash\|fish>` | Print a completion script for the selected shell. It suggests commands, flags and values for `--source`, `--by` and `--days`. |
| `agy-oasis install` | Run the platform installer from the repository root. |
| `agy-oasis uninstall [--purge]` | Remove the plugin and launcher. `--purge` also deletes the configured Oasis data directory. |
| `agy-oasis doctor [--verbose] [--json]` | Check Node, the database, hooks and sidecar. Use `-v` for live diagnostics. |
| `agy-oasis validate [dir] [--json]` | Validate the plugin manifest and bundle. |

## Usage comparisons

| Command | Current period | Comparison period |
| :--- | :--- | :--- |
| `agy-oasis usage --today --compare` | Local midnight to now | Yesterday from midnight to the same local time |
| `agy-oasis usage --days 7 --compare` | Last 7 × 24 hours | The immediately preceding 7 × 24 hours |

`usage` defaults to the rolling seven-day window. Use either `--today` or `--days N`. Comparisons cover requests, tokens, estimated cost and cache hit rate. If either period has unpriced requests, the cost change is unavailable.

For today’s CLI spending by model, run `agy-oasis usage --today --source cli --by model`. For the last 30 days by source, run `agy-oasis usage --days 30 --by source --json`. Groups are ranked by estimated cost, then tokens. The `--source` filter accepts `app`, `cli`, `t3`, `orca`, `acp` or `ssh`.

## Data and privacy

- **Telemetry and focus tracking** are on by default. Oasis reads Antigravity conversation databases without modifying them. It uses temporary snapshots when a WAL file is active or SQLite lacks immutable URI support (default limit 64 MiB per database). It writes its own data to `~/.gemini/oasis/`, configurable with `AGY_OASIS_HOME`.
- The **focus card** shows the date, focus time and turn count. CSV and JSON request exports can include conversation IDs, request IDs, model names, timestamps and estimated costs. Review the file before sharing.
- **WebDAV settings sync and usage sync** are off by default. Enabling sync can copy data to a chosen folder or server. AI services and remote agents can send text to their configured providers.
- Oasis follows the **host’s language and light or dark mode**. Host theming and translation are opt-in (`applyToHost: false`, `translateHostUi: false`, `locale: 'auto'`). Installation uses the plugin directory and leaves `app.asar` intact.

## Runtime and extensions

The app and CLI share `oasis.db`. Six lifecycle hooks feed a local sidecar, which listens on `127.0.0.1`. The stdio MCP bridge supports inline `ui://oasis/card.html` cards.

- **Desktop** reads SQLite, Protobuf and `conversation_summaries.db` in `~/.gemini/antigravity/`. Native hook transport uses `hooks.sock` or a Windows named pipe, with datagram and loopback UDP fallbacks.
- **CLI** reads `~/.gemini/antigravity-cli/` and supported ACP sources such as T3 and Orca. With Desktop closed, hooks append to `spool.jsonl` and the MCP process can drain it directly.
- **Web Audio** suspends after three idle seconds. The optional macOS CoreAudio engine pauses after 3.2 seconds. Muting or setting volume to zero cancels pending native notes. Silent typing still advances the track and visualizer without starting CoreAudio.
- **Packs** in `~/.gemini/oasis/packs/` support hot reload for `entity`, `sound`, `theme`, `scene` and `rules`. Rules support cooldowns and quiet hours. Built-in companions include Nyx, Moss, Kanso, Lantern and Bonsai.
- **Tools** include local `.xlsx`, `.csv`, `.docx` and sandboxed HTML previews, session forking, edit and resend, and Markdown export.
- **Connections** include account switching and OS credential storage, HTTP `CONNECT`, `socks5` and `socks5h` proxies, SSH workers, a WSL2 CDP relay, AI providers (`openai`, `openai-responses`, `anthropic`, `gemini`), Codex and Claude Code.
- **Languages** include `en`, `zh-CN`, `zh-TW`, `fr`, `ja`, `ko`, `de`, `es`, `ru`, `vi`, `pt-BR`, `tr` and `th`.

## Uninstallation

Run `agy-oasis uninstall` or use your platform’s script from the checkout.

| Platform | Command |
| :--- | :--- |
| macOS, Linux, WSL2 | `./scripts/uninstall.sh` |
| Windows PowerShell | `.\scripts\uninstall.ps1` |

Uninstalling preserves local data and packs by default. **To delete them too**, add `--purge` to the CLI or shell command, or `-Purge` to the PowerShell script. The CLI theme files you exported live separately.

## Development & Verification

```bash
npm run typecheck          # Full monorepo TypeScript strict check
npm run build:native       # Build native C hook & macOS Swift companion
npm run build              # Bundle dist/plugin/ in strict mode
npm run check:hygiene      # Verify LOC caps, bundle budgets & AGENTS.md size
npm test                   # Run the test suite
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio     # Generate offline dist/studio-preview.html demo
npm run package:macos      # macOS only, package the strict build as a local candidate ZIP and SHA-256 file
```

## License

[MIT](./LICENSE)
