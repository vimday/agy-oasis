# Oasis for Antigravity

[简体中文](./README.zh-CN.md) · [Try offline](#try-offline) · [Install](#installation) · [Workspace](#oasis-workspace) · [Modes](#modes-and-sound) · [CLI](#agy-oasis-cli-reference) · [Privacy](#data-and-privacy) · [Changelog](./CHANGELOG.md)

Oasis brings Antigravity Desktop and `agy` CLI sessions into one workspace. See which conversations need a reply, check when your quota resets and review usage by model.

![Illustrations of the Zen, Studio and Stage modes in Oasis](./docs/assets/oasis-modes.png)

| Mode | When to use it | Preset behavior |
| :--- | :--- | :--- |
| **Zen** | Read code or write without distractions | Context and quota stay visible. Sound, progress animations and the companion are off. |
| **Studio** · default | Follow an agent while it works | **Vector Runner (`cyberrun`)**, progress orb, perimeter ring and generation speed stay live at `0%` idle CPU. Sound stays off. |
| **Stage** | Play music as you type | Piano keys, a companion and border effects appear. **Felt piano sound turns on.** |

Press `Alt+Shift+O` to open zero-scroll Bento **Quick Controls** — switch modes, tweak everyday settings in the inline 2×2 grid, or check quotas without leaving your chat. Your sessions, usage history and color theme stay the same.

## Try offline

With Node.js 22.14.0 or later and npm, run these commands once to get the source and dependencies.

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
```

Run `npm run preview:studio` and open `dist/studio-preview.html` in a browser. The offline demo uses sample data and needs no plugin installation. Open **Quick Controls** in the toolbar, switch to Zen, then try the other two modes. Reload to reset demo settings.

The preview starts in Chinese for Chinese browser locales and English otherwise. Choose from 13 interface languages, switch between light and dark, try empty or telemetry-off views, and check the layout at full width, 800 px, 360 px or 280 px.

## Installation

After [installing dependencies](#try-offline), run the installer for your system from the repository root. The preview is optional. Both scripts build `dist/plugin/` and install it in `~/.gemini/config/plugins/agy-oasis/`.

| Platform | Command |
| :--- | :--- |
| macOS, Linux, WSL2 | `./scripts/install.sh` |
| Windows PowerShell 5.1+ | `.\scripts\install.ps1` |

The installer checks Node.js `>= 22.14.0` (or Antigravity’s `agy-node`), rewrites manifest runtimes across `mcp_config.json`, `sidecar.json` and the `hooks.json` JavaScript fallback, creates an `agy-oasis` launcher in `~/.local/bin`, enables the native C hook if its probe passes, and runs strict validation when `agy` is available. macOS can also build the optional CoreAudio companion.

With `agy` on your path, verify the installed plugin from your shell.

```bash
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

## Oasis workspace

Select **Oasis** in the Antigravity sidebar to open `/oasis`. Click the footer quota indicator or press `Alt+Shift+O` to open zero-scroll Bento **Quick Controls**: a 3-column panoramic **Zen / Studio / Stage** mode switcher, sound toggle, inline 2×2 mode-contextual quick settings (Visualizer, Host Theme, Perimeter Ring, Mirror Auto-Zen, Focus Timer, Living Stage/Companion, Sound, Play Style, and Track — 1 click away without opening Sidecar or Dashboard), compact 5-hour and 7-day quota KPIs, and a single-row navigation footer (**Open Oasis**, Usage, Appearance, Modes, and the side panel).

Click a mode to apply it. With the keyboard, use arrow keys to move focus, then `Enter` to switch. Moving focus alone keeps the current mode and sound settings.

| Group | Where to go |
| :--- | :--- |
| **Workspace** | **Overview** shows quota, focus, sessions and subagents. **Usage** covers requests and daily totals. Edit themes in **Appearance** and sound, effects and companions in **Modes**. |
| **Tools** | Preview files, manage packs and edit automation rules. |
| **Connections** | Manage accounts, proxy, sync and AI agents. WebDAV and usage sync save separately. An empty password field keeps the stored password. |
| **Settings** | Set language, currency and footer controls under **General**, or open **Diagnostics**. |

In the narrow sidecar, open **Settings** for a grouped list of tools, connections and settings. It remembers the last page you visited in that list.

### Check sessions and quota

In **Overview**, choose **Needs attention** to find waiting sessions and sessions with a waiting or failed subagent. The filter appears when there’s a match.

The 5-hour and 7-day quotas show local reset times when available. The 7-day pace indicator compares the actual balance with what would remain under even use. For example, 48% remaining against an expected 57% puts you 9 percentage points below pace.

### Save a focus card

![Oasis Sunset focus card showing sample focus time, turn count and date](./docs/assets/oasis-dusk-en.png)

In **Usage**, click a date on the 35-day heatmap or use the arrow keys. Choose **Focus card**, pick **Dawn**, **Sunset** or **Night**, then **Save PNG**. Oasis creates a 1600 × 840 image locally from that day’s date, focus time and turn count. It leaves out conversation titles, prompts, model names and costs.

Choosing a date changes the card. Today’s totals and Markdown recap still cover the local day since midnight, independent of request filters. Overlapping typing, hook and request activity counts once. Delayed requests count toward the day they occurred. Get the recap with `agy-oasis recap` or the MCP tool `oasis_focus_recap`.

### Trace a session’s recent requests

Expand a session in **Overview** and choose **View requests** when available. Usage searches the latest 150 requests. Filter by model, source or anomaly, then sort the list by time, cost, tokens, time to first token or speed. The cache and speed charts keep the latest 32 matching requests in time order. Focus either chart and use the arrow keys, then press `Enter` to inspect the request. **Export** includes all matching rows across pages in the selected order, as CSV or JSON. Choose **Clear filters** to return to the heatmap.

### Compare themes

Press `/` outside a text field in Oasis. Search by feature, session title, model, session ID or theme name. Use `↑` / `↓` to choose a result, `Enter` to open it and `Esc` to clear the search. Search for `attention`, `focus card` or `compare` to open the filter, the card editor or theme comparison directly. Opening a theme such as `latte` shows a preview.

In **Appearance**, choose **Compare** to pin your current colors, then select or adjust another palette. **Apply** saves it and **Cancel** discards it. Outside comparison mode, choosing a swatch saves it directly. The host theme switch controls whether Antigravity adopts it. CSS drafts stay separate for each file until you close Oasis.

### Shortcuts

- `Alt+Shift+K` (`⌥⇧K` on macOS) opens the command palette for sessions, `/compact` and Markdown export. **Recently visited** remembers the last three Oasis pages opened from this palette. It keeps only page IDs in memory.
- `Alt+Shift+M` toggles sound. `Alt+Shift+E` opens prompt enhancement.

## Modes and sound

Open **Modes** to change sound, visual effects and companions. **Studio** starts muted with **Vector Runner** (`cyberrun`), the progress orb, a perimeter ring and a speed indicator. The initial track is Chopin’s Nocturne Op. 9 No. 2.

Zen puts focus time first in Overview and stops the quota ring particles. Zen and Studio keep the piano preview collapsed by default. Stage opens it first. Press `/`, search for `piano` and press Enter to expand the preview without changing mode or sound.

When a preset shows **Customized**, select **Restore mode defaults** to reapply it. Switching modes or restoring defaults keeps your volume and track. Both actions apply the preset’s sound setting, so switching to **Stage** or restoring it enables sound. Use `Alt+Shift+M` to mute without switching modes. If auto-mute is enabled, sound stays off while Oasis detects screen mirroring.

The 7 zero-idle visualizer options are **Vector Runner** (`cyberrun`, default in Studio — an interactive line-art cyberpunk mini-game driven by typing, AI progress and tool hooks, and direct click-to-jump/dash with strict `0%` idle CPU), 35-key piano (`piano`), starfield (`spacewalk`), neon grid (`cyberpunk`), 60-bar spectrum (`spectrum`), horizon pulse (`pulse`) and `off`. Choose felt piano, kalimba, tactile sounds, rain or the optional macOS grand piano.

In a narrow pane, the piano becomes a two-row, two-octave keyboard. Drag across keys to play a run. Use `←` / `→` to move by one note and `↑` / `↓` to change octaves.

### Piano tracks

In `melody` mode, typing advances a piece one note or chord at a time, including input through a CJK IME. Use `keymap` for a chromatic QWERTY keyboard. Preview one bar, loop a piece (`repeat`) or play through the ten tracks (`queue`).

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

## Theme presets

- **14 OKLCH themes** share five surface levels across Host/shadcn, Tailwind v4, Onyx/SDK and VSCode/Monaco. Tests check a minimum contrast ratio of 7:1 for body and sidebar text and 4.5:1 for muted text and primary button labels in each preset.
  - **4 light presets** · `mist` (Warm Paper Mist), `alabaster` (Warm Ceramic), `latte` (Catppuccin Latte), `solarized` (Solarized Light)
  - **10 dark presets** · `moss` (Pine Dark), `obsidian` (Deep Night), `vesper` (Indigo Nocturne), `spacewalk` (Orbital Midnight-Indigo), `cyberpunk` (Neon-Noir Obsidian-Violet), `dracula` (Dracula), `tokyonight` (Tokyo Night), `nord` (Nord), `catppuccin` (Catppuccin Mocha), `gruvbox` (Gruvbox Dark)
  - Save up to 50 custom CSS themes, each up to 256 KiB, with hot reload.

## `agy-oasis` CLI Reference

Run `agy-oasis --help` to browse commands by task. Use `--no-color` or set `NO_COLOR=1` to disable ANSI styling. For options, use `agy-oasis <command> --help` or `agy-oasis help <command>`.

In an interactive terminal, `agy-oasis scene` shows the current mode, sound status and the three presets. Run `agy-oasis scene zen` to focus or `agy-oasis scene studio` to show progress again. Piping `agy-oasis scene` returns only the mode ID. The interactive TUI indicates when a mode, sound or refresh action is pending.

| Command | Description |
| :--- | :--- |
| `agy-oasis status [--json]` | Print a one-line shell summary. JSON includes both quota windows. |
| `agy-oasis tui [--once] [--no-color]` | Watch context, quota and activity with live terminal resize redraw. Press `1` / `2` / `3` for Zen / Studio / Stage, `m` for sound, `r` to force-refresh, and `q` to quit. Use `--once` for a snapshot. Pipes receive a single plain-text frame. |
| `agy-oasis scene [zen\|studio\|stage]` | Show the mode or apply a preset. Applying `stage` turns on sound. |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | View or set the interface language. |
| `agy-oasis piano [option] [--json]` | Choose a track, typing mode, loop or visualizer. Use `mute` or `unmute` for sound. |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | List 14 presets by light or dark mode. The active preset has a check mark. True-color terminals also show swatches when space allows. Use `host-on` or `host-off` to control the host theme. |
| `agy-oasis recap [--json]` | Print today’s focus recap in Markdown or JSON. |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | Review tokens, cache hits and estimated cost. [Compare periods](#usage-comparisons) with `--compare`. |
| `agy-oasis journal [--days N] [--json]` | Show focus time and activity for N local calendar days including today (default 7). |
| `agy-oasis packs [--json]` | List and validate installed packs. Use `agy-oasis packs import-prismpet [dir]` to import sprites. |
| `agy-oasis completion <zsh\|bash\|fish>` | Print a completion script for the selected shell. It suggests commands, flags and values for `--source`, `--by` and `--days`. |
| `agy-oasis install` | Run the platform installer from the repository root. |
| `agy-oasis uninstall [--purge]` | Uninstall from the repository root. Add `--purge` to delete `~/.gemini/oasis/` too. |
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

- **Telemetry and focus tracking** are on by default. Oasis reads Antigravity conversation databases in read-only mode, using temporary snapshots for active WAL files (default limit 64 MiB). It writes its own data to `~/.gemini/oasis/`, configurable with `AGY_OASIS_HOME`.
- The **focus card** shows the date, focus time and turn count. CSV and JSON request exports can include conversation IDs, request IDs, model names, timestamps and estimated costs. Review the file before sharing.
- **WebDAV settings sync and usage sync** are off by default. Enabling sync can copy data to a chosen folder or server. AI services and remote agents can send text to their configured providers.
- Oasis follows the **host’s language and light or dark mode**. Host theming and translation are opt-in (`applyToHost: false`, `translateHostUi: false`, `locale: 'auto'`). Installation uses the plugin directory and leaves `app.asar` intact.

## Runtime and extensions

The app and CLI share `oasis.db`. Six lifecycle hooks feed a local sidecar, which listens on `127.0.0.1`. The stdio MCP bridge supports inline `ui://oasis/card.html` cards.

- **Desktop** reads SQLite, Protobuf and `conversation_summaries.db` in `~/.gemini/antigravity/`. Native hook transport uses `hooks.sock` or a Windows named pipe, with datagram and loopback UDP fallbacks.
- **CLI** reads `~/.gemini/antigravity-cli/` and supported ACP sources such as T3 and Orca. With Desktop closed, hooks append to `spool.jsonl` and the MCP process can drain it directly.
- **Web Audio** suspends after three seconds of silence. The optional macOS CoreAudio engine pauses after 3.2 seconds.
- **Packs** in `~/.gemini/oasis/packs/` support hot reload for `entity`, `sound`, `theme`, `scene` and `rules`. Rules support cooldowns and quiet hours. Built-in companions include Nyx, Moss, Kanso, Lantern and Bonsai.
- **Tools** include local `.xlsx`, `.csv`, `.docx` and sandboxed HTML previews, session forking, edit and resend, and Markdown export.
- **Connections** include account switching and OS credential storage, HTTP `CONNECT`, `socks5` and `socks5h` proxies, SSH workers, a WSL2 CDP relay, AI providers (`openai`, `openai-responses`, `anthropic`, `gemini`), Codex and Claude Code.
- **Languages** include `en`, `zh-CN`, `zh-TW`, `fr`, `ja`, `ko`, `de`, `es`, `ru`, `vi`, `pt-BR`, `tr` and `th`.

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
npm run build              # Bundle dist/plugin/ in strict mode
npm run check:hygiene      # Verify LOC caps, bundle budgets & AGENTS.md size
npm test                   # Run the test suite
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio     # Generate offline dist/studio-preview.html demo
```

## License

[MIT](./LICENSE)
