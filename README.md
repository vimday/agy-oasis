<div align="center">

# Oasis for Antigravity

**A calm, high-craft sensory workspace, telemetry cockpit & power suite for Antigravity Desktop and `agy` CLI.**

<p>
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><img src="https://img.shields.io/badge/release-v3.0.6-1B5DAF?style=flat-square" alt="Release v3.0.6" /></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-1E2533?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/themes-42%20OKLCH%20%2B%2056%20Native-2B3648?style=flat-square" alt="42 OKLCH + 56 Native Themes" />
  <img src="https://img.shields.io/badge/companions-10%20Built--In%20%2B%20Import-10A37F?style=flat-square" alt="10 Companions" />
  <img src="https://img.shields.io/badge/tests-849%20passing-10A37F?style=flat-square" alt="849 tests passing" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-334155?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="./README.zh-CN.md"><strong>简体中文</strong></a> ·
  <a href="#quick-install">Install</a> ·
  <a href="#themes--typography">Themes</a> ·
  <a href="#living-desktop-companions">Companions</a> ·
  <a href="#telemetry--borderless-stages">Telemetry</a> ·
  <a href="#power-suite--engineering">Engineering</a> ·
  <a href="#shortcuts-updating--cli">CLI</a> ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>

</div>

![Oasis Zen, Studio, and Stage instrument plates](./docs/assets/oasis-modes.png)

> **Zero host patching · `0%` idle CPU · 100% local telemetry · Opt-in host styling.**  
> Unifies **Antigravity Desktop**, **`agy` CLI**, ACP agents (T3 / Orca), and **SSH / WSL2** inside one quiet workspace.

---

## Quick Install

**One-Prompt AI Install** *(paste into Antigravity, `agy`, Claude Code, or Codex)*:

```text
Install https://github.com/vimday/agy-oasis for my Antigravity App and agy CLI: clone the repository, run ./scripts/install.sh (macOS/Linux/WSL2) or .\scripts\install.ps1 (Windows), and verify with `agy-oasis doctor`.
```

| Path | Command |
| :--- | :--- |
| **macOS · Linux · WSL2** | `git clone https://github.com/vimday/agy-oasis.git && cd agy-oasis && ./scripts/install.sh` |
| **Windows PowerShell 5.1+** | `git clone https://github.com/vimday/agy-oasis.git; cd agy-oasis; .\scripts\install.ps1` |
| **Offline Browser Preview** | `npm ci && npm run preview:studio` *(opens local `dist/studio-preview.html`)* |

Open **Oasis** from the Antigravity sidebar or press `Alt+Shift+O` (`⌥⇧O`) for **Quick Controls** (`Zen` · `Studio` default · `Stage` with felt piano sound on). Host theming and UI translation stay off until enabled.

---

## Themes & Typography

- **42 OKLCH Palettes + 56 Zero-CDP Native Themes**: Led by 14 adaptive Light/Dark flagships (**Oasis Prism**, **Celadon**, **Aperture**, **Velvet**, **Kanagawa**, **Flexoki**, **Atelier**, **Monolith**, **Kanso**), plus **56 zero-CDP native themes** (100% 42-family parity across `agy-oasis-themes` 32 + Editions 24), `agy-oasis theme native-export`, and `agy-oasis theme cli-sync`.
- **Zero-Border Flat Unity & Spatial Glass**: True 3-pane monolithic canvas (`Flat` mode) with `2px` semantic approval/queue rails, zero-flicker hoisted `@font-face` styles, CSS `mask-image` scroll feathering, Tahoe Liquid Glass on floating overlays, and a default prismatic composer underline mutually exclusive with the outer perimeter ring.
- **Editorial Prose Optics & Unified Activity Cursive**: 3-tier dual-tone Markdown optics (`minimal` / `balanced` / `editorial`), optional `0-FPS` matte grain & display headings, 12 local font suites with `brew` hints, and *FiraCode* / *Maple Mono NF CN* cursive ligatures across comments, activity rows, and MCP calls while keeping code and prose crisp.

![Oasis 6-Flagship Host Theme Showcase](./docs/assets/oasis-themes-showcase.png)

<details>
<summary><strong>Explore Studio Appearance Workshop, all 42 OKLCH Themes &amp; <code>oasis1:</code> Share Codes</strong></summary>

![Oasis Appearance Workshop](./docs/assets/oasis-appearance.png)

