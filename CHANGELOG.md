# Changelog

## 1.1.0 (2026-12-23)

## English

### Atelier Precision Aesthetic Redesign
- **Architectural Mode Illustrations:** Replaced generic landscape/planet/warped-keyboard clipart across Zen, Studio, and Stage with bespoke Swiss pro-instrument vector plates (matte breath-ring horizon, precision telemetry curve & reticle, and flat orthographic keybed + harmonic waves) that stay razor-sharp from full Studio cards down to 44×30 Command Palette rows.
- **Dashboard, Charts & Surface Craft:** Replaced repeated clipart in Theme Swatches, Focus Landscape, empty states, and `OasisMark` with theme-aware architectural geometry; eliminated squashed oval markers in `AreaSparkline` via smooth monotone curves + crisp CSS dot overlays; fixed invisible Level-0 heatmap cells; unified neutral palettes and `14px` matte popover glass across Studio, Quick Controls, and Footer HUD; flattened triple-nested card cages into clean hairline subpanels; and polished segmented-control wrapping, single custom dropdown carets, and smooth sky scrims.

### 3 New 2026 Interactive Visualizers (17 Total)
- **Caustic Loom (`caustic`):** Three suspended diamond-cut glass prisms with real Snell-law spectral dispersion fans, shimmering horizon caustics, and interactive parabolic focus lenses.
- **Kintsugi Seam (`kintsugi`):** Midpoint-displaced ceramic fractures mended in real time by molten-gold filaments, kiln-flash Enter sweeps, and a calm gold-leaf seam at `0 fps` rest.
- **Starling Murmuration (`murmur`):** 28 minimalist calligraphy swifts with silk wake trails driven by a zero-allocation O(N) Boids + curl-wind solver reacting to typing updrafts and AI streams.

### 4 Iconic New OKLCH Themes (20 Total — 7 Light, 13 Dark)
- **Porcelain (`porcelain`, Light):** Swiss drafting cool porcelain with ultramarine cobalt ink (`16.2:1` AAA).
- **Matcha (`matcha`, Light):** Kyoto Uji studio paper with botanical forest-emerald ink (`15.7:1` AAA).
- **Carbon (`carbon`, Dark):** Anodized matte carbon with International Signal Orange (`16.7:1` AAA across all tiers).
- **Verdigris (`verdigris`, Dark):** Abyssal petrol-verdigris watch dial with burnished copper-bronze (`15.9:1` AAA).
- Complete Grand Piano keybed palettes and 13-locale i18n parity for every new theme and visualizer.

### Engineering & Bundle Hygiene
- Packed `*_HOST` browser catalogs alongside `*_OASIS` in `scripts/browser-catalogs.mjs` (-19 KB in `stage-ui.js`), fixed stray host-catalog imports in `studio-ui`, completed all 13 locales in `update-labels.ts`, and kept all 404 TS/TSX modules strictly `<= 350 LOC` with **454/454** tests passing.

## 简体中文

### 「Atelier Precision」全面审美重塑
- **精密仪器风模式插画：** 全面重构 Zen / Studio / Stage 三张模式卡片矢量图（呼吸同心环地平线、精密遥测曲线与准星、正交扁平琴键与声学谐波），彻底去除 AI 风格剪贴画与四角闪星，在大卡、快捷面板与命令面板小尺寸下均清晰锐利。
- **Dashboard、图表与材质统一：** 重做主题色卡（建筑层级微缩卡）、`OasisMark` 与空状态图标；修复 `AreaSparkline` 圆点横向压扁与 0 级热力图隐身问题；统一三套中性色与 `14px` 哑光浮层材质，拆平三层嵌套卡片盒，优化分段按钮防断词、单箭头下拉框与渐隐过渡。

### 新增 3 款 2026 交互可视化模式（共 17 款）
- **光学焦散织机（`caustic`）：** 3 枚钻石切面棱镜 + 真实 Snell 色散光束与焦散波纹，点击放置聚焦透镜奏响八度清音。
- **金缮流金裂纹（`kintsugi`）：** 釉面裂纹随打字生长并由流金熔液实时修复，回车触发窑变流金，静息零帧回归细金线。
- **暮光椋鸟群舞（`murmur`）：** 28 只书法掠翼 + 零分配 O(N) Boids 卷风流场，随输入热气流与 AI 任务流优雅盘旋。

### 新增 4 款标志性 OKLCH 主题（共 20 款：7 浅 / 13 深）
- **青花冷瓷（`porcelain` · 浅）**、**宇治茶笺（`matcha` · 浅）**、**曜碳朱砂（`carbon` · 深，全项 WCAG AAA）**、**黛青古铜（`verdigris` · 深）**，同步适配三角钢琴配色、CLI 导出与全部 13 种语言。

---

## 1.0.0 (2026-12-22)

First stable release of **Oasis (`agy-oasis`)**, bringing Antigravity desktop and `agy` CLI sessions into one workspace. Requires Node.js 22.14.0 or later, including a compatible bundled `agy-node`.

