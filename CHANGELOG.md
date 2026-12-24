# Changelog

## 1.2.1 (2026-12-24)

## English

### Critical macOS Relaunch & Upgrade Auto-Recovery Fixes
- **Exact macOS Main-Process Detection:** Switched `detectHostProcessInfo()` from `ps -ax -o etime=,args=` to `/bin/ps -ax -o pid=,etime=,comm=` strictly matching executables ending in `/Contents/MacOS/Antigravity` (excluding `/Contents/Frameworks/`), sorting by newest process first before inspecting `args=` for that PID. Eliminates the space-in-name bug where orphaned multi-day `Antigravity Helper.app/Contents/MacOS/Antigravity Helper` processes were mistaken for the main app (fixing both auto-recovery and manual `agy-oasis relaunch`).
- **macOS `open --env` Proxy Propagation Fix:** Empirically fixed a subtle bug where passing bare `--env HTTPS_PROXY` / `--env AGY_OASIS_PROXY_SPEC` / `--env NODE_USE_ENV_PROXY` / `--env GODEBUG` to `/usr/bin/open` overwrote those inherited variables to empty string `""`. Active proxy variables now inherit cleanly from `childEnv` with zero secrets in `argv`, while bare `--env` is used exclusively to clear disabled or internal sidecar variables.
- **Generous Cold-Start Window & Mid-Session Guard:** Raised the opt-in post-upgrade cold-start recovery window from `90s` to `300s` (5 minutes) to accommodate slow post-update initialization, paired with a `relaunch-breaker.json` `lastReadyAt` guard so Sidecar restarts mid-session never disturb an already-verified host.
- **Safe Shell Quoting on Dry-Run / Manual Launch Commands:** Added POSIX single-quoting and Windows quoting in `manualLaunchCommand()` (so `--proxy-bypass-list=localhost;127.0.0.1;[::1]` and masked `--env` proxy pairs copy-paste safely into `zsh`/`bash`).

### Tactile Studio & Quick Controls Craft Polish
- **Quick Controls Hardware Polish:** Added a recessed bottom action bar, `4px` calibrated inset quota tracks with pace-tick contrast halos, wider dual-column quota gutters, and an active sound-state pill accent.
- **Engraved Mode Plates & Studio Surfaces:** Added subtle calibration markers and coupled harmonic keybed wave nodes to the dual-polarity Braun / Teenage Engineering `Zen`, `Studio`, and `Stage` vector plates; framed the System Health 6-cell telemetry bay and Quota pace pill with crisp hairline borders; and refined desktop card spacing.
- **Multi-Layer Reliability & Visual Gap Hardening:** Included dark-mode `CompactKeyboard` sharp-key polarity, horizontal Packs rows, opaque narrow-Sidecar search dropdown, zero-seam sticky Appearance workbench, WebGL Border Beam fresh-canvas recovery, Swarm window host theming synchronization, Usage Folder Sync non-duplication, `O_NONBLOCK` + inode-verified HTML preview jail, WebDAV hex-fingerprint validation, and complete 13-character `zh-TW` conversion parity (**503/503** tests).

## 简体中文

### macOS 宿主识别、代理继承与升级自动恢复关键修复
- **精准识别 macOS 主进程：** 将 `detectHostProcessInfo()` 从 `args=` 正则改为 `/bin/ps -ax -o pid=,etime=,comm=` 严格匹配以 `/Contents/MacOS/Antigravity` 结尾且不含 `/Contents/Frameworks/` 的进程，并按最新启动排序后再查单 PID 参数；彻底根除数天前的孤儿进程 `Antigravity Helper`（进程名含空格）被误判为主进程并破坏手动/自动重启的问题。
- **修复 macOS `open --env` 清空代理环境变量 Bug：** 修正对 `/usr/bin/open` 传入裸 `--env HTTPS_PROXY` / `--env AGY_OASIS_PROXY_SPEC` 等参数反而将其置空为 `""` 的隐患；启用代理时直接由 `open -n` 继承 `childEnv`（参数零凭据泄漏 + Node/gRPC/语言服务 100% 生效），仅在禁用代理或清理 Sidecar 内部变量时使用裸 `--env`。
- **5 分钟冷启动窗口 + 会话防误打断守卫：** 将升级后冷启动自动恢复窗口从 `90 秒` 放宽至 `300 秒（5 分钟）`，并联动 `relaunch-breaker.json` 的 `lastReadyAt` 时间戳防止健康会话中途重拉 Sidecar 误触发重启。
- **手动/干跑启动命令安全转义：** `manualLaunchCommand()` 新增 POSIX 单引号与 Windows 转义（确保 `--proxy-bypass-list=localhost;127.0.0.1;[::1]` 与脱敏 `--env` 参数可直接粘贴至 `zsh`/`bash` 执行）。

