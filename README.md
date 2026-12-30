<div align="center">

# Oasis for Antigravity

**A calm, high-craft sensory workspace, telemetry cockpit & power suite for Antigravity Desktop and `agy` CLI.**

<p>
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><img src="https://img.shields.io/badge/release-v2.36.0-1B5DAF?style=flat-square" alt="Release v2.36.0" /></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-1E2533?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/themes-42%20OKLCH%20%2B%2028%20Native-2B3648?style=flat-square" alt="42 OKLCH Themes" />
  <img src="https://img.shields.io/badge/companions-10%20Built--In%20%2B%20Open%20Import-10A37F?style=flat-square" alt="10 Companions" />
  <img src="https://img.shields.io/badge/tests-808%20passing-10A37F?style=flat-square" alt="808 tests passing" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-334155?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="./README.zh-CN.md"><strong>简体中文</strong></a> ·
  <a href="#quick-install">Install</a> ·
  <a href="#1--themes-spatial-glass--editorial-typography">Themes &amp; Typography</a> ·
  <a href="#2--10-living-desktop-companions--open-import">Companions</a> ·
  <a href="#3--telemetry-cockpit--20-borderless-stages">Telemetry &amp; Stages</a> ·
  <a href="#4--power-suite">Power Suite</a> ·
  <a href="#engineering--privacy">Architecture</a> ·
  <a href="#cli-reference">CLI</a> ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>

</div>

---

![Oasis dual-polarity Braun and Teenage Engineering inspired Zen, Studio, and Stage instrument plates](./docs/assets/oasis-modes.png)

> **Zero host patching · `0%` idle CPU · 100% local telemetry · Opt-in host styling.**  
> Oasis unifies **Antigravity Desktop**, **`agy` CLI**, ACP agents (T3 / Orca), and **SSH / WSL2** sessions inside a single calm, architectural workspace.

---

## Quick Install

### Option A — One-Prompt AI Install *(Recommended)*

Paste this single sentence into **Antigravity**, `agy`, Claude Code, or Codex:

```text
Install https://github.com/vimday/agy-oasis for my Antigravity App and agy CLI: clone the repository, run the platform installer (./scripts/install.sh on macOS/Linux/WSL2 or .\scripts\install.ps1 on Windows), and verify with `agy-oasis doctor`.
```

### Option B — Manual Install or Try Offline

| Path | Command |
| :--- | :--- |
| **macOS · Linux · WSL2** | `git clone https://github.com/vimday/agy-oasis.git && cd agy-oasis && ./scripts/install.sh` |
| **Windows PowerShell 5.1+** | `git clone https://github.com/vimday/agy-oasis.git; cd agy-oasis; .\scripts\install.ps1` |
| **Zero-Install Browser Preview** | `npm ci && npm run preview:studio` *(opens offline `dist/studio-preview.html`)* |

After installing, open Antigravity and click **Oasis** in the sidebar (or press `Alt+Shift+O` / `⌥⇧O` anywhere). Both **host theming** and **host UI translation** remain off until you turn them on.

---

## Three Modes, Zero Friction

| Mode | Designed For | Out-of-the-Box Behavior |
| :--- | :--- | :--- |
| **Zen** | Deep reading, architecture & writing | Keeps context and quota visible. Hides ambient stages and companions. Sound stays muted. |
| **Studio** *(default)* | Tracking active agents | Enables **Vibe Band**, progress orb, token speed, cache hit rate & perimeter ring. Sound stays muted. |
| **Stage** | Tactile typing & musical flow | Raises the 3D felt piano & companion. **Felt piano sound turns on** (works seamlessly with CJK IMEs). |

<p align="center">
  <img src="./docs/assets/oasis-quick-controls.png" alt="Oasis Quick Controls Popover showing mode cards, Host/Polarity/Surface/Temperament chips, and live quota bars with Burn-Rate ETA" width="420" />
</p>