- **Dual-Polarity Flagships (14)**: `prism` · `celadon` · `aperture` · `atelier` *(default)* · `velvet` · `kanagawa` · `flexoki` · `monolith` · `kanso` · `rams` · `ocean` · `folio` · `inkslate` · `nocturne`
- **Light Editorial (9)**: `mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **Flat & Luxury Dark (4)**: `onyx` · `palenight` · `oceanic` · `darker`
- **Classic Dark (15)**: `moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

Supports 4 surface materials (`Layered`/`Hairline`/`Framed`/`Flat`), 3 overlay glass tiers (`Opaque`/`Subtle`/`Liquid`), live arrow-key `⌘K` preview, and one-line `oasis1:` share/import codes.

</details>

---

## Living Desktop Companions

- **6 Calibrated Classics + 4 Original AI Personas**: **Maltese**, **Golden Retriever**, **Blue Whale**, **Rocky**, **Joi** *(7 outfits + Metal 3.0 Cinema Hologram)*, **TARS** *(2+2 stride + 360° Pinwheel Roll)*, plus **Claude-chan**, **Gemini Twin-Star**, **ChatGPT Dragon**, and **Grok Midnight** — each with 6 grounded poses, 72-frame 24 fps `walk.webp` & `greet.webp`, and bilingual `companion.json` quips.
- **Native macOS Metal 3.0 & Open Import**: `120 Hz` ProMotion skeleton engine (`0.0%` CPU occluded/sleeping), Force Touch haptics, zero-permission window-edge perching, Multi-Agent orbital dots, SQLite Bond `Lv.1..5`, and drag-and-drop **Confirmo (`8×7`)** / **Codex (`8×9`, `8×11` 16-sector gaze)** import with custom `idle` + `walk` override support.

![All 10 built-in Oasis desktop companions](./docs/assets/oasis-companions-gallery.png)

<details>
<summary><strong>Studio Companion Stage, Gestures, Hologram Joi &amp; Custom Overrides</strong></summary>

![Oasis Studio Desktop Companions](./docs/assets/oasis-desktop-pet.png)

- **Gestures**: Tap for 24 fps greeting · Tap paws to high-five · Hold `380 ms` + slide to cuddle · Drag to walk · `⌥`-click or **Walk** for continuous stroll · Click task pill to focus active sessions.
- **Hologram Joi & Local Video**: Surfaces automatically on Waiting/Idle (`--style auto`), supports tap-to-speak & 2.5D hover parallax, or attaches local MP4/MOV clips via **Studio → Choose local video** (stored locally only). See [docs/pet-walk.md](./docs/pet-walk.md).

</details>

---

## Telemetry & Borderless Stages

- **Exact Backend Model IDs & 30-Day Telemetry Cockpit**: Decodes exact response model IDs & numeric enums (e.g. `↳ gemini-4-neon`, amber **Variant** highlight on canary arms like `gemini-4-neon-control`, and automatic **Backend Routing Shift** banners), lockstep row filtering across 5-Bay KPIs (incl. **TTFT P50/P90**), 3-curve sparklines, Token/Latency waterfalls, CSV/JSON export, and lightweight 30-day rolling retention (`agy-oasis usage --days 15 --compare`).
- **Mission Control & 20 Borderless Stages**: Multi-agent lanes, 5h/7d **Quota Burn-Rate ETA**, local Focus Cards, **10 felt piano pieces** (CJK IME-safe), and **20 zero-frame composer stages** (`Vibe Band`, `Caustic Loom`, `Kintsugi`, `Pendulum`, `Chladni`, `Origami`, …) scaling to live token speed and settling to `0 FPS` at rest.

![Oasis Usage Telemetry Cockpit](./docs/assets/oasis-usage.png)

![6 live Canvas 2D borderless stages in Oasis](./docs/assets/oasis-stages-gallery.png)

<details>
<summary><strong>More Views (Workspace Overview, Quick Controls, Focus Card) &amp; All 20 Visualizers / 10 Piano Pieces</strong></summary>

![Oasis Full Workspace Overview](./docs/assets/oasis-overview.png)
<p align="center">
  <img src="./docs/assets/oasis-quick-controls.png" alt="Quick Controls" width="380" />
  <img src="./docs/assets/oasis-dusk-en.png" alt="Focus Card" width="460" />
</p>