### 审美细节与全链路可靠性升级
- **快捷面板与仪器卡片精雕：** 为 Quick Controls 升级凹槽底栏、`4px` 刻槽配额条与流速刻线描边、以及声效开启状态微亮胶囊；为 `Zen` / `Studio` / `Stage` 三张双极性仪器板增刻微观校准点与琴键谐波锚点；收口系统健康 6 舱遥测细线框、配额流速胶囊边框与桌面端卡片留白节奏。
- **全链路查漏补缺加固：** 同步囊括暗色模式窄侧栏钢琴黑键、Packs 横向行排布、窄侧栏不透底搜索下拉、外观吸顶零透缝、WebGL 边框光束开关重建、Swarm 窗口主题同步、用量目录同步去重、本地 HTML 沙箱 `O_NONBLOCK` + inode 校验与繁中 13 字全量校准（**503 / 503** 项测试全过）。

---

## 1.2.0 (2026-12-23)

## English

### Atelier Monolith Dual-Polarity Aesthetic Redesign
- **Dual-Polarity Braun / Teenage Engineering Mode Cards:** Upgraded `sceneArt(scene, 'dark' | 'light')` across Full Studio and Quick Controls so Light mode renders warm matte ceramic & brushed aluminum instrument plates while Dark mode renders machined obsidian plates — eliminating dark-brick light-mode clashes and duplicated crosshair HUD clichés.
- **Monolith Dashboard Chrome & Telemetry Deck:** Removed global `.oasis-shell * { overflow-wrap: anywhere }` to eliminate mid-word breaks across all segmented controls; added frosted translucent `.oasis-header` (`backdrop-filter: blur(12px)`) to eliminate scroll clipping; added machined left-edge rail detents and physical `/` search keycap; unified the 4 floating Usage KPI boxes into a single 4-bay hairline-partitioned telemetry deck; upgraded Market Pulse pinned items to a crisp `2px` left accent rail; transformed Companion tiles into grounded specimen pads with floor shadow & active LED; and refined Quick Controls with recessed sub-trays & `4px` calibrated quota bars.

### 3 New 2026 Kinetic Visualizers (20 Total)
- **Pendulum Wave (`pendulum`):** 21 harmonic suspension filaments forming a tranquil catenary arch at `0 fps` rest and braided phase-aliasing traveling waves on typing, with counter-propagating mallet solitons on click.
- **Chladni Sand (`chladni`):** 160 crystalline mineral grains steered by real analytical 2D standing-wave gradients across an 8-mode panoramic eigenmode bank, with bowed-violin antinode resonance on click.
- **Kinetic Origami (`origami`):** Real 3D-shaded Miura-Ori architectural tessellation ribbon (32 facets with Lambertian directional lighting — porcelain in Light, brushed titanium-obsidian in Dark) and accordion crease waves.
- Softened `murmur` Light-mode swifts into graceful slate & accent calligraphy strokes.

### 4 Curated New OKLCH Themes (24 Total — 9 Light, 15 Dark)
- **Washi (`washi`, Light):** Kyoto kozo calligraphy paper with hanko cinnabar seal-red (`16.0:1` AAA).
- **Travertine (`travertine`, Light):** Dieter Rams matte architectural limestone with burnished ochre (`14.8:1` AAA).
- **Bordeaux (`bordeaux`, Dark):** Deep velvet oxblood-burgundy with Parisian champagne gold (`16.6:1` AAA across all tiers).
- **Titanium (`titanium`, Dark):** Zero-cast anodized brushed titanium with glacial platinum-silver (`16.5:1` AAA across all tiers).
- Refactored `piano-palettes.ts` + `piano-palettes-dark.ts` for all 24 Grand Piano keybeds and full 13-locale i18n parity.