Press `Alt+Shift+O` (`⌥⇧O`) anywhere to switch modes, cycle **Companion Temperament** (`Quiet` / `Calm` / `Playful`), toggle **Host Theme**, inspect **live quota burn-rate ETA**, or jump directly into **Proxy** and Studio tabs — all on a zero-scroll popover.

---

## 1 · Themes, Spatial Glass & Editorial Typography

Built on **OKLCH perceptual 5-tier elevation** and **APCA-W3 + WCAG dual-constraint contrast solving**, Oasis turns Antigravity into an editorial instrument without harsh borders or eye fatigue.

- **42 Curated Palettes + 28 Native Antigravity Themes**: 14 adaptive dual-polarity flagships led by **Oasis Prism**, **Celadon**, **Aperture**, **Velvet**, **Kanagawa**, **Flexoki**, **Atelier**, **Monolith**, and **Kanso** — plus 28 zero-CDP native theme files under **Settings → Appearance → Preset** and one-command `agy` CLI sync (`agy-oasis theme cli-sync`).
- **Editorial Dual-Tone Prose Optics (`minimal` / `balanced` / `editorial`)**: Brings each theme's optical palette subtly into daily Markdown — jewel-toned inline `<code>` chips, cool-warm cursive thinking counterpoint, `2px` dual-tone rails on user bubbles & blockquotes, optional **0-FPS matte surface grain**, and contrasting **Editorial Display Headings**.
- **Activity Cursive Ligatures & 12 Local Font Suites**: Harmonizes *FiraCode* / *Maple Mono NF CN* across code blocks, comments, and live agent activity headers (`Worked for`, `Message from`, `Explored`, `Rebasing`…) while keeping filenames, commands, and prose crisp — complete with local font readiness detection and one-click `brew install --cask` hints.
- **Pixel-Zero Borderless Unity & In-App Spatial Liquid Glass**: True 3-pane monolithic canvas (`Flat` mode), native CSS `mask-image` top/bottom scroll feathering, Tahoe Liquid Glass on floating overlays only, and a default prismatic composer underline strictly mutually exclusive with the outer perimeter ring.

![Oasis 6-Flagship Antigravity Host Theme Showcase: Oasis Prism, Celadon, Aperture, Velvet, Flexoki, and Kanagawa with Zero-Border Unity, Editorial Dual-Tone Prose Optics, Unified Activity Cursive, and Tahoe Liquid Glass](./docs/assets/oasis-themes-showcase.png)

![Oasis Appearance Workshop showing Oasis Prism Dark, APCA Lc preview, expanded Craft & Atmosphere drawer, Prose Optics, Surface Grain, Display Headings, and all 42 OKLCH themes](./docs/assets/oasis-appearance.png)

<details>
<summary><strong>Explore all 42 OKLCH Themes across 4 Curated Schools &amp; <code>oasis1:</code> Share Codes</strong></summary>

- **Dual-Polarity Flagships (14)** *(auto-pair Light & Dark masters under `mode: 'auto'`)*:
  `prism` *(Oasis Prism · Cool-Porcelain / Velvet Slate-Blue)* · `celadon` *(Song Ru-Ware / Ink Glaze + Kintsugi Gold)* · `aperture` *(Leica Silver-Magnesium / Darkroom Black + Crimson)* · `atelier` *(default · Alabaster / Obsidian)* · `velvet` *(Satin Anthracite + Rose-Cashmere / Gallery Silk)* · `kanagawa` *(Velvet Sumi + Fuji Ivory / Lotus Paper)* · `flexoki` *(Analog Archival Ink)* · `monolith` *(Linear/Geist Cold Monochrome)* · `kanso` *(Dry-Garden Stone + Kyoto Jade)* · `rams` *(Braun Matte Stone + Signal Orange)* · `ocean` *(Monolithic Flat + Material Teal)* · `folio` *(Archival Vellum / Sumi-Carbon)* · `inkslate` *(Ghostty/Neovim Blue-Graphite)* · `nocturne` *(Midnight-Indigo Glass)*