- **20 Visualizers**: `band` · `caustic` · `kintsugi` · `murmur` · `pendulum` · `chladni` · `origami` · `celestial` · `koi` · `ferro` · `arcade` · `piano` · `melodyhop` · `duel` · `cyberrun` · `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`
- **10 Piano Pieces**: *Clair de Lune* · *Nocturne Op. 9 No. 2* · *Zero-G Drift* · *Gymnopédie* · *Canon in D* · *Für Elise* · *Moonlight Sonata* · *Minuet in G* · *Prelude in C* · *Gnossienne*

</details>

---

## Power Suite & Engineering

| Area | Highlights |
| :--- | :--- |
| **Composer & Workspace** | Native Git branch/worktree pill, large-file & folder drop, safe Turbo Auto-Allow guard (`once`/`session` only), clipped split-track Studio layout, Fork, Edit & Resend, Markdown export, `/compact`, `/` search. |
| **Accounts, Proxy & Workers** | OS-vaulted multi-account + quota auto-switch, Non-TUN Proxy probe (`CONNECT` / `socks5` / `socks5h` + HTTP/2 fix), free/LLM Thinking Translator, Codex / Claude Code / Custom API workers, zero-CDP `ConversationService`, **15 MCP tools** (with **3 native `ui://` MCP Apps**: Atelier Card, Cockpit, Atelier) & **97 RPCs**. |
| **Previews, Sync & Updates** | Workspace-jailed `.xlsx`/`.csv`/`.docx`/HTML previews, WebDAV atomic sync, SemVer 2.0 SHA-256 + Ed25519 self-updater (`Stable`/`Beta` + rollback), Marketplace Core (`dist/marketplace-core/`), upgrade-resilient auto-relaunch, open packs & **13 locales**. |

| Engineering Gate | Verified Baseline (`v3.0.6`) |
| :--- | :--- |
| **TypeScript & Native** | **570** source modules (`0 any`, **≤ 350 LOC**) · **36** Swift modules (`≤ 1,200 LOC`) · C11 hook (`0` heap symbols, 3-layer Windows pipe SID isolation, `1.3 ms` spawn) |
| **Bundle & Validation** | Zero `eval` / `innerHTML` · `stage-ui.js 978 / 1280 KB` · `studio-ui.js 828 / 960 KB` · **3 native MCP Apps** (`< 200 KiB` each) · **849+ passing tests** (4 CI matrices + 4-plugin strict validation) |
| **Privacy & Host Safety** | Never patches `app.asar` or `~/.gemini/config/config.json` · local `~/.gemini/oasis/` (`0o600`/`0o700`) · remote sync/AI off by default · [SECURITY.md](./SECURITY.md) |

---

## Shortcuts, Updating & CLI

- **Update**: Click the version badge in Oasis (**System Health → Version & Updates**) or run `agy-oasis update [--check | --rollback | --channel beta]`.
- **Shortcuts**: `Alt+Shift+O` (`⌥⇧O`) Quick Controls · `Alt+Shift+K` / `⌘K` Command Palette · `Alt+Shift+M` Mute · `Alt+Shift+E` Enhance Prompt · `/` Search.

<details>
<summary><strong>CLI Reference (20 commands · <code>--json</code>) &amp; Development Commands</strong></summary>

| Command | Description |
| :--- | :--- |
| `agy-oasis status \| tui \| scene [zen\|studio\|stage]` | Quota status line, live TUI cockpit, or switch workspace mode |
| `agy-oasis piano [ambient\|mute\|unmute\|visualizer\|track]` | Control felt piano pieces, focus soundscapes, visualizers & mute |
| `agy-oasis pet [on [char]\|off\|import <path>\|say\|stroll\|trick\|...]` | Summon & interact with all 10 companions or `custom:<slug>` packs |
| `agy-oasis theme [list\|<preset>\|host-on\|font\|prose\|grain\|headings\|native-export\|cli-sync]` | Switch palettes, editorial optics, fonts, or export native / CLI themes |
| `agy-oasis usage [--days N] [--compare] \| journal \| recap \| search <q>` | Inspect 30-day usage, period comparisons, focus recaps & transcripts |
| `agy-oasis doctor \| validate \| update \| relaunch \| packs \| locale \| completion` | Diagnostics, strict validation, SHA-256 + Ed25519 self-update, recovery & completions |

```bash
npm run build:native && npm run build && npm run typecheck && npm run check:hygiene && npm test && npm run validate:dist
```

</details>

See [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), and [MIT License](./LICENSE).