### Zero-Zod Browser Architecture & Self-Updater Hardening
- **Zero-Zod Browser Bundles (`-31.3 KB` `stage-ui.js` → `1170.1 KB`, `-35.8 KB` `studio-ui.js` → `798.1 KB`):** Split pure Zod-free protocol helpers (`constants`, `config-values`, `config-defaults`, `market-helpers`) for browser bundles, added static CSS minification for `studio-ui/styles*.ts`, and enforced a permanent esbuild metafile Browser Purity Gate blocking `zod`, `paths.ts`, or `node:*` from browser targets.
- **Hotspot Refactors:** Decoupled `overview-panel.tsx` (350→132 LOC), `stage-rpc-transport.ts` (349→201 LOC), and `api-client.ts` (348→253 LOC); all 415 TS/TSX modules strictly `<= 349 LOC`.
- **Self-Updater Hardening:** Fixed concurrent `stable`/`beta` check coalescing, preserved active `downloading` install phase on check resolution, added post-redirect URL allowlist verification & pre-buffer `content-length` cap, hardened symlink ownership checks & non-Oasis directory refusal, and eliminated duplicate GitHub API fetches on `agy-oasis update`.

## 简体中文

### 「Atelier Monolith」双极性精密仪器美学重塑
- **浅/深双极性模式卡片：** `sceneArt(scene, 'dark' | 'light')` 全面联动 Full Studio 与 Quick Controls，浅色呈现 Dieter Rams / Braun 哑光陶瓷与拉丝铝面板，深色呈现阳极氧化碳石墨仪器面板，彻底告别浅色模式贴黑块与重复准星。
- **Dashboard 与浮层精密化：** 清除全局 `overflow-wrap: anywhere` 杜绝分段按钮断词；顶栏加入毛玻璃渐隐消除滚动硬切；将 4 张割裂 KPI 浮卡整合为单帧 4 舱细线遥测台；Market Pulse 置顶升级为 `2px` 左侧强调轨道；Companion 升级为带落地投影与状态 LED 的展示垫；Quick Controls 新增凹槽分区与 `4px` 校准配额条。

### 新增 3 款 2026 物理交互可视化模式（共 20 款）
- **共振单摆（`pendulum`）：** 21 枚谐频单摆悬链，静息呈悬链拱，打字激发双螺旋行波，点击触发相向孤立波。
- **克拉尼沙图（`chladni`）：** 160 粒晶体沙粒沿 2D 驻波本征函数解析梯度实时聚合成几何共振纹。
- **折纸波纹（`origami`）：** 真 3D 法向量着色的三浦折叠（Miura-Ori）建筑折纸带，随打字与 AI 流展开折痕波纹；同时柔化 `murmur` 浅色模式书法翼姿。

### 新增 4 款典藏 OKLCH 主题（共 24 款：9 浅 / 15 深）
- **朱印和纸（`washi` · 浅）**、**暖灰洞石（`travertine` · 浅）**、**勃艮第绒（`bordeaux` · 深，全项 AAA）**、**冷钛银幕（`titanium` · 深，全项 AAA）**，同步拆分并补齐 24 套三角钢琴配色、25 个 CLI 导出主题与全部 13 种语言。

### 零 Zod 浏览器架构与自更新器加固
- **浏览器零 Zod 瘦身：** 将 `zod/v3` 彻底移出浏览器构建并压缩静态 CSS，新增 3 款可视化 + 4 套主题后 `stage-ui.js` 反降 **-31.3 KB**（`1170.1 KB`）、`studio-ui.js` 反降 **-35.8 KB**（`798.1 KB`），并内置构建期元文件纯净门禁。
- **工程与自更新加固：** 解耦 `overview-panel`、`stage-rpc-transport`、`api-client` 三大热点模块（全仓 415 个文件最高 `349 LOC`），修复自更新器并发通道合并、下载态防覆盖、重定向终址白名单校验与 CLI 重复拉取等 6 项边界问题（**460/460** 测试全过）。

---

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