### Stability & Engineering Hardening

- **Instant canceled/stopped task convergence:** Fixed sidebar beam animations and running badges staying stuck after stopping or canceling a task. Reconciled Antigravity's `conversation_summaries.db` terminal/killed flags, normalized all cancel/stop hook `terminationReason` values, hardened the native C hook probe against field truncation and dead-daemon UDP blackholing, added `<a href="/c/<id>">` extraction and sidebar-scoped DOM observers, and ensured detached/idle rows immediately strip beam layers and attributes.
- **Stage UI, Sensory & Bridge resilience:** Preserved `sweep` animation on `accent`/`quota` palettes, wired live `quotaTone` and `orbMode` into composer beams and Living Stage, recovered WebGL border beams on `webglcontextrestored`, fixed auto-polarity detection when host theming is active, prevented modal deadlock on `EditResendModalController.dispose()`, hardened `AutoAllowGuard` against sibling permanent-rule buttons, and isolated CDP hub reload injection without stale-config flashes.
- **Power Services, Proxy & Sync safety:** Hardened local HTML preview sandboxing (`CSP sandbox` + fail-closed empty roots), fixed self-closing XML tag parsing in XLSX/DOCX previews, prevented locked Keychain reads from rotating SSH envelope master keys, fixed SSH remote worker bootstrap cleanup and stderr draining, added idempotent WebDAV `MKCOL` and empty-backup handling, fixed Anthropic/Gemini/OpenAI-Responses tool-call serialization, and preserved direct streaming `AbortSignal` lifetimes.
- **Studio UI & CLI reliability:** Aligned custom API external worker IDs (`api-<id>`), added proxy saved-password clearing and save-failure relaunch guards, localized diagnostics for `th`/`tr`, made CLI `doctor`/`validate`/`install` honor custom plugin/bin paths and resolved `agy` binaries, and made the TUI recover gracefully from transient read errors.

### Everyday use

- **Zen** keeps context and quota visible while silencing sound and hiding progress effects and companions.
- **Studio** opens muted with Vibe Band, the progress orb, generation speed and cache information. New profiles start with *Clair de Lune* selected. An existing sound preference is preserved.
- **Stage** turns on the felt piano and shows keys and a companion. Switching scenes preserves the selected track and volume. Screen mirroring can suppress sound and visuals.
- **Quick Controls** puts the focus timer and automatic quiet mode in Zen, the visualizer picker in Studio, and tracks and free play in Stage. Open Modes for full controls or to restore the current preset.
- **Overview** shows sessions that need attention. A small indicator on other pages counts sessions waiting for input or reporting a subagent error. It clears when telemetry is paused or the workspace disconnects.
- **Appearance** previews palette edits in the theme cards and saves slider changes on release. A failed save restores the last confirmed state.

### Upgrading

- **Versioned releases & in-Antigravity self-update:** Oasis now tracks SemVer releases across the plugin, sidecar, CLI, and native helpers. Check and apply updates with SHA-256 verification and atomic rollback directly from **System Health → Version & Updates** (supporting `Stable` and `Beta` channels, proxy routing, and bilingual release notes) or from the terminal via `agy-oasis update` (`--check`, `--channel stable|beta`, `--json`).
- Installation checks the staged plugin before replacing it. A failed switch restores the prior plugin and CLI launcher. Uninstall keeps settings and packs by default.
- CLI palette export is opt-in. Run `agy-oasis theme cli-sync` to enable it or `agy-oasis theme cli-stop` to pause it. Existing custom files are preserved.
- Antigravity relaunch requires a user action by default. Set `AGY_OASIS_AUTO_RELAUNCH=1` to opt in. `AGY_OASIS_NO_AUTO_RELAUNCH=1` takes precedence.

### Reliability and packaging

- Prevent a macOS sampler crash at zero volume. Muting cancels queued notes while typing continues to advance the visualizer and track.
- Target macOS 13 for both native tools. Check their signatures and reported versions before packaging.
- Read conversation databases on Node.js 22.14 using bounded temporary snapshots when SQLite lacks immutable file URI support. This keeps session totals and waiting states available without writing to the source directory.
- Keep installs and removals under a custom Oasis home from stopping the default desktop instance. Stage upgrades on the plugin volume when personal data lives on another drive.
- Coalesce visual updates during bursts of typing while retaining each beat. Avoid repainting the idle band and preserve long counters on narrow layouts.
- Validate quota fractions and expire 5-hour and weekly windows independently. Correct large token totals, per-session speed and first-token timing.
- Share message keys in the two browser bundles. The test suite compares the compiled strings against all 13 source locales.
- Build a macOS release archive with `npm run package:macos` after the native and strict builds (pass `--rc` for a `-rc` suffix). Packaging checks versions, architecture, file contents and executable permissions, then writes a ZIP and SHA-256 checksum under `dist/`.

See the [English guide](README.md) or [简体中文指南](README.zh-CN.md) for setup, keyboard shortcuts and privacy settings.