- **Light Editorial (9)**: `mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **Flat & Luxury Dark (4)**: `onyx` *(Steinway Black Lacquer + 18K Champagne Gold)* · `palenight` · `oceanic` · `darker`
- **Classic Dark (15)**: `moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

Configure **4-way surface materials** (`Layered` / `Hairline` / `Framed` / `Flat`), **3-way overlay glass** (`Opaque` / `Subtle` / `Liquid`), **3-way prose optics**, **3-way syntax restraint** (`Preset` / `Calm` / `Mono`), **live zero-write arrow-key preview in `⌘K`**, and one-line **`oasis1:` share/import codes**.

</details>

---

## 2 · 10 Living Desktop Companions + Open Import

Powered by a native **macOS Metal 3.0 articulated skeleton engine** (`120 Hz` ProMotion interactive / `0.0%` CPU when occluded or sleeping) and **WebGL 2.5D Studio rigs**, Oasis includes **6 calibrated Classic companions**, **4 original AI Personas**, and full **Confirmo / Codex** community pack import.

- **6 Classic Companions**: **Maltese (`pup`)** & **Golden (`golden`)** *(Moonlab ink + 72-frame walks & wake clips)* · **Blue Whale (`whale`)** *(DeepSeek community icon + grounded coding pose & 2-layer tail)* · **Rocky (`rocky`)** *(canon 5-leg tridactyl Eridian + Jazz Hands)* · **Joi (`joi`)** *(7 outfits + interactive Metal 3.0 Cinema Hologram)* · **TARS (`tars`)** *(2+2 crutch-stride + 360° Miller's Planet Pinwheel Roll)*.
- **4 Original AI Personas**: **Claude-chan (`claude`)** · **Gemini Twin-Star (`gemini`)** · **ChatGPT White Dragon (`chatgpt`)** · **Grok Midnight (`grok`)** — each with **6 grounded poses** (`idle`, `working`, `waiting`, `happy`, `error`, `sleep`), calibrated **72-frame 24 fps `walk.webp` & `greet.webp`** animation sheets, Metal `mode == 6` breathing/hair sway, and data-driven bilingual `companion.json` quips.
- **Open Community Ecosystem**: Drag-and-drop any **Confirmo (`8×7`)** or **ChatGPT/Codex (`8×9` / `8×11` with 16-sector gaze tracking)** PNG, WebP, ZIP, or folder right into Studio (or run `agy-oasis pet import <path>`) with automatic `#FF00FF` chromakey + de-spill, custom `idle` + `walk` overrides, and full Oasis Haptics, Edge Peek, and Hook telemetry sync.
- **Tactile & Context-Aware**: Force Touch haptics, zero-permission **Window-Edge Perching**, **Smart Presence** auto-peek, **Multi-Agent Orbital Satellites** (`1–4` clickable dots), SQLite-persisted **Bond `Lv.1..5`** & TARS Humor, optional glass **Market Ticker**, and Antigravity-synced bilingual context quips (`en` / `zh-CN` / `zh-TW`).

![All 10 built-in Oasis desktop companions: 6 Classics and 4 Original AI Personas (Claude-chan, Gemini Twin-Star, ChatGPT Dragon, Grok Midnight)](./docs/assets/oasis-companions-gallery.png)

![Oasis Studio Desktop Companions showing the grouped Classic 6 and AI Personas 4 roster, live 2.5D preview stage, Quick Play controls, and macOS floating options](./docs/assets/oasis-desktop-pet.png)

<details>
<summary><strong>Companion Roster, Tactile Gestures, Hologram Joi &amp; Local Video Guide</strong></summary>

| Group | ID | Companion | Signature Capabilities |
| :--- | :--- | :--- | :--- |
| Classic | `pup` | **Maltese** | Moonlab ink, upright-ear 72-frame walk, 15 fps wake-up, paw high-five |
| Classic | `golden` | **Golden Retriever** | Full-body celebration & royal skins, 72-frame walk, tennis catch & duo cameo |
| Classic | `whale` | **Blue Whale** | DeepSeek `#4D6BFE` icon, 2-layer hip-pivoted back tail, Sailor & Chibi walks |
| Classic | `rocky` | **Rocky** | Canon 5-leg 3-claw Eridian, Xenonite & EVA skins, 24 fps 5-leg walk & *Fist My Bump* |
| Classic | `joi` | **Joi** | 7 outfits, Metal 3.0 Cinema Hologram (`idle`/`talk` zero-copy HEVC), hand guides |
| Classic | `tars` | **TARS** | 4-slab titanium monolith, 2+2 Crutch-Stride, 360° Pinwheel Roll, 5 humor tiers |
| AI Persona | `claude` | **Claude-chan** | Terracotta scholar + pixel Clawd crab · 6 poses + 72-frame walk & greet · `companion.json` |
| AI Persona | `gemini` | **Gemini Twin-Star** | Heterochromia star-cat aurora · 6 poses + 72-frame walk & greet · `companion.json` |
| AI Persona | `chatgpt` | **ChatGPT Dragon** | Silver-haired emerald dragon senpai · 6 poses + 72-frame walk & greet · `companion.json` |
| AI Persona | `grok` | **Grok Midnight** | Cyber-goth twin-tails + red panda · 6 poses + 72-frame walk & greet · `companion.json` |

- **Gestures**: Tap head/body for 24 fps greeting · Tap paws for high-five · Hold `380 ms` + slide to cuddle/rub · Drag body to walk smoothly across screen · `Option`-click (`⌥`) or **Quick Play → Walk** for continuous looping walk · Click task pill to inspect active sessions (waiting prompts pinned first).
- **Hologram Joi (`--style auto` / `--style hologram`)**: Automatically surfaces once for ~24 s after 2.5 s of Waiting or ~12 s after 45 s of Idle (suppressed in Zen/Sleep/Error/Reduce Motion); tap to speak with audio, hover for 2.5D parallax, scroll for Emanator phase glitch, or attach your own local MP4/MOV clips via **Studio → Choose local video** or macOS **Joi Local Video** (stored locally only in `$AGY_OASIS_HOME/pet-local/joi.path`).
- See [motion sheets, walk timing & custom overrides](./docs/pet-walk.md) for deep customization.

</details>

---

## 3 · Telemetry Cockpit & 20 Borderless Stages

### Mission Control, Exact Backend Model IDs, Burn-Rate ETA & Local Focus Cards
The workspace groups Antigravity App, `agy` CLI, ACP, subagent and external worker sessions into Needs Attention, Running and Recent Done. Check time remaining against the 5-hour and 7-day quotas, review cache and context advice, pin market tickers or export a local `1600 × 840` Focus Card.

Usage groups requests by **response model ID and numeric enum**. Selecting `gemini-4-neon` filters the totals, trends, request list and exports to that exact row (select again to clear), while typed searches still allow partial matches. Canary/experiment variants (e.g. `gemini-4-neon-control`) highlight with an amber **Variant** pill, missing response IDs appear as "Unconfirmed", and any display model routed across multiple backend IDs or enums raises an explicit **Backend Routing Shift** banner listing the conflicting IDs.

Request details use a rolling 30-day window. Run `agy-oasis usage --days 15 --compare` to compare two consecutive 15-day periods. Longer comparisons show the current totals with an explanation of the history limit.

![Oasis Full Workspace Overview showing Quota Burn-Rate ETA rings, Multi-Agent Mission Lanes, Market Pulse, Focus Terrarium, and Sessions](./docs/assets/oasis-overview.png)

![Oasis Usage Telemetry Cockpit showing the 5-Bay KPI & TTFT P50/P90 Deck, backend model IDs and response counts, 3-Curve sparklines, and expanded Token/Latency waterfall](./docs/assets/oasis-usage.png)

### 20 Borderless Interactive Composer Stages + 10-Piece Felt Piano
Floating organically above your prompt card with **zero rectangular frames (`0 roundRect`, `0 clip`)**, responding live to keystrokes and streaming speed, then settling smoothly to `0 FPS` at rest.

![6 live Canvas 2D borderless stages in Oasis: Vibe Band, Caustic Loom, Kintsugi Seam, Pendulum Wave, Chladni Sand, and Kinetic Origami](./docs/assets/oasis-stages-gallery.png)

![Oasis Sunset Focus Card generated 100% locally with focus time, turn count, and date](./docs/assets/oasis-dusk-en.png)

<details>
<summary><strong>All 20 Interactive Visualizers &amp; 10 Built-In Piano Pieces</strong></summary>

- **20 Visualizers**: `band` *(Vibe Band + Matrix Rain — scales 4→10 musicians across concurrent sessions & adapts tempo to live token speed)* · `caustic` *(Refractive Prisms)* · `kintsugi` *(Molten Gold Ceramic)* · `murmur` *(Boids Calligraphy)* · `pendulum` *(21-Bob Coupled Wave)* · `chladni` *(2D Acoustic Cymatics)* · `origami` *(3D Miura-Ori Ribbon)* · `celestial` *(Kepler Orrery)* · `koi` *(Sumi-e Ink Pond)* · `ferro` *(Ferrofluid + Lissajous)* · `arcade` *(Playable Neon Micro-Arcade)* · `piano` *(3D Double-Escapement Felt Grand)* · `melodyhop` · `duel` · `cyberrun` · `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`.
- **10 Built-In Piano Pieces** *(advance note-by-note as you type, including CJK IME input, via Web Audio or optional native macOS CoreAudio Grand)*: *Clair de Lune* · *Nocturne Op. 9 No. 2* · *Antigravity Zero-G Drift* · *Gymnopédie* · *Canon in D* · *Für Elise* · *Moonlight Sonata* · *Minuet in G* · *Prelude in C* · *Gnossienne*.

</details>

---

## 4 · Power Suite

| Domain | Capabilities |
| :--- | :--- |
| **Composer & Sidebar** | Native **Git Branch & Worktree Switcher Pill**, large file drop (`@path`) & folder drop, opt-in **Safe Turbo Auto-Allow Guard** (`once`/`session` only; blocks destructive confirmations), sidebar activity beams & creation dates, pin-open Overview, native **Fork**, **Edit & Resend**, Markdown export, `/compact`, and `/` instant search. |
| **Connections & Non-TUN Proxy** | OS-vaulted multi-account switching with quota auto-switch; **Non-TUN Proxy Smart Probe**, system auto-detect & one-click HTTP/2 fix (`GODEBUG=http2client=0`) over HTTP `CONNECT` / `socks5` / `socks5h`. |
| **AI Assist & External Workers** | Free Google GTX / Edge / LLM **Thinking & Title Translators**, Intent Predictor, workspace-aware Prompt Enhancer; **Codex / Claude Code / Custom API / Companion Mod** workers (`backend::model` routing, concurrency caps & `agentapi` wakeups); **10 MCP Tools** & **97 Typed JSON-RPC Methods**. |
| **Local Previews & Sync** | Workspace-jailed `.xlsx` / `.xls` / `.csv` / `.tsv` / `.docx` & capability-sandboxed HTML previews; **Cross-Machine WebDAV Sync & Atomic Restore** + shared-folder usage sync; JSON settings backup & Diagnostics ring buffer. |
| **Self-Update & Recovery** | **In-App & CLI SemVer 2.0 Self-Updater** (`Stable`/`Beta`, proxy-aware, archive + per-file SHA-256 verification, atomic rollback); opt-in **Upgrade-Resilient Auto-Relaunch** (`agy-oasis relaunch auto-on`); macOS floating Micro-Pill & `CGDisplayIsInMirrorSet` screen-mirroring Auto-Zen guard. |
| **Open Packs & 13 Locales** | Hot-reloading `entity`, `sound`, `theme`, `scene` & `rules` packs (built-in pixel companions Nyx, Moss, Kanso, Lantern, Bonsai); complete parity across `en`, `zh-CN`, `zh-TW`, `fr`, `ja`, `ko`, `de`, `es`, `ru`, `vi`, `pt-BR`, `tr`, and `th`. |

---

## Engineering & Privacy

```text
Antigravity App / agy CLI
  ├── 6 Lifecycle Hooks ──▶ Native C11 Hook Probe (Zero Heap · UDS / Named Pipe / UDP + spool.jsonl)
  │                                  │
  │                                  ▼
  ├── CDP Hub & Swarm ◀──▶ Single-Owner Loopback Sidecar (127.0.0.1 + timingSafeEqual + Host allowlist)
  │      │                    ├── SQLite WAL + Prepared Statement Cache (~/.gemini/oasis/oasis.db)
  │      │                    ├── Read-Only Snapshot Readers (App / CLI / ACP / SSH / WSL2)
  │      │                    ├── OS Credential Vault, Streaming SOCKS5/HTTP Proxy & Jailed Previews
  │      │                    └── MCP Stdio / HTTP Bridge (inline ui://oasis/card.html)
  │      ▼
  └── Shadow-DOM Stage UI (OasisMotionClock · Lazy Studio SPA & WebGL · 0% Idle CPU · Auto-Suspend Audio)
```

| Engineering Gate | Verified Baseline (`v2.36.0`) |
| :--- | :--- |
| **TypeScript Strictness** | **545** TS/TSX modules · **0 `any`** · `tsc --noEmit` 0 errors · every file **≤ 350 LOC** |
| **Native macOS & C11 Probes** | **35** Swift modules (max `1,112 / 1,200 LOC`) · C hook **0 heap symbols** (`1.5 ms` median spawn) |
| **Browser Bundle Purity** | Zero Zod · Zero `eval` / `innerHTML` · `stage-ui.js 925 / 1280 KB` · `studio-ui.js 957 / 960 KB` |
| **Automated Verification** | **808 passing tests** (incl. native Swift probes & built-bundle VM smoke) across 4 CI matrices (`macOS`, `Windows`, `Ubuntu Node 22 & 22.14`) + strict plugin validation (`0` findings on both `agy-oasis` and `agy-oasis-themes`) |
| **Privacy & Host Safety** | Never patches `app.asar` or `~/.gemini/config/config.json` · strictly local `~/.gemini/oasis/` (`0o600`/`0o700`) · WebDAV, AI Assist & remote workers off by default · see [SECURITY.md](./SECURITY.md) |

---

## Self-Update, Shortcuts & CLI

### Updating Oasis

- **Inside Antigravity**: Click the version badge in Oasis (or open **System Health → Version & Updates**), pick `Stable` or `Beta`, and click **Update Now** (SHA-256 verified with atomic rollback).
- **From Terminal**: `agy-oasis update --check` · `agy-oasis update` · `agy-oasis update --channel beta`

### Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt+Shift+O` (`⌥⇧O`) | Open **Quick Controls** |
| `Alt+Shift+K` (`⌥⇧K`) / `⌘K` (`Ctrl+K`) | Open **Command Palette** (sessions, live arrow-key theme preview, `/compact`, Markdown export) |
| `Alt+Shift+M` (`⌥⇧M`) | Toggle sound mute / unmute |
| `Alt+Shift+E` (`⌥⇧E`) | Enhance current composer prompt |
| `/` *(inside Oasis)* | Global instant search across settings, sessions, models, and themes |

### CLI Reference

<details>
<summary><strong>Complete <code>agy-oasis</code> CLI Reference (20 commands · supports <code>--json</code> &amp; <code>--no-color</code>)</strong></summary>

| Command | Description |
| :--- | :--- |
| `agy-oasis status [--json]` | One-line shell summary with 5h & 7d quota headroom |
| `agy-oasis tui [--once] [--no-color]` | Live terminal cockpit (`1`/`2`/`3` modes, `m` sound, `r` refresh, `q` quit) |
| `agy-oasis scene [zen\|studio\|stage] [--json]` | View or apply workspace mode (`stage` turns felt piano sound on) |
| `agy-oasis piano [ambient <off\|brown-noise\|rain-window\|lofi-warmth>\|mute\|unmute\|typing-mode\|loop-mode\|visualizer\|track] [--json]` | Choose piece, procedural focus soundscape, typing/loop mode, visualizer, or mute state |
| `agy-oasis pet [status\|on [char]\|off\|character\|style\|size\|anchor\|import <path>\|list\|remove <id>\|say <text>\|chat [text]\|poke\|stroll\|chase\|trick\|dance\|spin\|treat] [flags]` | Summon & control all 10 built-in companions (`pup`, `golden`, `whale`, `rocky`, `joi`, `tars`, `claude`, `gemini`, `chatgpt`, `grok`) or `custom:<slug>` packs (`--style`, `--size`, `--temperament`, `--roam`, `--smart-presence`, `--market`, `--price-only`, `--id`, `--name`, `--physics`, `--blend`) |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off\|font\|fonts\|prose\|grain\|headings\|cli-sync\|cli-stop]` | Switch palettes, configure 12 font suites & editorial prose optics (`minimal`/`balanced`/`editorial`, grain, display headings), or sync 57 themes to `agy` CLI |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | Analyze tokens, cache hit rate, estimated cost & period comparisons |
| `agy-oasis journal [--days N] [--json]` | View local daily focus minutes, turns & streaks |
| `agy-oasis recap [--json]` | Print today's Markdown or JSON focus recap |
| `agy-oasis search <query> [--scope all\|transcript\|artifact\|code\|command] [--limit N] [--json]` | Search local App & CLI transcripts, artifacts, code blocks & commands |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | View or set UI language across 13 locales |
| `agy-oasis packs [import-prismpet [dir]] [--json]` | List, validate, or import extension packs |
| `agy-oasis completion <zsh\|bash\|fish>` | Generate shell autocompletion script |
| `agy-oasis doctor [-v\|--verbose] [--json]` | Diagnose Node, SQLite, hooks, sidecar, quota, updates & native binaries |
| `agy-oasis validate [dir] [--json]` | Validate an Oasis plugin bundle directory strictly |
| `agy-oasis version` / `--version` | Print installed Oasis version |
| `agy-oasis relaunch [auto-on\|auto-off] [--dry-run] [--json]` | Relaunch Antigravity with CDP & proxy or toggle opt-in auto-recovery |
| `agy-oasis update [--check] [--rollback] [--channel stable\|beta] [--json]` | Check GitHub Releases, atomically install SHA-256 verified updates, or roll back |
| `agy-oasis install` / `uninstall [--purge]` | Install or remove plugin & launcher (`--purge` removes `~/.gemini/oasis/`) |

</details>

---

## Development & Verification

```bash
npm run typecheck          # Full monorepo TypeScript strict check (0 any)
npm run build:native       # Build universal native C11 hook & macOS Swift companion
npm run build              # Bundle dist/plugin/ & dist/marketplace-themes/ (--strict)
npm run check:hygiene      # Enforce <=350 TS LOC, <=1200 Swift LOC & bundle budgets
npm test                   # Run all 808 automated tests (incl. Swift probes & built-bundle VM smoke)
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio     # Generate offline dist/studio-preview.html (--full-motion optional)
```

## Contributing, Security & License

See [CONTRIBUTING.md](./CONTRIBUTING.md) for architecture boundaries & hygiene gates, and [SECURITY.md](./SECURITY.md) for our local-first threat model and vulnerability reporting.

## License

[MIT](./LICENSE)
