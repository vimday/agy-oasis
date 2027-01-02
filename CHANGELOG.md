# Changelog

## 3.0.8 (2027-01-02)

## English

### Pure-Memory Subagent Aggregate Throughput, Sidebar Hover Stability & Flat Prose Protection
- **Pure-Memory Session Aggregate Token Rate (`session-speed.ts` / `aggregator-helpers.ts` / `request-events.ts` / `stage-sync.ts` / `footer-hud-views.tsx` / `footer-hud.tsx` / `state-helpers.ts` / `band-physics.ts`):**
  - Added `latestDecodeTps` and `latestEventMs` tracking inside `buildConversationSummary()` via shared `extractEventTps()` (zero extra SQL queries, zero `oasis.db` growth), and implemented pure-memory `O(k)` `resolveSessionLiveSpeed()` to aggregate decode throughput across the active conversation and its running descendant subagents.
  - Correctly distinguishes paused parents waiting on subagents from concurrently streaming parents, supports nested subagent trees, and enforces terminal-ancestor, expired-`Stop`, 4s terminal-grace, 5m staleness, and `PreToolUse`-scoped waiting-tool guards so zombie/historical subagents never inflate TPS or keep the Band awake.
  - Unified Footer HUD, `ContextBreakdownPopover`, and Vibe Band speed readouts with source breakdown tooltips (`main + N subagents`), widened HUD layout reservation for `>=1000 t/s` aggregate throughput, and raised `BandPhysics.liveTps` display cap to `9999 t/s` while keeping animation tempo bounded at `<= 1.95x`.
- **Sidebar Running Row Hover Persistence (`sidebar-row-state.ts`):**
  - Preserved a running/waiting sidebar row's active visual state in `SidebarRowTracker` while `:hover` or an open row action menu (`[aria-expanded="true"]` / `[data-state="open"]`) causes Antigravity to swap the right-side spinner for action icons, preventing false `domStoppedAt` suppression on both local and remote conversations.
- **Titlebar Oasis Command Search Icon (`sidebar-nav.tsx`):**
  - Replaced the misleading `[>_]` terminal-like titlebar command palette glyph with a crisp Oasis search-sparkle icon so it is unmistakably recognized as Oasis Quick Search rather than a terminal.
- **Flat Mode Blockquote / Code Block Protection & Route/Overview Hardening (`flat-shell-seam.ts` / `preset-syntax.ts` / `host-fiber.ts` / `overview-panel.tsx`):**
  - Exempted AI/Markdown prose containers and descendants (`planner-response-text`, `agent-response`, `artifact-view *`, `.markdown-body`, `.prose`, `blockquote`, `pre`, `table`) across all 3 stages of `syncFlatShellSeamMarkers()` and `THEME_FLAT_CSS` (including `::before`/`::after` and `flat-rim`), eliminating the ~48ms flash-and-strip bug on long Flat-mode blockquotes and `<pre>` blocks without affecting scroll viewport detection.
  - Anchored `/c/<id>` and known prefixed conversation routes in `host-fiber.ts` and `sidebar-row-state.ts`, and hardened `overview-panel.tsx`'s DOM running fallback to respect `waiting` states and re-sync on `onRemountCheck`.

## 简体中文

### 纯内存 Subagent 聚合速率、侧栏悬停保活与 Flat 正文护栏
- **纯内存会话总 Token 速率（主 Agent + 活跃 Subagent，`session-speed.ts` / `aggregator-helpers.ts` / `request-events.ts` / `stage-sync.ts` / `footer-hud-views.tsx` / `footer-hud.tsx` / `state-helpers.ts` / `band-physics.ts`）：**
  - 在既有增量摘要 `buildConversationSummary()` 中复用共享 `extractEventTps()` 记录 `latestDecodeTps` 与 `latestEventMs`（零额外 SQL 查询、`oasis.db` 体积零增长），新增纯内存 `O(k)` `resolveSessionLiveSpeed()` 聚合当前会话及运行中后代 subagent 的总解码吞吐。
  - 精确区分“主 Agent 暂停等子 Agent”与“主子并发”，支持多层嵌套子 Agent，并补齐父终止/空闲祖先守卫、过期 `Stop` 防复活、4 秒终止宽限、5 分钟陈旧剔除与 `PreToolUse` 限定等待工具判定，杜绝历史或孤儿 subagent 虚标速率或误唤醒乐队。
  - 统一底部 HUD、`ContextBreakdownPopover` 与 Vibe Band 速率读数，悬浮 Tooltip 展示来源拆解（如 `560.0 t/s (3 subagents)` / `main 205.0 + 3 subagents 560.0`），为 `>=1000 t/s` 预留宽位，并将 `BandPhysics.liveTps` 展示上限放开至 `9999 t/s` 同时保持动作节奏 `<= 1.95x`。
- **修复左侧运行中会话悬停丢失动效（`sidebar-row-state.ts`）：**
  - 鼠标悬停或展开 `⋮` 菜单导致宿主把右侧 `::` 旋转点切换为操作按钮时，按行/会话键保留活跃视觉态且不误记 `domStoppedAt`，彻底修复本地与远端运行会话悬停掉特效的问题，移开后若已结束仍立即干净消隐。
- **更换右上角 Oasis 搜索图标消除终端误解（`sidebar-nav.tsx`）：**
  - 将右上角命令面板入口的 `[>_]` 终端风格图标替换为 **Oasis 星芒放大镜**，清晰表意为 Oasis 快捷搜索且与左上角会话搜索明显区分。
- **根治 Flat 模式长引用/代码块 ~48ms 闪现消失与路由/Overview 收口（`flat-shell-seam.ts` / `preset-syntax.ts` / `host-fiber.ts` / `overview-panel.tsx`）：**
  - 在 `syncFlatShellSeamMarkers()` 全部三阶段及 `THEME_FLAT_CSS`（含 `::before`/`::after` 与 `flat-rim`）中全面豁免 AI/Markdown 正文及后代（`planner-response-text`、`agent-response`、`artifact-view *`、`.markdown-body`、`.prose`、`blockquote`、`pre`、`table`），保留滚动容器查找行为不变。
  - 严格锚定 `host-fiber.ts` 与 `sidebar-row-state.ts` 的 `/c/<id>` 及已知前缀会话路由；为 `overview-panel.tsx` 的 DOM 运行态兜底补齐 `waiting` 避让与 `onRemountCheck` 复位同步。

## 3.0.7 (2027-01-02)

## English

### SQLite Native SIGSEGV Elimination & Cleaner Studio Overview
- **Eliminated `node:sqlite` `.iterate()` Native `SIGSEGV` / UAF (`ro-sqlite-open.ts` / `ro-sqlite.ts` / `sqlite-loader.ts`):**
  - Replaced all `stmt.iterate()` calls in `ro-sqlite.ts` with strongly held, keyset-paginated `paginateByIdx()` queries over `idx` using synchronous `stmt.all()` (`LIMIT 256` for `steps`, `LIMIT 64` for larger `gen_metadata` BLOBs), completely bypassing Node 22/23 `StatementSync::IterateNextCallback` GC UAF crashes (`SIGSEGV` / `ERR_INVALID_STATE`) while releasing yielded row slots mid-page for prompt BLOB GC.
  - Hardened `paginateByIdx()` with parenthesized `extraWhere`, separate first-page lower-bound handling (preserving `MIN_SAFE_INTEGER`, fractional bounds, and raw SQLite storage-class cursors), non-finite parameter guards, and compile-time removal of `SqliteStatement.iterate?`.
  - Added `tests/ro-sqlite-gc-safety.test.mjs` covering compile-time/static `.iterate()` bans, pagination boundaries, and an isolated `--expose-gc` large-BLOB stress test (`400 × 3 × 128 KiB` + multi-page delta-scan).
- **Removed Redundant Overview Context Compact Banner (`CompanionTab.tsx` / `CacheAdvisorCard.tsx` / `styles-v24.ts` / `styles.ts` / `v24-labels.ts`):**
  - Removed the redundant red context-compact alert banner (`CacheAdvisorBanner`) and its orphaned CSS/copy from Studio `Overview` while preserving `CacheAdvisorCard`, `Top sessions`, and `analyzeWorkspaceEfficiency` on the `Usage` page.

## 简体中文

### 根治 `node:sqlite` 原生 `SIGSEGV` 崩溃与精简 Overview 界面
- **彻底消除 `node:sqlite` `.iterate()` 在 V8 GC 下的原生 `SIGSEGV` / UAF（`ro-sqlite-open.ts` / `ro-sqlite.ts` / `sqlite-loader.ts`）：**
  - 将 `ro-sqlite.ts` 中全部 `stmt.iterate()` 替换为基于主键 `idx` 的键集分页 `paginateByIdx()`（`steps` 按 `LIMIT 256`、大 BLOB 的 `gen_metadata` 按 `LIMIT 64` 压低 4× 峰值内存），全程强持有预编译语句并仅调用同步 `stmt.all()`，彻底避开 Node 22/23 `StatementSync::IterateNextCallback` 在 GC 时触发的空指针段错误（`SIGSEGV` / `ERR_INVALID_STATE`），同时在每行产出后即时清槽释放大 BLOB。
  - 为 `paginateByIdx()` 补齐条件括号包裹、首页下界分离（兼容 `MIN_SAFE_INTEGER` / 小数边界 / SQLite 原始存储类游标）与非有限参数防呆，并在 `SqliteStatement` 接口移除 `iterate?` 实现编译期封口。
  - 新增 `tests/ro-sqlite-gc-safety.test.mjs`（全仓静态禁用 `.iterate()` 守卫、分页边界单测，以及独立 `--expose-gc` 大 BLOB 跨页全量与增量扫描压测）。
- **移除 Overview 顶部红色 Context Compact 提醒横幅（`CompanionTab.tsx` / `CacheAdvisorCard.tsx` / `styles-v24.ts` / `styles.ts` / `v24-labels.ts`）：**
  - 干净移除 `Overview` 页的 `CacheAdvisorBanner` 红色提示条及其孤立样式与文案，完整保留 `Usage` 页的 `Cache & Context Advisor`、`Top sessions` 与 `analyzeWorkspaceEfficiency` 导出。

## 3.0.6 (2027-01-02)

## English

### Full-Codebase 4-Track Reliability Sweep (21 P1 + 14 P2 Fixes)
- **Daemon, CLI, Updater & CDP Bridge (`sidecar-routes.ts` / `sidecar-server.ts` / `sidecar-entry.ts` / `cli/update.ts` / `plugin-location.ts` / `update-rollback.ts` / `host-bootstrap.ts` / `launcher-updater.ts` / `pet-assets.ts` / `cdp-bridge.ts` / `cdp-reload.ts` / `scope-bridge.ts`):**
  - Routed CLI rollback & fallback update shutdowns via `POST /api/shutdown { restart: true }` (`process.exit(75)`) so Antigravity's `restart_policy: "on-failure"` supervisor reliably respawns the daemon while eviction shutdowns keep clean exit `0`.
  - Wired shared `resolveStableNodeRuntime()` into `refreshCliLauncher()` so `~/.local/bin/agy-oasis` never latches onto ephemeral `fnm_multishells` or `Antigravity Helper` runtimes; added `-ww` to macOS/Linux `ps` probes so truncated command lines never hide remote debugging ports.
  - Made `loadDesktopPetArtAsset(..., 'atlas')` return `null` when absent and honor custom `oasis-pet.json` atlas filenames; bounded `teardownScopeBridge()` with a `1200ms` timeout, force-closed hung CDP sockets during `teardownAll()`, cleared stale `debugPortReached` when `attached.size === 0`, and deduped `CDP_POLL_ERROR` logs.
- **Studio, Telemetry & Power-Services Security (`local-html-preview.ts` / `security.ts` / `vault-platform.ts` / `credential-vault.ts` / `ssh-envelope-vault.ts` / `account-repository.ts` / `accounts-proxy-sync-rpc.ts` / `webdav-sync.ts` / `ssh-remote.ts` / `proxy-url.ts` / `aggregator.ts` / `useSidecarHostSync.ts` / `DashboardTab.tsx` / `PetRosterStrip.tsx`):**
  - Added `Cross-Origin-Resource-Policy: cross-origin` on `200` `/local-html/<token>/*` responses so sandboxed opaque-origin previews load sibling CSS/JS/images/fonts cleanly; preserved `TIMEOUT` in `createAbortError()`.
  - Made credential vault reads fail closed on transient errors and timeouts (`VAULT_TIMEOUT`), guarded non-throwing account/WebDAV callers, hardened `SshRemoteEnvelopeVault.ensureKey()` to refuse silent key regeneration when `.env` files exist, required JSON object `{...}` validation before decoding hex macOS keychain output, and repaired the macOS JXA raw-control fallback (`void**` + `toObj($.kCFBooleanTrue)`).
  - Hardened WebDAV sync with `30s` timeouts, bounded response streaming, URL credential/query/fragment rejection, and strict snapshot schema validation (`WEBDAV_INVALID_SNAPSHOT`); verified `cached.rev === resObj.rev` on SSH `{ unchanged: true }`; prioritized unmasked `HTTPS_PROXY`/`HTTP_PROXY`/`ALL_PROXY` over masked `AGY_OASIS_PROXY_SPEC`; keyed telemetry `conversationIndex` by canonical directory + `cid`.
  - Prevented `useSidecarHostSync` from reading Oasis's own inline `--background` back as host dark polarity; included `t3`/`orca`/`acp` in the Dashboard `ACP` filter; gated `/pet-art/*` direct HTTP requests via `isDirectSidecarHttp()` so Full Oasis RPC mode stops firing 404s.
- **macOS Native Swift, C Hook Probe & Cross-Platform Installers (`OasisDesktopPet.swift` / `OasisDesktopPetLayout.swift` / `OasisDesktopPetPresentation.swift` / `OasisDesktopPetLocalClip.swift` / `OasisDesktopPetPortrait.swift` / `OasisAudioCompanion.swift` / `hook-json.c` / `plugin-transaction.mjs` / `install.ps1` / `uninstall.sh`):**
  - Separated macOS `displayAsleep`, `screenLocked`, and `sessionResigned` flags with `CGSessionCopyCurrentDictionary()` ground-truth recovery and added screen-lock/resign observers to `OasisRelayPanel`; fixed sleeping `hologram` / `auto` portrait eyes (`"blink"` + `initialReveal = 1.0`) so sleeping holograms keep eyes closed without fading out.
  - Enforced strict precedence (`stepIdx`/`step_idx` > `stepIndex` > `initialNumSteps`) in `hook-json.c` so invalid/null `stepIdx` never clobbers valid `stepIndex`; fixed `plugin-transaction.mjs` `uninstall` alongside Marketplace siblings, `AGY_CLI_HOME` sidecar teardown, and Windows `--probe` env stripping; added `-static` for Windows MinGW `clang` in `install.ps1`; synced `uninstall.sh` Node lookup with `install.sh`.
- **Stage UI, Sensory Engines & Theme (`composer-stage-styles.ts` / `audio-engine.ts` / `ambient-soundscape.ts` / `piano-engine.ts` / `sidebar-row-state.ts` / `composer-dom-running.ts` / `dom-applier.ts` / `preset-syntax.ts` / `command-palette.tsx` / `composer-stage-input.ts` / `sidebar-beam.ts` / `living-stage.ts` / `native-page-state.ts` / `sidebar-session-ops.tsx`):**
  - Stopped hidden Perimeter Ring animations & `drop-shadow` when `data-beam-active="1"` (preserving all `v3.0.5` liquid-ripple visuals); closed async `AudioContext.resume()` suspend races in `audio-engine.ts` and `ambient-soundscape.ts`; honored `prefers-reduced-motion` in `piano-engine.ts`.
  - Fixed ancestor visibility checks in `sidebar-row-state.ts` (SMIL-safe for `svg animate`) and `sec === 'running'` in `composer-dom-running.ts`; tracked mounted theme state reliably in `dom-applier.ts`; prevented `[data-oasis-flat-bg="1"]` from flattening `.agy-sheet` and `[data-testid="conversation-view"]`; fixed `command-palette.tsx` preview cleanup/resync & hoisted `@font-face` stripping; kept companion-only auto-yield listeners in `composer-stage-input.ts`; isolated `monochrome` pulse hue & direct beam layers in `sidebar-beam.ts`; tracked per-actor moods and hidden-tab bubble suppression in `living-stage.ts`; removed optimistic toggle clamping in `native-page-state.ts`; and fixed turn-bar fallback placement in `sidebar-session-ops.tsx`.

## 简体中文

### 全仓库 4 路深度排查缺陷清零（21 项 P1 + 14 项 P2）
- **守护进程、CLI、更新器与 CDP 桥接（`sidecar-routes.ts` / `sidecar-server.ts` / `sidecar-entry.ts` / `cli/update.ts` / `plugin-location.ts` / `update-rollback.ts` / `host-bootstrap.ts` / `launcher-updater.ts` / `pet-assets.ts` / `cdp-bridge.ts` / `cdp-reload.ts` / `scope-bridge.ts`）：**
  - 为 `POST /api/shutdown` 增加 `{ restart: true }` 语义（以退出码 `75` 重启以触发宿主 `restart_policy: "on-failure"` 自动拉起），解决 `update --rollback` 与 CLI 兜底更新后守护进程停摆，同时驱逐旧进程维持正常 `0` 退出。
  - 将共享 `resolveStableNodeRuntime()` 接入 `refreshCliLauncher()`，彻底杜绝 `~/.local/bin/agy-oasis` 被 `fnm_multishells` / `Antigravity Helper` 临时路径污染；为 macOS/Linux 全部 `ps` 探测补齐 `-ww` 防止长命令行截断导致找不到调试端口。
  - 修复 `loadDesktopPetArtAsset(..., 'atlas')` 在缺失图集时返回 `null` 并遵循 `oasis-pet.json` 自定义文件名；为 `teardownScopeBridge()` 加上 `1200ms` 超时并在 `teardownAll()` 强制回收超时套接字，无附着页面时重置 `debugPortReached` 并去重 `CDP_POLL_ERROR`。
- **Studio、遥测与扩展服务安全（`local-html-preview.ts` / `security.ts` / `vault-platform.ts` / `credential-vault.ts` / `ssh-envelope-vault.ts` / `account-repository.ts` / `accounts-proxy-sync-rpc.ts` / `webdav-sync.ts` / `ssh-remote.ts` / `proxy-url.ts` / `aggregator.ts` / `useSidecarHostSync.ts` / `DashboardTab.tsx` / `PetRosterStrip.tsx`）：**
  - 为 `/local-html/<token>/*` 的 `200` 响应补充 `Cross-Origin-Resource-Policy: cross-origin`，修复沙箱预览无法加载同目录 CSS/JS/图片/字体的问题；在 `createAbortError()` 中保留 `TIMEOUT` 错误码。
  - 凭据库读取遇超时或瞬态异常严格 fail-closed（`VAULT_TIMEOUT`），并在非抛错调用方兜底；`SshRemoteEnvelopeVault.ensureKey()` 在已存在 `.env` 时禁止静默重建主密钥；macOS 十六进制解码严验 JSON 对象 `{...}`，并修复 JXA 回退脚本的 `void**` 与 `kCFBooleanTrue` 桥接。
  - WebDAV 同步补齐 `30s` 超时、流式响应上限、URL 凭据/查询/片段拦截与快照结构校验（`WEBDAV_INVALID_SNAPSHOT`）；SSH 同步 `{ unchanged: true }` 增加 `rev` 一致性校验；代理环境检测优先读取未脱敏代理变量；遥测 `conversationIndex` 改为按规范目录 + `cid` 复合键防跨目录碰撞。
  - 防止 `useSidecarHostSync` 在开启宿主主题时误读 Oasis 自身 `--background` 导致明暗极性死锁；Dashboard `ACP` 筛选纳入 `t3`/`orca`/`acp`；通过 `isDirectSidecarHttp()` 避免完整版 RPC 模式发出多余 `/pet-art/*` 404 请求。
- **macOS 原生 Swift、C 钩子探针与安装脚本（`OasisDesktopPet.swift` / `OasisDesktopPetLayout.swift` / `OasisDesktopPetPresentation.swift` / `OasisDesktopPetLocalClip.swift` / `OasisDesktopPetPortrait.swift` / `OasisAudioCompanion.swift` / `hook-json.c` / `plugin-transaction.mjs` / `install.ps1` / `uninstall.sh`）：**
  - 拆分 macOS `displayAsleep`、`screenLocked` 与 `sessionResigned` 状态并引入 `CGSessionCopyCurrentDictionary()` 真值自愈，为 `OasisRelayPanel` 补齐锁屏/切会话监听；修复全息/自动立绘在睡眠态闭眼展示（`"blink"` + `initialReveal = 1.0`）不再提前淡隐。
  - `hook-json.c` 按 `stepIdx`/`step_idx` > `stepIndex` > `initialNumSteps` 严格分档，杜绝无效 `stepIdx` 覆盖有效 `stepIndex`；修复 `plugin-transaction.mjs` 卸载时与市场版共存误拦、`AGY_CLI_HOME` 停服遗漏及 Windows `--probe` 环境变量裁剪；`install.ps1` 为 Windows MinGW `clang` 补齐 `-static`；`uninstall.sh` 同步 `install.sh` 的稳定 Node 查找逻辑。
- **舞台 UI、感官引擎与主题层（`composer-stage-styles.ts` / `audio-engine.ts` / `ambient-soundscape.ts` / `piano-engine.ts` / `sidebar-row-state.ts` / `composer-dom-running.ts` / `dom-applier.ts` / `preset-syntax.ts` / `command-palette.tsx` / `composer-stage-input.ts` / `sidebar-beam.ts` / `living-stage.ts` / `native-page-state.ts` / `sidebar-session-ops.tsx`）：**
  - 在 `data-beam-active="1"` 隐藏态停止旧外环动画与 `drop-shadow` 节省合成开销（完整保留 `v3.0.5` 已验收液态水波纹与极简侧栏视觉）；根治 `audio-engine.ts` 与 `ambient-soundscape.ts` 的异步 `AudioContext.resume()` 挂起竞态；在 `piano-engine.ts` 中严格遵循 `prefers-reduced-motion`。
  - 修复 `sidebar-row-state.ts` 祖先可见性判断（兼容 `svg animate`）与 `composer-dom-running.ts` 运行分区判定；修正 `dom-applier.ts` 主题挂载态追踪；避免 `[data-oasis-flat-bg="1"]` 压平 `.agy-sheet` 与 `[data-testid="conversation-view"]`；完善 `command-palette.tsx` 预览清理回同步与 `@font-face` 剔除；保留仅桌宠模式的自动退让监听；隔离 `sidebar-beam.ts` 单色模式与直属光层探测；在 `living-stage.ts` 中按角色独立记录情绪并抑制后台标签气泡；移除 `native-page-state.ts` 乐观开关夹断；修正 `sidebar-session-ops.tsx` 外部操作条回退挂载位置。

## 3.0.5 (2027-01-02)

## English

### Seamless C¹ Liquid-Ripple Composer Ring, Zero-Waste Borderless Sidebar & Dual-Track Audit Hardening
- **Aspect-Compensated C¹ Liquid-Ripple Composer Ring (`perimeter-ring.ts`):**
  - Replaced SVG dashed segments (which showed hard endpoint cutoffs) with a dual-wave raised-cosine `conic-gradient` liquid veil inside a `1.7px` precision hairline mask (`scaleY(pow(h/w, 0.68))` elliptical aspect compensation), gliding clockwise across all 4 edges with zero cutoffs, calibrated `1.10–1.30px / 0.30–0.42` static hairline clarity, wave-crest-only refraction bloom (`.oasis-pr-veil-wrap`), constant `12.5s / 17.0s` typing cadence (zero keystroke flashing or phase jumps), and `0 fps` at rest / `prefers-reduced-motion: reduce`.
  - Closed 4 optics & geometry audit findings: elevated `[data-spotlight="1"]` specificity to `(0,4,0)` so spotlight overrides tier-2/3 streaming; derived `waiting` mood glow & pearl crest from amber `beamStops[0]` rather than cyan `accentHex`; boosted Light-mode crest pearl opacity (`>= 0.90` deep jewel ink); fixed pure achromatic gray (`#808080`) monochrome guard (`s = 0`); shortened idle veil fade-out (`0.18s`) to avoid exit snaps; and added `Number.isFinite` + `rw / 2` corner-radius guards to `resize()`.
- **Minimal Left-Spine Sidebar Running Optics & Zero-Waste Detection (`sidebar-beam.ts` / `sidebar-row-state.ts`):**
  - Removed top/bottom horizontal sweep & sheen clutter on unselected running sidebar rows, keeping only a clean flush `left: 0` `2px` breathing vertical spine + subtle left-edge mist while the active conversation remains the sole `8px` pill; gated hidden `.oasis-sb-orbit-ring`, `.oasis-sb-sheen`, and `.oasis-sb-slide` animations/compositor layers strictly to selected+running rows (`animation: none; will-change: auto` otherwise) to eliminate wasted GPU ticks.
  - Made `row.getAnimations({ subtree: true })` authoritative in Chromium (catching Antigravity's `::` 4-dot infinite spinners with `playState === 'running'`, skipping `row::before` self-latching, and eliminating redundant `getComputedStyle()` scans on idle rows), restored one-shot `animate-fade*` / non-infinite inline animation exclusions, and ignored `display: none` / `visibility: hidden` / `opacity: 0` nodes in fallback mode.

## 简体中文

### 无硬切口 C¹ 液态水波纹输入框、极简零冗余侧栏与双路自查加固
- **自适应宽扁比 C¹ 液态水波纹输入框外环（`perimeter-ring.ts`）：**
  - 彻底移除带有硬断口的 SVG 虚线切段，改为椭圆宽扁比补偿（`scaleY(pow(h/w, 0.68))`）的双层顺时针升余弦液态水波面纱（`1.7px` 精准发丝遮罩 + `1.10–1.30px / 0.30–0.42` 清晰静态底线 + 仅随波峰亮起的 `.oasis-pr-veil-wrap` 柔和折光微晕），消除全框厚重光环与端点切口；聚焦与打字保持恒定 `12.5s / 17.0s` 缓流（敲键零闪烁、零相位跳变），失焦静息与减动效严守 `0 fps`。
  - 关闭 4 项光学与几何自查缺陷：将 `[data-spotlight="1"]` 优先级提至 `(0,4,0)` 避免被 2/3 档高速运行态覆盖；修复 `waiting` 态光晕与波峰误用主题青色改为严格继承琥珀色 `beamStops[0]`；提升浅色模式波峰墨石不透明度至 `>= 0.90` 消除发白凹陷；修复纯中性灰（`#808080`）误判彩色问题（`s = 0`）；收紧退场淡出至 `0.18s` 避免收尾回跳，并为 `resize()` 补齐 `Number.isFinite` 与 `rw / 2` 圆角钳制。
- **极简左侧细呼吸轨侧栏与零空转动画探测（`sidebar-beam.ts` / `sidebar-row-state.ts`）：**
  - 移除未选中运行会话的上下横扫与扫光干扰，仅保留贴左 `2px` 矿石珠光呼吸细轨与极淡左缘微雾，让选中会话成为唯一清晰圆角卡片；将隐藏状态下的 `.oasis-sb-orbit-ring` / `.oasis-sb-sheen` / `.oasis-sb-slide` 统一收敛为 `animation: none; will-change: auto`（仅选中且运行态启用），消除未选中运行行的后台 GPU 空转。
  - 在 Chromium 中以 `row.getAnimations({ subtree: true })` 作为权威探测（严判 `playState === 'running'` 与无限循环，覆盖 `Pinned` 四点 `::` 指示器，显式跳过 `row::before` 防止自锁，且空闲行不再回落触发多余 `getComputedStyle()`），恢复一次性 `animate-fade*` 与非无限行内动画过滤，并在降级分支屏蔽 `display: none` / `visibility: hidden` / `opacity: 0` 隐藏节点。

## 3.0.4 (2027-01-02)

## English

### Dual-Mode Resilience (Sidecar + Full Oasis), Seamless 360° Water-Ripple Ring, Borderless Sidebar Optics & 4-Track Deep-Audit Closure
- **Dual-Mode (Sidecar + Full Oasis) & Hot-Upgrade Reliability:**
  - **Self-Healing Sidecar Restart & Version Watch (`sidecar-server.ts` / `daemon-loops.ts` / `server-info.ts` / `cli/update.ts`):** Exited with non-zero status `75` on upgrade restarts so Antigravity's `restart_policy: "on-failure"` supervisor reliably respawns the updated Sidecar; checked the daemon's own bundle manifest before global plugin directories to prevent stale-version death loops when manual and Marketplace installs coexist; widened eviction grace (`1800ms` / `3500ms`) and parallelized `close()` teardown; verified installed version before treating dropped CLI update sockets as successful.
  - **Eliminated Stale `OasisStudio` & Zombie CDP RPCs (`stage-injector.ts` / `open-studio.ts` / `cdp-reload.ts` / `cdp-bridge.ts` / `rpc-registry.ts` / `native-page.tsx`):** Cleared `globalThis.OasisStudio` and stamped `__OasisStudioToken` against `__OasisStageToken` on every stage reinjection/teardown so upgraded Full Oasis views never mount stale pre-upgrade bundles; required `Page.getFrameTree` resolution (2x `4500ms` retries) before finishing hub attachment to prevent silent black-holed RPCs; reduced CDP reply chunks from `4 MiB` to `512 KiB` with explicit `15s` timeouts.
  - **Sidecar SPA, CORS, Pet Art & Installer Hardening (`sidecar-http.ts` / `studio-asset-server.ts` / `pet-assets.ts` / `studio-stream.ts` / `App.tsx` / `PetRosterStrip.tsx` / `update-installer.ts` / `plugin-transaction.mjs`):** Added allowlisted loopback/plugin/`null` CORS preflight (`204 OPTIONS`) and `Cross-Origin-Resource-Policy: cross-origin` for `/pet-art/*`; keyed static asset caches on `ino:size:mtimeMs` and preserved last-good `studio-ui.js` across atomic swaps; stopped caching `null` asset dirs or empty pet-art bundles; preserved non-root `baseUrl` prefixes in `resolveSidecarUrl`; prevented `EventSource` transient `onerror` from flashing fake zeroed snapshots before hydration; added 3x retry for `/api/pet-art` and `401` token-rotation / version-drift auto-reload; avoided ephemeral `fnm_multishells`/`Antigravity Helper` Node paths in updater & installer scripts.
- **Elevated Visual Craft & Layout Precision:**
  - **Borderless Mineral-Pearl Sidebar Optics & Crisp Active Pill (`sidebar-beam.ts` / `preset-syntax.ts` / `css-compiler.ts` / `sidebar-row-state.ts`):** Removed 4-sided box borders (`box-shadow: none`, `.oasis-sb-orbit` `opacity: 0`) from unselected running sidebar rows so only the calm breathing left rail and `1px` feathered bottom horizon indicate background activity, while the selected row stands out cleanly (`8px` pill, `13%` primary on `s2`, `3px` primary anchor, `1px` rim, subtle `.24` orbit when active); added infinite CSS/WAAPI spinner detection for Antigravity's `::` 4-dot running indicator on unselected/Pinned rows; tuned the default `oasis` palette to couture mineral-pearl OKLCH stops and capped `.oasis-sb-sheen-wrap` (`0.035`/`0.045`).
  - **Seamless 360° Liquid Water-Ripple Composer Ring (`perimeter-ring.ts`):** Replaced abrupt hard-cut `stroke-dasharray` segments with a GPU-composited 360° seamless Gaussian conic water-ripple (`.oasis-pr-ripple`, slow clockwise `11.2s -> 9.4s -> 8.0s`, zero hard ends, zero per-frame CSS `filter: blur()` clipping, mineral-pearl palette) that hides cleanly under `prefers-reduced-motion: reduce`.
  - **Theme-Harmonized Satin-Glass User Bubble (`css-editorial.ts` / `css-compiler.ts`):** Harmonized the default `editorial` user bubble tightly with each theme's main surface and accent palette (`3.8%` primary on `s2` Dark / `2.8%` Light, `4.2%` wash, restrained `38%` top filament, soft rim) in an architectural `12px 12px 4px 12px` silhouette, honoring `flat`/`hairline` zero-drop-shadow rules and custom `userBubbleTint`.
  - **Top-Right Progress Orb Default & Calibrated Text Clearance (`flat-shell-seam.ts` / `living-stage-dom.ts` / `composer-stage.tsx`):** Restored `'progress-orb'` as the default top-right stage instrument, calibrated bottom scroll reserve to `footPx + actorPx + 12px` while unconditionally deducting native inner-list `paddingBottom` (`singleKid`/`grandKid`) to prevent oversized empty voids, excluded `data-oasis-turn-bar` and MCP App `<iframe>` cards from reserve blocking, invalidated cached `scrollPad = 0` when short threads grow (`vpBottom`), selected the outermost non-blocked scroll viewport, fixed `column-reverse` feather edges, and immediately re-synced active visualizers/orb upon un-yielding from `/` or `@` popups.
  - **Horological `Focus today` Chronometer (`FocusChronometerDial.tsx`):** Replaced the mismatched moon/lake card artwork in Overview with a precision horological chronometer dial harmonized with `DualQuotaRing` (preserving `LakeArt` for exported `FocusPostcard` cards) and trimmed dead theme/illustration CSS.
- **Full-Repo 4-Track Deep-Audit Hardening (1 P0 · 11 P1 · 17 P2):**
  - **macOS Native Swift & C Hook Probe:** Fixed a **P0** macOS 13 `CVDisplayLink` Use-After-Free in `OasisDesktopPetDisplayLink.swift` by retaining a dedicated `LegacyCallbackBox` until after `CVDisplayLinkStop` + callback clear; added `preferredFps` / Low Power Mode / thermal pacing and monotonic `generation` anti-race guards to legacy `CVDisplayLink`; added `fgHex`/`surfaceHex` to `PetPillLayer.CacheKey`; self-healed `OasisRelayPanel.screenAsleep` via `CGDisplayIsAsleep` + `NSWorkspace.didWakeNotification` in `OasisAudioCompanion.swift`; removed a Metal buffer force-unwrap in `OasisDesktopPetMetal.swift`; and fixed a Windows Named Pipe timeout-vs-completion duplicate delivery race in `hook-transport.c`.
  - **Daemon, Spool, Vault, SSH & Proxy Security:** Fixed `runVaultCommand()` to fail closed (`VAULT_OUTPUT_TOO_LARGE` + `killHard()`) on `> 1 MiB` output; hardened `readSshEnvelopeFile()` with no-follow bounded reads, `extractCredentialMeta()` cross-layer email conflict detection, and Windows CredMan `-LiteralPath` + `try/finally`; closed `SshRemoteManager` timeout/stdin/stdout-overflow leaks; fixed `proxy-redirect.ts` next-hop `directHop` bypass check, multi-value `Set-Cookie` preservation, and IPv6 `fec0::/10` + `::/96` + SIIT `::ffff:0:0:0/96` parity; guarded `SpoolTailer` against deleting `drainingPath` on transient read/retry errors; enforced `expectedPort` for implicit port `80` in `isAllowedLoopbackHost()`; and added Windows rename retry in `atomicWriteFileSync()`.
  - **Studio, Protocol & Build Packer Guards:** Fixed `App.tsx` offline Retry banner persistence and prototype-safe `t()` interpolation; blocked prototype keys in `isSafePackId()`; fixed packed empty-chord rests (`[]`) and widened `assertPackedRefs` / `assertExportParity` / delimiter invariants in `scripts/browser-catalogs.mjs`.

## 简体中文

### 双模式（Sidecar + 完整版）全链路根治、360° 丝滑水波纹输入框、无框静谧侧栏与 4 路深度自查清零
- **Sidecar 侧栏与完整版（Full Oasis）双模式及热升级稳定性根治：**
  - **Sidecar 自愈重启与多目录防死循环（`sidecar-server.ts` / `daemon-loops.ts` / `server-info.ts` / `cli/update.ts`）**：升级重启改为非零退出码 `75` 以正确触发宿主 `restart_policy: "on-failure"` 自动拉起；版本巡检优先比对当前运行目录 `plugin.json` 避免手工装与市场装共存引发 10 分钟重启死循环；放宽旧进程退场窗口（`1800ms`/`3500ms`）并并行化 `close()` 清理；CLI 更新断流前二次核验磁盘版本号。
  - **根治旧版 `OasisStudio` 残留与 CDP 僵尸半连接（`stage-injector.ts` / `open-studio.ts` / `cdp-reload.ts` / `cdp-bridge.ts` / `rpc-registry.ts` / `native-page.tsx`）**：热重注与卸载阶段同步清理 `globalThis.OasisStudio` 并用 `__OasisStudioToken === __OasisStageToken` 严检代际匹配，彻底杜绝跨版本加载旧版 Studio 缺失 4 位 AI 伴侣；`attachTarget` 强制 `Page.getFrameTree`（2 次 `4500ms` 重试）成功后才登记 Hub 防止 RPC 静默黑洞；CDP 回包分片由 `4 MiB` 缩至 `512 KiB` 并加 `15s` 超时。
  - **Sidecar 鉴权、CORS、桌宠资产与热替换防护（`sidecar-http.ts` / `studio-asset-server.ts` / `pet-assets.ts` / `studio-stream.ts` / `App.tsx` / `PetRosterStrip.tsx` / `update-installer.ts` / `plugin-transaction.mjs`）**：为回环/插件/`null` 源放行 `OPTIONS 204` CORS 预检与 `/pet-art/*` 的 `CORP: cross-origin`；静态缓存键值纳入 `ino:size:mtimeMs` 并在原子替换窗口保留上次有效 `studio-ui.js`；禁止缓存 `null` 资源目录或空桌宠映射；`resolveSidecarUrl` 保留非根代理前缀；消除 `EventSource` 瞬断导致的假零值概览闪烁，增加 `/api/pet-art` 3 次退避重试与 `401`/版本漂移自动刷新；更新与安装脚本避开易失 `fnm_multishells`/`Antigravity Helper` 路径。
- **高定光学审美与防遮挡布局升级：**
  - **左侧栏去外框矿石珠光流光与清晰选中态（`sidebar-beam.ts` / `preset-syntax.ts` / `css-compiler.ts` / `sidebar-row-state.ts`）**：彻底移除未选中运行会话的四周边框（`box-shadow: none`、`.oasis-sb-orbit` 默认 `opacity: 0`），仅保留克制的呼吸左轨与 `1px` 羽化底边提示后台运行，让当前选中会话成为唯一清晰圆角卡片（`8px` 圆角、`13%` 主色叠 `s2`、`3px` 主色左锚、`1px` 边框，运行态仅叠 `.24` 柔光）；补齐 Antigravity 新版四点 `::` 动画探测覆盖未选中/Pinned 行；将默认 `oasis` 色板精调为低饱高定矿石珠光并压低扫光上限（`.035`/`.045`）。
  - **输入框 360° 无缝液态水波纹外环（`perimeter-ring.ts`）**：以 GPU 合成的 360° 无断点高斯圆锥渐变水波纹（`.oasis-pr-ripple`，从容顺时针 `11.2s -> 9.4s -> 8.0s`、零硬切边界、零逐帧 `filter: blur()` 裁切、高定矿石珠光）取代生硬截断的短划线，并在 `prefers-reduced-motion: reduce` 下干净隐藏。
  - **与主题融为一体的缎面玻璃聊天气泡（`css-editorial.ts` / `css-compiler.ts`）**：默认 `editorial` 气泡配色紧密贴合各主题主流底色与主色（暗色 `s2` 仅融 `3.8%` 主色、亮色 `2.8%`、柔和 `4.2%` 光晕与 `38%` 顶部光学细丝），建筑感 `12px 12px 4px 12px` 轮廓不再突兀，严守 `flat`/`hairline` 零投影并支持自定义 `userBubbleTint`。
  - **顶部能量圆球回归默认 & 精准防遮挡留白（`flat-shell-seam.ts` / `living-stage-dom.ts` / `composer-stage.tsx`）**：恢复 `'progress-orb'` 为默认右上仪器，按 `footPx + actorPx + 12px` 精准留白并无论 `rawGap` 正负均扣减宿主内层列表 `paddingBottom`（消除圆球上方过宽黑边），豁免 `data-oasis-turn-bar` 与 MCP App `<iframe>` 触发的留白误清，新增短对话增长（`vpBottom`）缓存失效、最外层无阻塞滚动容器定位、`column-reverse` 羽化边修正，并在 `/` 或 `@` 弹窗收起后立刻恢复舞台动效与圆球同步。
  - **精密制表 `Focus today` 专注表盘（`FocusChronometerDial.tsx`）**：以与 `DualQuotaRing` 一脉相承的精密表盘替换概览页不统一的月湖插画（保留 `FocusPostcard` 导出明信片插画），并精简冗余样式代码。
- **全仓库 4 路深度自查 29 项缺陷清零（1 P0 · 11 P1 · 17 P2）：**
  - **macOS 原生 Swift 与 C 探针**：根治 macOS 13 `CVDisplayLink` 析构 UAF（**P0**，`LegacyCallbackBox` 持有至 `CVDisplayLinkStop` 且清空回调后释放），补齐旧版 `CVDisplayLink` 30 fps / 低电量 / 温控节流与单调 `generation` 防竞态，在 `PetPillLayer.CacheKey` 纳入 `fgHex`/`surfaceHex`，在 `OasisAudioCompanion.swift` 为 `screenAsleep` 增加 `CGDisplayIsAsleep` 自愈与 `didWakeNotification` 监听，消除 `OasisDesktopPetMetal.swift` 强制解包，并修复 Windows 命名管道超时并发完成导致的重复投递竞态（`hook-transport.c`）。
  - **守护进程、Spool、钥匙串、SSH 与代理安全**：`runVaultCommand()` 超过 `1 MiB` 严格 fail-closed 并强杀子进程；`readSshEnvelopeFile()` 改用禁跟随符号链接的有界读取，`extractCredentialMeta()` 补齐跨层邮箱冲突检测，Windows CredMan 补齐 `-LiteralPath` 与 `try/finally`；修复 `SshRemoteManager` 超时/stdin/stdout 溢出进程泄漏；修复 `proxy-redirect.ts` 下一跳 `directHop` 判定、多值 `Set-Cookie` 保留以及 IPv6 `fec0::/10`、`::/96`、SIIT `::ffff:0:0:0/96` 对齐；为 `SpoolTailer` 补齐读取/重试失败防误删保护；`isAllowedLoopbackHost()` 严审隐式 `80` 端口；`atomicWriteFileSync()` 补齐 Windows 重命名重试。
  - **Studio、协议与构建打包守卫**：修复 `App.tsx` 离线重试横幅误消失与 `t()` 原型键注入防护；`isSafePackId()` 屏蔽原型污染保留字；修复 `scripts/browser-catalogs.mjs` 空和弦休止符解码（`[]`）并扩充 camelCase 引用、导出一致性与分隔符静态守卫。

## 3.0.3 (2027-01-02)

## English

### Serene Bi-Chromatic Motion Craft, 21-Point Hardening & 4-Track Deep Self-Audit Closure
- **Refined Sidebar & Composer Motion Aesthetics:**
  - Calibrated left sidebar running beams (`sidebar-beam.ts`) to a serene, non-distracting luminance (`0.40–0.46` orbit, `1.5px` sweep edge, softer halo, `5.2s` orbit / `4.4s` sweep), enriched the default `oasis` palette with bi-chromatic theme-harmonized jewel syntax accents (`--oasis-syn-keyword` / `--oasis-syn-number` / `--oasis-syn-string`), added `cid`-keyed `450ms` anti-flicker hold with auto-expiry timer, and prevented light `monochrome` rules from overriding amber `waiting` rows.
  - Replaced the erratic beat-jumping composer dot with a smooth, unidirectional clockwise dual orbital ripple (`5.6s → 4.4s → 3.4s`) harmonized with each theme's primary + jewel syntax palette (`tokens.syntax.keyword` / `string`), keeping 0 fps at rest and fixing idle `.oasis-pr-spark` leakage, initial `596×92` rect skip, and typing-during-working animation resets.
- **Full-Stack Robustness & 4-Track Deep Self-Audit Closure (60+ Fixes Across Stage, Daemon, Studio, Swift & C):**
  - **Stage, Motion & Theme:** Fixed red/orange/magenta primary themes (`aperture`, `rams`, `washi`, `cyberpunk`, `carbon`, `sakura`) falsely matching `isStopButton()` on the Send button; fixed Vibe Band idle hover spotlight 1-frame wipe & 60Hz strobe; split `clearFlatSeamAttrsOnly()` so non-flat themes preserve scroll-feather `ResizeObserver` + `styleEl.isConnected` reserve checks; honored `prefers-reduced-motion`, focus & viewport in `onRemountCheck`; gated stale daemon `isWaitingUser` with `!domRunning`; hardened Living Stage post-dispose/drag/`pointerId` lifecycle, Command Palette `data-oasis-preview` cleanup/resync, Office Preview modal stack rejection, Overview hidden ticker, `stage-rpc-patches` composer merge, and `host-fiber` `decodeURIComponent`.
  - **Daemon, Hooks, Spool, Signing & Cross-Platform:** Narrowed `HookReceiver.ingestRawLine()` JSON catch so SQLite errors properly trigger `OasisDb.transaction()` retry & `SpoolTailer` priority `.retry` queue (with `>4 MiB` crash recovery and newline-aligned dead-letter rotation); fixed `sign-release.mjs` Stage 1 `Object.freeze({...})` body parsing; made `oasis_set_scene` preserve custom stage/audio/HUD on mute toggles and apply `stage + muted: true` atomically; enforced `desktop-pet-sync.ts` circuit breaker & 3rd scheduled retry; hardened `sidecar-http.ts` `/local-html/` loopback host check, `update-checker.ts` universal bundle + `.sha256` verification, `update-installer.ts` error propagation, `update-rollback.ts` temp cleanup & Windows rename retry, `oasis-db-usage.ts` retry-safe count, `oasis-db-ops.ts` `limit <= 0`, `doctor.ts` / `plugin-transaction.mjs` Windows `PATH`/`Path`, and `hook-fallback.mjs` platform-consistent `userHome()`.
  - **MCP Apps, Studio SPA & Protocol:** Fixed `createStudioApiProxy` optional-method feature detection; raised `pet.importCustom` base64 max to `22,369,624` (full 16 MiB ZIP); added `15s` timeouts to `sendMessage`/`updateModelContext` + early host-context merge & timeout detach in `sdk-bridge.ts`; fixed `Atelier` single-polarity dark swatch contrast, empty-catalog error state, and `legalComments: 'none'` sub-200 KiB HTML packing; serialized `Cockpit` & `Card` actions, `onToolResult` sequence advancement, `≥ ` partial-cost prefixes, and `Math.round(todayMinutes)`; fixed `pet-tricks-studio.ts` level-up timer stickiness, `GeneralSettings.tsx` `setCurrency` race, `CacheAdvisorCard.tsx` `busyRef`/`mountedRef`, `AtelierTab.tsx` disposed guards, and `focus-recap.ts` currency decimals.
  - **macOS Native Swift & C Hook Probe:** Closed all 4 `playbackSuspended` bypasses in `OasisDesktopPetPortrait.swift` / `LocalClip` / `Life` (stopping `talkPlayer` cleanly & holding active replies under Low Power Mode); added `idlePauseDeadline` in `OasisAudioCompanion.swift` so short keystrokes never cut off sustained chords; added macOS screen-lock & session-resign observers + `OasisRelayPanel` `screenAsleep` guard; gated Reduce Motion high-rate reactions, cancelled drag before character-switch resize, added Retina `contentsScale` on satellite dots; aligned Windows C hook `USERPROFILE > HOME` priority and replaced `PIPE_NOWAIT` with bounded `FILE_FLAG_OVERLAPPED` writes.

## 简体中文

### 侧栏/输入框静谧双色流光精调、21 项深修与 4 路全栈对抗自查清零
- **侧栏与输入框动效审美精进：**
  - 全面克制左侧运行会话流光亮度（轨道层降至 `0.40–0.46`、扫光边缘精简为 `1.5px`、节奏放缓至 `5.2s / 4.4s`，绝不喧宾夺主），为默认 `oasis` 色板融入主题宝石色点缀（`--oasis-syn-keyword` / `--oasis-syn-number` / `--oasis-syn-string`），补齐带 `cid` 校验与自动到期定时器的 `450ms` 抗闪烁保持窗，以及浅色 `monochrome` 等待态琥珀色保护。
  - 移除输入框下方随乐队节拍乱跳的光点，恢复优雅连贯的**单向顺时针双弧绕框波纹**（`5.6s → 4.4s → 3.4s`，贴合各主题主色与次级宝石色），静息保持 0 fps，并修复空闲残留、初始 `596×92` 跳写与打字重置动画问题。
- **全栈 4 路深度对抗自查与工程加固一次性闭环：**
  - **宿主舞台与主题引擎**：彻底修复红/橙主色主题（`aperture`、`rams`、`washi`、`cyberpunk`、`carbon`、`sakura` 等）发送按钮误触发 `isStopButton()` 导致空闲锁死 60fps 运行态的 P0 漏洞；修复 Band 悬停聚光灯首帧被清与 60Hz 闪烁；修复非扁平模式每 `48ms` 重建 Scroll Feather `ResizeObserver`、失焦/离屏 `wake` 抖动、过期 `isWaitingUser` 压过实时 Stop 按钮、`LivingStage` 销毁后定时器复活与拖拽态残留、命令面板 `data-oasis-preview` 清理与外部同步、`OfficePreviewModal` 不可关模态堆叠、`Overview` 隐藏态轮询及 `decodeURIComponent` 异常。
  - **守护进程、钩子、Spool 与发版签名**：修复 `sign-release.mjs` Stage 1 正则误命中 TS 接口阻断发版；收窄 `HookReceiver.ingestRawLine()` 异常捕获防止吞掉 SQLite 事务错误与丢失 Spool；完善 `SpoolTailer` `>4 MiB` 崩溃恢复入 `.retry` 优先队列与换行对齐死信截断；`oasis_set_scene` 切静音不再覆盖自定义舞台/音色/HUD 且 `stage + muted: true` 原子写入；加固 `/local-html/` 回环 Host 校验、`desktop-pet-sync.ts` 崩溃熔断与第 3 次重试、`update-checker`/`installer`/`rollback`、`oasis-db-usage` 重试计数、`doctor`/`plugin-transaction` Windows `PATH` 与 `hook-fallback.mjs` 跨平台家目录一致性。
  - **MCP Apps、Studio SPA 与协议层**：修复 `createStudioApiProxy` 破坏可选 API 特性检测并在缺失时崩溃的 P0 漏洞；将 `pet.importCustom` Base64 上限修正为 `22,369,624` 完整支持 16 MiB 桌宠包；为 `sdk-bridge.ts` 全部宿主通道补齐 `15s` 超时与提前上下文合并；修复 `Atelier` 单极暗色对比度、空目录死等与 `atelier.html` 回到 `< 200 KiB`；修复 `Cockpit`/`Card` 并发序号、部分计价 `≥ ` 前缀、专注分钟取整、`pet-tricks-studio` 升级状态卡死、`GeneralSettings` 币种竞态、`CacheAdvisorCard` 双击与 `focus-recap` 零小数币种格式。
  - **macOS 原生 Swift 与 C 探针**：补齐 `OasisDesktopPetPortrait.swift` / `LocalClip` / `Life` 全部 4 条 `playbackSuspended` 绕过路径并在低电量下保留进行中的对白播放；为 `OasisAudioCompanion.swift` 钢琴引擎增加 `idlePauseDeadline` 避免短击键截断长和弦；补齐锁屏/切账号挂起监听与 `OasisRelayPanel` 息屏防复活；收紧减动效 120Hz 空转、切角色前取消拖拽、卫星点 Retina `contentsScale`；修正 Windows C 探针 `USERPROFILE > HOME` 优先级并用有界 `FILE_FLAG_OVERLAPPED` 替换 `PIPE_NOWAIT` 防止命名管道半包截断。

## 3.0.2 (2027-01-02)

## English

### Deep-Research Hardening & Craft Alignment: Fail-Closed Stage 2 Signing, Single-Flight Atelier Queue, 1:1 Specimen Parity & Sub-200 KiB MCP Apps
- **Stage Craft, Sidebar Beams, Composer Orbit, Progress Orb & Vibe Band Liveliness:**
  - Restored full GPU-composited Oasis Sidebar Beam animations (`orbit`, `sheen`, `sweep`, `plume`, `pulse`) in Flat mode (stripping only static host card borders), removed `Pinned` from the forced-idle section list so running/waiting pinned conversations glow uniformly, and added `Needs Input` (`需要输入`/`待输入`) section recognition for amber waiting beams.
  - Restored the top-right composer Instrument (`Progress Orb`, `Dot Matrix`, `Orbital Glass`, `Kanso Origami`) over Vibe Band & tall stages (`composer-stage.tsx`) so all Studio instrument controls respond immediately.
  - Upgraded the Perimeter Ring with twin GPU-composited orbiting prismatic light arcs (`@keyframes oasis-pr-orbit`, 0 fps at rest), speed-tier luminosity up to `300+ t/s`, bottom-edge comet gliding synchronized with Vibe Band beats (even when muted), and active `waiting` glow in Flat mode.
  - Unified `Waiting for subagent(s)` / `Waiting for background task(s)` / `Waiting for input/response` into cursive status styling in `thought-cursive.ts` while keeping prose sentences upright, and tuned Vibe Band high-TPS energy (`bandTempoMul` up to `1.95x`, `185ms` beats, per-beat glyph emission + syncopated companion hops at `150–300+ t/s`).
- **Supply Chain, Hooks & Cross-Platform Hardening:**
  - Added `hasConfiguredPinnedSigningKeys()` in `packages/protocol/src/release-keys.ts` and wired it into `update-installer.ts` and `update-checker.ts` so Stage 2 Ed25519 enforcement always fails closed (never silently downgrading to unsigned installs on key expiry, revocation, clock skew, or `verify-only` rotation).
  - Hardened `scripts/sign-release.mjs` with balanced-brace source parsing (safe with `}` in comments), `validFrom`/`validUntil` enforcement, per-artifact scope authorization, and pinned Node 22 (`actions/setup-node@v7`) in `publish-release`.
  - Fixed Windows `cmdValidate` `cmd.exe /d /s /c` space quoting (`windowsVerbatimArguments: true`), preserved `SystemRoot` during `prepareStagedPlugin` native `--probe`, added `-static` for MinGW `gcc` fallback in CI/Release, aligned `isOasisCliLauncherTarget` case-insensitive comparison on Windows, and checked actual socket/pipe file existence in `doctor.ts`.
  - Moved `HookReceiver` `db.insertHookEvent()` behind the staleness/out-of-order guard to prevent duplicate DB rows on overlapping UDS/UDP/spool deliveries and removed a dead condition.
- **Native `ui://` MCP Apps Protocol, Queue Safety & Sub-200 KiB Trim:**
  - Replaced `Atelier`'s unbounded concurrent `callServerTool` bursts with a single-flight coalescing patch queue backed by last server-confirmed rollback (`confirmedThemeRef`), preventing >24 in-flight bursts and out-of-order server clobbers.
  - Fixed `onhostcontextchanged` in `sdk-bridge.ts` to deep-merge `styles` and apply only incoming deltas (preventing stale dark CSS variables from overwriting light theme switches), wired `app.ontoolcancelled` across all 3 apps + `mcp-app-card.ts`, cleared Cockpit's 120ms `fallbackTimer` on `isError: true`, gated `Attach Briefing` on loaded data, fixed `mcp-app-card.ts` omitted `serverTools` & `isError` handling, and disabled redundant `autoResize` in side-pane apps (`cockpit`/`atelier`).
  - Emitted precomputed `zhTwName` from `oasis_app_theme_catalog`, removing the `10.3 KiB` `@agy-oasis/i18n` table from `atelier.html` so all 3 native MCP Apps build strictly **< 200 KiB**; added MCP App + `studio-preview.html <= 8 MiB` budgets to `scripts/check-hygiene.mjs` and 4-plugin validation to `npm run validate:dist`.
- **Visual Craft, WCAG AA, i18n & Documentation Parity:**
  - Aligned all 5 `Atelier` Live Specimen `userBubbleStyle` geometries (`editorial` top fading rule, `etched` micro-groove + top-right filament, `plinth` 1px anodized border, `rail` 2px gradient rail, `plain`) 1:1 with `packages/theme-engine/src/css-editorial.ts`, and un-stuck `.specimen` in narrow/short side panes (`<= 420px` / `<= 580px`).
  - Raised Light-mode `.note.error` contrast from `4.47:1` to **`4.92:1`** (`#be253c`, WCAG AA pass), added `aria-live="polite"` + specific group `aria-label`s, aligned standalone `matchMedia` polarity, added `岚→嵐`, `沧→滄`, `澜→瀾` to `packages/i18n/src/zh-tw.ts` (42/42 presets 100% clean), removed English leaks in zh-CN/zh-TW views, tailored `dist/marketplace-core/plugin.json` prompts, and refreshed `SECURITY.md`, `README.md`, `README.zh-CN.md`, `plugin/README.md`, and `plugin/skills/oasis-atelier/SKILL.md`.

## 简体中文

### 深度复核全栈加固与审美对齐：Stage 2 签名强闭环、Atelier 单飞队列、1:1 样本对齐与全三视图 < 200 KiB
- **舞台趣味动效、侧栏流光、进度光球与乐队活力回归：**
  - 恢复扁平模式（Flat）下左侧运行中/待输入会话的完整 GPU 侧栏流光动效（行星轨道边、全息扫光与底边彩带，仅剔除原生静态灰框）；将 `Pinned` 移出强制空闲分组（使置顶中的运行/等待会话统一亮起），并补齐 `Needs Input`（需要输入/待输入）分组识别触发琥珀色等待流光。
  - 修复输入框右上角进度光球 / 点阵屏 / 轨道玻璃 / 折纸在 Vibe Band 等高舞台下被误隐藏的 Bug，Studio 全部仪表面板设置即时生效。
  - 升级输入框炫彩外环：活跃态启用双弧 GPU 绕框流光（静息仍保持 0 fps）、随 token 速率（最高 `300+ t/s`）自适应提亮加速、高舞台模式下光点优雅移至底边并与乐队节拍联动（静音下同样生效），并恢复扁平模式下的等待态微光。
  - 统一将 `Waiting for subagent(s)` / `Waiting for background task(s)` / `Waiting for input/response` 纳入连体艺术字状态样式（保持正文长句端正不误伤），并提升 Vibe Band 在 `150–300+ t/s` 高速率下的跳动活力、伴奏和声弹跳与每拍符号吐出密度（节奏倍率上限升至 `1.95x`）。
- **供应链、钩子与跨平台工程加固：**
  - 新增 `hasConfiguredPinnedSigningKeys()` 并接入 `update-installer.ts` 与 `update-checker.ts`，确保 Stage 2 配置公钥后在密钥过期、吊销、时钟偏移或 `verify-only` 轮换时严格 fail-closed，彻底杜绝静默回退无签名安装。
  - 加固 `scripts/sign-release.mjs` 平衡花括号源码解析、强制校验每份资产的 `scopes` 与 `validFrom`/`validUntil` 有效期，并在 `release.yml` 的 `publish-release` 固定 Node 22。
  - 修复 Windows `cmdValidate` 双路径含空格时 `cmd.exe /d /s /c` 引号截断、保留 Windows 探针 `SystemRoot` 并为 MinGW `gcc` 兜底补齐 `-static`、对齐 Windows CLI 路径大小写不敏感匹配与 `doctor.ts` 真实 Socket/Pipe 探测；`HookReceiver` 将写库后置到防重/乱序守卫之后，杜绝多通道重叠写入重复行。
- **原生 `ui://` MCP Apps 协议修复、队列安全与全三视图 `< 200 KiB`：**
  - 将 `Atelier` 连续点击升级为**单飞合并补丁队列**（并发恒为 `<= 1`，彻底避免触及 24 并发上限与竞态覆写，失败严格回滚至服务端最新确认态）。
  - 修复 `sdk-bridge.ts` `onhostcontextchanged` 浅合并导致旧暗色变量覆盖浅色切换，全量补齐 `ontoolcancelled` 处理，修复 `Cockpit` 报错后 `120ms` 兜底定时器误触发与未加载态附加空简报，修复回退内嵌卡的 `serverTools`/`isError` 处理，并关闭侧栏视图冗余 `autoResize`。
  - 由 `oasis_app_theme_catalog` 直接输出 `zhTwName`，从 `atelier.html` 移除 `10.3 KiB` 整表导入，使全部三视图严格 **`< 200 KiB`**；在 `check-hygiene.mjs` 加入 MCP App 与 `studio-preview.html <= 8 MiB` 硬门禁，并将 `npm run validate:dist` 扩展至全部 4 套插件。
- **审美、WCAG AA、三语与文档一致性对齐：**
  - 将 `Atelier` 实时样本 5 种聊天气泡几何与 `css-editorial.ts` 1:1 对齐（`editorial` 顶部渐隐标尺线、`etched` 微蚀刻内槽 + 右上光学细丝、`plinth` 1px 阳极细框），并在窄/矮侧栏取消吸顶以释放色卡空间。
  - 浅色 `.note.error` 对比度由 `4.47:1` 提升至 **`4.92:1`**（通过 WCAG AA），补齐 `aria-live="polite"` 与精确分组 `aria-label`；在 `zh-tw.ts` 补全 `岚→嵐`、`沧→滄`、`澜→瀾`（42/42 主题名 100% 精准繁化），清除中文视图英文串漏，并同步更新 `SECURITY.md`、`README` 与插件文档。

## 3.0.1 (2027-01-02)

## English

### Post-v3.0 Deep Audit Remediation: Joi HEVC-with-Alpha Restoration, Multi-Turn Hook & SQLite Speedup, and MCP App Craft Polish
- **P0 — Restored Genuine Apple HEVC-with-Alpha on Volumetric Hologram Joi (`joi-{idle,talk}.mov`):**
  - Re-encoded `joi-idle.mov` (`663 KB`) and `joi-talk.mov` (`1.71 MiB`) from the original StraightAlpha masters via Apple VideoToolbox `AVVideoCodecType.hevcWithAlpha` (`--bitrate 1500000 --alpha-quality 0.85`, `StraightAlpha`, `depth=32`, `almo` atom, 0 B-frames, 1.0s GOP, >41.3 dB RGB PSNR, >54.2 dB Alpha PSNR, untouched AAC audio), restoring full macOS `OasisDesktopPetPortrait` alpha transparency while still saving **5.45 MiB (-70%)** vs `v2.42.0`.
  - Added `--alpha-quality` to `scripts/encode-pet-clip.swift` and added an automated `depth === 32 && almo` verification gate in `scripts/package-macos.mjs` and `tests/v300-mcp-apps-marketplace-hardening.test.mjs`.
- **Critical Hook, SQLite & Bundle Performance Fixes:**
  - Fixed `HookReceiver` `PostInvocation` session reactivation for Antigravity's real 0-based per-turn `invocationNum` reset (re-activating Turn 2+ cleanly after `>= 1500ms`) and extended the same-turn `< 1500ms` race guard to `Stop(fullyIdle: false)` (`breathing`) so delayed Turn-1 hooks never flap `breathing` back to `composing`.
  - Stripped 39 unused `zod/v4/locales/*` packs from `@modelcontextprotocol/ext-apps` builds in `scripts/build-mcp-apps.mjs`, cutting `dist/ui/{card,cockpit,atelier}.html` by **~113 KB each (~339 KB total, -37%)** while keeping 100% of the official SDK intact.
  - Switched `Oasis Cockpit` and `oasis_focus_recap` 7-day usage queries from full-row `SELECT *` to SQL `GROUP BY` `queryUsageGroups` + `summarizeUsageGroups` (**~13.7× faster** at 10k rows), added SQL `LIMIT` to `db.listExternalWorkers`, fixed `handleAppSnapshot` omitting `summary`, eliminated Cockpit's open-time double-fetch and scene-switch 7-day SQLite rescan, cached `readBoundedHtmlFile` by `(mtimeMs, size)`, wired cached `OfficialQuotaService`/`ExchangeRateCache` and full-batch spool focus replay in headless `ThinMcpBridge`, and replaced `renameSyncWinRetry`'s busy-spin with `Atomics.wait`.
  - Fixed Stage 2 source-only pinned key parsing in `scripts/sign-release.mjs` (when `packages/protocol/dist/` is absent in `publish-release`), hardened `resolvePluginDir()` to ignore non-numeric user backup directories, aligned `stage-sync.ts` and `cli/doctor.ts` to use resolved plugin directories, cleaned Marketplace-Core `branch-session/SKILL.md`, and bumped root `zod` to `^3.25.0`.
- **Flagship Craft & UX Polish Across All 3 Native `ui://` MCP Apps:**
  - Upgraded `card.html`, `cockpit.html`, and `atelier.html` with `light-dark(...)` WCAG AA+ surfaces and inverse-contrast segmented controls, inline Oasis SVG emblem, `@container` narrow-pane layout (`320–420px`), `:focus-visible` and `prefers-reduced-motion` support, and complete EN / zh-CN / zh-TW localization (including Traditional Chinese `toZhTw` preset names, all 9 session states, worker statuses, owner/source pills, and localized summaries).
  - Upgraded `Oasis Atelier` with a sticky 1:1 Live Specimen previewing all 5 `userBubbleStyle` geometries (`editorial`, `rail`, `plinth`, `etched`, `plain`), `surfaceStyle`, `s1` canvas floor, `surfaceGrain`, `editorialHeadings`, `proseAccent`, `italicComments`, `fontThicken`, proportional swatch bars, dual-polarity diagonal badges, instant optimistic preview without dim flashes, and `"Clear filters"`.
  - Upgraded `Oasis Cockpit` with top-3 model hairline breakdown (`usage7d.topModels`), honest hidden bars when quota is unavailable, accurate `dotTone` mapping (`timeout`/`stale`/`queued`/`completed`), loading skeletons, and `role="alert"` error banners.

## 简体中文

### `v3.0` 深度全栈自查修复：Joi HEVC-with-Alpha 透明通道无损恢复、多轮钩子/SQLite 提速与三视图 MCP Apps 审美精修
- **P0 — 恢复全息桌宠 Joi 原生 Apple HEVC-with-Alpha 透明通道（`joi-{idle,talk}.mov`）：**
  - 基于原始 StraightAlpha 母片通过 Apple VideoToolbox `AVVideoCodecType.hevcWithAlpha`（`--bitrate 1500000 --alpha-quality 0.85`、`depth=32`、`almo` 原子、零 B 帧、1.0s 关键帧间隔，RGB PSNR > 41.3 dB / Alpha PSNR > 54.2 dB、AAC 音轨原样直通）重编码为 `663 KB` + `1.71 MiB`，彻底恢复 macOS 透明体积光全息播放，同时相比 `v2.42.0` 依然净省 **5.45 MiB（-70%）**。
  - 为 `scripts/encode-pet-clip.swift` 新增 `--alpha-quality` 参数，并在 `scripts/package-macos.mjs` 与单测中加入 `depth === 32 && almo` 强校验门禁，杜绝透明通道回退。
- **核心钩子、SQLite 性能与打包瘦身修复：**
  - 修复 `HookReceiver` 在 Antigravity 真实每轮归零 `invocationNum: 0` 行为下的多轮 `PostInvocation` 重新激活，同时把同轮 `< 1500ms` 防抖守卫扩展到 `Stop(fullyIdle: false)`（`breathing`），避免延迟钩子把等待态误翻回生成态。
  - 在 `scripts/build-mcp-apps.mjs` 中剥离 `@modelcontextprotocol/ext-apps` 隐式带入的 39 份未使用 `zod/v4/locales/*` 语言包，三个 MCP App HTML **单文件立减 ~113 KB（累计减重 ~339 KB / -37%）** 且 100% 保留官方 SDK 协议校验。
  - 将 `Oasis Cockpit` 与 `oasis_focus_recap` 近 7 日用量聚合切换为 SQL `GROUP BY` `queryUsageGroups` + `summarizeUsageGroups`（万行查询提速 **~13.7 倍**），为 `db.listExternalWorkers` 补齐 SQL `LIMIT`，修复 `handleAppSnapshot` 缺失 `summary` 导致页脚卡在加载态，消除 Cockpit 打开双请求与切换场景触发全量重扫，缓存 `readBoundedHtmlFile`、补齐无头模式配额与批量补录专注计时，并将 Windows 重命名重试改用 `Atomics.wait`。
  - 修复 `scripts/sign-release.mjs` 无 `packages/protocol/dist/` 时的 Stage 2 源码公钥解析，强化 `resolvePluginDir()` 忽略非数字备份目录，对齐 `stage-sync.ts` / `cli/doctor.ts` 插件目录解析，清理 `marketplace-core` 的 `branch-session/SKILL.md`，并将根目录 `zod` 对齐至 `^3.25.0`。
- **三视图原生 `ui://` MCP Apps 旗舰级审美与交互精修：**
  - 全面采用 `light-dark(...)` 浅/暗双极高对比色阶与反色分段控件（WCAG AA+）、内联 Oasis 几何标志、`@container` 窄侧栏响应式布局（`320–420px`）、`:focus-visible` 与 `prefers-reduced-motion`，补齐简/繁/英 100% 完整本地化（含繁体 `toZhTw` 主题名、全部 9 种会话态与 Worker 状态、无英文串漏）。
  - `Oasis Atelier` 升级吸顶 1:1 实时样本卡，完整还原 5 种聊天气泡、材质、`s1` 画布、哑光微颗粒、展示体标题、正文微彩与连体斜体，并支持零闪烁乐观即时预览与「清除筛选」；`Oasis Cockpit` 新增 Top 3 模型用量占比条、无配额时隐藏空进度条、状态灯色精准映射与骨架屏。

## 3.0.0 (2027-01-02)

## English

### Native Multi-View `ui://` MCP Apps Suite, Marketplace Core Packaging & Supply-Chain / Pipe Hardening
- **3-View Official `@modelcontextprotocol/ext-apps` Native `ui://` MCP Apps Suite (Zero Duplicate Sidebar Entrypoints):**
  - **`Oasis Atelier Card` (`ui://oasis/card.html`):** Upgraded onto the official `@modelcontextprotocol/ext-apps` SDK with inline-only presentation (`prefersBorder: false`, `scrollable: false`), live host style/theme syncing, `updateModelContext` context pills, EN/zh-CN/zh-TW localization, and zero redundant `aux_pane` / `global` clutter.
  - **`Oasis Cockpit` (`ui://oasis/cockpit.html`):** Dedicated zero-arg `aux_pane` Mission Control (`oasis_open_cockpit`, `hideFloatingComposer: true`) displaying live App+CLI sessions, 5h/7d quota bars, daily focus progress & Terrarium stage, 7-day usage metrics, external subagent workers, scene/mute toggles, and context briefing attachment.
  - **`Oasis Atelier` (`ui://oasis/atelier.html`):** Dedicated zero-arg `aux_pane` visual craft studio (`oasis_open_atelier`, `hideFloatingComposer: true`) browsing all 42 OKLCH theme families with live swatch previews, school filtering, search, polarity/surface/bubble/prose optics controls, and eager server write-through persistence.
  - **App-Only Server Tools (`visibility: ["app"]`):** Added `oasis_app_snapshot`, `oasis_app_theme_catalog`, and `oasis_app_apply_atelier` (hidden from model context, keeping trajectory payloads lean and persisting every edit immediately without relying on `localStorage` or teardown hooks), plus `OASIS_APP_{CARD,COCKPIT,ATELIER}_HTML` dev hot-reload overrides.
- **Full Antigravity Marketplace Compliance & Pure Cross-Platform `dist/marketplace-core/`:**
  - Updated `plugin/mcp_config.json` to official `${PLUGIN_ROOT}/dist/mcp-server.mjs` path expansion.
  - Upgraded `resolvePluginDir()`, `isMarketplaceManagedInstall()`, `refreshCliLauncher()`, `formatMarketplaceManageHint()` (`[Oasis](customization://<dir>)`), and `sidecar-launcher.ts` to natively support Marketplace numeric `<catalog-id>` install directories and `ANTIGRAVITY_SOURCE_METADATA` / sibling collision guards.
  - Added `dist/marketplace-core/` (~1.6 MiB pure cross-platform JS bundle with 3 native MCP Apps, 28 native themes, skills, rules, and slim 3-event `SessionStart`/`PostInvocation`/`Stop` hooks + Turn-2 `PostInvocation` session reactivation), passing `agy plugin validate --strict --json` with 0 findings alongside `dist/plugin`, `dist/marketplace-themes`, and `dist/marketplace-themes-editions`.
- **Visually-Lossless Media Slimming, 3-Layer Windows Named Pipe Isolation & Ed25519 Stage 1 Closure:**
  - Re-encoded `joi-idle.mov` and `joi-talk.mov` with BT.709-preserved HEVC CRF 20 (`7.81 MiB → 0.74 MiB`, **-7.07 MiB saved**, SSIM > 0.995, bit-identical AAC audio) and stripped macOS `.mov` clips from `universal` release bundles while preserving all 10 built-in desktop companions.
  - Replaced the global Windows Named Pipe with 3-layer zero-heap isolation: deterministic per-home SHA-256 prefix (`\\.\pipe\agy-oasis-hooks-<16hex>`), 128-bit random session nonce published atomically via `pipe.name`, and stack-only C11 `GetKernelObjectSecurity`/`GetTokenInformation`/`EqualSid` owner-SID verification + `SECURITY_ANONYMOUS` (`-ladvapi32` / `advapi32.lib`).
  - Completed Ed25519 Stage 1 supply-chain closure: fixed `cli/update.ts` dropping `sigUrl`, introduced data-only `packages/protocol/src/release-keys.ts` + versioned JSON `.sig` envelope verifier (`agy-oasis-sig-v1` transcript + legacy raw Ed25519 fallback), and wired self-verifying `scripts/sign-release.mjs` into the GitHub Release `publish-release` job only.

## 简体中文

### 原生多视图 `ui://` MCP Apps 套件、官方市场合规打包与供应链/管道深度加固
- **基于官方 `@modelcontextprotocol/ext-apps` SDK 的三视图原生 `ui://` MCP Apps（零侧栏重复入口）：**
  - **`Oasis Atelier Card`（`ui://oasis/card.html`）：** 升级为官方 SDK 驱动的纯聊天内嵌卡片（`prefersBorder: false`、`scrollable: false`），支持宿主变量实时同步、上下文胶囊附加（`updateModelContext`）与简/繁/英三语适配，移除冗余 `aux_pane` / `global` 入口。
  - **`Oasis Cockpit`（`ui://oasis/cockpit.html`）：** 全新零参侧栏任务控制台（`oasis_open_cockpit`，`aux_pane` + `hideFloatingComposer: true`），实时展示 App+CLI 活跃会话、5h/7d 配额进度条、今日专注目标与微景缸阶段、近 7 日用量与外部 Worker 状态，并支持场景/静音切换与一键附加简报。
  - **`Oasis Atelier`（`ui://oasis/atelier.html`）：** 全新零参侧栏视觉工坊（`oasis_open_atelier`），内置 42 套 OKLCH 主题家族实时色卡预览、学派筛选与搜索，支持明暗极性、材质、5 档聊天气泡、正文微彩与排版开关的实时落盘持久化。
  - **应用专属后端工具（`visibility: ["app"]`）：** 新增 `oasis_app_snapshot`、`oasis_app_theme_catalog` 与 `oasis_app_apply_atelier`（对模型隐藏，避免上下文膨胀并彻底绕开 `localStorage`/无 teardown 限制），并支持 `OASIS_APP_{CARD,COCKPIT,ATELIER}_HTML` 环境变量热替换调试。
- **全面对齐 Antigravity 官方 Marketplace 规范与纯净跨平台 `dist/marketplace-core/`：**
  - `plugin/mcp_config.json` 切换为官方 `${PLUGIN_ROOT}/dist/mcp-server.mjs` 展开规范。
  - 全面兼容官方市场数字 `<catalog-id>` 目录、`ANTIGRAVITY_SOURCE_METADATA` 与同级目录冲突防覆盖，动态生成 `[Oasis](customization://<dir>)` 跳转提示与侧栏定位。
  - 新增 `dist/marketplace-core/`（约 `1.6 MiB` 纯跨平台 JS 包，含 3 套原生 MCP Apps、28 套原生主题与精简 3 事件 `SessionStart`/`PostInvocation`/`Stop` 钩子，并修复多轮 `PostInvocation` 会话激活与计时重置），4 套插件产物全部以 0 findings 通过 `agy plugin validate --strict --json`；`dist/plugin/` 全量桌面功能 100% 保持不变。
- **视觉无损视频瘦身、Windows 命名管道三层零堆隔离与 Ed25519 Stage 1 供应链闭环：**
  - 对 `joi-idle.mov` 与 `joi-talk.mov` 执行保留 BT.709 色彩元数据的 HEVC CRF 20 重编码（`7.81 MiB → 0.74 MiB`，净省 **7.07 MiB**，实测 SSIM > 0.995，AAC 音轨位级无损直通），并在 `universal` 发布包中剔除仅限 macOS 的 `.mov` 文件，完整保留全部 10 位内置桌宠。
  - Windows 命名管道升级为三层零堆隔离：按用户 `oasisHome` 生成 SHA-256 前缀 + 每次启动随机 128-bit nonce 并原子写入 `pipe.name` + 原生 C11 纯栈空间 `GetKernelObjectSecurity`/`GetTokenInformation`/`EqualSid` 属主 SID 校验与 `SECURITY_ANONYMOUS` 降权（链接 `-ladvapi32` / `advapi32.lib`）。
  - 补齐 Ed25519 Stage 1 供应链闭环：修复 `cli/update.ts` 丢失 `sigUrl`，新增纯数据公钥表 `release-keys.ts` 与版本化 JSON `.sig` 信封校验器（防版本/范围混淆），并在 Release 的 `publish-release` 阶段安全接线自验签脚本 `scripts/sign-release.mjs`。

## 2.42.0 (2027-01-01)

## English

### Sidebar Uniformity, `/` Slash-Menu Contrast & Full-Stack Security Hardening
- **Unified Left Sidebar Conversation States & Flat-Mode Craft:**
  - `detectSidebarRowSection` now treats Antigravity's native `Running`, `Waiting`, `Unread`, and `Idle` sidebar sections (EN + ZH, wrapped/virtualized rows, and `data-testid` section groups) as authoritative, eliminating both missing running indicators on active threads and stale ghost beams lingering on `Idle`/`Unread` rows.
  - Suppressed harsh `.oasis-sb-sheen` / `.oasis-sb-beam-glow` glare in Flat Borderless mode, prevented `.oasis-sb-rail` from colliding with the selected row's `2px` primary rail (`html[data-oasis-cards="1"]`), and unified selection styling across `[data-selected="true"]`, `[aria-selected="true"]`, `[aria-current="page"]`, and `[data-active="true"]`.
- **`/` Slash-Command Popover Contrast & 4 Companion Contrast Fixes:**
  - Anchored `--accent` and `--oasis-menu-hover` directly to `lS4` (preserving zero-cast chroma on achromatic themes) and split `:hover` vs keyboard/active selection (`13% primary` wash + `inset 2px` primary left rail + `28%` hairline + lifted `--secondary-foreground` description legibility) across `[data-lexical-typeahead-menu]`, `[data-testid="slash-command-menu"]`, `[data-testid="fastpick"]`, `[role="menu"]`, and `[role="listbox"]` without double-glassing nested containers or modal backdrops.
  - Restored popup `--secondary`, `--muted`, `--oasis-chrome-b1`, `--border`, and `--input` inside Flat Borderless mode; upgraded VS Code/Monaco `list-activeSelectionBackground`, `quickInputList-focusBackground`, and `editorSuggestWidget-selectedBackground`; lifted Flat untinted `plain` bubbles and form input borders; and guaranteed distinct, WCAG AA-compliant `sidebarStrong` & `cardStrong` across all 56 native themes.
- **P0/P1 Security, Storage & Native C/Swift Hardening:**
  - **Updater & Release Integrity:** Locked `OasisUpdateService` repo against ambient `AGY_OASIS_UPDATE_REPO` overrides by default, wired `.sig` Ed25519 signature discovery/download/verification across checker, CLI, installer, and `package-release.mjs`, sanitized `--probe` env during staging, and added `isMarketplaceManagedInstall` guard to `rollbackPluginUpdate()`.
  - **External Workers:** Hard-clamped default worker permission ceiling to `workspace-write` across orchestrator and all 4 backends (never inheriting `request.permission`), requiring explicit `allowFullAccess: true` for `full-access` while preserving `workspace-exec`, and pinned Windows `cmd.exe` launches to validated `%SystemRoot%\System32\cmd.exe`.
  - **Unified Single HTML Jail & Vault/SQLite/HTTP Hardening:** Consolidated `LocalHtmlPreviewJail` onto `createLocalHtmlPreviewStore`, blocking dotfiles (`.env`, `.git/config`) both pre- and post-`realpath` (preventing intra-workspace symlink bypasses); added `OasisDb` forward-schema fail-closed guard with handle cleanup on error and silenced `node:sqlite` `ExperimentalWarning`; upgraded Windows DPAPI & SSH Envelope vaults with target-bound entropy/`OEV2` strict AAD and TOCTOU-safe auto-migration; restricted sidecar `?token=` strictly to `/api/events` & `/api/packs/assets/`; fixed `patchDesktopEntry` for quoted `Exec=env KEY="val with spaces" antigravity`; enforced `redirect: 'error'` on Language Server CSRF RPCs; and hardened native C (`-fstack-protector-strong -U_FORTIFY_SOURCE -D_FORTIFY_SOURCE=2 -fPIE -pie`) and macOS `CVDisplayLink` teardown.
  - Added 3 curated `suggestedPrompts` to both standalone Marketplace theme packs (`agy-oasis-themes` & `agy-oasis-themes-editions`).

## 简体中文

### 左侧会话栏一致性修复、`/` 技能弹窗对比度升级与全栈安全加固
- **左侧会话栏特效统一与扁平态精修：**
  - `detectSidebarRowSection` 优先采信宿主原生的 `Running / Waiting / Unread / Idle`（中英文及虚拟列表/包裹节点）分组语义，彻底根治「运行中会话有的没特效、已空闲十几分钟的会话仍残留流光/左竖线」的不一致 Bug。
  - 扁平无边框模式下静默 `.oasis-sb-sheen` 眩光扫白与 `.oasis-sb-beam-glow`，避免运行态左细线与选中态 `2px` 主色左轨重叠冲突，并统一 `[data-selected="true"]`、`[aria-selected="true"]`、`[aria-current="page"]` 与 `[data-active="true"]` 的选中样式。
- **`/` 技能弹窗选中态清晰化与 4 处同源对比度盲区修复：**
  - 将 `--accent` 与 `--oasis-menu-hover` 改为锚定浮窗基色 `lS4`（零色偏主题保持纯中性灰阶），拆分悬停态与键盘/当前选中态（`13% primary` 柔染 + `2px` 主色左轨 + `28%` 细描边 + 次级描述文字提亮至 `--secondary-foreground`），全面覆盖 `/` 技能菜单、`fastpick` 与下拉浮窗，同时避免嵌套容器双重毛玻璃和遮罩层误伤。
  - 扁平模式下恢复浮窗内部 `--secondary` / `--muted` / `--oasis-chrome-b1` / `--input` 分层，修复 VS Code / Monaco 列表选中背景、扁平表单框线与无染色纯平气泡可见度；修复全部 56 套原生主题的 `sidebarStrong` 与 `cardStrong` 并全量通过 WCAG AA 校验。
- **P0/P1 安全、存储与原生 C/Swift 加固：**
  - **自更新器闭环：** 默认锁死更新仓库禁止环境变量劫持，全链路打通 `.sig` Ed25519 签名发现/下载/校验与发布脚本签名支持，为 `rollbackPluginUpdate()` 补齐 Marketplace 托管保护，并清空探针子进程环境变量。
  - **外部 Worker 权限护栏：** 编排器与全部 4 个后端默认权限上限锁死为 `workspace-write`（绝不回退到调用方请求的 `permission`），`full-access` 必须显式传入 `allowFullAccess: true`（同时保留 `workspace-exec` 能力），Windows 批处理调用钉死在 `%SystemRoot%\System32\cmd.exe`。
  - **单一份本地 HTML Jail 与凭据库/SQLite/HTTP/原生加固：** 合并双份 HTML Jail 为单一规范实现并在 `realpath` 前后双重阻断 `.env` / `.git` 点文件（防止工作区内软链绕过）；`OasisDb` 新增高版本 Schema 拒载守卫与失败自动关闭句柄并过滤 `node:sqlite` 实验警告；Windows DPAPI 与 SSH 信封库升级目标绑定盐/`OEV2` 严格 AAD 与防竞态自动迁移；Sidecar `?token=` 收窄至 `/api/events` 与 `/api/packs/assets/`；修复 `Exec=env KEY="含空格值" antigravity` 的 `.desktop` 补丁；Language Server CSRF 请求强制 `redirect: 'error'`；加固原生 C 编译安全标志与 macOS `CVDisplayLink` 析构时序。
  - 为 `agy-oasis-themes` 与 `agy-oasis-themes-editions` 两套独立市场主题包补齐 `suggestedPrompts`。

## 2.41.2 (2027-01-01)

## English

### 5-Style User Chat Bubbles: `Editorial` Default + Classic `Left Rail` & `Plain` Restored
- **Default switched to `Editorial` (`editorial`) & Classic `Left Rail` (`rail`) + unadorned `Plain` (`plain`) restored (`USER_BUBBLE_STYLES = ['editorial', 'rail', 'plinth', 'etched', 'plain']`):**
  - **Editorial (`editorial`, new default):** De-bubbled borderless quiet canvas wash with a fading `1px` top drafting hairline for distraction-free long-form reading.
  - **Left Rail (`rail`, classic restored):** Flush-left `2px` dual-tone vertical accent rail (`0 8px 8px 0`) echoing the active sidebar row, queued messages card, and blockquote left rails.
  - **Matte Plinth (`plinth`)** & **Etched Glint (`etched`)** offer crisp CNC hairline and optical top-filament alternatives.
  - **Plain (`plain`, classic unadorned):** Pure flat matte pill with zero borders, rails, gradients, or shadows.
  - Synced across live `ThemePreview`, `oasis1:` share codes, `Find a feature…` search (`left rail` / `plain` / `经典左轨` / `经典纯平`), and all 13 locales.

## 简体中文

### 五档聊天气泡：默认切换「精排提示」，回归「经典左轨」与「经典纯平」
- **默认聊天气泡切换为「精排提示（`Editorial`）」，并回归经典的「左边竖杠」与「无修饰纯平气泡」组成五档可选：**
  - **精排提示（`editorial`，新默认）：** 去气泡化零边框铺底 + 顶部渐隐 `1px` 建筑标尺细线，与扁平无框阅读流浑然一体。
  - **经典左轨（`rail`，经典回归）：** 贴左 `2px` 双色渐变动势竖轨（`0 8px 8px 0`），与侧栏选中项、排队消息条及正文引用左轨保持全界面统一建筑语言。
  - **哑光浮台（`plinth`）** 与 **冷瓷微锋（`etched`）** 保留供偏好精细轮廓/微光丝的用户选用。
  - **经典纯平（`plain`，经典回归）：** 零边框、零竖轨、零渐变、零投影的无修饰纯平哑光气泡。
  - 同步接入实时预览、`oasis1:` 分享码、顶部搜索（`left rail` / `plain` / `经典左轨` / `经典纯平`）与全部 13 种语言。

## 2.41.1 (2027-01-01)

## English

### Architectural 3-Style User Chat Bubbles & Studio Feature Search Discovery
- **Cohesive Architectural User Chat Bubble Trio (`plinth` / `editorial` / `etched`, default `plinth`):**
  - Replaced glossy diagonal gradients and chat-app tails with three quiet, theme-cohesive architectural styles tuned to match matte flat-borderless and layered themes alike (with seamless legacy migration for `v2.41.0` `prism` / `spine` / `matte` configs and `oasis1:` share codes):
    - **Matte Plinth (`plinth`, default — Linear × Dieter Rams):** Pure solid matte tonal step, uniform `10px` squircle-calm corners, `1px` precision anodized hairline border, and a `1px` overhead top-bevel catchlight (`inset 0 1px 0`). Zero neon borders, zero chat tails, zero muddy dark shadows.
    - **Editorial (`editorial` — Zed × Ghostty):** De-bubbled borderless quiet canvas wash with a fading `1px` top drafting hairline and refined `460` prompt weight.
    - **Etched Glint (`etched` — Apple × Leica):** 98% zero-cast neutral matte obsidian/porcelain with a `1px` micro-etched inner groove and a surgical `28%`-width `1px` top-edge optical filament.
  - Updated live `ThemePreview` bubble rendering and all 13 locales (including `zh-TW` `锋→鋒` conversion) to match the new architectural trio.
- **Studio `Find a feature…` Search Auto-Reveal (`navigation.ts`, `AtelierCraftDrawer.tsx`):**
  - Indexed `User Bubble` and `Craft & Atmosphere` (with EN/ZH aliases and partial-match support) into Studio's topbar search; selecting `User Bubble` jumps to Appearance, automatically expands `Craft & Atmosphere`, and scrolls/focuses the `User Bubble` control.

## 简体中文

### 建筑质感三档聊天气泡重塑与 Studio 搜索一键定位
- **三套与哑光扁平主题高度同源的建筑感用户气泡（默认「哑光浮台」）：**
  - 彻底移除霓虹渐变框、径向光斑与微信式对话尾角，重塑为三套克制耐看、与 `Oasis Prism` 等全部 42 套主题材质同源的方案（并完全向后兼容迁移 `v2.41.0` 的 `prism`/`spine`/`matte` 配置与 `oasis1:` 分享码）：
    - **哑光浮台（`plinth`，默认 · Linear × Dieter Rams）：** 纯正哑光微抬升色阶 + 端正 `10px` 均匀圆角 + `1px` 精密阳极发丝边 + 顶部 `1px` 物理顶光高光边，零油腻渐变、零尾角。
    - **精排提示（`editorial` · Zed × Ghostty）：** 去气泡化设计——零封闭边框、极轻画布留白铺底 + 顶部渐隐 `1px` 建筑标尺细线 + 稍实提示字重。
    - **冷瓷微锋（`etched` · Apple × Leica）：** 98% 零色偏哑光石墨/冷瓷 + `inset 1px` 内刻微槽 + 顶部 28% 宽度的 `1px` 极细主题色微光丝。
  - 同步更新 Studio 实时预览卡片与全部 13 种语言（补齐繁中 `锋→鋒`）。
- **顶部搜索框（`Find a feature...`）一键搜气泡并自动展开：**
  - 将「用户气泡 / User Bubble」与「材质与氛围精调 / Craft & Atmosphere」纳入顶部搜索索引并支持中英文模糊匹配，搜索 `bubble` / `气泡` / `哑光浮台` 等词条即可直达「外观」并自动展开抽屉、聚焦至用户气泡选项。

## 2.41.0 (2027-01-01)

## English

### 3-Style User Chat Bubbles, Deep Full-Codebase Craft & 7×24 Security/Native Hardening
- **3-Style User Chat Bubble System (`prism` / `spine` / `matte`, default `prism`):**
  - Elevated user message bubbles with three first-class styles selectable in Studio Appearance → Craft Drawer, live-previewed in `ThemePreview`, encoded in `oasis1:` share codes (`bs`), and localized across all 13 languages:
    - **Prism Rim (`prism`, default):** Asymmetric chat tail (`4px` bottom-right corner) with a dual-layer `padding-box` / `border-box` 135° optical diagonal corner glint and soft top-right radial highlight that subtly brightens on hover.
    - **Right Spine (`spine`):** Editorial right-anchored bookmark with crisp `3px` right corners and a `2px` dual-tone right vertical accent rail.
    - **Quiet Matte (`matte`):** Clean, borderless uniform matte pill for ultra-minimalists.
  - Decoupled user-bubble rendering from `proseAccent === 'minimal'` so all three styles remain selectable regardless of prose accent density.
- **Theme Engine, Contrast & Host Stage UI Craft (`ansi-palette.ts`, `presets.ts`, `presets-meta.ts`, `token-generator.ts`, `preset-syntax.ts`, `dom-applier.ts`, `shadow-theme.ts`, `command-palette*.tsx`, `composer-stage-input.ts`, `lexical-ops.ts`, `overview-panel*.tsx`, `toast.ts`, `scene-popover-*.ts*`, `footer-hud.tsx`, `native-page.tsx`, `floating-layer.ts`, `audio-voices.ts`, `progress-orb.ts`, `piano-engine.ts`, `living-stage.ts`, `sidebar-session-ops.tsx`):**
  - Fixed P0 Flat-theme Shadow DOM invisible overlay borders (`--oasis-border`, `--oasis-border-soft`, `--oasis-hi-edge` now resolve `--oasis-b2`/`--oasis-b1`/`--oasis-glass-hi` instead of zeroed flat tokens), fixed Light-mode `ansiWhite` / `ansiBrightWhite` & Dark-mode `ansi.black` terminal legibility, fixed `alabaster -> dark` seed leakage, `aperture:dark` button APCA contrast, dark `destructiveForeground` APCA `>= 58`, and brace-aware multiline `@font-face` splitting.
  - Polished Command Palette (live hover+keyboard theme preview with Shadow DOM polarity sync, zero confirm flash, clear `×` button, unified `--oasis-pop-bg`/`--oasis-pop-filter`/motion tokens), Toast (hover pause, 120ms exit, close button, dynamic composer clearance), Scene Popover (sticky header/footer flex layout), Overview panel (60s countdown ticker, top-8 descending tool list, overlay pin isolation), and narrow-pane Footer Cache tab lock.
  - Hardened ambient audio gesture unlock, repeat-key throttle ordering, Lexical `/compact` WeakSet re-entry lock, `prefers-reduced-motion` guards on orb/piano/living-stage/spin animations, `hammerGain` master voice routing, `native-page` retry cleanup, and modal `Escape` propagation while busy.
- **Studio SPA, 13-Locale Polish & Flat CSS (`AtelierCraftDrawer.tsx`, `ThemePreview.tsx`, `AtelierTab.tsx`, `QuotaCard.tsx`, `UsageInsightsDeck.tsx`, `PowerHealthSection.tsx`, `GeneralSettings.tsx`, `AtelierRulesCard.tsx`, `PowerAiCard.tsx`, `PowerAccountsProxySection.tsx`, `StudioNavigation.tsx`, `PetRosterStrip.tsx`, `styles*.ts`, `zh-tw.ts`):**
  - Completed `zh-TW` character/term dictionary (+14 chars, +10 Taiwan terms) and all 13 locales for bubble styles; added `"Show all"` toggle and normalized segment bars in Usage; fixed contradictory burn ETA warning, hidden `updateError` banners, `releaseUrl` HTTPS validation, serialized `GeneralSettings` toggles, rule action switching, AI protocol defaults & Enter submission, custom pet 2-step delete confirm, flat-mode cascade order, and monochrome button hover.
- **Daemon Security, Storage & macOS Native Companion (`proxy-probe.ts`, `proxy-redirect.ts`, `local-html-preview.ts`, `rpc/types.ts`, `wakeup-coordinator.ts`, `ro-sqlite-open.ts`, `oasis-db.ts`, `daemon-loops.ts`, `focus-chronometer.ts`, `rules-engine.ts`, `ssh-remote.ts`, `vault-platform.ts`, `ssh-envelope-vault.ts`, `credential-vault.ts`, `server-info.ts`, `sidecar-http.ts`, `cdp-bridge.ts`, `OasisAudioCompanion.swift`, `OasisDesktopPet*.swift`):**
  - Blocked private/loopback & non-HTTP(S) `verifyUrl` SSRF in `probeProxyConnectivity`, honored explicit `bypass: ''` and fail-closed DNS on proxy redirects, sandboxed XML previews, added ancestor-resolving workspace confinement (`resolveConfinedWorkspaceDir`) & restricted-dir sync guard (`resolveSafeSyncDir`), prevented `WakeupCoordinator` live-worker reaping races, capped `accountRepos` LRU, tightened Sidecar `Host` & `server_info.json` loopback guards, added AES-GCM AAD on SSH envelope vault, and fixed `DarwinKeychainVault` control-char hex decoding.
  - Hardened 7×24 storage & process health: SQLite `PRAGMA journal_size_limit = 8 MiB` + `incrementalVacuum(256)` + `checkpoint('TRUNCATE')`, `ro-sqlite` 128 MiB snapshot cap & WAL-aware `immutable=1` guard, response body cancellation on all HTTP fetchers, in-memory focus/rule map pruning, SSH idle TTL/cap & `SIGKILL` escalation, and per-target CDP backoff.
  - Hardened macOS Swift companion: `SO_SNDTIMEO` + `umask(0o077)` UDS socket security, multi-screen mirror/sleep observers, Low Power / thermal / idle 30fps throttling, idempotent sleep fade, offscreen canvas release under Metal, `strollStartedAt` & cached screen frame fixes, and particle cap enforcement.

## 简体中文

### 三档聊天气泡审美升级、全栈交互打磨与 7×24 安全/存储/原生加固
- **用户聊天气泡三档体系（棱镜折光 / 右锚书签 / 素雅哑光，默认棱镜折光）：**
  - 在 Studio「外观 → 精调抽屉」新增三档用户消息气泡样式，同步接入 `ThemePreview` 实时预览、`oasis1:` 分享码（`bs` 字段）与全部 13 种语言：
    - **棱镜折光（`prism`，默认）：** 不对称右下 `4px` 尾角 + `padding-box`/`border-box` 135° 双层对角光学高光边与右上极轻柔光，悬停自然微亮。
    - **右锚书签（`spine`）：** 右侧 `3px` 利落锚角搭配 `2px` 垂直双色渐变动势竖轨，契合出版物阅读流。
    - **素雅哑光（`matte`）：** 零边框纯平哑光胶囊，满足极致克制偏好。
  - 聊天气泡样式与 `proseAccent === 'minimal'` 解耦，即使选择素雅正文也可自由切换三档气泡。
- **主题引擎、对比度与宿主 Stage UI 精修：**
  - 修复 P0 扁平主题下 Shadow DOM 浮层边框与顶沿高光消失问题（`--oasis-border`/`--oasis-border-soft`/`--oasis-hi-edge` 优先读取 `--oasis-b2`/`--oasis-b1`/`--oasis-glass-hi`）；修复浅色终端 `ansiWhite`/`ansiBrightWhite` 与深色 `ansi.black` 可读性、`alabaster -> dark` 亮色参数泄漏、`aperture:dark` 按钮对比度、暗色 `destructiveForeground` APCA `>= 58` 与多行 `@font-face` 花括号深度拆分。
  - 全面打磨命令面板（悬停与键盘实时预览 + 极性同步 + 确认无闪烁 + 清除按钮 + 统一浮层玻璃与动效变量）、Toast 提示（悬停暂停 / 120ms 退场 / 关闭按钮 / 动态避让输入框）、Quick Controls 粘性头尾布局、Overview 面板（60s 倒计时 / 工具 Top 8 降序排序）及窄侧栏底栏缓存 Tab 不误重置。
  - 修复音频手势解锁、按键连发节流顺序、Lexical `/compact` 防重入锁、全感官 `prefers-reduced-motion` 降动效守卫、`hammerGain` 主声道归并、`native-page` 超时重试清理及忙碌弹窗 `Escape` 阻断。
- **Studio 全页、13 语种与扁平样式精修：**
  - 补齐 `zh-TW` 14 个缺漏繁简字符与 10 项台湾习惯用语及全部 13 语种气泡文案；Usage 面板新增「展开全部」切换与分段比例条归一化；修复 Quota 缺失 ETA 时的矛盾告警、更新错误提示隐藏、`releaseUrl` HTTPS 校验、设置开关串行竞态、规则动作切换、AI 协议默认端点与回车提交、自定义桌宠二次删除确认及扁平模式样式层叠顺序。
- **守护进程安全、7×24 存储稳定性与 macOS 原生伴侣加固：**
  - 封堵代理探测私有地址/非 HTTP(S) SSRF、重定向严格遵循 `bypass: ''` 与 DNS 失败闭环、XML 本地预览补齐沙盒 CSP、新增支持符号链接祖先解析的工作区路径隔离与同步目录敏感路径防护、修复 `WakeupCoordinator` 并发误杀与 `accountRepos` LRU 上限、收紧 Sidecar `Host` 与回环校验、SSH 密钥库补齐 AES-GCM AAD 与 macOS 钥匙串控制字符解码修复。
  - 加固 7×24 长期运行稳定性：SQLite 启用 `journal_size_limit = 8 MiB` + 定期 `TRUNCATE` 检查点与增量 `incrementalVacuum(256)`、`ro-sqlite` 128 MiB 快照上限与 WAL 判定、全量 HTTP 响应体取消释放、内存计时/规则映射定期清理、SSH 连接空闲回收与 `SIGKILL` 兜底及 CDP 分目标指数退避。
  - 加固 macOS 原生 Swift 伴侣：UDS 套接字 `SO_SNDTIMEO` 与 `umask(0o077)`、多屏镜像与息屏监听、低电量/热节流/闲置 30fps 降频、幂等睡眠渐隐、Metal 渲染时释放离屏位图、连续散步启动与屏幕框缓存及落地粒子上限。

## 2.40.4 (2027-01-01)

## English

### Post-Release Adversarial Verification: Zero-Regression Hardening & Craft Polish
- **Stage UI, HUD, Scroll Reserve & Flat Mode Precision (`flat-shell-seam.ts`, `composer-stage*.ts*`, `footer-hud*.ts*`, `footer-market.tsx`, `anchor-registry.ts`, `preset-syntax.ts`, `perimeter-ring.ts`, `thought-cursive.ts`, `typography.ts`, `shiki-harmonizer.ts`):**
  - Guarded `syncStageBottomReserve` against collapsed `0×0` `topAnchorRect` (preventing `+400px` phantom bottom spacers and scroll jumps), removed cross-pane global viewport fallback when `scope` is known, skipped multi-child row/grid containers, verified inner `spacer` attribute and inner-wrapper `paddingBottom`, resolved detached `topStack` in `commitCanvases`, and gated `syncEngines` reserve updates on actual reserve-px changes (zero per-token layout thrash).
  - Restored `!cardVisible` check and review/question takeover selectors in `footer-hud-overlay.ts`, fixed bidirectional Context/Cache popover fallback before `render()`, excluded sibling footer buttons from `getAnchors` so outside clicks dismiss cleanly, checked `fallbackHost?.isConnected` in `footer-market.tsx`, stopped standalone Review/Diff bars from hijacking `findComposerCard()`, lifted Spotlight badge above piano/band (`z-index: 6`) with `--oasis-deck-lift` sync, and restored flat-mode form control borders across all `<input>`/`<select>`/`<textarea>` types.
  - Scoped `characterData` cursive rescans away from large transcript containers, allowed spaces around `/` in Chinese `子代理 / 任务` progress labels, gated `font-synthesis-style: none` on emitted italic `@font-face`, and supported `--shiki-dark/light-font-style` in `shiki-harmonizer`.
- **Telemetry, Quota, Store & Studio SPA (`aggregator.ts`, `UsageInsightsDeck.tsx`, `styles.ts`, `styles-full.ts`, `styles-pet-stage.ts`, `PetWalkStage.tsx`, `PetWake.tsx`, `DesktopPetCard.tsx`, `PianoOptions.tsx`, `AtelierTypographyCard.tsx`, `CacheAdvisorCard.tsx`, `official-quota.ts`, `quota-burn.ts`, `ai-external-preview-session-rpc.ts`, `runtime-actions.ts`, `zh-CN.ts`):**
  - Scoped `TelemetryAggregator` eviction to `(source, dataDir)` (fixing multi-directory Orca/T3/ACP mutual wipe and infinite 15s reparses) and preserved DB watermarks for on-disk aged files so 180-day `inferredDates` retention stays intact.
  - Fixed buffered-tail `avgTps` inflation by deriving vetted stream seconds from `outputTokens / tps` (`avgTps <= peakTps` guaranteed); preserved `source` on non-top-20 `CacheAdvisorCard` rows; fixed single-hub unreported-cascade `session.compact` fallback and returned truthful boolean from `runCompactAction()`; added `b.window` to weekly bucket aging and expired/orphan-anchor guards in `QuotaBurnTracker`; removed dead per-snapshot `account_timeline` query.
  - Switched flat-mode `.oasis-select:not(:focus)` from `background:` shorthand to `background-color:` (restoring dropdown chevrons), fixed narrow-sidecar `.oasis-connection[data-online="true"]` specificity, unified `--pet-scale: 0.84` across portrait/walk/wake/greet/hologram layers, added `dirtyRef` guards to `PianoOptions`/`AtelierTypographyCard` sliders to prevent external config clobbering, and unified the last ZH `词元` label to `Token`.
- **Daemon, Cross-Platform & Native C/Swift (`stage-sync.ts`, `relaunch.ts`, `hook-fallback.mjs`, `hook-json.c`, `update-rollback.ts`, `doctor.ts`, `worker-orchestrator.ts`, `credential-vault.ts`, `OasisAudioCompanion.swift`):**
  - Prevented multi-hub `broadcastEvaluate` fast path from bypassing `sentPoseMap` / `lastExprMap` (eliminating repeated base64 pose broadcasts) and swept stale detached keys.
  - Tightened Linux `restartExisting` to match only the executable token `$2` case-insensitively and upgraded Windows restart to graceful `CloseMainWindow()`, safe per-argument quoting, and env cleanup; recovered nested `toolCall`/`error` objects and `tool_name`/`tool_call_id` in truncated `hook-fallback.mjs` and aligned ACP-first source omission in `hook-json.c`; made `swapStagedPlugin` signal delay cancellable with `AbortController` and `dev === 0` drive-root safety; hardened `doctor.ts` Windows `.cmd` metacharacter checks and DB close on throw, `worker-orchestrator.ts` `onSpawn` try/catch, Linux `XDG_RUNTIME_DIR` D-Bus probe, and Swift `pid > 0` `SIGKILL` guard.

## 简体中文

### 发版后三路终极复核：零回归加固与细节收口
- **宿主 Stage UI、底栏 HUD、滚动预留与扁平模式精修（`flat-shell-seam.ts`、`composer-stage*.ts*`、`footer-hud*.ts*`、`footer-market.tsx`、`anchor-registry.ts`、`preset-syntax.ts`、`perimeter-ring.ts`、`thought-cursive.ts`、`typography.ts`、`shiki-harmonizer.ts`）：**
  - 为 `syncStageBottomReserve` 补齐 `0×0` 折叠锚点保护（根除 +400px 幽灵底空与跳滚）、移除已知分屏时的跨栏全局回退、跳过多子项横排容器并校验内层 `spacer` 与底边距；`syncEngines` 仅在留白高度变更时同步，彻底消除流式逐 token 布局读取。
  - 修复 `footer-hud-overlay` 暂隐恢复漏判 `!cardVisible`、`footer-hud` 弹窗点击底栏其他按钮不关闭及双向回退滞后一帧问题、`footer-market` 断连回退锚点；禁止独立 Review/Diff 栏在无输入框页劫持舞台；将 Spotlight 徽章层级提至 `z-index: 6` 并随 `--oasis-deck-lift` 同步上抬；全面恢复扁平模式所有设置表单控件边框。
  - 限制 `characterData` 连体字重扫避免波及整段大容器，支持中文 `子代理 / 任务` 带空格匹配，仅在真正生成斜体 `@font-face` 时关闭合成斜体，并补齐 Shiki 双主题 `--shiki-dark/light-font-style` 读取。
- **遥测、额度、存储与 Studio 面板（`aggregator.ts`、`UsageInsightsDeck.tsx`、`styles.ts`、`styles-full.ts`、`styles-pet-stage.ts`、`PetWalkStage.tsx`、`PetWake.tsx`、`DesktopPetCard.tsx`、`PianoOptions.tsx`、`AtelierTypographyCard.tsx`、`CacheAdvisorCard.tsx`、`official-quota.ts`、`quota-burn.ts`、`ai-external-preview-session-rpc.ts`、`runtime-actions.ts`、`zh-CN.ts`）：**
  - `TelemetryAggregator` 驱逐严格按 `(source, dataDir)` 隔离（根治多目录 Orca/T3/ACP 互相清空与 15 秒循环重解析），并在磁盘保留旧库时保留数据库水印守护 180 天 `inferredDates` 防复活。
  - `UsageInsightsDeck` 加权 `avgTps` 改由已校验速度反推时长（`outputTokens / spd`），杜绝缓冲尾部刷出导致均值超过峰值；`CacheAdvisorCard` 保留非前 20 会话真实 `source`；`session.compact` 支持单窗口未上报路由时的安全回退并如实返回执行布尔值；修复 `official-quota` 周额度 `window` 老化与 `QuotaBurnTracker` 过期/孤儿锚点；移除无效 `account_timeline` 查询。
  - 扁平模式 `.oasis-select:not(:focus)` 改用 `background-color` 恢复失焦下拉箭头，修复窄侧栏在线指示灯 `padding` 优先级冲突，通过 `--pet-scale: 0.84` 统一窄栏立绘/步行/挥手/全息缩放比例，为滑块增加 `dirtyRef` 杜绝外部配置被旧草稿回滚，并统一最后一处中文 `词元` 为 `Token`。
- **守护进程、跨平台与原生 C/Swift（`stage-sync.ts`、`relaunch.ts`、`hook-fallback.mjs`、`hook-json.c`、`update-rollback.ts`、`doctor.ts`、`worker-orchestrator.ts`、`credential-vault.ts`、`OasisAudioCompanion.swift`）：**
  - 禁止带桌宠姿态图的多 Hub 同步走无校验 `broadcastEvaluate` 快路径并补齐 `lastExprMap` 去重与陈旧键清理；收紧 Linux 重启进程匹配仅限可执行字段 `$2`，升级 Windows 重启为优雅关闭窗口 + 参数安全引号 + 清理临时环境变量；截断版 `hook-fallback.mjs` 恢复 `toolCall`/`error` 对象及 `tool_name`/`tool_call_id` 别名，`hook-json.c` 优先识别 ACP 省略来源；自更新换包升级为 `AbortController` 可取消延时与虚拟卷盘符判定；加固 `doctor.ts` Windows 元字符防护与异常关库、`worker-orchestrator.ts` `onSpawn` 防孤儿进程、Linux `XDG_RUNTIME_DIR` D-Bus 探测与 Swift `pid > 0` 防护。

## 2.40.3 (2027-01-01)

## English

### Full-Stack Adversarial Audit: Security, Telemetry Precision, macOS Native & High-Craft UI Polish
- **Host Stage UI, Popovers, Cursive Ligatures & Theme Craft (`flat-shell-seam.ts`, `composer-obstruction.ts`, `anchor-registry.ts`, `composer-stage*.ts`, `footer-hud*.ts*`, `footer-market.tsx`, `floating-layer.ts`, `thought-cursive.ts`, `shiki-harmonizer.ts`, `band-renderer.ts`, `piano-pointer-controller.ts`, `perimeter-ring.ts`, `preset-syntax.ts`, `css-editorial.ts`, `typography.ts`, `css-compiler.ts`, `scene-popover-*.ts*`):**
  - Hardened `syncStageBottomReserve` for multi-pane scoping, signed negative overlap behind floating composers, row-flex/grid inner spacers, and short-conversation scroll-jump prevention; prevented `composer-obstruction` sibling probe from matching transcript containers; replaced transient Oasis marker checks with real computed scroll-ancestor checks in `findActiveTakeoverCard`; and eliminated tab-hidden scroll jumps and 48ms streaming layout thrash in `composer-stage.tsx`.
  - Fixed Cache/Context popover sparkline scaling (`0..100%` for percentage curves, `NaN`/single-point safety), empty-cache fallback, sibling pill anchor preservation (`getAnchors`, zero flash/teleport), ARIA `tablist` keyboard nav, and hiding `×0` / `0.0 t/s` / misleading `Estimated` footers; fixed `footer-hud-overlay` non-takeover drift, `footer-market` detached anchor safety, and `resolveFooterHudLayout` separator/gap accounting.
  - Added compound `N subagents/tasks running` (EN/ZH) cursive ligature matching, `characterData` mutation handling, and `[data-testid="agent-response"]` exclusion; restored `font-synthesis-style: auto` on cursive fallback fonts; fixed Shiki dual-theme `--shiki-dark` priority; restored Light-Flat queued/takeover left rails, `userBubbleTint: false` opt-out, high-key light bubble contrast, settings input borders, clean Border Beam/Perimeter Ring mutual exclusion, top-rim spotlight badge placement, and `16px` focus-bar edge insets; polished Vibe Band facing and call/reply banter readability.
- **Studio SPA, Telemetry & Quota Accuracy (`CacheAdvisorCard.tsx`, `open-studio.ts`, `ai-external-preview-session-rpc.ts`, `quota-burn.ts`, `official-quota.ts`, `MissionLanesCard.tsx`, `UsageInsightsDeck.tsx`, `anomalies.ts`, `snapshot-builder.ts`, `aggregator.ts`, `oasis-db*.ts`, `App.tsx`, `StudioNavigation.tsx`, `PetStageRig.tsx`, `PetSpecimenVisual.tsx`, `styles*.ts`, `AtelierCraftDrawer.tsx`, `AtelierTypographyCard.tsx`, `PianoOptions.tsx`, `zh-CN.ts`):**
  - Prevented Cache Advisor `/compact` from targeting an unrelated active window (`resolveHubTargetId` now matches `conversationId` first; `session.compact` enforces exact hub match; non-app sessions hide `/compact`/`Fork`).
  - Tolerated ±120s `resetTime` jitter and 100%-full anchor transitions in `QuotaBurnTracker` and aged/expired cached burn ETAs in `OfficialQuotaService.getLatest()`; deduplicated session-owned external workers in `MissionLanesCard`; aligned Studio Usage KPI & Matrix `avgTps` with output-token weighting excluding `compaction`/`checkpoint`; enabled `responseModelFull` routing-shift anomaly detection with account-switch timeline; and pruned stale `scan_watermarks`, `title_cache`, and terminal `external_workers` (with SQL `WHERE status = ?` filtering).
  - Fixed high-contrast checked switch thumb (`var(--oasis-accent-fg)`), translucent theme-harmonized `<select>` chevrons, flat-mode segmented track grounding, Craft Drawer grouping, low-health KPI hero tinting, narrow 360px sidecar header overflow & update dot, collapsible rail toggling, history search click-through, `PetStageRig` capture `load` + CSS-variable responsive scaling, drag-free `useRangeCommit` sliders, and unified ZH `t/s` / `Token` labels.
- **Daemon Security, Cross-Platform Degradation & macOS Native Swift (`rule-webhook.ts`, `worker-orchestrator.ts`, `cli/update.ts`, `credential-vault.ts`, `host-bootstrap.ts`, `cli/doctor.ts`, `plugin-transaction.mjs`, `mcp-server.ts`, `update-rollback.ts`, `update-installer.ts`, `stage-sync.ts`, `hook-fallback.mjs`, `codex-backend.ts`, `relaunch.ts`, `hook-json.c`, `OasisAudioCompanion.swift`, `OasisDesktopPetPortrait.swift`, `OasisDesktopPetLayout.swift`):**
  - Closed IPv6 SSRF bypass (`::/96`, SIIT `::ffff:0:0/96`, full 16-byte parsing) in Reactive Rule webhooks; prevented unhandled rejections in `ExternalWorkerOrchestrator.runWorker`; stopped CLI `update` from reporting success on 130s timeouts or HTTP 5xx; resolved System32 `powershell.exe` across Windows callers; prevented double `finish()` on MCP stdio exit; added signal rollback + `realpath` volume verification to `swapStagedPlugin` and exact-case required-file checks in `update-installer`; removed unverified `stage-sync` broadcast caching; added >512 KiB truncated JSON recovery + ACP parity in `hook-fallback.mjs`, 7 `snake_case` aliases in `hook-json.c`, Node `<22.13` crash guard in `doctor`, D-Bus check in Linux SecretService, quoted Windows `PATH` handling, and cross-platform `restartExisting` in `relaunch.ts`.
  - Hardened macOS `OasisAudioCompanion` (`SIGKILL` escalation for hung `osascript`, full graph rebuild on AirPods route/sample-rate change), `OasisDesktopPetPortrait` (stale-timer & interrupted-seek guards preserving Joi's live portrait), and `OasisDesktopPetLayout` (releasing display/workspace observers when pet is turned off during sleep).

## 简体中文

### 全栈三路深度自查：安全边界、遥测精度、macOS 原生与高定视觉精修
- **宿主 Stage UI、弹窗、连体字与主题打磨（`flat-shell-seam.ts`、`composer-obstruction.ts`、`anchor-registry.ts`、`composer-stage*.ts`、`footer-hud*.ts*`、`footer-market.tsx`、`floating-layer.ts`、`thought-cursive.ts`、`shiki-harmonizer.ts`、`band-renderer.ts`、`piano-pointer-controller.ts`、`perimeter-ring.ts`、`preset-syntax.ts`、`css-editorial.ts`、`typography.ts`、`css-compiler.ts`、`scene-popover-*.ts*`）：**
  - 加固 `syncStageBottomReserve` 多面板归属、悬浮输入框负间距重叠、横排 `flex`/`grid` 内层占位与短对话防跳滚；防 `composer-obstruction` 误判对话滚动区永久隐藏舞台；`findActiveTakeoverCard` 改用真实滚动祖先探测消除原生主题抖动；消除切标签页跳滚与流式 48ms 布局抖动。
  - 修复缓存/上下文弹窗折线图纵轴比例（百分比固定 `0..100%`、过滤 `NaN` 与单点圆点）、空缓存自动回退、兄弟按钮切换无闪烁不瞬移、键盘 `tablist` 导航，隐藏无意义的 `×0`、`0.0 t/s` 与缓存页误显的 `估算`；修复 Overlay HUD 漂移、Market 弹窗断连锚点与分隔线宽度预算。
  - 补齐 `4 subagents/tasks running`（含中文复合态）连体艺术字匹配、`characterData` 监听与 `agent-response` 排除；恢复回退字体斜体合成；修复 Shiki 暗色 `--shiki-dark` 优先级；恢复浅色扁平排队/审批卡左色条、`userBubbleTint: false` 开关、高调浅色气泡层次、设置页输入框边框、Border Beam 与外环互斥、顶部外侧角标与 `16px` 底横杠收口；精修 Vibe Band 角色朝向与双人吐槽分隔排版。
- **Studio 面板、遥测与配额精度（`CacheAdvisorCard.tsx`、`open-studio.ts`、`ai-external-preview-session-rpc.ts`、`quota-burn.ts`、`official-quota.ts`、`MissionLanesCard.tsx`、`UsageInsightsDeck.tsx`、`anomalies.ts`、`snapshot-builder.ts`、`aggregator.ts`、`oasis-db*.ts`、`App.tsx`、`StudioNavigation.tsx`、`PetStageRig.tsx`、`PetSpecimenVisual.tsx`、`styles*.ts`、`AtelierCraftDrawer.tsx`、`AtelierTypographyCard.tsx`、`PianoOptions.tsx`、`zh-CN.ts`）：**
  - 根治 Cache Advisor 点 `/compact` 误压缩其他活跃窗口（优先按 `conversationId` 匹配且 `session.compact` 强制精确命中，非 App 会话隐藏 `/compact`/`Fork`）。
  - `QuotaBurnTracker` 容忍 ±120s `resetTime` 抖动与 100% 满额首降锚点，`getLatest()` 自动扣减并淘汰过期燃尽 ETA；Mission Lanes 去重外部代理；Studio Usage `avgTps` 统一排除 `compaction`/`checkpoint` 并采用输出 Token 加权；路由漂移检测补齐 `responseModelFull` 与切号时间线；30 天留存同步清理 `scan_watermarks`、`title_cache` 与历史 `external_workers`（运行态查询下推 SQL）。
  - 开关选中滑块改用 APCA 对比色 `var(--oasis-accent-fg)`；下拉箭头改为半透明自适应主题墨色；补齐扁平分段底线、Craft Drawer 材质/光学分组、低健康度 KPI 主值警示色、360px 窄侧栏防裁切与更新小红点、侧栏折叠组收起、历史搜索直达、`PetStageRig` 捕获监听与窄栏缩放、滑块防高频写盘，并统一中文 `t/s` 与 `Token`。
- **守护进程安全、跨平台容错与 macOS 原生 Swift（`rule-webhook.ts`、`worker-orchestrator.ts`、`cli/update.ts`、`credential-vault.ts`、`host-bootstrap.ts`、`cli/doctor.ts`、`plugin-transaction.mjs`、`mcp-server.ts`、`update-rollback.ts`、`update-installer.ts`、`stage-sync.ts`、`hook-fallback.mjs`、`codex-backend.ts`、`relaunch.ts`、`hook-json.c`、`OasisAudioCompanion.swift`、`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLayout.swift`）：**
  - 堵死规则 Webhook 的 IPv6 SSRF 绕过（完整 16 字节解析拦截 `::/96` 与 SIIT）；修复外部代理 `runWorker` 未捕获拒绝崩溃；修复 CLI `update` 在超时或 5xx 时误报成功；Windows 全面解析 System32 `powershell.exe` 防 PATH 劫持；修复 MCP 退出双重 `finish()`；自更新换包补齐信号回滚与 `realpath` 同卷校验；修复 `stage-sync` 失败毒化缓存；JS Hook 补齐超 512 KiB 截断回退与 ACP 来源一致，C 探针补齐 7 个 `snake_case` 字段；修复 `doctor` 在低版本 Node 崩溃、Linux 无 D-Bus 误报、Windows 带引号 `PATH` 与全平台重启。
  - 修复 macOS `osascript` 超时无 `SIGKILL` 死锁、AirPods 切采样率强制重建音频图、Joi 全息视频 `seek` 被打断永久降级静态图，以及休眠期间关闭桌宠唤醒后观察者泄漏。

## 2.40.2 (2027-01-01)

## English

### Dedicated Cache Popover, Floating-Stage Anti-Overlap & Second-Round Engineering Polish
- **Dedicated Cache Hit Rate Popover & HUD Layout (`footer-hud-popover.tsx`, `footer-hud-views.tsx`, `footer-hud.tsx`, `footer-hud-styles.ts`):**
  - Clicking the `⚡` Cache Hit Rate button in the Footer HUD now opens a dedicated Cache breakdown panel (instead of opening Context Usage and highlighting the Context button), with an inline `Context | Cache` tab switcher (`role="tablist"`) and independent `data-open` / `aria-expanded` button states.
  - Displays session-average `cacheRead / (cacheRead + freshInput)`, prefix-reuse vs fresh input/output token bars, single-line non-wrapping speed & TTFT telemetry (moving `×compaction` cleanly to the Available row), and `Latest` labels on sparklines so session average (`97%`) and latest-turn rate (`Latest 99%`) never conflict.
- **Floating-Stage Bottom Reserve & Anti-Overlap (`flat-shell-seam.ts`, `composer-stage-styles.ts`, `composer-stage.tsx`, `anchor-registry.ts`, `composer-obstruction.ts`, `band-*.ts`, `piano-engine.ts`):**
  - Added theme-independent dynamic bottom scroll-viewport reserve (`syncStageBottomReserve` via `::after` / `column-reverse ::before` + `scroll-padding-bottom`, subtracting natural gap and existing bottom padding) so the floating Vibe Band / Living Stage no longer overlaps the final transcript message or `N files changed [Review]` bar even without `Queued Messages`.
  - Lifted standalone/sticky host review bars safely (excluding normal-flow scroll items to prevent oscillation), re-rendered idle Vibe Band immediately on width-cap resize, and preserved true concurrent crew count (`Nx`) in Vibe Band captions when narrow/standard composers visually cap visible musicians.
- **Second-Round Hardening (`proxy-redirect.ts`, `update-rollback.ts`, `process-limits.ts`, `*-backend.ts`, `flat-shell-seam.ts`, `css-editorial.ts`, `shiki-harmonizer.ts`, `scene-popover-quick.tsx`, `OasisDesktopPet.swift`, `OasisAudioCompanion.swift`):**
  - Fixed `wrapIncomingMessage` false `PROXY_PREMATURE_CLOSE` on pre-ended `204` / fast completed responses while preserving post-buffer abort rejection; eliminated stale `.evict` TOCTOU via atomic `open('wx')` + rename-reaping + nonce ownership; short-circuited `signalCode` and dead-process `awaitChildTermination` with immediate stdout/stderr stream destruction on abort.
  - Re-observed replaced `firstElementChild` and auto-cleaned detached elements in `bindFeatherEdges`; unified `editorial` flat user bubbles to `border: 0 !important`; skipped `attributes` observation on `document.body` fallback in `shiki-harmonizer`; added `Home`/`End` keyboard navigation to Quick Controls `radiogroup`; eliminated double render / occluded render waste in `OasisDesktopPet.swift`; and hardened `OasisAudioCompanion.swift` teardown generation bumping, stale config-observer guards, and single-rebuild recovery on soundbank reload failure.

## 简体中文

### 缓存命中率专属弹窗、浮空舞台防遮挡与二轮工程细节打磨
- **缓存命中率专属弹窗与 HUD 排版修复（`footer-hud-popover.tsx`、`footer-hud-views.tsx`、`footer-hud.tsx`、`footer-hud-styles.ts`）：**
  - 修复点击底栏 `⚡ 缓存命中率` 时仍弹出上下文占用且高亮上下文按钮的交互 Bug：拆分为 `上下文 | 缓存` 双视图并支持顶部一键切换，两枚按钮拥有独立的激活高亮与无障碍展开状态。
  - 缓存视图清晰展示会话平均缓存复用比（`缓存读取 / 总输入`）、前缀复用 / 新增输入 / 输出分层进度条，并将压缩次数 `×N` 归入可用行，彻底消除统计行折行与折线图标题数值冲突（折线图明确标注「最新」）。
- **浮空舞台底部留白防遮挡与乐队角标同步（`flat-shell-seam.ts`、`composer-stage-styles.ts`、`composer-stage.tsx`、`anchor-registry.ts`、`composer-obstruction.ts`、`band-*.ts`、`piano-engine.ts`）：**
  - 为对话滚动视口动态注入与主题解耦的底部流式留白（`::after` / `column-reverse ::before` + `scroll-padding-bottom`，自动扣除自然间距与原生底边距），在无排队卡片时彻底消除 Vibe Band / 浮空舞台与最后一条回复或 `N files changed [Review]` 栏的重叠。
  - 支持对独立/吸顶 Review 栏自动上抬避让（严格过滤滚动流内节点防抖动）；修复空闲态窗口缩窄不重绘问题，并在宽度限流时保留乐队真实并发人数角标（`Nx`）。
- **二轮深度自查工程加固（`proxy-redirect.ts`、`update-rollback.ts`、`process-limits.ts`、`*-backend.ts`、`flat-shell-seam.ts`、`css-editorial.ts`、`shiki-harmonizer.ts`、`scene-popover-quick.tsx`、`OasisDesktopPet.swift`、`OasisAudioCompanion.swift`）：**
  - 修复 `wrapIncomingMessage` 对已完结 `204` 空响应误报 `PROXY_PREMATURE_CLOSE`；以先 `open('wx')` + 原子重命名回收 + `nonce` 校验消除 `.evict` 清理锁竞态；为外部代理中止补齐 `signalCode` 短路、进程已死免等待与立即销毁 `stdout/stderr` 流。
  - 修复 `bindFeatherEdges` 滚动子节点替换与离线残留；统一 `editorial` 扁平气泡 `border: 0 !important`；降低 `shiki-harmonizer` 退回 `document.body` 时的属性监听开销；为 Quick Controls `radiogroup` 补齐 `Home`/`End` 键；消除 `OasisDesktopPet.swift` 双重渲染与遮挡空绘；加固 `OasisAudioCompanion.swift` 引擎销毁代际递增、旧配置通知防串扰与音色库重载失败重建。

## 2.40.1 (2027-01-01)

## English

### Red-Team Hardening, Aesthetic Regression Fixes & Width-Adaptive Vibe Band
- **Aesthetic & UI Fixes (`shadow-theme.ts`, `css-editorial.ts`, `css-compiler.ts`, `preset-syntax.ts`, `host-css-layers.ts`, `typography.ts`, `studio-theme.ts`, `native-theme-plugin.ts`, `scene-popover-*`, `footer-hud-views.tsx`, `App.tsx`, `styles*.ts`, `band-quips.ts`, `band-physics.ts`, `piano-engine.ts`):**
  - Eliminated `:host` `--oasis-glass-bg` self-shadowing in Shadow DOM (`--oasis-shadow-glass-bg` fallback) so `glassMaterial: "opaque"` and `"subtle"` render faithfully on Quick Controls and Context Breakdown popovers.
  - Restored borderless Flat user message bubbles (`border: 0 !important`, refined dual-tone sheen) and balanced Light-mode bubble tinting; preserved Light-Flat porcelain composer elevation on `:focus-within` even with `perimeterRingEnabled: true` / `focusStyle: "ring"`; removed GPU `mask-image` when scroll containers are unscrollable (`at-top` + `at-bottom`).
  - Added width-adaptive Vibe Band crew capping (`bandMaxMembersForWidth`: 4 / 5 / 6 / 7 / 8 musicians across narrow-to-ultrawide composers) so parallel subagents stay spacious and well-proportioned without crowding.
  - Fixed positive high-key Light card elevation in native zero-CDP themes (`themes/*.json`) and Studio ultra-bright/warm flat light presets; restored roving `tabIndex` + arrow-key navigation and active hover protection on Quick Controls `radiogroup`; made Studio's `+N` arbitrated recovery badge an interactive inline expander; synced Footer HUD compact width budgets with the `10.5px` floor; centered KPI vertical dividers; and added leaf-only themed diff tinting for plain `diff` fences.
- **Security & Process-Boundary Fixes (`os-notify.ts`, `process-limits.ts`, `claude-backend.ts`, `codex-backend.ts`, `companion-adapter-backend.ts`, `worker-orchestrator.ts`, `mcp-server.ts`, `socks5-connect.ts`, `update-rollback.ts`, `proxy-redirect.ts`, `cli/update.ts`, `update-installer.ts`, `update-checker.ts`):**
  - Switched Windows PowerShell toast `stdin` transport to 7-bit Base64 UTF-8 with XML 1.0 control-character stripping, code-point truncation, `windowsHide: true`, and System32 binary resolution (eliminating OEM codepage CJK/emoji mojibake).
  - Fixed Windows `taskkill.exe /T /F` ordering so child trees terminate reliably, added `awaitChildTermination` in external-agent backends so `dispose()` genuinely waits for process exit without spawning shutdown wakeup subprocesses, and made `ThinMcpBridge.close()` async before closing SQLite.
  - Passed explicit proxy TLS `servername` / IP `checkServerIdentity` for plain-HTTP forwarding over HTTPS proxies; serialized stale update-lock eviction with an atomic `.evict` reaper and validated positive integer PIDs; hardened `wrapIncomingMessage` against post-buffer abort empty-body false negatives, uncaught `'error'` windows, and extended credential headers (`ocp-apim-subscription-key`, `x-secret-key`, `x-password`); wired offline CLI `applyPluginUpdate` through configured proxy `fetchFn` and cancelled error response streams.
- **DOM Lifecycle, SQLite Watermark & macOS Native Swift Fixes (`flat-shell-seam.ts`, `runtime.ts`, `dom-applier.ts`, `shiki-harmonizer.ts`, `composer-dom-running.ts`, `composer-stage-input.ts`, `aggregator.ts`, `ro-sqlite.ts`, `conversation-summaries.ts`, `DesktopPetCard.tsx`, `PetStageRig.tsx`, `living-stage.ts`, `native/audio-macos/*.swift`):**
  - Eliminated scroll listener leaks on theme disable / teardown (`featherElsByDoc`), added `ResizeObserver` + rAF coalescing for edge-aware feathering and anchor identity checks for same-geometry pane remounts; observed sibling `[data-testid="artifact-view"]` in `shiki-harmonizer` without full-transcript rescans on plain prose; fixed shallow wrapper recursion in `composer-dom-running`, `hydratedWatermarks` hit rate in `aggregator.ts`, custom `memo` comparison in `DesktopPetCard`, and Living Stage timer re-arming.
  - Unified macOS desktop pet occlusion recovery (`syncOcclusionState`) across `occlusionObserver`, `spaceChangeObserver`, `scheduleSpaceOcclusionRecheck`, and `applyOnMain` so Space switches / wake never leave mouse interactions dead; distinguished Metal `.drawableTimeout` from `.unavailable` (eliminating 2D fallback flashes and double hologram stalls); and tore down/rebuilt `AVAudioEngine` cleanly on 45s deep-idle stop and AirPods/output format changes.

## 简体中文

### 红队全面复核：审美回归修复、乐队宽度自适应上限与工程/原生漏洞清零
- **审美、排版与乐队人数修复（`shadow-theme.ts`、`css-editorial.ts`、`css-compiler.ts`、`preset-syntax.ts`、`host-css-layers.ts`、`typography.ts`、`studio-theme.ts`、`native-theme-plugin.ts`、`scene-popover-*`、`footer-hud-views.tsx`、`App.tsx`、`styles*.ts`、`band-quips.ts`、`band-physics.ts`、`piano-engine.ts`）：**
  - 修复 Shadow DOM `:host` 重声明 `--oasis-glass-bg` 导致的变量自遮蔽（改用 `--oasis-shadow-glass-bg` 兜底），彻底恢复 `opaque` 实色与 `subtle` 轻磨砂在 Quick Controls 和 Context 弹窗中的真实不透明度。
  - 修复扁平无边框用户气泡多出 4 边硬框的问题（`flat` 下严格 `border: 0 !important` + 柔和双色微光）并收敛浅色气泡叠色过重；修复浅色扁平瓷感输入框在聚焦时阴影塌陷；在不可滚动短对话下完全关闭 `mask-image`。
  - 新增 Vibe Band 按画布宽度自适应上限（`bandMaxMembersForWidth`：窄屏 4 人、常规 5–6 人、宽屏 7–8 人），多 subagent 并发时不再拥挤重叠。
  - 补齐 16 套高调浅色原生主题（`themes/*.json`）的正向卡片浮起与 Studio 极浅/暖色扁平浅色层次；为 Quick Controls `radiogroup` 补齐 roving `tabIndex`、方向键切换与选中态 hover 防覆盖；将 Studio 恢复横幅 `+N` 徽标升级为可点击展开按钮；同步 Footer HUD `10.5px` 宽度预算并居中 KPI 竖分隔线。
- **安全与进程边界加固（`os-notify.ts`、`process-limits.ts`、`*-backend.ts`、`worker-orchestrator.ts`、`mcp-server.ts`、`socks5-connect.ts`、`update-rollback.ts`、`proxy-redirect.ts`、`cli/update.ts`、`update-installer.ts`、`update-checker.ts`）：**
  - Windows PowerShell 通知改用 7-bit Base64 UTF-8 经 `stdin` 传参并剥离 XML 1.0 控制字符、按码点截断与 `windowsHide: true`，根治 OEM 代码页中文/emoji 乱码。
  - 修复 Windows `taskkill.exe /T /F` 顺序与外部代理后端 `awaitChildTermination`，使 `dispose()` 真正等待子进程退出且停机期不再发起唤醒子进程；将无头 MCP `ThinMcpBridge.close()` 改为异步等待 `dispose()` 后再关闭 SQLite。
  - 修复经 HTTPS 代理转发明文 HTTP 时的代理 TLS 证书主机名/IP 校验；以原子 `.evict` 清理锁消除更新锁过期与 `ENOENT` TOCTOU 竞态；加固 `wrapIncomingMessage` 缓冲后中止检测、错误事件兜底与扩展凭据头剥离；补齐离线 CLI 更新代理 `fetchFn` 与错误响应流释放。
- **DOM 生命周期、SQLite 水印与 macOS 原生修复（`flat-shell-seam.ts`、`runtime.ts`、`dom-applier.ts`、`shiki-harmonizer.ts`、`composer-dom-running.ts`、`composer-stage-input.ts`、`aggregator.ts`、`ro-sqlite.ts`、`conversation-summaries.ts`、`DesktopPetCard.tsx`、`PetStageRig.tsx`、`living-stage.ts`、`native/audio-macos/*.swift`）：**
  - 根治关闭主题/卸载时的滚动监听器泄漏（`featherElsByDoc`），补齐 `ResizeObserver` + rAF 合并与同几何换会话锚点重标；修复 `shiki-harmonizer` 右栏 Artifact 着墨与纯文本流式误扫；修复浅层包裹任务条递归、`aggregator` 水印缓存命中率（`hydratedWatermarks`）、`DesktopPetCard` 自定义 `memo` 比较及 Living Stage 空闲定时器重激活。
  - 统一 macOS 桌宠遮挡状态恢复（`syncOcclusionState`），彻底根治切 Space / 休眠唤醒后鼠标点击拖拽失效；区分 Metal `.drawableTimeout` 与 `.unavailable` 消除 2D CPU 降级闪烁与全息双卡顿；静音 45s 释放与 AirPods 切设备后自动安全重建 `AVAudioEngine`。

## 2.40.0 (2026-12-31)

## English

### Deep-Research Engineering Hardening, Runtime Perf & High-Craft Aesthetic Polish
- **Security & Process Boundary Hardening (`os-notify.ts`, `proxy-helper.ts`, `proxy-redirect.ts`, `socks5-connect.ts`, `proxy-probe.ts`, `update-installer.ts`, `update-rollback.ts`, `worker-orchestrator.ts`, `process-limits.ts`):**
  - Replaced Windows PowerShell `-Command` toast string interpolation with a static UTF-16LE `-EncodedCommand` script reading untrusted title/body via `stdin` (eliminating Unicode `’` U+2019 curly-quote breakout and escaping XML inside PowerShell).
  - Forwarded `redirect: 'manual'` through `createProxyUpdateFetch` (preserving per-hop GitHub allowlist checks behind proxies), bounded `SHA256SUMS` fetches to `64 KiB`, expanded cross-origin redirect header stripping to `x-api-key` / `x-goog-api-key` / `x-sidecar-token` / `*(api_key|token|secret)`, rejected prematurely closed proxy streams with `PROXY_PREMATURE_CLOSE`, and added target IP SAN `checkServerIdentity` for IP-literal HTTPS connections through proxies.
  - Upgraded `acquireUpdateLock` to atomic hardlink publication with `{ pid, nonce, tsMs }` ownership verification (plus `wx` fallback on non-hardlink filesystems), made `ExternalWorkerOrchestrator.dispose()` async so in-flight workers settle before SQLite closes, and added Windows `taskkill /PID ... /T /F` child-tree escalation.
- **Main-Thread, SQLite & macOS Native Idle Power (`ro-sqlite.ts`, `conversation-summaries.ts`, `aggregator.ts`, `oasis-db.ts`, `composer-dom-running.ts`, `shiki-harmonizer.ts`, `flat-shell-seam.ts`, `composer-stage-input.ts`, `PetStageRig.tsx`, `DesktopPetCard.tsx`, `living-stage.ts`, `native/audio-macos/*.swift`):**
  - Switched `ro-sqlite.ts` `gen_metadata` and `steps` scans to streaming `.iterate()` (cutting 700 MB DB heap spikes and speeding up decoding by ~28×) while re-scanning indexed `step_type = 23` checkpoints before `stepFloor` so in-place compaction updates are never missed in delta mode; cached merged `conversation_summaries` by reference and batched `scan_watermarks` stamp loads (`listScanWatermarkStamps`) + single-pass DB/WAL `statSync`.
  - Replaced full-transcript `querySelectorAll` in `detectComposerRunningTaskCount` with bounded composer-ancestor sibling pruning, added root+scheme early-exit and incremental `.shiki`-only MutationObserver scanning in `shiki-harmonizer.ts`, dropped the 250ms steady-state rescan TTL in `flat-shell-seam.ts`, gated keydown yield checks to popup-trigger keys, capped settled Studio `PetStageRig` to 30fps, memoized `DesktopPetCard`, and gated idle Living Stage `socialTimer`.
  - Cached static `PetArtCache` asset roots & 30s bundled-asset rechecks in macOS Swift (eliminating 120 Hz main-thread `ProcessInfo.environment` / symlink resolution), enabled `allowsNextDrawableTimeout = true`, paused global mouse monitors while occluded, guarded redundant `setHoverZoneEnabled`, and added a 45s second-stage `AVAudioEngine.stop()` to release CoreAudio HAL / AirPods on extended silence.
- **High-Craft Elevation, Zero-CDP Native Parity, Typography & UI Refinement (`studio-theme.ts`, `native-theme-plugin.ts`, `preset-syntax.ts`, `css-compiler.ts`, `css-editorial.ts`, `host-css-layers.ts`, `typography.ts`, `typography-presets.ts`, `shadow-theme.ts`, `scene-popover-*`, `footer-hud-styles.ts`, `AtelierTab.tsx`, `App.tsx`, `styles-*.ts`):**
  - Fixed Studio Light-mode high-key elevation inversion so cards lift positively above canvas across all 23 light presets (`s3` over `s2` in layered mode; upward `#fff 68%` porcelain lift in flat light mode), and upgraded zero-CDP native themes (`themes/*.json`) with surface-tinted OKLCH borders, flat-preset monolithic sidebar parity, and AA contrast-guarded syntax palettes.
  - Preserved rich dual-tone `proseAccent: 'balanced'` optics while unifying rounded user-message bubbles with a subtle dual-tone sheen, preserved Light-Flat porcelain composer elevation across all `focusStyle` modes, added edge-aware `data-oasis-at-top` / `data-oasis-at-bottom` scroll feathering so top/bottom lines stay 100% crisp, stopped `.diff-add`/`.diff-del` from overwriting syntax colors, and expanded `prefers-reduced-motion: reduce` globally.
  - Switched code shaping from `optimizeLegibility` to `auto` (`optimizeSpeed` for `.xterm` / `.monaco-editor`), restored `font-synthesis-weight: auto`, prevented bogus italic `@font-face` emission for non-italic monospace families, split CJK italic `@font-face` weights into `300 400` and `500 700`, unified Shadow DOM glass/motion tokens, upgraded Quick Controls polarity to an explicit `Auto | Light | Dark` radiogroup, raised the Footer HUD font floor to `>= 10.5px`, matched Studio's typography specimen to `s1`, added a boot skeleton & `1px` KPI bay dividers, and arbitrated concurrent recovery banners into a single prioritized strip.

## 简体中文

### 深度调研全栈工程加固、运行时性能飞跃与高定审美精修
- **安全与进程边界加固（`os-notify.ts`、`proxy-helper.ts`、`proxy-redirect.ts`、`socks5-connect.ts`、`proxy-probe.ts`、`update-installer.ts`、`update-rollback.ts`、`worker-orchestrator.ts`、`process-limits.ts`）：**
  - Windows 通知改用静态 UTF-16LE `-EncodedCommand` 并经由 `stdin` 传入标题与正文，彻底消除 Unicode 弯引号（`’` U+2019）转义逃逸并在 PowerShell 内部执行 XML 安全转义。
  - 修复 `createProxyUpdateFetch` 透传 `redirect: 'manual'` 保护代理下的逐跳 GitHub 白名单校验，为 `SHA256SUMS` 校验增加 `64 KiB` 上限，扩展跨源重定向剥离 `x-api-key` / `x-goog-api-key` / `x-sidecar-token` / `*(api_key|token|secret)`，在代理流提前断开时拒绝并抛出 `PROXY_PREMATURE_CLOSE`，并为 IP 字面量 HTTPS 代理补齐目标 IP SAN `checkServerIdentity`。
  - 升级 `acquireUpdateLock` 为原子硬链接锁 + `{ pid, nonce, tsMs }` 所有权校验（不支持硬链接的文件系统自动回退 `wx`），将 `ExternalWorkerOrchestrator.dispose()` 改为异步等待在途任务收尾后再关闭 SQLite，并补齐 Windows `taskkill /PID ... /T /F` 子进程树终止。
- **主线程、SQLite 流式扫描与 macOS 原生待机省电（`ro-sqlite.ts`、`conversation-summaries.ts`、`aggregator.ts`、`oasis-db.ts`、`composer-dom-running.ts`、`shiki-harmonizer.ts`、`flat-shell-seam.ts`、`composer-stage-input.ts`、`PetStageRig.tsx`、`DesktopPetCard.tsx`、`living-stage.ts`、`native/audio-macos/*.swift`）：**
  - `ro-sqlite.ts` 全量与增量读取切换至 `.iterate()` 流式迭代（消除 700 MB 库 `264 MB` BLOB 堆尖峰并提速约 28 倍），增量模式补扫索引化 `step_type = 23` 防止历史压缩更新漏检；`conversation-summaries.ts` 缓存合并 `Map` 引用，`aggregator.ts` 改为单次批量水印查询（`listScanWatermarkStamps`）与单次 DB/WAL `statSync`。
  - `detectComposerRunningTaskCount` 改用输入框祖先兄弟剪枝遍历（跳过长对话正文子树），`shiki-harmonizer.ts` 增加同根同极性早退与 `.shiki` 定向增量监听，`flat-shell-seam.ts` 移除稳态 250ms 重扫 TTL，按键避让仅响应浮层触发键，Studio `PetStageRig` 稳态封顶 30fps、`DesktopPetCard` 引入 `memo`、Living Stage 社交定时器接入活跃窗口门控。
  - macOS 原生端静态缓存 `PetArtCache` 资产根目录并将内置素材重检拉长至 30s（消除 120 Hz 主线程环境变量拷贝与符号链接解析），开启 `allowsNextDrawableTimeout = true`，窗口遮挡时自动暂停全局鼠标监听，并在静音 45s 后二级 `AVAudioEngine.stop()` 彻底释放 CoreAudio HAL 与 AirPods 音频通道。
- **正向浅色景深、零 CDP 原生主题齐平、排版精进与界面减噪精修（`studio-theme.ts`、`native-theme-plugin.ts`、`preset-syntax.ts`、`css-compiler.ts`、`css-editorial.ts`、`host-css-layers.ts`、`typography.ts`、`typography-presets.ts`、`shadow-theme.ts`、`scene-popover-*`、`footer-hud-styles.ts`、`AtelierTab.tsx`、`App.tsx`、`styles-*.ts`）：**
  - 修复全部 23 套浅色主题在 Studio 中的高调明度倒挂（分层模式 `s3` 卡片干净浮于 `s2` 画布之上，扁平浅色改用 `#fff 68%` 瓷白正向托起），同步升级零 CDP 原生主题包（`themes/*.json`）支持 OKLCH 表面染色边框、扁平主题侧栏一体化与语法 AA 对比度护栏。
  - 保留 `proseAccent: 'balanced'` 丰润的双色光学层次与呼吸感，同时将用户气泡升级为完整圆角 + 轻盈双色光学光泽；全模式保持浅色扁平瓷感输入底座、新增滚边感知 `data-oasis-at-top` / `data-oasis-at-bottom` 羽化避免首末行发虚、移除 `.diff-add`/`.diff-del` 对代码语法高亮色的破坏性覆写，并全面补全 `prefers-reduced-motion: reduce`。
  - 代码排版由 `optimizeLegibility` 切换为 `auto`（`.xterm` / `.monaco-editor` 使用 `optimizeSpeed`），恢复 `font-synthesis-weight: auto`，杜绝为无斜体等宽字体生成无效 `@font-face`，拆分中文斜体 `300 400` / `500 700` 字重；统一 Shadow DOM 玻璃与动效令牌，Quick Controls 明暗模式升级为三段式 `Auto | Light | Dark` 单选组，底栏 HUD 字号全面提升至 `>= 10.5px`，Studio 排版样本对齐 `s1` 主画布、补齐启动骨架屏与 `1px` KPI 分隔线，并将并发恢复横幅仲裁为单条优先级提示。

## 2.39.2 (2026-12-31)

## English

### Nested Queued-Card Unwrapping, Lift-Aware Band Floor & Rare 26s Organic Band Swap
- **Downward Unwrapping of Queued Messages inside `[data-testid="agent-input-box"]` (`anchor-registry.ts`, `composer-stage.tsx`):**
  - Fixed the Perimeter Ring still boxing `Queued Messages` together with `Ask anything` in Antigravity's real DOM where `[data-testid="agent-input-box"]` wraps BOTH `[data-testid="queued-messages-card"]` and the inner `.surface-composer-card`: added `unwrapStackCard()` in `AnchorRegistry` so `findRawComposerCard()` peels down to the inner `.surface-composer-card` (or climbs cleanly from `[contenteditable="true"]` below the shared ancestor with `queued-messages-card`).
  - Now the Perimeter Ring strictly wraps only the lower `Ask anything` composer card (never colliding with `Queued Messages`'s left blue vertical bar), while `findComposerTopStackCard()` lifts Vibe Band cleanly above `Queued Messages` and restores the subtle hairline stage floor (`ringActive: showRing && lastLiftPx === 0`) whenever lifted (`liftPx > 0`).
- **Graceful Occasional Band Swap & Single-Beat AI Groove (`band-physics.ts`):**
  - Added an independent `26s` `swapCooldownMs` so Vibe Band keeps calm, stable seating while still allowing a rare organic position swap once every `~26–30s` (with `triggerHookEvent` remaining swap-free and manual clicks unchanged).
  - Suppressed redundant `onPulse('token')` `hit()` bounces while `aiWorking` is already driving the smooth `jamPeriodMs` groove, eliminating double-beat hopping during fast streaming.

## 简体中文

### 嵌套排队卡片向下剥离、抬升态舞台底线与 26 秒低频优雅换位
- **彻底剥离嵌套在 `[data-testid="agent-input-box"]` 内的排队卡片（`anchor-registry.ts`、`composer-stage.tsx`）：**
  - 根治 Antigravity 真实 DOM 中 `[data-testid="agent-input-box"]` 同时包裹 `[data-testid="queued-messages-card"]` 与内部 `.surface-composer-card` 导致外环仍将排队区和输入框框在一起的问题：在 `AnchorRegistry` 新增 `unwrapStackCard()`，自动向下剥离定位到纯正的内部输入子容器（优先匹配不含排队卡片且含编辑器的 `.surface-composer-card`，兜底从编辑器向上爬至排队卡片共同父节点之下）。
  - 现在发光外环严格只包裹下半截 `Ask anything` 输入框（彻底消除与 `Queued Messages` 左侧蓝竖条的直角冲突），Vibe Band 经由 `findComposerTopStackCard()` 稳稳抬升至排队卡片顶边之上，并在抬升态（`lastLiftPx > 0`）自动恢复乐队脚底的细腻渐变舞台线（`ringActive: showRing && lastLiftPx === 0`）。
- **低频优雅换位 & 单节拍流式演奏（`band-physics.ts`）：**
  - 为 Vibe Band 新增独立的 `26s` `swapCooldownMs`，既保持大部分时间站位稳重，又允许每 `~26–30s` 偶发一次灵动换位（工具 Hook 依旧不触发换位，手动点击不受影响）。
  - 在 `aiWorking` 期间不再由 `onPulse('token')` 额外叠加 `hit()` 弹跳，彻底消除高速流式输出时的双节拍叠加蹦跳。

## 2.39.1 (2026-12-31)

## English

### Perimeter Ring Restraint, Soft Corners, Queue Shell Guard & Calm Vibe Band Polish
- **Perimeter Ring Restraint, Rounded Corners & Queued-Message Isolation (`perimeter-ring.ts`, `composer-stage.tsx`, `anchor-registry.ts`):**
  - Tightened `flat`-mode Perimeter Ring stillness: unfocused `idle` and `waiting` states now fade cleanly to `opacity: 0` regardless of `speed-tier`, while `data-hide-comet="1"` hides the top-edge comet orb whenever an active stage visualizer occupies the top edge (preventing glare rolling under the Vibe Band musicians' feet; spotlight hover still reveals it).
  - Restored soft composer corner radii in `composer-stage.tsx` by resolving `.surface-composer-card` first with an `>= 8px` minimum and `14px` fallback when an outer wrapper reports `0px` (eliminating `4px` sharp corners).
  - Guarded `findComposerOuterShell()` and `findRawComposerCard()` in `anchor-registry.ts` against climbing into any shared parent wrapping `[data-testid="queued-messages-card"]`, `[data-testid="interaction-takeover-card"]`, or `[data-testid="side-question-panel"]` (even when `topExtra <= 68px`), and routed `onYieldCheck` through `findComposerTopStackCard() ?? base` so the ring strictly wraps only the real `Ask anything` composer.
- **Calm, Dignified Vibe Band Choreography, Zero Overlap & Clean Top Edge (`band-physics.ts`, `band-quips.ts`, `band-renderer.ts`, `piano-engine.ts`):**
  - Capped high-TPS `bandTempoMul` to a smooth `1.58x` (`jamPeriodMs >= 225ms`) instead of manic `2.6x` (`136ms`), raised `interactCooldownMs` to `3.8s–5.2s`, removed duplicate `onPulse('token')` choreography triggers, made `triggerHookEvent` respect `interactCooldownMs`, and disabled automatic seating `swap` so musicians stay gracefully grounded even at `200–300 t/s`.
  - Widened `duet` (`0.058`) and `highfive` (`0.052`) separation so musicians never clip into the drum kit, removed misleading `[object Object]` and `NaN !== NaN` quips from EN/ZH/ZH-TW (while raising `bubbleCooldownMs` to `22s` for generous negative space), hid Vibe Band's duplicate bottom floor gradient line when `ringActive` is true, and softened vertical EQ bars (`1.25px`, lower height/alpha) for a refined top-edge horizon.

## 简体中文

### 输入框外环克制精修、排队壳体隔离与 Vibe Band 优雅降频降噪
- **外环静息克制、柔和圆角与排队区彻底隔离（`perimeter-ring.ts`、`composer-stage.tsx`、`anchor-registry.ts`）：**
  - 扁平模式下未聚焦的 `idle` 与 `waiting` 态不再受高速 `speed-tier` 豁免、静默淡出至 `opacity: 0`；顶部存在舞台动效时通过 `data-hide-comet="1"` 隐藏顶边游动光点，彻底消除光球在小人脚底来回滚动的视觉干扰（悬停 Context 聚光仍保留）。
  - `composer-stage.tsx` 优先读取 `.surface-composer-card` 圆角并恢复 `>= 8px` 下限与 `14px` 柔和兜底，修复 `v2.39.0` 挂到 `0px` 外壳时退化为 `4px` 尖角的问题。
  - 加固 `anchor-registry.ts` 中 `findComposerOuterShell()` 与 `findRawComposerCard()`，禁止向上爬入包含 `[data-testid="queued-messages-card"]` / 接管卡片的共同父容器（即便 `topExtra <= 68px`），并修正 `onYieldCheck` 使用 `topStack ?? base`，彻底杜绝外环把 `Queued Messages` 与输入框一起框成大方框。
- **Vibe Band 优雅降频、防穿模与顶边去重影（`band-physics.ts`、`band-quips.ts`、`band-renderer.ts`、`piano-engine.ts`）：**
  - 将高速模型下的 `bandTempoMul` 上限由狂飙 `2.6x`（`136ms`）优雅收敛至 `1.58x`（`jamPeriodMs >= 225ms`），互动冷却 `interactCooldownMs` 提升至 `3.8–5.2s`，移除 `token` 脉冲重复编舞、让 `triggerHookEvent` 遵守冷却且不再自动 `swap` 乱换站位。
  - 拉宽 `duet`（`0.058`）与 `highfive`（`0.052`）间距彻底解决与架子鼓穿模重叠；从三语台词库移除易误认为渲染报错的 `[object Object]` 与 `NaN !== NaN` 并将气泡冷却拉长至 `22s` 恢复留白；外环启用时隐藏 Band 自身底部渐变线消除双线重影，同时大幅柔化 EQ 竖条高度与透明度。

## 2.39.0 (2026-12-31)

## English

### Deep Self-Audit Polish — Queued-Message Ring & Vibe Band Fix, APFS CoW Large-DB Telemetry, 0% Idle Studio GPU & Full-Stack Hardening
- **Composer Ring, Vibe Band & Living Stage Alignment (`anchor-registry.ts`, `composer-stage.tsx`, `composer-stage-styles.ts`, `composer-obstruction.ts`, `band-renderer.ts`, `living-stage-dom.ts`):**
  - Fixed the Perimeter Ring & Border Beam being hijacked onto `Queued Messages` (`[data-testid="queued-messages-card"]`) while leaving the actual `Ask anything` composer box bare: `findComposerCard()` now stays anchored to the real composer whenever visible, while `findComposerTopStackCard()` lifts ONLY the Vibe Band / top deck (`--oasis-deck-lift`) cleanly above stacked queue banners.
  - Added `.oasis-shadow-root { width: 100%; height: 100%; }` so `.oasis-stage-shell` and `.oasis-ring-wrap` never collapse to `0px`, fixed flat-mode `borderTopLeftRadius: 0` falling back to `16px` (`Math.max(tl, tr)`), stopped yielding from dimming `.oasis-ring-wrap`, and gated `data-oasis-ring="1"` strictly on real composer attachment.
  - Eliminated the stray floating cyan `ProgressOrb` artifact stacked at `-52px..-92px` above 56px full-stage visualizers (`band` & extra stages), exempted `[data-instrument]` actors from `scaleX(-1)` mirroring, constrained Vibe Band Matrix rain below the caption lane (`cy >= 16`), grounded musicians (`floorY = h - 1.5`), and kept captions inside borderless edge fades.
- **Large-DB Live Telemetry, 800× Faster Delta-Scan & Zero `≡ —` Recovery (`ro-sqlite-open.ts`, `ro-sqlite.ts`, `aggregator.ts`, `host-fiber.ts`, `stage-sync.ts`, `stage-injector.ts`, `footer-hud.tsx`, `cdp-bridge.ts`, `cdp-reload.ts`, `scope-bridge.ts`):**
  - Added zero-byte O(1) APFS/CoW reflink staging (native `/bin/cp -c --` on macOS — bypassing libuv's `ENOSYS` on `COPYFILE_FICLONE_FORCE` to clone a 700 MB DB in ~2ms — plus Linux `COPYFILE_FICLONE_FORCE` and consistency-checked `immutable=1` fallback) and indexed SQLite delta-scanning (`WHERE idx >= ?` for `>512`-step sessions, cutting repeat 700 MB WAL rescans from ~2.9s to `<4ms` — an 800× speedup).
  - Removed the blind `[data-cascade-id]` descendant scan that let subagent step cards hijack the active conversation ID, prioritized `findHostOverviewProvider()?.cascadeId` + user-step fibers in `resolveActiveConversationId()`, mapped subagent IDs to their parent conversation in `stage-sync.ts`, required `conversationIndex.has(idxKey)` on watermark fast-paths, pre-hydrated cached `quota`/`market` on cold Hub attach, refused to poison `lastExprMap` on failed CDP evals, and hid dead `≡ —` context pills when other HUD telemetry is visible and token counts are empty.
  - Added per-instance `stageToken` fencing across `buildStageInjectionSource`, `disposeAttachedTarget`, and `teardownScopeBridge` so a shutting-down daemon can never tear down its successor's `__OasisStage` or scope hooks.
- **Studio GPU Efficiency, Sidecar Layout, macOS Pet Headroom & CLI/MCP Hardening (`PetStageRig.tsx`, `PetSpecimenVisual.tsx`, `styles-full.ts`, `overview-panel-views.tsx`, `shiki-harmonizer.ts`, `OasisDesktopPet*.swift`, `pet-quips-micro-studio.ts`, `mcp-*.ts`, `update.ts`, `commands-theme.ts`, `AtelierTypographyCard.tsx`):**
  - Fixed a continuous 60fps WebGL2 `requestAnimationFrame` idle leak in Studio `PetStageRig` (separating blink/talk repaints from `IDLE_AWAKE_MS` extensions) + added late `blink`/`talk` image `load` repaints and `img.talk` CSS `clipPath` pairing in `PetSpecimenVisual.tsx`.
  - Hid `.oasis-nav-group` in wide Sidecar layouts (`>=750px`), fixed right-sidebar `.oasis-ov-tog` ellipsis truncation & flat-mode hairline divider, and fixed `shiki-harmonizer.ts` reading live `isDark` on polarity switches.
  - Calibrated macOS Desktop Pet pill headroom (`OasisDesktopPetCanvas.swift`) with resting `vMin`, `greet`/`walk` clip lift, and hop lift so Gemini's cat ears and tall portraits never collide behind the market pill while keeping Rocky's pill snug; gated HEVC `needsHighRate` on `lastIdleBuffer != nil`; gave all 4 AI companions distinct `dizzyRecover` recovery lines & per-character `hem` / directional `scroll` quips.
  - Hardened `/api/compact` & `/_sidecar/send-message` (`ok: dispatched`), `HEAD` empty bodies, MCP App card quota/focus/unpriced-cost states, Studio `applyUpdate` (130s) & `sync.*` (65s) RPC timeouts, CLI `update` single-flight fallback + lazy proxy, and `AtelierTypographyCard` / CLI font-import & `headings on` behavior.

## 简体中文

### 深度自查与全栈精修 — 排队外环错位、超大对话库 APFS 瞬时快照、Studio 零空闲 GPU 消耗与视觉加固
- **排队外环错位、Vibe Band 与浮动光球根治（`anchor-registry.ts`、`composer-stage.tsx`、`composer-stage-styles.ts`、`composer-obstruction.ts`、`band-renderer.ts`、`living-stage-dom.ts`）：**
  - 修复消息排队时发光外环（Perimeter Ring）与流光错误套在 `Queued Messages` 卡片上、导致下方 `Ask anything` 输入框裸露的问题：`findComposerCard()` 始终锁定真实输入框，新增 `findComposerTopStackCard()` 仅将 Vibe Band 顶栏按 `--oasis-deck-lift` 优雅抬升至排队卡片上方。
  - 补齐 `.oasis-shadow-root { width: 100%; height: 100%; }` 防止舞台壳体高度塌陷为 `0px`，修复扁平模式 `borderTopLeftRadius: 0` 回退成 `16px` 大圆角的问题，取消顶栏避让时对输入框外环的压暗，并仅在真实输入框挂环时写入 `data-oasis-ring="1"`。
  - 消除默认 `studio` 模式下 `ProgressOrb` 悬浮在 56px Vibe Band 上方 `-52px..-92px` 造成的孤立青色竖条伪影，豁免 `[data-instrument]` 的 `scaleX(-1)` 水平翻转，限制矩阵雨在字幕下方（`cy >= 16`）下落、让小人稳稳踩在边框上（`floorY = h - 1.5`）并收窄边缘羽化防字幕裁切。
- **超大对话库实时遥测、800× 索引增量扫描与消除 `≡ —` 断档（`ro-sqlite-open.ts`、`ro-sqlite.ts`、`aggregator.ts`、`host-fiber.ts`、`stage-sync.ts`、`stage-injector.ts`、`footer-hud.tsx`、`cdp-bridge.ts`、`cdp-reload.ts`、`scope-bridge.ts`）：**
  - 在 `openStrictZeroWriteDb` 引入原生零字节瞬时快照（macOS 采用 `/bin/cp -c --` 绕过 libuv `COPYFILE_FICLONE_FORCE` 的 `ENOSYS`，2 ms 克隆 700 MB 活跃库；Linux 采用 `COPYFILE_FICLONE_FORCE`，并配一致性校验的 `immutable=1` 兜底），并在 `ro-sqlite.ts` 对超过 512 步的长会话启用 `WHERE idx >= ?` 主键增量扫描，将 700 MB 会话每轮 WAL 重扫从 ~2.9 秒降至 `<4 ms`（**800× 加速**），彻底消除事件循环卡顿与 `STAGE_BUDGET_EXCEEDED` 断档。
  - 移除盲目扫描后代 `[data-cascade-id]` 的逻辑防止子代理卡片劫持主会话 ID，优先读取 `findHostOverviewProvider()?.cascadeId` 与用户步骤 Fiber，在 `stage-sync.ts` 自动将子代理回溯至父会话、冷挂载预填缓存配额/行情、仅在 CDP 求值真正成功时更新 `lastExprMap`，并在已有其他遥测且无真实 Token 时收起空洞的 `≡ —` 占位胶囊。
  - 为 `buildStageInjectionSource`、`disposeAttachedTarget` 与 `teardownScopeBridge` 全链路加入 `stageToken` 隔离令牌，彻底杜绝旧守护进程退出时误拆新进程 Stage UI 或 scope hooks 的竞态。
- **Studio 零空闲 GPU、宽屏 Sidecar、桌面伴侣防遮挡与全链路细节（`PetStageRig.tsx`、`PetSpecimenVisual.tsx`、`styles-full.ts`、`overview-panel-views.tsx`、`shiki-harmonizer.ts`、`OasisDesktopPet*.swift`、`pet-quips-micro-studio.ts`、`mcp-*.ts`、`update.ts`、`commands-theme.ts`、`AtelierTypographyCard.tsx`）：**
  - 修复 Studio `PetStageRig` 空闲时因自然眨眼重置计时器导致的常驻 60fps WebGL2 泄漏，补齐 `blink`/`talk` 晚加载重绘与非 WebGL2 降级 `img.talk` 反向 `clipPath` 裁剪。
  - 修复宽屏 Sidecar（`>=750px`）顶栏泄漏 `.oasis-nav-group`、右侧栏 `5h Quota / 7d Q...` 截断与扁平模式分割线消失，以及 `shiki-harmonizer.ts` 明暗切换后 `isDark` 闭包过期问题。
  - 按立绘实际头顶高度（`vMin`）及 `greet`/`walk` 缩放和跳跃抬升校准 macOS 桌面伴侣顶部胶囊锚点，彻底避免 Gemini 猫耳等高挑立绘撞上 `● 1,648` 行情胶囊且让 Rocky 胶囊更贴合；阻断 HEVC 加载期 120Hz 空转；为 4 位 AI 伴侣补齐专属 `dizzyRecover` 恢复台词、独立衣摆与双向滚轮台词。
  - 统一修复 `/api/compact` 与 `/_sidecar/send-message` 误报 `ok: true`、`HEAD` 响应体冗余、MCP App 切场景丢配额与未计费成本显示、热更新/WebDAV 超时对齐、CLI `update` 防重入并发与延迟代理初始化，以及字体导入清空与 `headings on` 自动生效。

## 2.38.1 (2026-12-31)

## English

### Pixel-Calibrated AI Hit Zones, Grok Dual-Expression Split Precision & Crisp Metal/WebGL2 Feathering
- **Exact 640×640 Prop Hit-Zone Calibration (`OasisDesktopPetZones.swift`, `pet-quips-micro-studio.ts`, `plugin/assets/pet/claude/companion.json`):**
  - Recalibrated all 4 AI companion prop zones identically across macOS Swift and Studio TS against actual `idle.webp` pixels: `claude` Clawd plushie (`u: 0.43..0.60, v: 0.27..0.42`), `chatgpt` upper-left emerald orb (`u: 0.22..0.36, v: 0.14..0.26`, checked before `head`), `grok` right-side red panda (`u: 0.52..0.67, v: 0.27..0.53`, prioritized ahead of `earR` so the panda's ear/shades never misfire as twin-tail while eliminating left-belt false hits), and `gemini` left floating star prism (`u: 0.28..0.42, v: 0.19..0.31`, removing right-hair false hits).
  - Restored ChatGPT's top crown `head` gap between horns (`earL: u < 0.40`, `earR: 0.46..0.56`), tightened ChatGPT's dragon tail box (`v: 0.47..0.66` + root `u >= 0.49, v: 0.57..0.65`), unified `.hem` (`v >= 0.62`) across all 4 AI personas, aligned Claude's Clawd copy with her cradled pose, and wired `dizzyRecover` on macOS to honor `companion.json` `dizzy` quips.
- **Dual Blink+Talk `splitV` & Micro-Feather Upgrade (`OasisDesktopPetMetal.swift`, `OasisDesktopPetShaders.swift`, `pet-stage-webgl.ts`):**
  - Updated `grok`'s `splitV` / `eyeSplitRatio` from `0.175` to `0.181` (dead-center of the `y=113..118` cheek bridge, verified `0.0` RGB diff on both closed eyelids and upper lip/mouth corner — avoiding both `0.175` lower-iris ghosting and `0.186` upper-lip clipping).
  - Narrowed the dual-expression feather band on tall anime/portrait rigs (AI personas & Joi) from `±0.025` (32px) to `±0.004` (5px) in Metal and from `±6px` to `±2px` in Studio WebGL2, eliminating eyelid-to-mouth bleed across all 4 AI companions.

## 简体中文

### AI 伴侣 640×640 道具热区像素级校准、Grok 眼口分割线精修与 Metal/WebGL2 零串色羽化
- **4 位 AI 伴侣道具热区与解剖边界双端校准（`OasisDesktopPetZones.swift`、`pet-quips-micro-studio.ts`、`claude/companion.json`）：**
  - 按实际 640×640 `idle.webp` 像素位置同步校准 macOS Swift 与 Studio TS 道具热区：`claude` 怀里小蟹 Clawd（`u: 0.43..0.60, v: 0.27..0.42`）、`chatgpt` 左上悬浮翡翠光球（`u: 0.22..0.36, v: 0.14..0.26`，置于 `head` 判定之前）、`grok` 右侧小红熊猫（`u: 0.52..0.67, v: 0.27..0.53`，优先于 `earR` 消除红熊猫右耳/墨镜误判并移除左侧腰带误触发）、`gemini` 左侧悬浮星棱镜（`u: 0.28..0.42, v: 0.19..0.31`，去掉右侧蓝发袖子误判）。
  - 同步收窄 ChatGPT 龙角区间（`earL < 0.40`、`earR 0.46..0.56`）恢复头顶摸头区、精修白龙尾巴包围盒并统一 4 位 AI 伴侣的 `hem`（`v >= 0.62`）区间；修正 Claude 文案与怀抱姿势一致，并补齐 macOS `dizzyRecover` 读取 `companion.json` 专属晕眩台词。
- **说话+眨眼分割线与高清微羽化升级（`OasisDesktopPetMetal.swift`、`OasisDesktopPetShaders.swift`、`pet-stage-webgl.ts`）：**
  - 将 `grok` 的 `splitV` / `eyeSplitRatio` 由 `0.175` 校准至 `0.181`（精准落在 `y=113..118` 纯脸颊过渡带正中，实测闭眼下眶与张嘴上唇/嘴角均为 `0.0` RGB 误差，同时避免 `0.175` 下眼睑残影与 `0.186` 裁切上唇边）。
  - 将高挑立绘（4 位 AI 伴侣与 Joi）的说话+眨眼过渡羽化带在 Metal 着色器中由 `±0.025`（32px）收窄至 `±0.004`（5px）、在 WebGL2 中由 `±6px` 收窄至 `±2px`，彻底消除眼口串色重影。

## 2.38.0 (2026-12-31)

## English

### P0–P2 Polish, 4-AI Companion Parity, WebGL2 Dual Blink+Talk, Zero-Clip Asset Guards & Deep Security Hardening
- **P0 Fixes — Public Visualizer Bundle & Clean Bilingual MCP App (`sidecar-http.ts`, `piano-playground-meta.ts`, `mcp-tool-defs.ts`, `mcp-app-card.ts`, `mcp-tools.ts`, `mcp-focus-recap.ts`):**
  - Added `/studio-visualizers.js` to `isPublicStudioPath()` (fixing `401 Unauthorized` when lazy-loading the 16 non-piano stage previews), added `<script>` error cleanup for retryability, and required `dist/studio-visualizers.js` in release/transaction manifests & hygiene budgets (`maxKb: 256`).
  - Removed the duplicate left-sidebar `global` (`Oasis Cockpit`) entrypoint from `STATUS_CARD_META` (keeping the inline chat card & `aux_pane`) and upgraded `mcp-app-card.ts` with full **English / 简体中文 / 繁體中文** localization, `event.source === window.parent` validation, `Number.isFinite` guards, 15s RPC timeout, and `serverTools` capability checks.
- **P1 Companion Parity — Greet/Combo Decoupling, 4-AI Zones/Tricks/Expressions, WebGL2 Blend & Dual Blink+Talk (`OasisDesktopPet*.swift`, `pet-greeting.ts`, `pet-quips-micro-studio.ts`, `pet-tricks-studio.ts`, `PetSpecimenVisual.tsx`, `pet-stage-webgl.ts`, `PetStageRig.tsx`, `plugin/assets/pet/{claude,gemini,chatgpt,grok,rocky}/`):**
  - Strictly scoped `greet.webp` to initial `body` taps (`streak === 1`, not already playing); restored dedicated bone reactions + particles for `head`/`plushie`/`carapace`, and made any 2nd tap during `greet` cancel immediately into continuous `1→2→3→5` combo feedback on both macOS and Studio.
  - Added calibrated tall-portrait anatomical hit zones (`head` `< 0.28` + dedicated glasses/crab, cat-ears/prism, crystal-horns/orb/dragon-tail, twin-tails/red-panda zones), dual-end Studio + macOS signature trick VFX (`ai-claude-audit`, `ai-gemini-prism`, `ai-chatgpt-plan`, `ai-grok-roast`), rotating trick/interaction counters, and bilingual `trick`/`dance`/`squeeze`/`dizzy`/`scroll` pools in all 4 AI `companion.json` manifests (validated via expanded `OasisPetQuipsSchema`).
  - Enabled premultiplied WebGL2 alpha blending (`gl.ONE, gl.ONE_MINUS_SRC_ALPHA`) for AI companions to eliminate leg-seam cutouts, and implemented true dual-expression **blink-while-talking** compositing in `pet-stage-webgl.ts` + `PetStageRig.tsx` calibrated with macOS Metal `splitV`.
  - Added pixel-aligned `blink.webp` & `talk.webp` for all 4 AI personas (enabling macOS Metal blinking for AI personas too), normalized all 16 AI `working`/`happy`/`waiting`/`error` sprites from `0.853` to `idle.webp`'s `~0.90` height (`bot = 0.934`, synced `STATIONARY_LOOKS` digests), and reframed `rocky/greet.webp` (`0` clipped frames across all 72 cells, `bot ≈ 0.90`) backed by an automated 72-frame zero-clipping regression audit.
- **P2 Stability & Craft (`composer-obstruction.ts`, `composer-stage.tsx`, `diagnostics-ring.ts`, `doctor.ts`, `sidecar-config-routes.ts`, `commands-pet.ts`, `AtelierQuickCombos.tsx`, `AtelierTab.tsx`):**
  - Restricted Step 3 `elementsFromPoint` obstruction probing to true floating overlays (`fixed`/`absolute`/`sticky` or popup roles/attributes) so normal conversation messages above the composer never hide the Vibe Band, and surfaced live `stageYielded` status in `DiagnosticsRing` and `agy-oasis doctor`.
  - Converted front-facing `agy-oasis pet chase` calls cleanly into bubble-accompanied interactive strolls with explicit CLI/JSON notes (`convertedTo: "stroll"`), and added one-click **Velvet Standard** vs **✦ Editorial Craft** (`editorial` prose accents + display headings + 0-FPS micro-grain) quick preset chips at the top of Studio Appearance.
- **Deep Security & Reliability Hardening (`cdp-bridge.ts`, `cdp-reload.ts`, `launcher-updater.ts`, `launcher-breaker.ts`, `proxy-redirect.ts`, `protocol-codecs.ts`, `socks5-connect.ts`, `ssh-discovery.ts`, `claude-backend.ts`, `codex-backend.ts`, `worker-orchestrator.ts`, `agy-oasis-hook.c`, `hook-transport.c`):**
  - Enforced fail-closed CDP main-frame binding checks before `mainCtx` exists (ordering `Page.getFrameTree` ahead of `Runtime.enable`), full 16-byte IPv6/SIIT/NAT64/6to4/Teredo SSRF + redirect DNS resolution guards, HTTP CONNECT CRLF validation, OpenSSH `-F` dangerous-directive pre-scans, Claude `workspace-exec` fail-closed version checks, `waitWorkers` unknown-ID rejection (`ok: false`), `CommandLineToArgvW` & POSIX relaunch quoting, full 15ms C hook pollout budget + strict PID parsing, and Node ESM whitespace minification (`-634 KB` across Node bundles).

## 简体中文

### P0–P2 全量修复、4 位 AI 伴侣完全体、WebGL2 说话眨眼解耦、素材零裁边门禁与深度安全加固
- **P0 修复 — 放行舞台动效分包与中英双语 MCP App（`sidecar-http.ts`、`piano-playground-meta.ts`、`mcp-tool-defs.ts`、`mcp-app-card.ts`、`mcp-tools.ts`、`mcp-focus-recap.ts`）：**
  - 将 `/studio-visualizers.js` 加入 `isPublicStudioPath()` 彻底修复 16 款舞台动效预览的 `401` 拦截，为脚本加载补充错误清理重试，并将 `dist/studio-visualizers.js` 纳入发布清单、原子安装事务与构建体积门禁（`256 KB`）。
  - 移除 `STATUS_CARD_META` 中与侧栏完整 Oasis 重复的 `global`（`Oasis Cockpit`）全局入口，仅保留聊天内嵌卡与按需 `aux_pane`；为 `mcp-app-card.ts` 补齐 **简中 / 繁中 / 英文** 动态适配、`event.source === window.parent` 来源校验、`Number.isFinite` 数值守卫、15 秒 RPC 超时与 `serverTools` 能力检测。
- **P1 桌面伴侣体验、素材与双端一致性（`OasisDesktopPet*.swift`、`pet-greeting.ts`、`pet-quips-micro-studio.ts`、`pet-tricks-studio.ts`、`PetSpecimenVisual.tsx`、`pet-stage-webgl.ts`、`PetStageRig.tsx`、`plugin/assets/pet/{claude,gemini,chatgpt,grok,rocky}/`）：**
  - 将 `greet.webp` 挥手严格限定为 `body` 首击（`streak === 1` 且未在播放），让 `head` / `plushie` / `carapace` 回归各自骨骼微反应与粒子；播放 `greet` 期间再次点击立即打断进入实时连击反馈，双端 `1→2→3→5` 手感连续。
  - 为 4 位 AI 伴侣（`claude`、`gemini`、`chatgpt`、`grok`）新增高挑立绘校准热区（`head < 0.28` + 眼镜/小蟹、猫耳/星棱镜、龙角/翡翠球/龙尾、双马尾/小红熊猫）、双端招牌技专属特效（`ai-claude-audit` / `ai-gemini-prism` / `ai-chatgpt-plan` / `ai-grok-roast`）、轮换计数器与全量 `trick` / `dance` / `squeeze` / `dizzy` / `scroll` 双语台词池（同步扩展 `OasisPetQuipsSchema`）。
  - 为 Studio WebGL2 AI 伴侣开启预乘 Alpha 混合（消除腿部切缝挖洞），并在 `pet-stage-webgl.ts` 与 `PetStageRig.tsx` 实现与 macOS Metal `splitV` 对齐的双表情离屏合成（说话与眨眼完全解耦）。
  - 补齐 4 位 AI 伴侣像素级对齐的 `blink.webp` 与 `talk.webp`（同步在 macOS Metal 放开 AI 伴侣眨眼），将 16 张 `working` / `happy` / `waiting` / `error` 立绘等高归一化至 `idle.webp` 的 `~0.90`（脚底统一 `0.934` 并同步 `STATIONARY_LOOKS` 摘要），重框修复 `rocky/greet.webp` 顶部 14 帧削顶（72 帧 0 裁边、脚底保持 `~0.90`）并新增全量 72 帧零裁边自动化测试。
- **P2 稳定性与外观体验（`composer-obstruction.ts`、`composer-stage.tsx`、`diagnostics-ring.ts`、`doctor.ts`、`sidecar-config-routes.ts`、`commands-pet.ts`、`AtelierQuickCombos.tsx`、`AtelierTab.tsx`）：**
  - 收紧 Vibe Band 第 3 步 `elementsFromPoint` 遮挡探针至真正的浮层元素（`fixed` / `absolute` / `sticky` 或明确弹出层语义），避免普通消息区误触发 `data-yielded="1"`，并在 `DiagnosticsRing` 与 `agy-oasis doctor` 中暴露 `stageYielded` 实时状态。
  - 正面伴侣执行 `agy-oasis pet chase` 时自动转为带气泡的互动漫步并返回清晰提示（`convertedTo: "stroll"`）；在 Studio「外观」页顶部新增一键 **丝绒标准** / **✦ 杂志精排**（杂志微彩 + 展示体大标题 + 0-FPS 微颗粒）组合胶囊。
- **深度安全与可靠性加固（`cdp-bridge.ts`、`cdp-reload.ts`、`launcher-updater.ts`、`launcher-breaker.ts`、`proxy-redirect.ts`、`protocol-codecs.ts`、`socks5-connect.ts`、`ssh-discovery.ts`、`claude-backend.ts`、`codex-backend.ts`、`worker-orchestrator.ts`、`agy-oasis-hook.c`、`hook-transport.c`）：**
  - 实现主上下文就绪前的 CDP 绑定默认拒绝（`Page.getFrameTree` 先于 `Runtime.enable`）、完整 16 字节 IPv6/SIIT/NAT64/6to4/Teredo 及跳转 DNS SSRF 防护、HTTP CONNECT 头注入拦截、OpenSSH `-F` 危险指令预检、Claude `workspace-exec` 缺失版本默认拒绝、`waitWorkers` 未知 ID 返回 `ok: false`、Windows/POSIX 重启参数安全转义、C11 Hook 完整 15ms 写等待与严格 PID 解析，以及 Node ESM 空白压缩（产物净省 `634 KB`）。

## 2.37.0 (2026-12-31)

## English

### Security & Cross-Platform Hardening, 148 KB Bundle Reclamation, Light/Flat Aesthetic Polish & Antigravity Native Parity
- **P0/P1 Security & Cross-Platform Hardening (`cdp-reload.ts`, `codex-backend.ts`, `claude-backend.ts`, `ssh-discovery.ts`, `proxy-*.ts`, `socks5-connect.ts`, `launcher-updater.ts`, `worker-orchestrator.ts`, `agy-oasis-hook.c`, `hook-transport.c`):**
  - Scoped CDP `Runtime.bindingCalled` strictly to the hub's default main-world execution context, blocking calls from subframes and isolated worlds across navigations.
  - Upgraded Windows `.cmd` shim resolution to spawn Node directly on npm JS targets without `cmd.exe` (rejecting shell metacharacters on fallback), validated Claude `reasoningEffort` against `VALID_EFFORT_RE`, and rejected duplicate active external `workerId` launches (`WORKER_ALREADY_RUNNING`).
  - Hardened SSH remote discovery & invocation (prepended `-o ProxyCommand=none -o PermitLocalCommand=no -o LocalCommand=none` before `-F`, verified regular config files, enforced `liveWindow` short-circuit, expanded non-login `$PATH` for Homebrew/nvm/fnm/volta), restricted proxy `.*` bypass wildcards to numeric IPv4 prefixes, rejected unoffered SOCKS5 auth methods, fixed headless WSL2 `gsettings` probes & mirrored loopback fallback, stripped proxy credentials from Chromium fallback flags with UID-scoped process checks, and bounded Windows C11 hook stdin/pipe waits with reparse-point & POSIX `kill(pid, 0)` guards.
- **148 KB Studio Bundle Reclamation, Linux/Win32 Trim & 5 Modular LOC Splits (`scripts/build.mjs`, `scripts/preview-studio.mjs`, `scripts/package-release.mjs`, `sensory-engine`, `oasis-db-ops.ts`, `runtime-actions.ts`, `OasisDesktopPetShaders.swift`):**
  - Lazy-loaded the 16 non-piano sculptural visualizers into `dist/studio-visualizers.js` (`152 KB`) via `studio-entry.ts` while preserving full stage/offline-preview registration, reclaiming **`-148.3 KB`** on `studio-ui.js` (`956.6 → 808.3 / 960 KB`) and unifying full CSS/LZ77 minification across `preview-studio.mjs`.
  - Excluded macOS-only HEVC `.mov` clips (`8 MB`) from Linux and Windows release bundles and completed 5 clean module splits (`piano-engine.ts`, `oasis-db.ts`, `runtime.ts`, `PianoPlayground.tsx`, `OasisDesktopPetMetal.swift` → `OasisDesktopPetShaders.swift`), maintaining **100% ≤ 350 LOC** across all 553 TS/TSX modules.
- **Zero-Flicker Fonts, Light-Mode Speculars, Flat Semantic Rails, Companion & Metal Polish (`dom-applier.ts`, `preset-syntax.ts`, `host-css-layers.ts`, `typography*.ts`, `melodyhop-palette.ts`, `band-physics.ts`, `thought-cursive.ts`, `PetWake.tsx`, `PetSpecimenVisual.tsx`, `OasisDesktopPet*.swift`):**
  - Hoisted `@font-face` rules into a dedicated `<style data-oasis-fonts="1">` tag written before root attribute mutations (zero font flash on theme/slider edits), added luminous Light-mode specular cores across sculptural visualizers and `perimeter-ring`, restored Flat-mode code headers, added `2px` semantic left rails on approval/queued cards, widened Diff word-vs-line contrast (`10%` vs `24%`), added Traditional Chinese & sub-second activity cursive while protecting artifact/takeover/diff cards, and made piano key holds frame-rate-independent.
  - Added 16-entry LRU clip caching in Studio `PetWake`, decoupled blink-while-talking via upper-eye `clipPath`, calibrated Vibe Band token groove & coast-down, and upgraded macOS satellites (in-place `CAShapeLayer` diffing preserving pulse phase, `12.5pt` hit radius, right-edge arc mirroring, accent tint) plus flow-energy Metal rim modulation & Light-mode rim contrast for white-fur companions.
- **Antigravity Native Platform Wins (`native-theme-plugin.ts`, `mcp-tool-defs.ts`, `mcp-app-card.ts`, `conversation-service.ts`, `commands-theme.ts`, `AGENTS.md`, `SKILL.md`):**
  - Achieved **100% 42-family zero-CDP native theme parity** (**56 native themes** across `agy-oasis-themes` 32 + `agy-oasis-themes-editions` 24, alongside 28 bundled in `dist/plugin`) plus opt-in `agy-oasis theme native-export [preset] [--mode dark|light|both] [--dir <path>]` to export any custom OKLCH palette as a standalone Antigravity Theme Plugin.
  - Upgraded the MCP App (`ui://oasis/card.html`) with `hideFloatingComposer: true`, full-page `global` sidebar **Oasis Cockpit** entrypoint, dynamic `containerDimensions.maxHeight`, live 5h/7d quota, cache hit, cost, tokens, terrarium stage & 7-day recap button; added zero-CDP `product.v1.ConversationService` client (`x-antigravity-csrf-token`); and documented the official `[Oasis](sidecar://agy-oasis/oasis/)` clickable sidecar pill.

## 简体中文

### 全栈安全与跨平台加固、Studio 减重 148 KB、浅色/扁平精细打磨与 Antigravity 原生能力全面打通
- **P0/P1 安全与跨平台加固（`cdp-reload.ts`、`codex-backend.ts`、`claude-backend.ts`、`ssh-discovery.ts`、`proxy-*.ts`、`socks5-connect.ts`、`launcher-updater.ts`、`worker-orchestrator.ts`、`agy-oasis-hook.c`、`hook-transport.c`）：**
  - 将 CDP `Runtime.bindingCalled` 严格限定于主窗口默认执行上下文，跨导航持续拦截 iframe 与隔离世界的非法桥接调用。
  - Windows `.cmd` 垫片优先直连解析后的 Node JS 入口（无需经由 `cmd.exe`，回退时拒绝 shell 元字符），校验 Claude `reasoningEffort` 白名单，并拦截重复的活跃外部 `workerId` 并发启动（`WORKER_ALREADY_RUNNING`）。
  - 加固 SSH 远端发现与启动（在 `-F` 前前置 `-o ProxyCommand=none -o PermitLocalCommand=no -o LocalCommand=none`、校验常规文件、严格执行 `liveWindow` 短路并扩展非登录 `$PATH` 覆盖 Homebrew/nvm/fnm/volta）；将代理 `.*` 旁路通配符收敛至数字 IPv4 前缀、拒绝服务端返回未协商的 SOCKS5 认证方式、修复无头 WSL2 `gsettings` 与镜像回环探测、清洗 Chromium 回退代理参数中的凭据并按当前 UID 隔离进程检查；为 Windows C11 Hook 补齐有界管道等待、重解析点拒绝与 POSIX `kill(pid, 0)` 校验。
- **Studio 产物减重 148 KB、Linux/Win32 瘦身与 5 处高内聚模块化拆分（`scripts/build.mjs`、`scripts/preview-studio.mjs`、`scripts/package-release.mjs`、`sensory-engine`、`oasis-db-ops.ts`、`runtime-actions.ts`、`OasisDesktopPetShaders.swift`）：**
  - 通过 `studio-entry.ts` 将 16 款非钢琴舞台按需懒加载至 `dist/studio-visualizers.js`（`152 KB`），使 **`studio-ui.js` 从 `956.6 KB` 直降至 `808.3 / 960 KB`（净省 `148.3 KB`）**，同时保持主舞台与离线预览完整注册并统一复用 CSS/LZ77 压缩器。
  - 从 Linux/Windows 发版包中排除 macOS 专属 HEVC `.mov` 素材（立省 `8 MB`），完成 5 处超限/逼近上限模块拆分（含 `OasisDesktopPetMetal.swift` → `OasisDesktopPetShaders.swift`），全部 **553 个 TS/TSX 模块严格保持 ≤ 350 LOC**。
- **零闪烁字体、浅色高光、扁平语义轨、伴侣与 Metal 质感精修（`dom-applier.ts`、`preset-syntax.ts`、`host-css-layers.ts`、`typography*.ts`、`melodyhop-palette.ts`、`band-physics.ts`、`thought-cursive.ts`、`PetWake.tsx`、`PetSpecimenVisual.tsx`、`OasisDesktopPet*.swift`）：**
  - 将 `@font-face` 独立提升至 `<style data-oasis-fonts="1">` 且先于根属性更新写入（杜绝主题/滑块切换时的字体闪回）；为浅色雕塑舞台与光环补齐高亮高光核、恢复扁平模式代码块标题分隔线、为审批与排队卡片新增 `2px` 语义左轨、拉宽 Diff 行/词对比层次（`10%` vs `24%`）、扩展繁体中文与亚秒耗时连体活动行并排除产物/接管/Diff 卡片、将钢琴按键保持时长升级为帧率无关物理步进。
  - Studio 伴侣新增 16 项 LRU 动画缓存实现零闪烁瞬时问候，并用上眼睑 `clipPath` 解耦说话时同步眨眼；优化 Vibe Band 流式和弦与缓停收尾；macOS 轨道卫星升级原地 `CAShapeLayer` 差分更新（保留脉动相位、`12.5pt` 命中半径、右侧贴边自动镜像、主题主色点缀），Metal 轮廓光接入实时 Token 速率调制并为浅色模式下的白毛伴侣补齐冷灰边缘分离度。
- **Antigravity 原生平台直通能力（`native-theme-plugin.ts`、`mcp-tool-defs.ts`、`mcp-app-card.ts`、`conversation-service.ts`、`commands-theme.ts`、`AGENTS.md`、`SKILL.md`）：**
  - 实现 **42 大主题家族 100% 零 CDP 原生覆盖**（**56 套原生主题**：`agy-oasis-themes` 32 套 + `agy-oasis-themes-editions` 24 套，主插件继续内置 28 套旗舰），并新增 `agy-oasis theme native-export [preset] [--mode dark|light|both] [--dir <path>]` 一键导出任意自定义 OKLCH 配色为独立零 CDP 原生主题插件。
  - 升级 MCP App（`ui://oasis/card.html`）：支持 `hideFloatingComposer: true`、侧栏全页 **`Oasis Cockpit`（`global`）** 入口、动态适配 `containerDimensions.maxHeight`，并在卡片内直显 5h/7d 配额、缓存命中率、估算费用、Token、生态瓶阶段及一键 7 天复盘；新增零 CDP `product.v1.ConversationService` 客户端（`x-antigravity-csrf-token`）；在规则与技能中接入官方 `[Oasis](sidecar://agy-oasis/oasis/)` 一键侧栏胶囊指引。

## 2.36.0 (2026-12-31)

## English

### Living AI Companion Walks & Greetings, Clipped Split-Track Studio Layout & Precision Telemetry Hardening
- **72-Frame Authored Walks & Greetings for All 4 AI Personas + Joi Cyber Polish (`plugin/assets/pet/{claude,gemini,chatgpt,grok}/{walk,greet}.webp`, `plugin/assets/pet/joi/walk_cyber.webp`, `OasisDesktopPet*.swift`, `pet-stage-*.ts`, `pet-greeting.ts`):**
  - Added calibrated 72-frame `walk.webp` (`3168 × 2816`, `9 × 8` grid, 24 fps) and `greet.webp` animation sheets for **Claude-chan**, **Gemini Twin-Star**, **ChatGPT Dragon**, and **Grok Midnight**, refreshed `joi/walk_cyber.webp`, and aligned Studio & macOS Metal stride pacing (`352 px` cells, short-drag direct settle, and continuous patrol/drag looping).
  - Upgraded **Codex `8 × 11`** imported atlases with 16-sector gaze tracking and turn transitions across macOS Metal (`OasisDesktopPetAtlas.swift`) and Studio (`pet-atlas-preview.ts`), plus seated-drag polish for Golden Retriever.
  - Upgraded macOS `PetWalkClip.Store` to a **72 MiB LRU cache** so alternating AI `walk` (`34 MiB`) and `greet` (`18 MiB`) clips remain resident without re-decode thrash, unblocked custom `idle` + custom `walk.{webp,png}` overrides for AI personas & Whale on both macOS and Studio, and expanded native smoke tests in `native/audio-macos/build.sh` across all 10 companions.
- **Clipped Split-Track Studio Layout, Unified Theme Patching & Unified Activity Cursive (`native-page.tsx`, `host-layout.ts`, `sidecar-launcher.ts`, `theme-patch.ts`, `theme-palette.ts`, `thought-cursive.ts`, `typography.ts`):**
  - Replaced overlay reflow flicker with deterministic clipped left-sidebar / right-aux split-track insets, added `AbortController` teardown to `sidecar-launcher.ts`, and unified theme preview/apply mutations via `theme-patch.ts` & `theme-palette.ts` (preserving `applyTypographyToHost` during comparison mode, localized `'Reviewing…'`, live glass blur preview, and IME `keyCode !== 229` Enter protection).
  - Preserved unified cursive ligatures across expanded activity rows (`Ran` / `Analyzed` / `Edited` / `Reading`) and MCP calls (`server · tool`, `@scope/server · tool`, `server:tool`) while strictly protecting `[data-language]`, `.font-mono`, `[data-testid*="diff"]` (direct self + descendants), Unicode minus diff badges (`−2`), elapsed clocks, and Markdown prose.
- **Exact-Row Usage Filter Lockstep, Canary Highlighting & Cross-Process Retention Safety (`UsageInsightsDeck.tsx`, `DashboardTab.tsx`, `formatters.ts`, `request-events.ts`, `aggregator.ts`, `oasis-db*.ts`, `usage.ts`):**
  - Unified `backendKeyOf()` across KPI totals, 3-curve sparklines, request explorer, and exports (with 1-click toggle filtering, visible conflicting backend/enum IDs in the routing-shift banner, restored amber `Variant` / `灰度变体` highlight, localized zh-CN `首字` waterfall label, and RTL-safe copy button positioning).
  - Fixed IEEE 754 compact currency under-rounding (`$1.14K`, `$2.3K`, `$4.6K`, `$1.14M`), guarded cross-process retention pruning with atomic rollback and `inferredDates` pinning for undated `generations` & `checkpointRequests` so old DB touches cannot resurrect expired turns or double-count `focus_daily`, and aligned CLI `--compare` window reporting with the 30-day rolling store.

## 简体中文

### 四位 AI 伴侣 72 帧实录步行与问候、零抖动裁剪双栏布局与遥测精度加固
- **4 位 AI 拟人伴侣 72 帧步行与问候图集 + Joi 赛博步态升级（`plugin/assets/pet/{claude,gemini,chatgpt,grok}/{walk,greet}.webp`、`plugin/assets/pet/joi/walk_cyber.webp`、`OasisDesktopPet*.swift`、`pet-stage-*.ts`、`pet-greeting.ts`）：**
  - 为 **Claude 娘**、**Gemini 双子星**、**ChatGPT 白龙娘** 与 **Grok 暗夜双马尾** 补齐 72 帧高精度 `walk.webp`（`3168 × 2816`、`9 × 8` 网格、24 fps）与 `greet.webp` 问候动画，同步精修 `joi/walk_cyber.webp`，打通 macOS Metal 与 Studio 舞台的步幅同步、短距拖动直接收步与长距连续巡步。
  - 为 **Codex `8 × 11`** 社区导入图集新增 16 扇区视线追踪与转身过渡（覆盖 macOS Metal 与 Studio 预览），同步打磨小金毛坐姿拖动表现。
  - 将 macOS `PetWalkClip.Store` 升级为 **72 MiB LRU 缓存**，避免 AI 伴侣在 `walk`（`34 MiB`）与 `greet`（`18 MiB`）切换时重复解码；在 macOS 与 Studio 双端解除 AI 伴侣及蓝鲸自定义 `idle` + 自定义 `walk.{webp,png}` 的限制，并将 `native/audio-macos/build.sh` 原生冒烟扩展至全部 10 位伴侣。
- **裁剪双轨 Studio 布局、统一主题补丁与活动行连体艺术字加固（`native-page.tsx`、`host-layout.ts`、`sidecar-launcher.ts`、`theme-patch.ts`、`theme-palette.ts`、`thought-cursive.ts`、`typography.ts`）：**
  - 用确定性裁剪双轨（左侧栏 + 右侧辅助栏）替代叠加重排闪烁，为 `sidecar-launcher.ts` 接入 `AbortController` 生命周期中止，并通过 `theme-patch.ts` / `theme-palette.ts` 统一主题对比与应用（修复对比模式丢失 `applyTypographyToHost`、中文本地化 `审阅中…`、浮层毛玻璃实时预览与输入法 `keyCode !== 229` 回车保护）。
  - 完整保留 `Ran` / `Analyzed` / `Edited` / `Reading` 展开活动行与 MCP 调用行（`server · tool`、`@scope/server · tool`、`server:tool`）的统一连体艺术字，同时精确隔离 `[data-language]`、`.font-mono`、`[data-testid*="diff"]`（含节点自身与后代）、Unicode 减号 diff 计数（`−2`）、耗时与 Markdown 正文。
- **用量页精确行联动筛选、灰度变体高亮与跨进程 30 天留存防线（`UsageInsightsDeck.tsx`、`DashboardTab.tsx`、`formatters.ts`、`request-events.ts`、`aggregator.ts`、`oasis-db*.ts`、`usage.ts`）：**
  - 以 `backendKeyOf()` 严格联动 KPI 总额、三曲线趋势图、请求浏览器与导出结果（点击行精准筛选/再次点击取消、在路由切换横幅直接列出冲突后端 ID/枚举、恢复琥珀色 `灰度变体 / Variant` 徽标与高亮、中文化瀑布流 `首字` 标签并修复 RTL 复制按钮定位）。
  - 修复 `formatCurrency` 紧凑金额 IEEE 754 浮点向下错截（`$1.14K` / `$2.3K` / `$4.6K` / `$1.14M`）；加固跨进程原子清理回滚，为无时间戳 `generations` 与 `checkpointRequests` 锁定 `inferredDates` 防旧库触碰复活与 `focus_daily` 双计，并使 CLI `--compare` 清晰呈现 30 天滚动窗口边界。

## 2.35.0 (2026-12-30)

## English

### Exact Backend Model IDs, High-Craft Usage Telemetry & Full-Stack Engineering Hardening
- **Exact Backend Model ID Pipeline & Canary Routing-Shift Detection (`protobuf.ts`, `request-events.ts`, `oasis-db-*.ts`, `snapshot-sections.ts`, `UsageInsightsDeck.tsx`, `DashboardTab.tsx`):**
  - Decodes `gen[3][28]` (`requestedModel`, e.g. `gemini-4-neon-xhigh`), `chat[19]` (`responseModel`, e.g. `gemini-4-neon` or A/B canary arms like `gemini-4-neon-control`), `chat[22]` (`responseModelFull`), `chat[20]['model_enum']` (`MODEL_PLACEHOLDER_M535`), and enum `1562` (`Gemini Helium (XHigh)`) with zero SQLite schema migrations.
  - Displays crisp inline monospace backend IDs (`↳ gemini-4-neon`, highlighted when a canary/experiment variant such as `gemini-4-neon-control` or versioned checkpoint is returned) on every Request Explorer row, plus a dedicated **Exact Backend Models** matrix with 1-click filter, accessible sibling Copy action, and automatic **Backend Routing Shift** alert whenever one display model routes across multiple backend IDs or enums.
  - Upgrades the Usage page into a **5-Bay Architectural Telemetry Deck** (Total Tokens + Thinking %, Cache Hit + cached volume, Decode TPS + Peak TPS, **TTFT P50 / P90 percentiles**, Est. Cost), **3-Curve Interactive Sparklines** (Cache Hit %, Decode TPS, TTFT Latency in seconds), and **Expanded Request Telemetry Drawers** featuring a 4-segment Token Composition bar (Cache / Fresh Input / Thinking / Reply) and TTFT vs Streaming Latency Waterfall, with full exact-ID fields exported to CSV & JSON.
- **Lightweight 30-Day Telemetry Retention (`oasis-db.ts`, `aggregator.ts`, `sidecar-server.ts`, `daemon-loops.ts`):**
  - Slims `~/.gemini/oasis/oasis.db` automatically by pruning `request_events`, `hook_events`, and `quota_samples` older than 30 days (with a 15-second boot prune + 10-minute maintenance cycle), tightening default `hook_events` retention from `10,000` to `2,000`, bounding oversized `raw_json` hook blobs to `4 KB`, and skipping conversation DBs older than 31 days during incremental scans.
- **Security & Reliability Hardening (`proxy-redirect.ts`, `rule-webhook.ts`, `vault-platform.ts`, `account-repository.ts`, `webdav-sync.ts`, `sidecar-http.ts`, `sidecar-sdk-routes.ts`, `update-checker.ts`, `update-installer.ts`, `cdp-reload.ts`, `hook-transport.c`):**
  - Hardened redirect & webhook SSRF protection across direct and proxied fetches (trailing-dot normalization, NAT64/6to4/Teredo/discard IPv6 blocks, exact domain-boundary matching, RFC 6066 IP-literal SNI guard, `AbortSignal.timeout`).
  - Upgraded Windows CredMan vault operations to `-EncodedCommand` + stdin payload + atomic `$file.tmp.$PID` swap (WSL-safe, zero process-env secret exposure), guarded macOS `security -i` against backslashes, eliminated TOCTOU on deferred account switches, required HTTPS for non-loopback WebDAV endpoints, enforced Sidecar `Host` allowlist unconditionally, validated `projectId` CLI tokens, added manual hop-by-hop redirect + streaming byte-cap validation to the self-updater, isolated `cdp-reload` failures with `scriptId` cleanup, and upgraded Windows C11 hook transport to wide-char APIs + named-pipe impersonation protection (`SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION`).
- **Bundler Purity, UI Polish, Native macOS `zh-TW` & CLI Completeness:**
  - Split host-only CSS from syntax catalogs in `scripts/browser-catalogs.mjs` (`/* @__PURE__ */` tree-shaking + LZ77 catalog packing + `assertExportParity`/`assertNoDelim` guards), freeing studio bundle headroom.
  - Fixed Light+Flat inline code specificity, `userBubbleTint: false`, `oasis1:` share-code roundtrip (`circadianWarmth`/`userBubbleTint`/`compactLayout`), borderless Joi roster cutout, WCAG switch/slider/modal attributes, 13-locale Quick Controls chips & AI persona labels, Chinese + scoped/colon MCP cursive activity rows with rAF-coalesced `MutationObserver`, native macOS Traditional Chinese (`OasisDesktopPetZhTw.swift`) + 4 bespoke AI persona signature trick VFX, and CLI `piano ambient`, `theme fonts|prose|grain|headings`, `version`, and shell completions.
  - Updated `README.md`, `README.zh-CN.md`, `SECURITY.md`, `CONTRIBUTING.md`, `SKILL.md`, `AGENTS.md`, `bump-version.mjs`, and GitHub Actions CI/Release workflows (`actions/*@v7`/`@v8`, least-privilege permissions, strict `bump-version --check` & package-release smoke).

## 简体中文

### 精确后端模型 ID 透视、旗舰级 Usage 遥测升级与全栈安全/工程加固
- **精确后端模型 ID 全链路与灰度路由切换告警（`protobuf.ts`、`request-events.ts`、`oasis-db-*.ts`、`snapshot-sections.ts`、`UsageInsightsDeck.tsx`、`DashboardTab.tsx`）：**
  - 零数据库迁移解码 `gen[3][28]`（请求模型 slug，如 `gemini-4-neon-xhigh`）、`chat[19]`（服务端返回模型，如 `gemini-4-neon` 或灰度变体 `gemini-4-neon-control`）、`chat[22]`（完整版本模型 ID）、`chat[20]['model_enum']`（`MODEL_PLACEHOLDER_M535`）及枚举 `1562`（`Gemini Helium (XHigh)`）。
  - 在请求浏览器每一行直接展示等宽后端精确模型 ID（如 `↳ gemini-4-neon`；命中 `gemini-4-neon-control` 等灰度/实验变体时自动高亮提示），并新增 **精确后端模型 ID 矩阵卡**（支持一键点击筛选、无障碍复制按钮，以及当同一显示名被路由到多个后端 ID/枚举时的 **后端灰度/路由切换自动告警**）。
  - 全面升级 Usage 页面为 **5 槽建筑级 KPI 指标带**（总 Token + 思考占比、缓存命中 + 命中量、解码速度 + 峰值 TPS、**TTFT 首字延迟 P50 / P90 分位数**、估算费用）、**三曲线同步联动趋势图**（缓存命中率、解码速率、TTFT 秒级延迟）与 **可展开请求遥测抽屉**（4 段式 Token 组成条：缓存/新增输入/思考/回复 + TTFT/流式输出耗时瀑布条），同步将精确模型与耗时字段纳入 CSV / JSON 导出。
- **轻量 30 天自动滚动保留与 `oasis.db` 瘦身（`oasis-db.ts`、`aggregator.ts`、`sidecar-server.ts`、`daemon-loops.ts`）：**
  - 自动仅保留最近 **30 天** 的 `request_events`、`hook_events` 与 `quota_samples`（启动后 15 秒执行首轮清理 + 每 10 分钟定期维护），将默认 `hook_events` 上限由 `10,000` 收紧至 `2,000`、限制单条 `raw_json` 不超过 `4 KB`，并在增量扫描时跳过 31 天未活跃的旧会话库，大幅降低磁盘与内存占用。
- **全栈安全与可靠性加固（代理 / Webhook / 凭据库 / WebDAV / Sidecar / 热更新 / C11 Hook）：**
  - 封堵直连与代理重定向、Webhook 尾部点号、NAT64/6to4/Teredo IPv6 SSRF 与精确域名边界漏洞，补齐 RFC 6066 IP 字面量 SNI 守卫与超时中止信号。
  - Windows 凭据库升级为 `-EncodedCommand` + 标准输入管道 + `$file.tmp.$PID` 原子替换（兼容 WSL 且零环境变量泄密）；加固 macOS `security -i` 反斜杠转义与延迟切号 TOCTOU 校验；强制非回环 WebDAV 使用 HTTPS；无条件校验 Sidecar `Host` 白名单与 `projectId` 令牌；自更新器增加逐跳转发域名校验与流式字节上限；隔离 `cdp-reload` 异常并清理 `scriptId`；Windows 原生 C11 Hook 升级宽字符 API 与命名管道防冒充标志。
- **打包纯度、审美打磨、原生 macOS 繁中适配与 CLI 完整度：**
  - 在 `scripts/browser-catalogs.mjs` 拆离纯宿主 CSS 与语法色板以实现 `studio-ui.js` 死代码自动剔除，并补齐导出一致性与分隔符静态守卫。
  - 修复浅色扁平模式下行内代码优先级、`userBubbleTint: false`、`oasis1:` 分享码参数同步、Joi 无框剪影、WCAG 开关/滑块/弹层无障碍属性、13 语种快捷芯片与 AI 伴侣名、中文及带命名空间 MCP 活动行连体艺术字（带 rAF 合帧 `MutationObserver`）、原生 macOS 繁体中文支持（`OasisDesktopPetZhTw.swift`）与 4 位 AI 伴侣专属特效，补全 CLI `piano ambient`、`theme fonts|prose|grain|headings`、`version` 与补全脚本。
  - 全面更新 `README.md`、`README.zh-CN.md`、新增 `SECURITY.md` 与 `CONTRIBUTING.md`，同步 `SKILL.md`、`AGENTS.md`、`bump-version.mjs` 与 GitHub Actions 工作流（`actions/*@v7`/`@v8`、最小权限与发版门禁校验）。

## 2.34.3 (2026-12-30)

## English

### Unified Cursive Activity Rows (`Ran`, `Analyzed`, `Edited`, `MCP Tools`)
- **Seamless Cursive Harmony Inside Expanded `Worked for` Trees (`packages/stage-ui/src/modules/thought-cursive.ts`):**
  - Unified all expanded tool-activity rows — including `Ran <summary> ›` (both sibling-span and direct-text JSX layouts), `Analyzed <file> #L1-32` (including nested `<button>` / `<a>` file chips), `Reading <file>`, and `Edited <file>` — so the verb and its activity description/file target render cohesively in cursive ligatures instead of splitting half-cursive / half-upright.
  - Added `MCP_CALL` detection for MCP tool invocation rows (e.g. `oasis_status · agy-oasis_oasis ›`, `fast_batch_search · agy-fast_fast ›`).
  - Kept inline `<code>` snippets, diff `+N`/`-N` counters, elapsed clocks (`23s`), and all Markdown prose paragraphs strictly upright.

## 简体中文

### 展开任务树全统一连体艺术字（`Ran` / `Analyzed` / `Edited` / `MCP 工具调用`）
- **彻底消除展开活动行中“前半连体、后半正体”的割裂感（`packages/stage-ui/src/modules/thought-cursive.ts`）：**
  - 将 `Worked for` 展开后的全部工具活动行——包括 `Ran <任务描述> ›`（兼容兄弟 `<span>` 与直接文本节点结构）、`Analyzed <文件名> #L1-32`（兼容内嵌 `<button>` / `<a>` 文件标签）、`Reading <文件名>` 与 `Edited <文件名>`——统一为连体艺术字，视觉整体协调通透。
  - 新增 MCP 工具调用行识别（如 `oasis_status · agy-oasis_oasis ›`），同步纳入连体艺术字风格。
  - 行内 `<code>` 代码块、Diff 增删数字（`+18`/`-2`）、耗时时钟（`23s`）以及全部 Markdown 正文段落继续保持清晰端正。

## 2.34.2 (2026-12-30)

## English

### Hotfix: Production `stage-ui.js` Mount Crash (`THOUGHT_CURSIVE_INNER_SEL`) & Built-Bundle VM Guard
- **Fixed Production Bundle ReferenceError (`scripts/browser-catalogs.mjs`):** Added `THOUGHT_CURSIVE_INNER_SEL` to the `typography.ts` browser-catalog packer whitelist so `dist/plugin/dist/stage-ui.js` mounts Antigravity host themes, sidebar Oasis entry, Vibe Band, and HUD cleanly with zero `ReferenceError`.
- **Build-Time Referenced-Symbol Guard (`scripts/browser-catalogs.mjs`):** Added `assertPackedRefs` across packed source blocks (`typography.ts`, `band-quips.ts`) so any future newly added constant referenced outside a packed slice fails `npm run build` immediately instead of being silently dropped.
- **Zero-Silence Stage Mount Diagnostics (`stage-injector.ts`, `cdp-reload.ts`, `theme-sensory-packs-rpc.ts`):** `buildStageInjectionSource` now returns any mount exception synchronously to CDP (`CDP_INJECT_EXCEPTION`) and emits `stageMountError` to daemon diagnostics (`STAGE_MOUNT_ERROR`), ensuring `agy-oasis doctor` surfaces mount failures immediately.
- **Production Built-Bundle VM Smoke Suite (`tests/stage-bundle-smoke.test.mjs`):** Executes the actual compiled `dist/plugin/dist/stage-ui.js` and `dist/plugin/dist/studio-ui.js` inside `node:vm` with full host theme + typography options (`Oasis Prism`, `flatBorderless`, `proseAccent`, `surfaceGrain`, `editorialHeadings`, `italicComments`), verifying zero errors and complete selector output on every CI run.

## 简体中文

### 紧急热修：生产包 `stage-ui.js` 挂载崩溃（`THOUGHT_CURSIVE_INNER_SEL`）与产物级 VM 冒烟防线
- **修复生产产物 ReferenceError（`scripts/browser-catalogs.mjs`）：** 将 `v2.34.1` 新增的 `THOUGHT_CURSIVE_INNER_SEL` 补齐至 `typography.ts` 压缩白名单，彻底修复 `dist/plugin/dist/stage-ui.js` 挂载时因未定义常量导致的侧栏 Oasis 入口、主题、Vibe Band 与输入框 HUD 全部丢失问题。
- **构建期引用符号完整性守卫（`scripts/browser-catalogs.mjs`）：** 新增 `assertPackedRefs` 静态扫描，自动核对压缩块内所有被后续代码引用的常量，一旦遗漏立即阻断 `npm run build`，彻底杜绝同类打包漏同步。
- **挂载错误零静默诊断（`stage-injector.ts`、`cdp-reload.ts`、`theme-sensory-packs-rpc.ts`）：** 挂载异常现同时同步回传给 CDP（`CDP_INJECT_EXCEPTION`）并通过 `stageMountError` 上报守护进程诊断环（`STAGE_MOUNT_ERROR`），确保 `agy-oasis doctor` 第一时间暴露问题。
- **生产产物级 VM 冒烟测试（`tests/stage-bundle-smoke.test.mjs`）：** 在 `node:vm` 中真实执行打包后的 `dist/plugin/dist/stage-ui.js` 与 `dist/plugin/dist/studio-ui.js`（启用完整 `Oasis Prism` + 扁平无边框 + 双色正文 + 颗粒 + 展示标题 + 连体斜体配置），每次测试与 CI 均直接验证生产产物挂载零异常、零 `undefined` 选择器。

## 2.34.1 (2026-12-30)

## English

### Activity Cursive Consistency & Full-Stack Companion Engineering Hardening
- **Unified Cursive Ligatures Across All Activity & Subagent Rows (`thought-cursive.ts`, `typography.ts`):**
  - Fixed mixed-inline subagent message rows (e.g. `Message from TARS Working+Sleep Pair Artist (image-generator) ›`) by accepting clean inline phrasing descendants (`span`, `strong`, `b`, `em`, `i`) in `collectLeaves()` and adding `THOUGHT_CURSIVE_INNER_SEL` cascade rules so nested inline type badges render in matching cursive ligatures without double-opacity dimming.
  - Unified standalone `Explored ›` and comma-joined tool summaries (`Explored, ran commands ›`, `Explored files, ran command, edited files ›`, `Ran commands, edited files ›`, `Started 2 subagents ›`) via a composable `TOOL_CLAUSE` grammar while tightening single-period prose & non-gerund (`Nothing` / `During` / `Warning`) false-positive guards, FIFO echo eviction, and stale-marker cleanup on DOM icon removal.
  - Hardened `typography.ts` & `css-compiler.ts`: prevented multi-font `monoFontFamily` CJK fallbacks (e.g. `JetBrains Mono, PingFang SC`) from being hijacked as italic, preserved `font-synthesis-style:auto` when no separate italic family is set, wired `editorialHeadings` & `italicComments: false` into standalone typography detection/emission, and normalized `body` `fontFamily` through `buildSafeFontStack`.
- **Full-Stack AI Persona & Native macOS Swift Hardening (14 Swift files + Daemon / Protocol / Sensory / Studio):**
  - **Native macOS Context Menu, Framing & Metal Walk (`OasisDesktopPetModel.swift`, `HitMask.swift`, `Walk.swift`, `Presentation.swift`, `RigChoreography.swift`, `Renderers.swift`):** Added all 4 AI personas (`Claude`, `Gemini`, `ChatGPT`, `Grok`) to the right-click character menu & `menuSelectCharacter`, unified `1.22×` tall-anime `opticalScale` & `0.22` `hitInsetX`, centered `PetWalkProfile.aiBiped` pivots at `x = 320` (eliminating inherited Whale tail/ahoge/arm warps), forced `idle` during AI walks so Metal gait runs from every mood, wired humanoid biped dance/greet/idle choreography, and added morph crossfade & missing-asset fallback in CoreGraphics.
  - **Zero Pup-Quip Leaks, Strict Language Priority & Security (`sidecar-server.ts`, `pet-catalog.ts`, `pet-quip-bank.ts`, `pet-chime-foley.ts`, `pet-mind-helpers.ts`, `OasisDesktopPetAtlas.swift`, `Interactions/Zones/Tricks/Joi/Life/Speech.swift`):** Registered bundled pet root immediately at daemon startup; guarded `pet-catalog.ts` against path traversal, symlinks, malformed JSON & stale miss caching; expanded `OasisPetQuipsSchema` for `reading`/`spontaneous`; prevented EN→ZH fallback leaks across daemon, Studio, and Swift; added distinct AI persona foley chords, speech tempos & tinted sparkles; prevented invalid Joi `'rain'` cameos on AI/custom pets; bounded `pet-assets.ts` TTL caches; and completed Studio CSS/hop/rub/crown parity.

## 简体中文

### 对话活动行连体艺术字全统一 + 全栈工程与原生 macOS 伴侣深度加固
- **活动行与子代理消息连体艺术字全面一致（`thought-cursive.ts`、`typography.ts`）：**
  - 修复带内联样式标签的子代理消息行（如 `Message from TARS Working+Sleep Pair Artist (image-generator) ›`）未启用连体斜体的问题：允许 `collectLeaves()` 识别纯净行内短语子元素（`span / strong / b / em / i`），并通过 `THOUGHT_CURSIVE_INNER_SEL` 让内嵌标签一致呈现连体斜体且避免双重降透明。
  - 统一覆盖独立 `Explored ›` 与逗号拼接工具摘要（`Explored, ran commands ›`、`Explored files, ran command, edited files ›`、`Ran commands, edited files ›`、`Started 2 subagents ›`）；同步收紧英文单句句点与非动名词（`Nothing / During / Warning` 等）误触防护、FIFO 缓存淘汰与 DOM 图标移除后的残留标记清理。
  - 加固 `typography.ts` 与 `css-compiler.ts`：防止多字体 `monoFontFamily` 中的中文字体回退（如 `JetBrains Mono, PingFang SC`）误被当作斜体加载、未设独立斜体字族时保留 `font-synthesis-style:auto`、在独立排版模式补齐 `editorialHeadings` 与 `italicComments: false` 生效，以及通过 `buildSafeFontStack` 规范正文 `fontFamily`。
- **全栈 AI 拟人伴侣与原生 macOS Swift 全面加固（14 个 Swift 模块 + 守护进程 / 协议 / 感官引擎 / Studio）：**
  - **macOS 右键菜单、构图比例与 Metal 步行网格（`OasisDesktopPetModel / HitMask / Walk / Presentation / RigChoreography / Renderers.swift`）：** 将 `Claude / Gemini / ChatGPT / Grok` 全部接入右键切换菜单与事件接收，统一 `1.22×` 日漫站姿视觉缩放与 `0.22` 点击边距，将 `PetWalkProfile.aiBiped` 骨骼轴心居中校准至 `x = 320`（彻底移除继承自蓝鲸娘的尾鳍/呆毛/单臂形变），在任意心情起步时强制切回 `idle` 以保证 Metal 步行动画生效，补齐四位 AI 伴侣的舞蹈/挥手/待机骨骼律动及 CoreGraphics 切换淡入淡出。
  - **零小白串台、严格语言回退与安全边界（`sidecar-server.ts`、`pet-catalog.ts`、`pet-quip-bank.ts`、`pet-chime-foley.ts`、`pet-mind-helpers.ts`、`OasisDesktopPetAtlas / Interactions / Zones / Tricks / Joi / Life / Speech.swift`）：** 守护进程启动时即注册内置素材根目录；为 `pet-catalog.ts` 补齐路径穿越防护、符号链接拒绝、Schema 校验与 mtime 缓存；在 `OasisPetQuipsSchema` 放行 `reading / spontaneous`；在守护进程、Studio 与 Swift 三端杜绝中文模式下误落入英文台词及默认小白台词串台；补齐四位 AI 伴侣专属微音效、语速节拍与角色色星光、禁止向非 Joi 角色派发无效 `rain` 客串、收敛缓存上限并补齐 Studio 缩放/弹跳/摸头/隐藏像素皇冠一致性。

## 2.34.0 (2026-12-30)

## English

### Full 6-Companion Pose/Rig Audit & 4 Original AI Persona Companions (`Claude`, `Gemini`, `ChatGPT`, `Grok`)
- **Stage A — Comprehensive Self-Audit & Upgrade of All 6 Classic Companions (`pup`, `golden`, `whale`, `rocky`, `joi`, `tars`):**
  - **Blue Whale Girl (`whale`):** Replaced floating crooked-leg `working.webp` with a cleanly grounded full-body standing coding pose (`bot=93.6%`, both loafers planted flat on baseline) plus calibrated `rig_working.png` and updated `OasisDesktopPetSkeleton.swift` grounded foot contacts & lower-right tail articulation; defringed `error.webp`, `reading.webp`, and `r1.webp`; synced `STATIONARY_LOOKS` hashes in Studio; guarded CoreGraphics `drawVectorZ` against double-`Z` overlap on `whale/sleep.webp`.
  - **Golden Retriever (`golden`):** Replaced cropped head-only `happy.webp` with a full-body Moonlab ink-outlined grounded celebration pose and calibrated `OasisDesktopPetSkeleton.swift` `dogScene("happy")` face center (`0.676 → 0.415`); regenerated grounded `royal.webp` matching `pup/royal.webp`.
  - **Rocky (`rocky`):** Regenerated `error.webp`, `working.webp`, and `reading.webp` with strict canon Eridian tridactyl anatomy (5 limbs total, strictly 3 stony claws on every limb) and clean alpha mattes.
  - **TARS (`tars`):** Regenerated grounded 4-slab brushed-steel `waiting.webp`, `working.webp`, `reading.webp`, and `sleep.webp`; defringed `endurance.webp`; synced `STATIONARY_LOOKS` hashes.
  - **Maltese (`pup`) & Joi (`joi`):** Regenerated grounded `pup/holiday.webp` & symmetrical `pup/royal.webp`, defringed `pup/walk.webp` & `pup/greet.webp`, and removed the stray bottom-margin pink sliver from `joi/hologram.webp`.
- **Stage B — 4 Original Community-Inspired AI Persona Companions (`claude`, `gemini`, `chatgpt`, `grok`):**
  - Added **Claude-chan (`claude` · Claude 娘)**, **Gemini Twin-Star (`gemini` · Gemini 双子星)**, **ChatGPT White Dragon (`chatgpt` · ChatGPT 白龙娘)**, and **Grok Midnight (`grok` · Grok 暗夜双马尾)** — 100% original SFW anime full-body standing artwork with **6 grounded poses each** (`idle`, `working`, `waiting`, `happy`, `error`, `sleep`), calibrated linear `256×256` `rig.png` maps, and data-driven bilingual `companion.json` manifests (EN / zh-CN / zh-TW quips & metadata).
  - **Zero-Bloat Data-Driven Architecture (`pet-catalog.ts`, `OasisDesktopPetAtlas.swift`, `OasisDesktopPetMetal.swift`):** Kept `studio-ui.js` safely under its `960 KB` ceiling (`~951 KB`) and `OasisDesktopPetInteractions.swift` under `1200 LOC` by loading AI persona quips dynamically from `companion.json` across both Daemon/Studio and macOS Swift, introducing Metal Shader `mode == 6` anime-biped skinning (chest breath + `rig.g` hair sway + `rig.a` foot pin with zero whale-tail warp), Studio WebGL 2.5D breathing + gaze-tracking + front-approach walking, and full `agy-oasis pet claude|gemini|chatgpt|grok` CLI + macOS packager support.
  - **Grouped Studio Roster (`PetRosterStrip.tsx`, `DesktopPetCard.tsx`):** Organized Studio's Desktop Companion roster cleanly into **Classic · 6** (`3×2`) + **AI Personas · 4** (`4×1` / `2×2` narrow) + **Custom** packs, hiding redundant single-outfit style strips automatically.

## 简体中文

### 全量六大经典伴侣姿态/骨骼自查升级 + 四位全新原创 AI 拟人伴侣（`Claude` / `Gemini` / `ChatGPT` / `Grok`）
- **Stage A — 六大经典伴侣全面像素级自查与精修（`pup`、`golden`、`whale`、`rocky`、`joi`、`tars`）：**
  - **蓝鲸娘 / 蓝色大肥鱼（`whale`）：** 重绘 `working.webp` 彻底解决原版双腿悬空弯折问题，改为双脚平稳落地的全息编程站姿（`bot=93.6%`）并配齐校准版 `rig_working.png` 与 `OasisDesktopPetSkeleton.swift` 脚底锚定及尾骨校准；同步去边精修 `error / reading / r1.webp`、更新 Studio `STATIONARY_LOOKS` 哈希并消除 CoreGraphics `whale/sleep` 重复 `Z Z` 叠绘。
  - **小金毛（`golden`）：** 重绘全身落地版 Moonlab 线稿 `happy.webp` 并修正 `OasisDesktopPetSkeleton.swift` 人脸中心坐标（`0.676 → 0.415`），同步重绘接地版皇冠披风 `royal.webp`。
  - **Rocky（`rocky`）：** 重绘 `error / working / reading.webp`，严格对齐《挽救计划》五足三指（每条肢体严格三指）解剖结构与纯净透明边缘。
  - **TARS（`tars`）：** 重绘四板平稳落地的拉丝钛金 `waiting / working / reading / sleep.webp`，去边精修 `endurance.webp` 并同步 Studio 哈希表。
  - **小白（`pup`）与 Joi（`joi`）：** 重绘平地站姿 `pup/holiday.webp` 与双耳对称 `pup/royal.webp`，去边精修 `pup/walk & greet.webp`，精准清除 `joi/hologram.webp` 底部边缘残留粉红杂点。
- **Stage B — 新增 4 位社区致敬原创 AI 拟人桌面伴侣（`claude`、`gemini`、`chatgpt`、`grok`）：**
  - 推出 **Claude 娘（`claude`）**、**Gemini 双子星（`gemini`）**、**ChatGPT 白龙娘（`chatgpt`）** 与 **Grok 暗夜双马尾（`grok`）**，100% 原创合规全身日漫站姿，每位均配齐 **6 套全接地姿态**（`idle / working / waiting / happy / error / sleep`）、校准版 `256×256` `rig.png` 深度骨骼图以及数据驱动的中英双语 `companion.json` 台词库。
  - **零膨胀数据驱动架构（`pet-catalog.ts`、`OasisDesktopPetAtlas.swift`、`OasisDesktopPetMetal.swift`）：** 通过 `companion.json` 统一驱动守护进程、Studio 与 macOS 原生 Swift 台词，让 `studio-ui.js` 稳守 `960 KB` 红线以内；新增 Metal 着色器 `mode == 6` 日漫双足呼吸/发丝摆动/脚底锁定通道、Studio WebGL 2.5D 视线跟随与正面步行，以及全套 `agy-oasis pet claude|gemini|chatgpt|grok` CLI 与安装包校验支持。
  - **Studio 分组伴侣阵容（`PetRosterStrip.tsx`、`DesktopPetCard.tsx`）：** 阵容卡升级为 **经典伴侣 · 6**（`3×2`）+ **AI 拟人 · 4**（宽屏 `4×1` / 窄栏 `2×2`）+ **自定义** 分组布局，单套造型自动隐藏多余换装栏。

## 2.33.0 (2026-12-30)

## English

### Editorial Dual-Tone Optics, Surface Grain & Magazine Contrast Typography
- **APCA-Solved Dual-Tone Prose Optics (`proseAccent`: `minimal` | `balanced` *(default)* | `editorial`, `css-editorial.ts`, `css-compiler.ts`, `AtelierCraftDrawer.tsx`, `ThemePreview.tsx`):**
  - Introduced `solveProseAccentTokens` across all 56 theme variants (42 presets + 14 adaptive dark), guaranteeing **WCAG `≥ 4.6:1` & APCA `|Lc| ≥ 65`** with **0/56 failures**, preserving monochrome silver-slate discipline on `monolith`/`titanium`, and resolving single-hue collisions into distinct dual-tone optical rails.
  - **`minimal`**: 100% `v2.32.2` monochrome prose & inline-code parity.
  - **`balanced` *(default)***: Jewel-toned inline `<code>` ink (tight `.08em` CJK-parenthesis margins, borderless silk dark / porcelain light chips), cool-warm cursive thinking counterpoint (`Worked for 19s ›`), `2px` dual-tone gradient left rails on user message bubbles & `blockquote`, gradient-fade `h1/h2` bottom rules immune to flat border stripping, and harmonized `li::marker` & Swiss table headers — while strictly preserving `v2.32.2`'s 100% Dark prose luminance, `600` bold hierarchy, and faithful `fontThicken`.
  - **`editorial`**: Magazine-grade `h2` `2px` dual-tone vertical accent tick, `h3` tint, first-column table emphasis, richer jewel inline `<code>`, and subtle warm-ivory Dark `strong` highlight at `font-weight: 600`.
- **Dual-Scale Wide-Viewport Caustic Wash & 0-FPS Static Matte Grain (`surfaceGrain`, `host-css-layers.ts`, `flat-shell-seam.ts`):**
  - Expanded wide-viewport upper-right and lower-left optical caustic lobes alongside the primary refractions, eliminating flat single-tone dead zones on ultrawide displays.
  - Added opt-in **`surfaceGrain`** (`false` default): a zero-network, 0-FPS static `160×160` desaturated SVG `feTurbulence` tile (`id="oasis-grain"`, `opacity: 0.020` dark / `0.014` light) stacked inside `background-image` with natural 8-bit gradient dithering, browser-hole isolation, and full `flat-shell-seam` compatibility (never breaks pixel-zero borderless unity).
- **Magazine Contrast Display Headings & Local Font Readiness Guide (`editorialHeadings`, `font-discovery.ts`, `typography-font-status.ts`, `AtelierTypographyCard.tsx`):**
  - Added **`editorialHeadings`** (linked to `editorial-book` and toggleable in Studio's Typography card): contrasts display serif headings (`Newsreader` / `Charter` / `Songti SC`) over sans prose or tight architectural display sans headings (`Inter Display` / `IBM Plex Sans SC`) over serif prose.
  - Extended local font scanning to detect UI & CJK families (`installedUiFonts`, `platform`, macOS 15+ AssetsV2 built-in seeding), displaying live readiness dots across all 12 typography suites, an upgraded bilingual prose specimen reflecting `proseAccent` & `editorialHeadings` in real time, and a one-click copyable `brew install --cask …` bar when a selected preset's fonts are missing locally.
  - Full-stack serialization across `@agy-oasis/protocol`, daemon snapshot & config routes, embedded Stage RPC, `oasis1:` theme share/import codes (v1 backwards-compatible), CLI `theme font`, and all 13 locales.

## 简体中文

### 出版级双色光学、画布哑光微颗粒与杂志混搭排版
- **APCA 双约束语义微彩系统（`proseAccent`：`素雅 minimal` / `均衡 balanced` *(默认)* / `杂志 editorial`，`css-editorial.ts`、`css-compiler.ts`、`AtelierCraftDrawer.tsx`、`ThemePreview.tsx`）：**
  - 全系 **56 套明暗变体**（42 套预设 + 14 套自适应深色）接入 `solveProseAccentTokens` 光学求解，严格满足 **WCAG `≥ 4.6:1` 与 APCA `|Lc| ≥ 65`**（56/56 零失败），在 `Monolith` / `Titanium` 上保持纯银灰克制，并自动避免单色相主题的渐变轨塌缩。
  - **素雅（`minimal`）**：100% 保持 `v2.32.2` 纯净黑白灰正文与行内代码。
  - **均衡（`balanced` · 默认）**：为行内 `<code>` 注入通透宝石色（保留 `.08em` 中文括号紧致边距与无硬框暗色胶囊）、为思考态斜体（如 `Worked for 19s ›`）轻点冷暖呼应辅色、为用户气泡与 `blockquote` 升级 `2px` 双色竖向渐变左轨、为 `h1/h2` 补齐扁平模式免疫的双色渐隐底线，并柔和点染列表标记与瑞士表头——同时严守 `v2.32.2` 的 100% 暗色中文亮度、`600` 加粗骨感与忠实 `fontThicken` 红线。
  - **杂志（`editorial`）**：进一步强化出版物层次，加入 `h2` 左侧 `2px` 双色竖标、`h3` 色温光泽、表格首列锚定与暗色暖象牙 `600` 重点提亮。
- **广域光学焦散底景与可选 0 FPS 哑光微颗粒（`surfaceGrain`，`host-css-layers.ts`、`flat-shell-seam.ts`）：**
  - 扩充宽屏画布右上/左下广域光学焦散层，柔和消除宽屏大面积留白的死平单色感。
  - 新增可选 **哑光微颗粒（`surfaceGrain`，默认关闭）**：零外网、0 FPS 静态 `160×160` 去饱和 SVG `feTurbulence` 纹理直接叠入 `background-image`（暗色 `0.020` / 浅色 `0.014`），消除 8-bit 渐变色带并兼容浏览器穿透挖空与 `flat-shell-seam` 零边框探测。
- **杂志级标题展示体混搭与本机字体就绪引导（`editorialHeadings`、`font-discovery.ts`、`typography-font-status.ts`、`AtelierTypographyCard.tsx`）：**
  - 新增 **标题展示体混搭（`editorialHeadings`）** 开关（并由 `editorial-book` 套件联动）：无衬线正文自动配现代衬线展示标题（`Newsreader` / `Charter` / `Songti SC`），衬线正文反配紧字距建筑展示黑体（`Inter Display` / `IBM Plex Sans SC`）。
  - 扩展本机字体探测覆盖 UI 与中文字体族（适配 macOS 15+ AssetsV2 系统字体），在 12 套排版套件上展示实时就绪状态点；升级 Studio「中英混排预览」实时联动 `proseAccent` 与 `editorialHeadings`；若所选套件在本机缺失字体，自动呈现一行简洁提示与可一键复制的 `brew install --cask …` 安装命令。
  - 全链路打通 `@agy-oasis/protocol`、守护进程快照与路由、内嵌 Stage RPC、向后兼容的 `oasis1:` 主题分享码、CLI 与全部 13 国语言。

## 2.32.2 (2026-12-30)

## English

### Crisp Dark CJK Luminosity, 3-Tier Bold Hierarchy & Faithful `fontThicken`
- **Restored Dark Prose Purity & Stroke Bone Structure (`preset-syntax.ts`):**
  - Removed the over-dimmed `92%` dark prose mix and forced prose `antialiased` thinning so Dark-mode CJK & Latin prose renders at full pure `var(--foreground)` luminance without grey washout.
- **Restored Dark `strong, b` 3-Tier Hierarchy (`host-css-layers.ts`, `AtelierTypographyCard.tsx`):**
  - Restored Dark `strong, b` to `font-weight: 600` with a subtle luminous lift (`color-mix(in srgb, var(--foreground) 94%, #fff 6%)`), re-establishing clear 3-tier hierarchy (`<strong>` > full-luminance prose > muted metadata) while keeping `OasisWenKaiCJK` (`500 700 → LXGWWenKai-Medium`) free of faux-bold smearing.
- **Faithful `fontThicken` Across All Displays (`typography.ts`, `AtelierTypographyCard.tsx`):**
  - Honored the user's explicit `fontThicken: true` toggle unconditionally across macOS Retina Dark, Light, and 1x displays (`subpixel-antialiased` when ON, crisp `antialiased` grayscale when OFF), both in host prose/code and in Studio's live typography specimen.
- **Crisp Dark Inline `<code>` Luminance & Size (`preset-syntax.ts`):**
  - Restored Dark inline `<code>` ink to crisp `96% var(--foreground) + 4% var(--primary)` at `.855em` while keeping tight `.08em` CJK-parenthesis margins and `box-decoration-break: clone`.

## 简体中文

### 恢复暗色中文纯净亮度、三级加粗骨感层次与忠实 `fontThicken` 光学增粗
- **恢复暗色正文纯净亮度与笔画骨感（`preset-syntax.ts`）：**
  - 移除暗色正文 `92%` 压暗混色与强制 `antialiased` 削细规则，让 macOS 苹方及各类中文字体在暗色背景下恢复 100% 纯净 `var(--foreground)` 亮度，告别发灰蒙雾感。
- **恢复暗色 `strong, b` 三级排版张力（`host-css-layers.ts`、`AtelierTypographyCard.tsx`）：**
  - 将暗色 `strong, b` 回调至 `font-weight: 600` 与轻微柔白提亮（`94% fg + 6% #fff`），让标题、加粗重点、正文与注释重新拉开鲜明的三级层次（同时霞鹜文楷通过 `OasisWenKaiCJK` 锁定真实 `Medium`，零伪粗体发糊）。
- **全显示器忠实尊重 `fontThicken` 开关（`typography.ts`、`AtelierTypographyCard.tsx`）：**
  - 取消在 macOS Retina 暗色屏静默屏蔽 `fontThicken` 的限制——开启即忠实启用 `subpixel-antialiased` 保持骨感，关闭即切换 `antialiased` 灰度平滑，宿主与 Studio 预览完全所见即所得。
- **恢复暗色行内 `<code>` 通透亮度与 `.855em` 字号（`preset-syntax.ts`）：**
  - 行内代码文字亮度回调至 `96% fg + 4% primary` 与 `.855em` 字号，同时保留紧凑的 `.08em` 中文全角括号边距与跨行克隆折行。

## 2.32.1 (2026-12-30)

## English

### Chinese Editorial Typography Polish, 3 CJK Flagship Suites & Live Prose Specimen
- **Dark-Mode CJK Weight Ladder & Tight CJK-Parenthesis Inline Code (`host-css-layers.ts`, `preset-syntax.ts`):**
  - Calibrated Dark-mode `strong, b` to `font-weight: 500; letter-spacing: .008em` so static CJK faces (`PingFang SC Medium`, `IBM Plex Sans SC Medium`, `LXGW WenKai Medium`, `Hiragino Sans GB W6`) render balanced editorial emphasis matching adjacent Latin `Medium` weight without chunky bold jumps.
  - Tightened inline `<code>` horizontal spacing (`margin-inline: .08em`, `padding: .08em .32em`), eliminating double-hollow gaps inside full-width CJK parentheses (`（3c6ae1e）`) and keeping wrapped multi-word code aligned cleanly.
- **3 Curated Chinese Flagship Typography Suites & Local Metric `@font-face` Calibration (`typography-presets.ts`, `typography.ts`, `index.ts`):**
  - Added **IBM Plex SC + FiraCode (`ibm-plex-cn` / 棱镜精密黑)**, **LXGW WenKai Studio (`wenkai-studio` / 霞鹜书房楷)**, and zero-install macOS **Hiragino Editorial (`hiragino-editorial` / 冬青人文黑)** alongside calibrated local `@font-face` wrappers (`OasisPlexCJK`, `OasisWenKaiCJK`, `OasisHiraginoCJK`) that map exact PostScript weights (`IBMPlexSansSC-Medm`, `LXGWWenKai-Medium`, `HiraginoSansGB-W3`/`W6`) with zero faux-bold distortion and zero network I/O.
- **Live Bilingual Prose Specimen in Studio Appearance (`AtelierTypographyCard.tsx`, `styles-appearance.ts`):**
  - Added a live Chinese + English prose & inline-code preview strip directly above the code specimen in Studio's Typography card so switching between all 12 typography suites previews UI prose and code fonts together in real time.

## 简体中文

### 中文出版级排版精修、3 套中文旗舰字体方案与实时中英混排预览
- **暗色中文 `500 Medium` 字重阶梯与紧致行内代码留白（`host-css-layers.ts`、`preset-syntax.ts`）：**
  - 将暗色正文 `strong, b` 精准映射至 `font-weight: 500; letter-spacing: .008em`，让 `PingFang SC Medium`、`IBM Plex Sans SC Medm`、`LXGW WenKai Medium` 与 `Hiragino Sans GB W6` 呈现匀称克制的重点层次，彻底告别暗色中文“正文偏细、粗体突兀发黑”的断层。
  - 将行内 `<code>` 左右外边距收精至 `.08em`、内边距收至 `.08em .32em`，彻底消除全角中文括号内（如 `（3c6ae1e）`）的双重空洞与跨行缩进偏移。
- **新增 3 套中文高定旗舰字体套件与本地精确字重映射（`typography-presets.ts`、`typography.ts`、`index.ts`）：**
  - 在外观字体区与 `agy-oasis theme font` 新增 **棱镜精密黑（`ibm-plex-cn` · `Inter + IBM Plex Sans SC + FiraCode`）**、**霞鹜书房楷（`wenkai-studio` · `Inter + LXGW WenKai + Maple Mono`）** 与 macOS 零安装 **冬青人文黑（`hiragino-editorial` · `SF Pro + Hiragino Sans GB + FiraCode`）**，通过本地 `@font-face`（`OasisPlexCJK` / `OasisWenKaiCJK` / `OasisHiraginoCJK`）精确绑定真实字重、零伪粗体模糊、零外网依赖。
- **Studio 外观页新增实时中英混排预览条（`AtelierTypographyCard.tsx`、`styles-appearance.ts`）：**
  - 在字体卡片代码预览上方新增「中英混排预览」条，切换全部 12 套字体预设时可即时对比正文字体、暗色 500 字重加粗、中文全角标点与行内代码衔接效果。

## 2.32.0 (2026-12-30)

## English

### Typography Optics, Legacy Preset Zero-Drift Upgrade & Fiber-Optic Polish
- **Zero-Drift Legacy Preset Auto-Upgrade (`presets.ts`):**
  - Added exact historical snapshot detection (`LEGACY_PRESET_SEEDS` & `LEGACY_FLIP_ONLY_SEEDS`) in `seedFromOklchParams` so unmodified cached configs from older releases (e.g. `v2.28` `Oasis Prism`, `v2.30` `Flexoki` / `Nocturne` / `Atelier`) automatically resolve to the latest canonical Light & Dark optical palettes without false slider-delta chroma inflation (eliminating the `+77%` `Oasis Prism` Dark neon-blue drift), while preserving 100% of genuine user slider tweaks and never modifying `~/.gemini/oasis/config.json`.
- **Polarity & DPI-Aware Font Smoothing — Zero Retina Dark Halation (`typography.ts`, `AtelierTypographyCard.tsx`, `AtelierTab.tsx`):**
  - Defaulted all code surfaces and Studio's Dark typography specimen to crisp grayscale `-webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;`, gating `fontThicken`'s `subpixel-antialiased` strictly to Light mode (`[data-oasis-scheme="light"]`) and non-Retina 1x displays (`@media (max-resolution: 1.5dppx)`).
- **Local Zero-FOUT CJK Optical Alignment & 3 Complete Typography Suites (`typography-presets.ts`, `typography.ts`, `preset-syntax.ts`, `host-css-layers.ts`, `commands-theme.ts`):**
  - Emitted zero-network local `@font-face` metric-override wrappers (`OasisEditorialCJK` 400/500/600-700 at `size-adjust: 95%` & `OasisEditorialCJKSerif` at `size-adjust: 97%`), enabled CSS `text-spacing-trim: normal` and `font-kerning: normal`, added Dark prose anti-halation ink (`92% fg` + `.008em` tracking + `font-weight: 580` `<strong>` without `#fff 4%` glare), and refined inline `<code>` pills (`margin-inline: .16em`, `box-decoration-break: clone`, harmonized `88% fg + 12% primary` ink, calmer `4.4%` flat-dark fill).
  - Added 3 curated local-first complete typography suites (**Swiss Workbench**, **Editorial Book** with Songti SC + Charter/New York serif harmony, and **Apple Native Studio**) across Studio Appearance and `agy-oasis theme font`.
- **Fiber-Optic Perimeter Ring, Vibe Band Scrim & Sidebar Quietness (`perimeter-ring.ts`, `band-renderer.ts`, `css-compiler.ts`, `preset-syntax.ts`):**
  - Refined active & high-TPS Perimeter Ring strokes to slender refractive fiber-optic cadence (`1.30px` working, `1.42px` max at tier 3), added a smooth bottom edge fade and softer matrix alpha on the Vibe Band stage above the composer, gently receded thought-cursive headers (`opacity: .78`), and calmed active sidebar row wash to `6.8%` with a razor `2px` accent rail.

## 简体中文

### 排版光学精雕、历史预设零漂移升级与光纤级界面克制化
- **历史预设缓存零漂移自动升级（`presets.ts`）：**
  - 在 `seedFromOklchParams` 中新增精确历史快照识别（`LEGACY_PRESET_SEEDS` / `LEGACY_FLIP_ONLY_SEEDS`），当用户本地 `config.json` 中保留了未手动调参的旧版预设参数（如 `v2.28` 的 `Oasis Prism` 或 `v2.30` 的 `Flexoki` / `Nocturne` / `Atelier`）时，自动无损解析到最新旗舰深浅光学调色（彻底消除 `Oasis Prism` 深色主色色度异常膨胀 `+77%` 变荧光蓝的问题），同时 100% 保留用户真实的滑块微调且不改动磁盘配置文件。
- **明暗与 DPI 感知的字体平滑——消除 macOS Retina 暗色字晕（`typography.ts`、`AtelierTypographyCard.tsx`、`AtelierTab.tsx`）：**
  - 代码表面与 Studio 暗色字体预览默认保持锐利灰度抗锯齿（`-webkit-font-smoothing: antialiased`），将 `fontThicken` 的 `subpixel-antialiased` 严格限定在浅色模式（`[data-oasis-scheme="light"]`）与 1x 非 Retina 显示器（`@media (max-resolution: 1.5dppx)`）生效。
- **本地零 FOUT 中英光学对齐与 3 套完整排版方案（`typography-presets.ts`、`typography.ts`、`preset-syntax.ts`、`host-css-layers.ts`、`commands-theme.ts`）：**
  - 注入零外网、零闪烁的本地 `@font-face` 度量覆盖层（`OasisEditorialCJK` 三字重 `size-adjust: 95%` 与 `OasisEditorialCJKSerif` `size-adjust: 97%`），启用 `text-spacing-trim: normal` 与 `font-kerning: normal`，引入暗色正文抗光晕层级（正文 `92%` 柔墨 + `.008em` 微字距、`<strong>` `580` 字重去除纯白刺眼提亮），并精修中英混排行内 `<code>` 胶囊（`margin-inline: .16em` 呼吸边距、`box-decoration-break: clone` 与柔和主色融合墨色）。
  - 在外观字体区与 `agy-oasis theme font` 新增 **瑞士工程工作台（Swiss Workbench）**、**书房排印长文（Editorial Book，宋体 + 衬线中英和谐）** 与 **Apple 原生精工（Apple Native Studio）** 3 套本地完整排版方案。
- **光纤级输入外环、Vibe Band 柔雾底缘与静谧侧栏（`perimeter-ring.ts`、`band-renderer.ts`、`css-compiler.ts`、`preset-syntax.ts`）：**
  - 收细工作与高速输出时的炫彩外环线宽与光晕（最高 `1.42px` 折光光纤感），为输入框上方 Vibe Band 字符雨增加贴底平滑渐隐与柔和透明度，轻退过程斜体状态栏透明度至 `0.78`，并将侧栏激活底色压轻至 `6.8%` 配合 `2px` 建筑标尺线。

## 2.31.2 (2026-12-30)

## English

### Crown-Jewel `Oasis Prism` Deep Aesthetic Upgrade & Node 22 CI Fix
- **Signature `Oasis Prism` Optical Redesign (`presets-meta.ts`, `preset-syntax.ts`, `host-css-layers.ts`, `css-compiler.ts`, `piano-palettes-{dark,light}.ts`, `perimeter-ring.ts`, `webgl-border-beam-shaders.ts`, `theme-descriptions.ts`):**
  - Re-engineered `Oasis Prism` Dark onto a velvety optical sapphire-obsidian canvas (`#111419`), warm silk ivory ink (`#E8E7E0`, CR `14.88`, APCA `Lc -91.4`), and restrained platinum-sapphire primary (`#83C2E8`), paired with a **Refracted Optical Spectral Syntax Triad** (opal-violet `#b4a7fa` keywords, sea-glass aquamarine `#7fd4bc` strings, champagne-amber `#e4be84` constants, crystal sapphire `#7ac4f0` functions, glacial cyan `#8ad7e2` types, whisper rose-quartz `#e49cb2` attributes).
  - Re-engineered `Oasis Prism` Light onto ultra-clean gallery porcelain (`#F5F8FA`), razor carbon ink (`#161719`, CR `16.82`, APCA `Lc 100.2`), and deep Zeiss architectural sapphire (`#1B5DAF`, eliminating overly saturated plastic blue) with matched mineral-prism light syntax.
  - Added `Oasis Prism`'s signature **3-point optical caustic wash** (subtle sapphire × opal-violet × warm champagne-aqua refraction lobes), harmonized Grand Piano palettes, Perimeter Ring stops, WebGL Border Beam dispersion, and native `oasis-prism-{dark,light}.json` Antigravity themes.
- **Node 22 VM Context Stage-Readiness Guard (`open-studio.ts`, `studio-lazy-load.test.mjs`):**
  - Included `Boolean(globalThis.__OasisStage)` directly inside `ensureHubStudioInjected`'s readiness check so detached/booting windows never short-circuit as ready across Node 22/24/26 VM runtimes.

## 简体中文

### 原创旗舰 `Oasis Prism`（绿洲棱镜）深度审美升级与 Node 22 CI 修复
- **原创旗舰 `Oasis Prism` 光学美学重构（`presets-meta.ts`、`preset-syntax.ts`、`host-css-layers.ts`、`css-compiler.ts`、`piano-palettes-{dark,light}.ts`、`perimeter-ring.ts`、`webgl-border-beam-shaders.ts`、`theme-descriptions.ts`）：**
  - 深色模式重调至丝绒黑曜石蓝（`#111419`）× 暖丝绸白墨（`#E8E7E0`，对比度 `14.88` / `Lc -91.4`）× 克制冰铂蓝主色（`#83C2E8`），并全新定制**蔡司光学色散语法体系**（欧泊紫 `#b4a7fa` 关键字、海玻璃青 `#7fd4bc` 字符串、暖香槟 `#e4be84` 常量、晶透冰蓝 `#7ac4f0` 函数、极光青 `#8ad7e2` 类型、轻玫瑰石英 `#e49cb2` 属性）。
  - 浅色模式升级为画廊光学冷瓷（`#F5F8FA`）× 碳墨正文（`#161719`，对比度 `16.82` / `Lc 100.2`）× 蔡司建筑蓝宝石（`#1B5DAF`，告别刺眼塑料蓝）与同色相低疲劳矿物语法。
  - 为 `Oasis Prism` 专属注入**三焦点光学焦散氛围光**（蓝宝石 × 欧泊紫 × 暖香槟柔光折射），全链路对齐三角钢琴、炫彩外框、WebGL 光束与原生 `oasis-prism-{dark,light}.json` Antigravity 主题。
- **Node 22 VM 舞台就绪校验修复（`open-studio.ts`、`studio-lazy-load.test.mjs`）：**
  - 将 `Boolean(globalThis.__OasisStage)` 纳入 `ensureHubStudioInjected` 的前置就绪判定，修复 Node 22 Linux CI 上 `vm.createContext` 的判定差异。

## 2.31.1 (2026-12-29)

## English

### Quick Controls `• Customized` Fix & Multi-Window Studio Lazy-Load Hardening
- **Quick Controls `• Customized` Button Semantics (`scene-popover-view.tsx`, `host-ux.test.mjs`):**
  - Fixed the UX mismatch where clicking the `• Customized` pill (tooltip: *Restore mode defaults*) navigated to full-page Modes instead of restoring defaults — clicking it now resets the active mode's preset defaults cleanly in-place (respecting screen-mirror suppression), while the footer `Modes` button remains the dedicated full-page link.
- **Full-Page `/oasis` Lazy-Load & Zero-Deadlock Guarantee (`open-studio.ts`, `native-studio-loader.ts`, `native-page.tsx`, `studio-lazy-load.test.mjs`):**
  - Explicitly hoists esbuild's IIFE `var OasisStudio` onto `globalThis.OasisStudio` inside `ensureHubStudioInjected`, broadcasts lazy injection across all attached Hub windows when triggered via HTTP fallback (`studio-http`), and guarantees `native-page.tsx` always mounts an interactive loading/recovery UI with **Refresh**, **Close**, and `Escape` dismissal instead of an opaque blank overlay.

## 简体中文

### 快捷面板 `• 已微调` 按钮修复与全页 Studio 多窗口懒加载加固
- **快捷面板 `• 已微调` 交互语义对齐（`scene-popover-view.tsx`、`host-ux.test.mjs`）：**
  - 修复 `Alt+Shift+O` 左上角 `• 已微调`（悬停提示为「恢复当前模式的默认设置」）点击后误跳全页模式页的问题，现点击即可就地一键恢复当前模式默认参数（并遵守投屏免打扰），底栏「模式」按钮继续负责打开全页配置。
- **全页 `/oasis` 懒注入防锁死加固（`open-studio.ts`、`native-studio-loader.ts`、`native-page.tsx`、`studio-lazy-load.test.mjs`）：**
  - 在 `ensureHubStudioInjected` 中显式将 esbuild IIFE 内的 `var OasisStudio` 提升挂载至 `globalThis.OasisStudio`，当通过 HTTP 回退通道（`studio-http`）触发时覆盖全部已附着 Hub 窗口；`native-page.tsx` 在加载中或失败时始终展示带「刷新 / 关闭」与 `Esc` 退出的交互面板，彻底杜绝空白全屏遮罩锁死。

## 2.31.0 (2026-12-29)

## English

### Security Hardening, 28 Native Antigravity Theme Plugins, Refined Flagship Design Language & Environment-Harmonized Desktop Companion
- **Full-Stack Security & Reliability Hardening (`rule-webhook.ts`, `vault-platform.ts`, `credential-vault.ts`, `proxy-redirect.ts`, `sidecar-http.ts`, `sidecar-sdk-routes.ts`, `ssh-discovery.ts`, `update-installer.ts`):**
  - Eliminated Webhook DNS-rebinding TOCTOU by pinning the validated IP from `dns.lookup` directly onto a `node:https` TLS socket (`servername: host`, `rejectUnauthorized: true`, blocking 3xx redirects).
  - Replaced interpolated PowerShell strings in Windows Credential Manager with a static zero-interpolation script reading `$env:OASIS_VAULT_TARGET` and `$env:OASIS_VAULT_SECRET_B64`, eliminating Unicode smart-quote (`\u2018`/`\u2019`) injection surfaces.
  - Added strict SSRF and downgrade guards on proxy redirects (`PROXY_REDIRECT_PRIVATE_TARGET` blocks public-to-private/loopback/metadata hops; `PROXY_REDIRECT_DOWNGRADE` blocks `https → http`).
  - Tightened `isAllowedSidecarHost` to reject arbitrary single-label intranet hostnames while keeping Antigravity plugin & loopback port-forward hosts allowed, and enforced `Host` validation BEFORE static HTML jail delivery; added leading-dash flag guards (`isSafeCliToken`) on `agentapi` routes and strict base64 validation on SSH remote bootstrap.
  - Added `isMarketplaceManagedInstall` (skipping out-of-band self-update when `.marketplace-managed` is present) and `verifyDetachedEd25519Signature` support in `update-installer.ts`.
- **28 Official Native Antigravity Theme Plugins & Standalone Marketplace Pack (`native-theme-plugin.ts`, `scripts/build.mjs`, `plugin/plugin.json`, `plugin/README.md`):**
  - Built an official Antigravity `themes/<id>.json` generator shipping all **14 dual-polarity Oasis flagships** (**28 native themes**, strictly within the 32-theme cap, strictly opaque `#RRGGBB` core seeds, zero reserved built-in label collisions, full Prism syntax maps, and WCAG AA `>= 4.5:1` / AAA `>= 7.0:1` guarantees) directly inside `dist/plugin/themes/` — selectable natively under **Settings > Appearance > Preset** with zero CDP required.
  - Staged a zero-code, zero-CDP standalone Marketplace Theme Plugin pack at `dist/marketplace-themes/` (`agy-oasis-themes`, 124 KB, `agy plugin validate --strict` 0 findings), removed stale `plugin/.DS_Store`, and updated plugin manifests & README counts (`24 → 42`).
- **Flagship Trio Precision & Global Design Language Across All 42 Themes (`presets-meta.ts`, `preset-syntax.ts`, `token-generator.ts`, `css-compiler.ts`, `host-css-layers.ts`, `styles.ts`, `styles-controls.ts`, `styles-full.ts`):**
  - Precision-calibrated the flagship trio fusing **Ghostty typography × Neovim syntax × Linear restraint × Dieter Rams industrial craft**: **Atelier** (default · matte graphite `#111318` / Swiss ceramic `#F6F6F4` with Nordic periwinkle focus and calibrated lavender/mint-teal syntax), **Flexoki** (warm cotton paper `#FDFAEF` / anti-halation sumi-espresso `#13110F` for 8-hour comfort), and **Nocturne** (midnight blue-violet obsidian `#11121A` / porcelain twilight `#F3F5FB` with ice-cyan & coral-rose accents).
  - Elevated **all 42 themes** with unified motion cadence tokens (`--oasis-dur-press: 120ms`, `--oasis-dur-panel: 210ms`, `--oasis-dur-theme: 360ms`), de-carded sidebar rows (tonal wash + 2px left accent rail instead of nested boxes), recessed Dieter Rams code wells with hairline headers & quiet tabular line numbers, low-fatigue harmonized semantic colors (eliminating zero-red RGB green clipping in light mode), and strict overlay-only Liquid Glass.
- **Environment-Harmonized macOS Desktop Companion (`OasisDesktopPetCanvas.swift`, `OasisDesktopPetMetal.swift`):**
  - Tinted Metal contact shadows (`shadowRGB`) and ambient rim lighting subtly to the active theme's surface and accent while preserving 100% original character artwork.
  - Added smoothly damped **Calm Busy-State Presence** (`busyPresenceAlpha`: recedes gently to `0.80–0.93` during sustained `working`/`reading` when unengaged, gliding swiftly back to `1.0` on hover, interaction, `waiting`, `error`, or `idle`).
- **Runtime, Audio, Usage & Rollback Reliability (`native-studio-loader.ts`, `stage-audio.ts`, `update-rollback.ts`, `oasis-db-usage.ts`, `daemon-loops.ts`, `PetSpecimenVisual.tsx`, `OasisDesktopPetLocalClip.swift`):**
  - Hardened cold-Hub Studio lazy loading, ambient soundscape audio lifecycle teardown, atomic update rollback recovery, exact UTC-boundary usage window queries, custom pet WebP/specimen rendering, and Studio overview/quota card spacing (`747` automated tests passing).

## 简体中文

### 全栈安全深度加固、28 套原生 Antigravity 主题插件、旗舰设计语言升级与环境融合桌面伴侣
- **全栈安全与可靠性加固（`rule-webhook.ts`、`vault-platform.ts`、`credential-vault.ts`、`proxy-redirect.ts`、`sidecar-http.ts`、`sidecar-sdk-routes.ts`、`ssh-discovery.ts`、`update-installer.ts`）：**
  - Webhook 消除 DNS 重绑定 TOCTOU 窗口：将通过安全校验的解析 IP 直接固定至 `node:https` TLS 套接字（保留 SNI 主机名与证书校验，禁止 3xx 重定向）。
  - Windows 凭据库 PowerShell 改为静态零插值脚本，改用环境变量 `OASIS_VAULT_TARGET` / `OASIS_VAULT_SECRET_B64` 传参，彻底根除 Unicode 弯引号注入面。
  - 代理重定向新增公网跳私网/回环/元数据拦截（`PROXY_REDIRECT_PRIVATE_TARGET`）与 `https → http` 降级拦截（`PROXY_REDIRECT_DOWNGRADE`）。
  - 收紧 Sidecar `Host` 白名单（拒绝任意单标签内网域名，并将校验前移至静态文件响应之前）；为 `agentapi` 路由补齐防 `-` 旗标注入校验，为 SSH 远端引导脚本补齐严格 Base64 校验；更新器新增 Marketplace 托管检测与 Ed25519 分离签名验签能力。
- **28 套官方原生 Antigravity 主题插件与独立市场包（`native-theme-plugin.ts`、`scripts/build.mjs`、`plugin/plugin.json`、`plugin/README.md`）：**
  - 新增官方 `themes/<id>.json` 生成器，将 **14 大双极旗舰（28 套深浅主题，严守 32 套上限、核心色严禁透明、零内置保留名冲突、全量 Prism 语法与 WCAG AA/AAA 对比度）** 直接随插件发布，无需开启 CDP 即可在 Antigravity **设置 → 外观 → 预设** 一键启用。
  - 构建产物同步生成零代码、零 CDP 的纯主题市场包 `dist/marketplace-themes/`（`agy-oasis-themes`，124 KB，`agy plugin validate --strict` 零警告），清理冗余 `.DS_Store` 并同步清单与文档中的 42 主题描述。
- **三旗舰精修与全部 42 套主题统一设计语言（`presets-meta.ts`、`preset-syntax.ts`、`token-generator.ts`、`css-compiler.ts`、`host-css-layers.ts`、`styles.ts`、`styles-controls.ts`、`styles-full.ts`）：**
  - 融合 **Ghostty 排版 × Neovim 语法层次 × Linear 克制感 × Dieter Rams 工业设计** 精修三大旗舰：**静域青石 Atelier**（默认主题 · 哑光石墨 `#111318` / 陶瓷白 `#F6F6F3` + 淡紫/薄荷青语法）、**墨纸柔光 Flexoki**（温润宣纸 `#FDFAEF` / 抗光晕松烟墨 `#13110F`）与 **星夜琉璃 Nocturne**（午夜蓝紫 `#11121A` / 浅瓷暮光 `#F3F5FB` + 冰青/珊瑚色）。
  - 面向 **全部 42 套主题** 统一升级动效节律令牌（按钮 `120ms` / 面板 `210ms` / 主题切换 `360ms`）、侧栏去卡片化（柔和面色 + 2px 左侧高亮轨取代嵌套边框）、Dieter Rams 内凹代码井（细线标题栏 + 静谧等宽行号）、全主题统一低疲劳语义色与仅限浮层的液态毛玻璃。
- **桌宠环境融合与专注减噪（`OasisDesktopPetCanvas.swift`、`OasisDesktopPetMetal.swift`）：**
  - 在完整保留角色原画的前提下，使 Metal 接地投影色（`shadowRGB`）与环境边缘光随当前主题表面与主色柔和融合。
  - 新增平滑阻尼 **工作期安静退场（Calm Busy-State Presence）**：持续处于 `working`/`reading` 且未被触碰悬停时柔降存在感（透明度缓降至 `0.80–0.93`），悬停、互动、待确认或空闲时迅捷回升至 `1.0`。
- **运行时、音景、统计与回滚可靠性加固（`native-studio-loader.ts`、`stage-audio.ts`、`update-rollback.ts`、`oasis-db-usage.ts`、`daemon-loops.ts`、`PetSpecimenVisual.tsx`、`OasisDesktopPetLocalClip.swift`）：**
  - 加固冷启动 Hub 懒加载 Studio、专注音景生命周期释放、原子回滚恢复、跨 UTC 日边界统计查询、自定义宠物 WebP 与预览渲染及 Studio 卡片排版（全量 `747` 项自动化测试通过）。

## 2.30.0 (2026-12-29)

## English

### Engineering Hardening, WebAudio Spatial Craft & Ambient Focus, Theme Portability, SSRF-Safe Webhooks & Multi-Day Analytics
- **Daemon Zero-Idle Churn, SQLite WAL Acceleration & Cached Test Pipeline (`daemon-loops.ts`, `oasis-db-usage.ts`, `oasis-db.ts`, `oasis-db-schema.ts`, `git-context.ts`, `snapshot-builder.ts`, `tests/_helpers.mjs`, `run-tests.mjs`, `.github/workflows/ci.yml`):**
  - Gated the 15s daemon telemetry tick and `focusChronometer.seedFromDatabase` behind actual ingestion changes (`databasesReparsed > 0 || eventsPersisted > 0`), added a 15-minute `circadianWarmth` solar tick, bounded `listFocusDaily` to trailing 400 days, and raised `DEFAULT_GIT_CACHE_TTL_MS` (`12s → 30s`).
  - Added WeakMap-backed prepared statement caching (`oasis-db-usage.ts`), SQLite migration `v4` composite indexes (`idx_quota_samples_reset_last`, `idx_external_workers_owner_created`), and 1-hour `getTranslation` LRU write debouncing to eliminate WAL write amplification on reads.
  - Added persistent source-stamped esbuild bundle caching in `tests/_helpers.mjs` and single-arch macOS CI builds (`AGY_OASIS_SINGLE_ARCH=1`, concurrency 4; Release keeps full universal `arm64 + x86_64`).
- **GPU-Composited Animations, Idle Blink Guard & Atomic `update --rollback` (`sidebar-beam.ts`, `preset-syntax.ts`, `living-stage.ts`, `update-rollback.ts`, `update-installer.ts`, `cli/update.ts`, `cli/doctor.ts`):**
  - Replaced non-composited `box-shadow` keyframes in `@keyframes oasis-sb-breath` with pure GPU-composited `opacity` on `[data-oasis-sb-running="true"]::before` (suppressed cleanly in Flat mode).
  - Paused `LivingStageEngine` idle blink timers after 60s of inactivity or when `prefers-reduced-motion: reduce` is active.
  - Implemented reversible atomic **`agy-oasis update --rollback`** (`update-rollback.ts`, reclaiming 87 LOC from `update-installer.ts`) saving the prior working plugin slot with cross-volume fallback, Windows retry semantics, and launcher refresh; aligned `doctor` guidance to `Oasis -> Health / Diagnostics`.
- **WebAudio Stereo Panning, Sympathetic Reverb & Zero-Asset Focus Soundscapes (`ambient-soundscape.ts`, `audio-voices.ts`, `audio-engine.ts`, `PianoOptions.tsx`, `commands-control.ts`):**
  - Added pitch-mapped `StereoPannerNode` imaging (`-0.42` bass left to `+0.42` treble right), felt-hammer strike warmth, and a featherweight dual-tap sympathetic resonance send bus (`0%` CPU on idle suspend).
  - Shipped procedural zero-asset **Focus Soundscapes** (`off` / `brown-noise` / `rain-window` / `lofi-warmth`) with soft ambient volume control across Stage, Studio, `⌘K` Command Palette, and `agy-oasis piano ambient <mode>`, respecting mute and screen-mirror suppression.
- **Light-Mode Flat Input Polish, 13-Locale Coverage, Cross-Editor Font Discovery & 1-Click Theme Export (`styles.ts`, `AtelierTypographyCard.tsx`, `v230-i18n.ts`, `font-discovery-editors.ts`, `theme-export.ts`, `AtelierCraftDrawer.tsx`):**
  - Restored unmistakable crisp white-porcelain contrast on Light-mode flat inputs/selects (`[data-flat="1"][data-oasis-scheme="light"]`) and localized the `Host Native` typography preset pill across all 13 locales.
  - Expanded font & ligature auto-discovery beyond Ghostty/POSIX Neovim to **VS Code**, **Windows Terminal**, **Kitty**, **Alacritty**, **WezTerm**, and **Windows Neovim**.
  - Added 1-click **Export Theme Config** (`Ghostty`, `VS Code`, `CSS Vars`) inside Appearance → Craft & Atmosphere.
- **SSRF-Safe HTTPS Webhooks, Live `ctxPct`/`durationMs` Rules, Multi-Day Analytics & UX Loops (`rule-webhook.ts`, `hook-receiver.ts`, `rules-helper.ts`, `AtelierRulesCard.tsx`, `TodayUsage.tsx`, `App.tsx`, `PetCustomAtlasPanel.tsx`, `command-palette-actions.ts`):**
  - Added HTTPS-only **`webhook`** reactive rule actions with strict SSRF & DNS-rebinding guards (`localhost`/private IPv4/IPv6/CGNAT/metadata blocked, `redirect: 'error'`, 4s timeout) and automatic Slack / Feishu / Discord payload formatting, wired live `ctxPct` & `durationMs` into `HookReceiver` rule evaluation, and added 1-click **Quick Recipes** in Studio Rules.
  - Added **`Today` / `7 Days` / `30 Days`** usage window switching in Studio Stats (`snapshot.usageWindows`), a top-level **Deferred Account Switch** relaunch banner in `App.tsx`, optional **Physics / Blend / FPS** controls in Custom Pet Atlas import, and **`Auto-Allow Guard`** + **Focus Soundscape** actions in the `⌘K` Command Palette.

## 简体中文

### 工程深度加固、WebAudio 立体声与专注白噪音、主题跨生态导出、SSRF 安全 Webhook 与多周期统计
- **守护进程空闲零扰动、SQLite WAL 读写提速与测试编译缓存（`daemon-loops.ts`、`oasis-db-usage.ts`、`oasis-db.ts`、`oasis-db-schema.ts`、`git-context.ts`、`tests/_helpers.mjs`、`ci.yml`）：**
  - 15 秒守护巡检与 `focusChronometer` 重建改为仅在有真实数据变动时广播，新增 15 分钟节律色温更新与 400 天热力图上界，并将 Git 状态缓存 TTL 提升至 `30s`。
  - 新增 WeakMap 预编译 SQLite 语句缓存、数据库迁移 `v4` 联合索引（`idx_quota_samples_reset_last`、`idx_external_workers_owner_created`）与翻译缓存 1 小时 LRU 写防抖，消除纯读取引发的 WAL 写放大。
  - 为 `tests/_helpers.mjs` 增加基于源码指纹的持久化 esbuild 缓存，并优化 macOS CI 单架构提速（Release 仍保持完整 `arm64 + x86_64` 通用包）。
- **纯 GPU 合成动效、待机眨眼降频与原子级版本回滚 `update --rollback`（`sidebar-beam.ts`、`preset-syntax.ts`、`living-stage.ts`、`update-rollback.ts`、`update-installer.ts`、`cli/update.ts`）：**
  - 将侧栏运行态呼吸光圈 `@keyframes oasis-sb-breath` 从重绘 `box-shadow` 迁移至 `[data-oasis-sb-running="true"]::before` 的纯 GPU 合成 `opacity`（扁平模式下自动静默）。
  - `LivingStageEngine` 闲置超过 60 秒或开启「减弱动态效果」时自动暂停待机眨眼计时器，将空闲 DOM 扰动彻底归零。
  - 上线可逆原子回滚命令 **`agy-oasis update --rollback`**（同时为 `update-installer.ts` 减负 87 行），支持跨卷兜底与 Windows 重试；将 `doctor` 提示路径对齐为 `Oasis -> Health / Diagnostics`。
- **WebAudio 立体声声像、共鸣混响与零素材专注白噪音（`ambient-soundscape.ts`、`audio-voices.ts`、`audio-engine.ts`、`PianoOptions.tsx`、`commands-control.ts`）：**
  - 为全部 4 种 WebAudio 声部加入按 MIDI 音高映射的立体声声像（`-0.42..+0.42`）、毡锤触键微暖瞬态与轻量双抽头共鸣混响总线（3 秒休眠后 `0%` CPU）。
  - 上线零外部音频资源的程序化 **专注氛围音景**（关闭 / 柔和布朗噪音 / 窗边微雨 / 黑胶暖底噪），贯通 Stage、Studio、`⌘K` 命令面板与 `agy-oasis piano ambient <模式>`，并自动服从静音与投屏免打扰。
- **浅色扁平输入框材质修复、13 语言全覆盖、全编辑器字体发现与一键主题导出（`styles.ts`、`AtelierTypographyCard.tsx`、`v230-i18n.ts`、`font-discovery-editors.ts`、`theme-export.ts`、`AtelierCraftDrawer.tsx`）：**
  - 为浅色扁平模式下的输入框与下拉框补齐白瓷微阶底色与 10% 发丝边，彻底消除与卡片背景融为一体的问题；将 `Host Native` 字体芯片接入全 13 语言本地化。
  - 字体与连笔自动发现扩展至 **VS Code**、**Windows Terminal**、**Kitty**、**Alacritty**、**WezTerm** 与 **Windows Neovim**。
  - 在外观工坊「材质与氛围精调」抽屉内新增一键 **导出主题配置**（`Ghostty` / `VS Code` / `CSS Vars`）。
- **SSRF 安全 HTTPS Webhook 规则、实时 `ctxPct`/`durationMs` 阈值、多周期用量与 UX 闭环（`rule-webhook.ts`、`hook-receiver.ts`、`rules-helper.ts`、`AtelierRulesCard.tsx`、`TodayUsage.tsx`、`App.tsx`、`PetCustomAtlasPanel.tsx`、`command-palette-actions.ts`）：**
  - 规则动作新增仅限 HTTPS 的 **`webhook`**，内置严格 SSRF 与 DNS 重绑定防护（拦截回环/私网 IPv4/IPv6/元数据地址、禁止重定向、4s 超时）并自动适配 Slack / 飞书 / Discord 载荷；`HookReceiver` 实时注入会话耗时与上下文占比并在 Studio 提供 3 个一键场景模板。
  - Studio 统计页新增 **`今日 / 近 7 天 / 近 30 天`** 切换器，顶栏增加 **账号切换排队** 提示与一键重启，自定义图集面板支持 **物理弹性 / 帧混合 / FPS** 选项，`⌘K` 命令面板新增 **自动放行安全审批** 与 **专注音景** 快捷切换。

## 2.29.0 (2026-12-29)

## English

### Architecture & Bundle Headroom, Light-Mode Visualizer Craft, Cross-Platform Parity, Native Joi GPU Throttle & Closed Workflow Loops
- **Lazy-Loaded Native Studio SPA (~400 KB Reclaimed from `stage-ui.js`) & `zh-TW` Pure Tree-Shaking (`studio-ui/chrome`, `open-studio.ts`, `native-page.tsx`, `browser-catalogs.mjs`):**
  - Split lightweight shared chrome & types into `@agy-oasis/studio-ui/chrome` and decoupled `OasisApp` + `STUDIO_CSS` out of `stage-ui.js` (`1278.4 KB → ~885 KB`, reclaiming nearly **400 KB** of immediate host injection payload!). Full-page `/oasis` now lazy-loads `studio-ui.js` on demand via mtime-cached CDP injection (`ensureHubStudioInjected` + `stage.emit` `loadNativeStudio`), mounting through `studio-ui`'s own Preact runtime (`renderEmbeddedStudio`) with zero cross-bundle hook collisions.
  - Annotated generated `zh-TW` dictionary calls (`/* @__PURE__ */`) in `scripts/browser-catalogs.mjs` to eliminate dead-code retention in `studio-ui.js`.
- **Light-Mode Visualizer Legibility, Dark Preview Parity & Flat Perf (`melodyhop-palette.ts`, 12 visualizers, `ThemePreview.tsx`, `css-compiler.ts`, `preset-syntax.ts`, `flat-shell-seam.ts`):**
  - Added adaptive `pal.specular` (`'253,253,255'` on Dark vs high-contrast deep theme-tinted jewel ink `>= 7:1` on Light) and migrated 12 visualizers (`arcade`, `caustic`, `celestial`, `chladni`, `duel`, `ferro`, `kintsugi`, `murmur`, `origami`, `pendulum`, `melodyhop`, `cyberpunk`) away from white-on-white strokes/particles over daylight surfaces.
  - Fixed `ThemePreview` dark composer surface inversion (`s0 → s3` / `s2`), added a keyboard `:focus-within` halo fallback when `composerFocusStyle: 'ring'` is active without the outer perimeter ring, paused hidden flat-mode `.oasis-sb-*` CSS animations, and throttled `flat-shell-seam.ts` probing (`>= 250ms` + geometry signature skip).
- **`agy` CLI 57-Theme Dual-Polarity Sync, 13-Locale Typography & 42-Theme Chinese Descriptions, Cross-Platform OS Notifications & Zero-Config WSL2 CDP (`agy-cli-themes.ts`, `typography-i18n.ts`, `theme-descriptions.ts`, `os-notify.ts`, `cdp-session.ts`, `doctor.ts`):**
  - `agy-oasis theme cli-sync` now exports all **14 adaptive Flagship Dark variants** (`oasis-prism-dark.json`, `oasis-ocean-dark.json`, `oasis-kanagawa-dark.json`, etc. — **57 files** total), applies `syntaxStyle` & `surfaceStyle`, auto-detects live OS dark/light polarity for `mode: 'auto'`, raises `.oasis-sync` cap to 64 KB, and retries Windows `EPERM`/`EBUSY` renames cleanly.
  - Replaced the EN/ZH-only shim in `AtelierTypographyCard.tsx` with full **13-locale** type-checked i18n (`oasis.typo.*`) and localized all **42** theme preview descriptions into Simplified & Traditional Chinese.
  - Added zero-dependency cross-platform OS notifications (`notify-send` on Linux, WinRT Toast via PowerShell on Windows/WSL2, `osascript` fallback on macOS) so reactive rules fire even when `OasisAudioCompanion` is unavailable; added cached zero-config WSL2 `/mnt/c/Users/*/AppData/Roaming/Antigravity` CDP auto-discovery; replaced the unsafe `setx PATH` doctor hint on Windows with safe PowerShell `[Environment]::SetEnvironmentVariable`.
- **macOS Native Joi GPU Rate Throttle, Power/Thermal Observers, WebP Atlas Importer & Native C/Swift Structural Splits (`OasisDesktopPetLife.swift`, `OasisDesktopPetLayout.swift`, `OasisDesktopPetDisplayLink.swift`, `OasisDesktopPetCanvasInput.swift`, `hook-{common.h,json.c,transport.c}`, `pet-webp.ts`):**
  - Wired `localClip.hologramNeedsHighRate` into `computeDesiredDisplayState` and removed the unconditional `state.character == "joi"` 120Hz lock so resting Hologram/steady Joi runs at calm 30Hz (1:1 with 30fps HEVC clips) and boosts to 60–120Hz instantaneously on hover, tap, glitch, crossfade, or gesture; added live `NSProcessInfoPowerStateDidChange` and `thermalStateDidChangeNotification` observers with `.serious`/`.critical` thermal throttling.
  - Upgraded custom WebP atlas imports (`pet-webp.ts`) to decode cell-`(0,0)` `preview.png`, detect per-row active frames, and apply `#FF00FF` magenta chromakey cleanly via native `sips`/`dwebp`/`ffmpeg`; aligned PNG/WebP (`8 MiB`) and ZIP (`16 MiB`) upload caps across Studio UI and daemon HTTP routes.
  - Split `native/hook-probe/agy-oasis-hook.c` (`1197 LOC`) into `hook-common.h` + `agy-oasis-hook.c` (168 LOC) + `hook-json.c` (573 LOC) + `hook-transport.c` (381 LOC) (still **zero heap symbols**, updated across `build.sh`, `install.ps1`, CI & Release workflows) and extracted `OasisDesktopPetCanvasInput.swift` (345 LOC) from `OasisDesktopPetCanvas.swift` (`1168 → 839 LOC`).
- **Closed High-ROI Workflow Loops (`CacheAdvisorCard.tsx`, `StudioNavigation.tsx`, `commands-search.ts`, `mcp-tools.ts`, `PowerAiCard.tsx`, `GeneralSettings.tsx`):**
  - Upgraded `CacheAdvisorCard` and `CacheAdvisorBanner` with 1-click **`/compact`**, **`Fork`**, and **`Focus`** action buttons.
  - Wired local transcript/artifact/code/command search (`session.searchHistory`) end-to-end across Studio **PageSearch** (debounced live results), CLI **`agy-oasis search <query>`** (with shell completion), and MCP tool **`oasis_search_history`** (10 MCP tools total).
  - Removed the 2 dead `Thinking`/`Title` translator switches from `PowerAiCard` (keeping live `Intent`, `Enhance`, and `Default Provider`) and exposed the **Turbo Auto-Allow Guard** toggle across all 13 locales in **General Settings**.

## 简体中文

### 架构减负与包体扩容、浅色舞台可读性精修、跨平台一致性、Joi 原生 GPU 节流与效率工作流闭环
- **全页 Studio 懒加载（为 `stage-ui.js` 释放近 400 KB 余量）与 `zh-TW` 纯函数 Tree-Shaking（`studio-ui/chrome`、`open-studio.ts`、`native-page.tsx`、`browser-catalogs.mjs`）：**
  - 拆分轻量共享模块 `@agy-oasis/studio-ui/chrome`，将 `OasisApp` 与 `STUDIO_CSS` 彻底移出 `stage-ui.js`（`1278.4 KB → ~885 KB`，立减近 **400 KB** 宿主注入载荷）。全页 `/oasis` 通过 mtime 缓存的 CDP 通道按需懒加载 `studio-ui.js`，并经由 `studio-ui` 独立 Preact 运行时渲染，零跨包钩子冲突。
  - 为 `zh-TW` 词典生成函数补齐 `/* @__PURE__ */` 标注，消除无效保留代码。
- **12 套浅色模式视觉舞台防“白底白字”、暗色预览校正与扁平性能优化（`melodyhop-palette.ts`、12 套视觉舞台、`ThemePreview.tsx`、`css-compiler.ts`、`preset-syntax.ts`、`flat-shell-seam.ts`）：**
  - 新增自适应 `pal.specular`（暗色保持冷珍珠白，浅色自动切换至与主题色同源且对比度 `≥ 7:1` 的深墨高光），全面修复 12 套视觉舞台在浅色画布上白线/白粒子不可见的问题。
  - 修复 `ThemePreview` 暗色输入框底色反陷（`s0 → s3`/`s2`），为扁平 + `ring` 模式在无外围光环时补齐 `:focus-within` 键盘焦点光晕兜底，暂停扁平模式下被隐藏的 `.oasis-sb-*` 动画，并为 `flat-shell-seam.ts` 增加 `250ms` + 几何签名节流。
- **`agy` CLI 57 套双极主题同步、13 语言排版卡片 + 42 套主题中文描述、跨平台系统通知与 WSL2 零配置 CDP 自动发现（`agy-cli-themes.ts`、`typography-i18n.ts`、`theme-descriptions.ts`、`os-notify.ts`、`cdp-session.ts`、`doctor.ts`）：**
  - `agy-oasis theme cli-sync` 现同步导出全部 **14 套双极旗舰暗色变体**（`oasis-prism-dark.json`、`oasis-ocean-dark.json`、`oasis-kanagawa-dark.json` 等，共 **57 份**主题），完整应用 `syntaxStyle` / `surfaceStyle` 并自动检测当前系统明暗极性，将 `.oasis-sync` 状态上限提升至 64 KB 且补齐 Windows `EPERM`/`EBUSY` 原子重命名重试。
  - 移除 `AtelierTypographyCard.tsx` 的中英硬编码补丁，升级为全 **13 语言**类型安全国际化（`oasis.typo.*`），并将全部 **42 套**主题简介完整本地化为简/繁体中文。
  - 新增零依赖跨平台 OS 通知兜底（Linux `notify-send`、Windows/WSL2 PowerShell WinRT Toast、macOS `osascript`），非 macOS 环境下触发规则提醒也能即时送达；新增 WSL2 `/mnt/c/Users/*/AppData/Roaming/Antigravity` 零配置 CDP 自动发现；将 Windows `doctor` 中不安全的 `setx PATH` 提示替换为安全的 PowerShell 用户环境变量命令。
- **macOS 原生 Joi GPU 动态帧率节流、电源/热状态监听、WebP 自定义图集解码与 C/Swift 模块拆分（`OasisDesktopPetLife.swift`、`OasisDesktopPetLayout.swift`、`OasisDesktopPetDisplayLink.swift`、`OasisDesktopPetCanvasInput.swift`、`hook-{common.h,json.c,transport.c}`、`pet-webp.ts`）：**
  - 将已就绪的 `localClip.hologramNeedsHighRate` 接入 `computeDesiredDisplayState` 并移除 `state.character == "joi"` 无条件 120Hz 锁帧：全息/静态 Joi 静息时降至与 30fps HEVC 精确对齐的 30Hz，悬停、轻点、溶图、相位闪烁或手势时瞬时拉升至 60–120Hz；新增实时低电量与系统热状态（`.serious`/`.critical`）监听降频。
  - WebP 自定义图集导入支持通过系统原生 `sips`/`dwebp`/`ffmpeg` 解码生成首帧 `preview.png`、精准探测每行有效帧并支持 `#FF00FF` 品红抠图；前后端统一上传上限（单图 ≤ 8 MB，ZIP ≤ 16 MB）。
  - 将逼近门禁的 `agy-oasis-hook.c`（1197 LOC）拆分为 `hook-common.h` + `agy-oasis-hook.c`（168 LOC）+ `hook-json.c`（573 LOC）+ `hook-transport.c`（381 LOC）（继续严守零堆分配，全平台构建脚本与 CI/Release 同步更新）；将 `OasisDesktopPetCanvas.swift`（1168 → 839 LOC）拆出 `OasisDesktopPetCanvasInput.swift`（345 LOC）。
- **打通高价值 AI 效率闭环（`CacheAdvisorCard.tsx`、`StudioNavigation.tsx`、`commands-search.ts`、`mcp-tools.ts`、`PowerAiCard.tsx`、`GeneralSettings.tsx`）：**
  - `CacheAdvisorCard` 与 `CacheAdvisorBanner` 新增一键 **`/compact`**、**`Fork` 分支**与 **`Focus` 定位**行动按钮，让配额与缓存建议直接可执行。
  - 将本地历史检索（`session.searchHistory`）全面接入 Studio 顶部全局搜索 **`PageSearch`**（260ms 防抖异步结果）、CLI **`agy-oasis search <query>`**（含 zsh/bash/fish 自动补全）及 MCP 工具 **`oasis_search_history`**（共 10 项 MCP 工具）。
  - 清理 `PowerAiCard` 中 2 项无后端消费者的失效翻译开关（保留生效的意图预测、提示增强与默认 BYOK 提供商），并在「通用设置」中全 13 语言暴露 **Turbo 自动放行守卫（`AutoAllowGuard`）** 独立开关。

## 2.28.1 (2026-12-29)

## English

### Dark-Mode Tactile Craft Restoration, Native CSS `mask-image` Scroll Feathering, Borderless Running Rows & Velvet `Oasis Prism` Dark
- **Eliminated Dark-Mode Fake Transparency & Pseudo-Glass White Top Hairlines (`host-css-layers.ts`, `preset-syntax.ts`, `ThemePreview.tsx`):**
  - Restored solid matte elevation (`var(--oasis-s3)`, `+7..+10` RGB above canvas) on the Dark-mode flat composer dock and removed the colliding `12%` white top inset highlight (`inset 0 1px 0`) that clashed with the outer perimeter ring.
  - Restored zero-border silk-smooth editorial inline `<code>` capsules in Dark flat mode (keeping crisp white-porcelain bordered tiles strictly scoped to `[data-oasis-scheme="light"]`).
  - Removed the stray `7%` white top inset line from Dark active sidebar rows and embedded flat cards (keeping micro-porcelain highlight exclusively in Light mode where white top-edge light is physically coherent).
- **Native CSS `mask-image` Scroll Feathering (`flat-shell-seam.ts`, `dom-applier.ts`, `runtime.ts`, `preset-syntax.ts`):**
  - Replaced non-overlapping Flex header `backdrop-filter` + fake bottom shadow with native CSS `mask-image` top/bottom alpha feathering (`18px` top / `14px` bottom) automatically attached via `syncScrollFeatherMarker` to the exact conversation message scroll viewport — works cleanly across Flex-sibling layouts in both Light and Dark modes with zero dirty shadow band and zero clipping of headers, composers, popovers, or browser holes (cleanly suppressed when `glassMaterial: 'opaque'`).
- **Borderless Sidebar `Running` Rows (`preset-syntax.ts`):**
  - Stripped residual 4-sided gray borders/box-shadows and `oasis-sb-breath` / `.oasis-sb-orbit` outer frames on `Running` sidebar rows in Flat Borderless mode, keeping only the sleek pulsing 2px left rail (`.oasis-sb-rail`) and soft interior sheen.
- **Recalibrated `Oasis Prism` Dark & Velvet Optical Depth (`presets-meta.ts`, `preset-syntax.ts`, `host-css-layers.ts`):**
  - Lifted `prism` Dark from cold near-black `#0C0F16` + neon cyan to matte velvet charcoal-slate (`#121519`, `s3: #1A1C20`) paired with restrained platinum-ice blue (`#86C2E4`), warm silk ivory ink (`#E8E7E1`, `inkWarmth: 0.14`, `Lc -91.4`), harmonized low-glare mineral syntax, and gently elevated Dark dual-focal atmospheric mesh (`6.2% / 4.4%` subtle) for genuine velvety optical depth.

## 简体中文

### 暗色哑光质感精修、原生 CSS `mask-image` 滚动羽化、侧栏 `Running` 行去灰框与 `Oasis Prism` 暗色丝绒重调
- **彻底移除暗色扁平下的“假透明”与伪玻璃白顶线（`host-css-layers.ts`、`preset-syntax.ts`、`ThemePreview.tsx`）：**
  - 暗色扁平输入框恢复实色哑光抬升（`var(--oasis-s3)`，稳定高于画布 `+7..+10` RGB），移除此前 74% 稀释透明及撞在外围光环内侧的 12% 顶部白线，恢复沉稳建筑体量感。
  - 暗色扁平行内 `<code>` 恢复零边框丝滑胶囊，消除满屏“亮边小方框”（白瓷微边与内沿高光仅精准作用于浅色模式 `[data-oasis-scheme="light"]`）。
  - 移除暗色侧栏选中行与内置卡片顶部错位感白丝线，仅保留干净利落的 2px 左侧主题标尺（微瓷顶沿高光严格限定浅色模式）。
- **原生 CSS `mask-image` 对话滚动羽化（`flat-shell-seam.ts`、`dom-applier.ts`、`runtime.ts`、`preset-syntax.ts`）：**
  - 针对 Antigravity 顶栏与对话滚动区为上下 Flex 兄弟节点的真实布局，用原生 CSS `mask-image`（顶部 18px / 底部 14px 柔和渐隐）取代无效顶栏毛玻璃与底阴影，并通过 `syncScrollFeatherMarker` 精准定位对话滚动容器（绝不误伤顶栏、输入框、浮层或浏览器透明区），明暗双极零脏影；切至「实色」浮层玻璃时自动关闭。
- **彻底消除扁平侧栏 `Running` 项残留的四边灰线框（`preset-syntax.ts`）：**
  - 在扁平无边框模式下清除侧栏运行中对话行残留的四边灰框与外圈框线，仅保留纤细呼吸的 2px 左侧流光轨（`.oasis-sb-rail`）与柔和扫光，侧栏视觉完整统一。
- **重调 `Oasis Prism`（绿洲棱镜）暗色丝绒炭蓝配方（`presets-meta.ts`、`preset-syntax.ts`、`host-css-layers.ts`）：**
  - 将暗色底色从偏冷过暗的 `#0C0F16` 抬升至沉稳丝绒炭蓝 `#121519`（输入框 `#1A1C20`），将高饱和亮青收敛为克制冰铂蓝 `#86C2E4`，配合微暖丝绸白墨字（`#E8E7E1`，`inkWarmth: 0.14`，`Lc -91.4`）、低疲劳矿物语法色与暗色双焦点柔光（`6.2% / 4.4%`），呈现耐看的高定哑光层次。

## 2.28.0 (2026-12-29)

## English

### Borderless with Optical Depth: In-App Spatial Liquid Glass, 3 Original Signature Flagships (42 Themes), Default Prismatic Composer Bar & Light-Mode Ink Calibration
- **In-App Spatial Liquid Glass (`host-css-layers.ts`, `preset-syntax.ts`, `css-compiler.ts`, `flat-shell-seam.ts`):**
  - 100% pure CSS with zero Electron `app.asar` modification: frosted sticky headers (`blur(20px) saturate(165%)`, 74% opacity) paired with progressive ~20px downward scroll feathering so scrolled text and tables softly dissolve under the bar instead of clipping harshly.
  - Floating Liquid Glass composer dock (`blur(24px) saturate(170%)`, top specular refraction highlight + soft ambient lift) and subtle flat micro-glass optical sheen (`inset 0 1px 0`) on active sidebar rows and embedded flat cards while preserving zero hard borders; cleanly suppressed when `glassMaterial: 'opaque'`.
  - Upgraded **Dual-Focal Atmospheric Mesh** (`buildAmbientWashCss`) active in both Light and Dark modes (`subtle` and `luminous`, cleanly off under `ambientWash: 'off'`), with Blink-serialized radial-gradient preservation in `flat-shell-seam.ts`.
- **3 Original OASIS Dual-Polarity Signature Flagships (39 → 42 Curated Themes, 14 Dual-Polarity Flagships, 56 Polarity Variants across 13 Locales):**
  - **Oasis Prism (`prism` · 绿洲棱镜)**: Optical cool-porcelain daylight (`#F5F7FA`) + Swiss cobalt (`#2863E8`) / zero-purple deep-space velvet (`#0C0F16`) + star-ring ice blue (`#6ECAFF`) & stardust gold.
  - **Celadon (`celadon` · 天青汝窑)**: Song Dynasty Ru-ware sky-after-rain porcelain (`#F0F5F5`) + agate celadon (`#1E6B7B`) / shadow-celadon ink glaze (`#10171A`) + ice-crackle cyan (`#86C7CE`) & restrained Kintsugi gold.
  - **Aperture (`aperture` · 徕卡光圈)**: Leica anodized silver-magnesium (`#F4F4F2`) + surgical Leica crimson (`#BA2C2C`) / zero-cast matte magnesium darkroom black (`#111214`) + darkroom crimson (`#E34F47`) paired with an APCA-W3 perceptual red-button ink solver so crimson primary buttons render crisp white lettering (`Lc = -70.3`) instead of murky dark-on-red.
- **Default Multicolored Prismatic Composer Bottom Bar When Outer Ring Is Absent (`css-compiler.ts`, `ThemePreview.tsx`):**
  - Under default `composerFocusStyle: 'auto'` (and explicit `'line'`), whenever the outer perimeter ring is not active (e.g., perimeter ring disabled or Zen mode), Oasis now automatically enables a 4-stop theme-harmonized prismatic bottom bar (`--oasis-beam-0..3`) across all surface styles — whisper-fine `1.5px` at rest gliding smoothly to `2px` full vibrancy on `:focus-within` — while maintaining 100% strict mutual exclusion (`background-image: none`) whenever the outer ring is active (`[data-oasis-ring="1"]`), `'ring'`, or `'none'`.
- **Light-Mode Editorial & Vibe Band Polish + Studio Appearance Grid Fix (`melodyhop-palette.ts`, `band-renderer.ts`, `preset-syntax.ts`, `styles-appearance.ts`, `ThemePreview.tsx`):**
  - Deepened Light-mode Vibe Band ink (`rgb(26,33,46)` + `+0.14px` stroke weight and deep fountain-pen accent hues) for razor-crisp readability over pale daylight canvases.
  - Separated Light-mode Swiss table headers (`2.2%` wash + `12%` 1px bottom hairline) from translucent white-porcelain inline `code` chips with inner specular rim and soft elevation.
  - Fixed a CSS Grid row-stretch regression in Studio Appearance (`.oasis-theme-grid` `grid-template-rows: auto 1fr; align-items: start;`) where expanding to 42 themes stretched the live preview card and pushed the preview composer and Craft & Atmosphere drawer below the fold; synced `ThemePreview` with dual-focal mesh, frosted header, floating glass dock, 2-line description clamp, and live prismatic bottom bar; packed cross-module `oasis:stage-css` dictionary so `stage-ui.js` stays comfortably below `1280 KB`.

## 简体中文

### 无框而有景深：应用内空间液态毛玻璃、3 套原创双极旗舰主题（全系 42 套）、无外环默认多彩底线与浅色排版精雕
- **应用内空间液态毛玻璃（100% 纯 CSS，零修改 Electron `app.asar`）：**
  - **悬浮磨砂顶栏 + 顶部渐进羽化**：半透明磨砂顶栏（`blur(20px) saturate(165%)`，74% 透光）叠加 ~20px 向下渐进羽化阴影，向上滚动的正文、表格与代码块柔和虚化穿透，告别生硬截断。
  - **悬浮液态玻璃输入底座 + 扁平微玻璃光泽**：底部输入框升级为 `blur(24px) saturate(170%)` 悬浮玻璃底座（顶部 1px 折光高光线 + 柔和漫射投影），同时为扁平选中侧栏行与内置卡片补齐零硬边框的微玻璃顶沿光泽；选择「实色」浮层玻璃时干净关闭。
  - **明暗双极双焦点极光底景（Dual-Focal Atmospheric Mesh）**：浅色与深色模式均提供克制的主/辅双焦点极光底景（支持柔和 / 明晰 / 关闭），并在运行时边缝探测（`flat-shell-seam.ts`）中精准保留 Blink 序列化径向渐变。
- **3 套 OASIS 原创双极旗舰主题（39 → 42 套精选主题，14 大双极旗舰，56 组明暗变体，覆盖 13 国语言）：**
  - **绿洲棱镜（`prism` / Oasis Prism）**：通透光学冷瓷白（`#F5F7FA`）× 瑞士光学钴蓝 / 零紫偏深空绒黑（`#0C0F16`）× 星环冰蓝（`#6ECAFF`）与暖星尘金。
  - **天青汝窑（`celadon` / Celadon）**：宋代雨过天青瓷白（`#F0F5F5`）× 玛瑙青瓷（`#1E6B7B`） / 影青墨釉（`#10171A`）× 冰裂天青（`#86C7CE`）与克制金缮暖金。
  - **徕卡光圈（`aperture` / Aperture）**：阳极氧化冷银镁白（`#F4F4F2`）× 手术刀式徕卡绯红 / 零彩偏暗房哑光镁黑（`#111214`）× 暗夜绯红（`#E34F47`），并升级 APCA-W3 红系按钮感知求解器，确保暗夜徕卡红主按钮始终呈现纯净高对比白字（`Lc = -70.3`）。
- **无外层光环时默认启用多彩底部横线（`css-compiler.ts`、`ThemePreview.tsx`）：**
  - 在默认「自动（`auto`）」与「底横杠（`line`）」模式下，只要输入框当前没有外层光环（例如关闭了外围光环或处于 Zen 模式），所有界面材质默认自动启用与当前主题 4 色（`--oasis-beam-0..3`）和谐共鸣的流彩底线——静置 `1.5px` 轻盈微彩，聚焦平滑过渡至 `2px` 明晰流彩；一旦外层光环生效（`[data-oasis-ring="1"]`）或选为「炫彩外框 / 极简无」，底线严格隐藏，100% 互斥。
- **浅色模式编程乐队墨度校准、白瓷代码胶囊与 Studio 外观排版修复：**
  - 压深浅色模式编程乐队（Vibe Band）小人线条至深靛墨色（`rgb(26,33,46)`）并增加 `+0.14px` 线宽，配合深钢笔淡彩强调色，在浅色画布上清晰克制不轻飘。
  - 拉开浅色扁平表格表头与行内代码胶囊层级：表头采用 2.2% 轻色阶 + 12% 细底线，行内 `code` 升级为带微亮内沿高光的半透白瓷胶囊。
  - 修复主题扩充至 42 套后 Studio 外观页左栏实时预览卡片被右侧网格异常纵向拉伸（底部输入框与「材质与氛围精调」抽屉被顶出首屏）的 CSS Grid 布局缺陷，并让 `ThemePreview` 同步实时展示双焦点底景、磨砂顶栏、悬浮玻璃输入底座与多彩底线；新增 `oasis:stage-css` 跨模块共享字典压降体积，严守 `stage-ui.js <= 1280 KB` 红线。

## 2.27.5 (2026-12-29)

## English

### Pixel-Zero Seamless Flat Inset Dissolution (`flat-shell-seam.ts`, `preset-syntax.ts`, `dom-applier.ts`, `runtime.ts`)
- **Fixed Remaining ~2–4% (`+5..+10` RGB) 1px Rounded Main-Pane Rim in Flat Borderless Mode:**
  - Replaced blanket `:not(.surface-opaque):not(.surface-opaque *)` and `:not(.surface-glass):not(.surface-glass *)` exclusions in `THEME_FLAT_CSS` (which skipped every descendant when a pane wrapper carried `.surface-opaque`) with scoped non-pane floating-popover exclusions, keeping real floating Tahoe Liquid Glass menus/dialogs intact while flattening structural shells and their descendants.
  - Upgraded direct-parent-only `div:has(>[data-testid="conversation-view"])` selectors to full-depth descendant `:is(div,section,main):has([data-testid="conversation-view"],[data-testid="side-panel-body"],[data-testid="overview-panel"],[data-testid="aux-pane-split"],.agy-sheet,.agy-inset-shell)` on both elements and separate `::before`/`::after` pseudo-elements, also zeroing Tailwind v3/v4 ring and shadow variables (`--tw-ring-shadow`, `--tw-inset-ring-shadow`, `--tw-shadow`, `--tw-inset-shadow`).
  - Added a zero-idle-cost runtime seam detector (`packages/stage-ui/src/modules/flat-shell-seam.ts`, wired into `StageRuntime` and cleaned up on disable / `clearThemeFromDocument`): walks multi-level pane ancestors, probes live rendered pane boundaries via `document.elementsFromPoint()` (catching inner/sibling wrappers and `padding: 1px` gradient bezels), and scans shell children for `pointer-events: none` / `<svg>` decorative overlays skipped by `elementsFromPoint`, tagging them with `data-oasis-flat-shell` / `data-oasis-flat-bg` / `data-oasis-flat-rim` while strictly preserving browser holes, floating menus, composer cards, and Oasis `ambientWash` (`radial-gradient(75% 180px at 50% -40px, ...)`).

## 简体中文

### 彻底清零扁平无边框模式下主画布外圈最后 1px 淡轮廓（`flat-shell-seam.ts`、`preset-syntax.ts`、`dom-applier.ts`、`runtime.ts`）
- **修复主对话区外围残留的极淡（`+5..+10` RGB）1px 圆角细线：**
  - 修复 `THEME_FLAT_CSS` 中 `:not(.surface-opaque *)` / `:not(.surface-glass *)` 宽泛排除导致带 `.surface-opaque` 的主画布外层祖先连带跳过全部子孙节点去边框的问题，收紧为仅保护真实浮层菜单与弹窗。
  - 将仅限直接父级的 `div:has(>[data-testid="conversation-view"])` 升级为全层级祖先匹配 `:is(div,section,main):has(...)`，同步作用于元素本体及独立 `::before` / `::after` 伪元素，并清零 Tailwind v3/v4 环形与投影变量（`--tw-ring-shadow`、`--tw-inset-ring-shadow`、`--tw-shadow`、`--tw-inset-shadow`）。
  - 新增零空转运行时边缝探测模块（`packages/stage-ui/src/modules/flat-shell-seam.ts`，接入 `StageRuntime` 并在切换非扁平或关闭主题时彻底清除）：向上遍历全层级画布祖先，对真实渲染边界执行 `document.elementsFromPoint()` 探测（精准捕获任意深度内层/外层圆角壳及 `padding: 1px` 渐变描边包裹层），并扫描被 `elementsFromPoint` 跳过的 `pointer-events: none` / `<svg>` 装饰性描边遮罩层，分别标记 `data-oasis-flat-shell` / `data-oasis-flat-bg` / `data-oasis-flat-rim` 以实现像素级零色差融合，同时严格保留嵌入式浏览器透明区、浮层菜单、输入框与 Oasis 顶部环境光（`ambientWash`）。

## 2.27.4 (2026-12-29)

## English

### Full-Stack 4-Way Engineering, Aesthetic, Native Companion & Cross-Platform Hardening Audit
- **Native macOS Swift Companion & C Hook Probe (`OasisDesktopPet*.swift`, `agy-oasis-hook.c`):**
  - Fixed a 120Hz ProMotion + `AVQueuePlayer` sleep spinlock when Hologram Joi transitioned from automatic portrait mode into sleep (and eliminated explicit-hologram sleep fade-to-zero pop-back), ensuring strict `0.0%` CPU/GPU on sleep and gating portrait playback on `isMetalHologramReady`.
  - Fixed a `SIGTRAP` crash on out-of-range numeric fields in custom `oasis-pet.json` manifests (`Int(exactly: d.rounded())`), enforced mute/Zen/screen-mirror compliance on both Joi's local video window and Force Touch `PetHaptics`, preserved visual insets on `stroll`/`chase`/`fling` settle (eliminating ~40–58pt edge jumps), fixed Reduce Motion `burstMoodOverride` expiry wakeups, and refreshed `CVDisplayLink` display bindings on monitor reconfiguration.
  - Hardened `agy-oasis-hook.c` against `int64_t` signed overflow UB in `parse_json_int64`, incomplete trailing multi-byte UTF-8 truncation in `decode_json_string`, and missing POSIX `EINTR` retry loops across `poll`/`connect`/`sendto`/`open`/`read`/`write`.
- **Theme Engine, Composer Focus Ring, Typography & Studio Aesthetics (`presets.ts`, `css-compiler.ts`, `preset-syntax.ts`, `typography.ts`, `perimeter-ring.ts`, `shiki-harmonizer.ts`, `AtelierTab.tsx`, `ThemePreview.tsx`, `AtelierTypographyCard.tsx`, `styles-appearance.ts`):**
  - Fixed Dark-mode dual-polarity flagship Lightness slider rebasing (no longer collapses Kanagawa/Flexoki/Ocean/Velvet Dark into light-seed mud) and wired `surfaceChroma` delta propagation in Dark mode.
  - Preserved user Craft Drawer preferences (`composerFocusStyle`, `glassMaterial`, `ambientWash`, `syntaxStyle`, `radiusScale`) when clicking theme presets (moving full craft reset strictly to **Reset Preset**), synced the top **Flat Borderless** toggle with `surfaceStyle`, and wired `inkWarmth` across Command Palette, HTTP, CLI, and WebDAV theme switches.
  - Extended `[data-oasis-ring="1"]` mutual exclusion to non-flat (`layered`/`hairline`/`framed`) composers so outer ring and CSS focus border never double-stack, preserved resting card shadows in `none`/`line` modes, added smooth `background-size` focus transition, kept active `PerimeterRing` typing pulses alive across telemetry ticks, and reconciled `composerFocused` on window blur/focus and composer unmount.
  - Exempted `<dialog>`, Monaco floating widgets (`.monaco-hover`, `.suggest-widget`, `.find-widget`, `.quick-input-widget`), Radix form controls, and diff stripes from `THEME_FLAT_CSS` overrides; protected CJK synthetic italics when setting a custom UI Sans Font; fixed Shiki yellow function classification and streaming re-tagging; upgraded `ThemePreview` to mirror `surfaceStyle`, `composerFocusStyle`, `ambientWash`, `userBubbleTint`, and `italicComments`; fixed cross-polarity contrast in the typography specimen, narrow sidecar (320–420px) responsive grids, and wide desktop `.oasis-preview-rail` flex layout.
- **Stage Runtime, Full Oasis `/oasis`, Daemon, CLI & Cross-Platform Installers:**
  - Reclaimed ~10 KB from `stage-ui.js` (fixing `jsonCharBytes` `\x1f` over-accounting in `browser-catalogs.mjs`, deduplicating `SCENE_PICKER_STYLES`, and compacting `formatDuration` in `plurals.ts`), bringing `stage-ui.js` down to `~1274 / 1280 KB`.
  - Wired missing `applyMonoToUi` and independent Desktop Pet `market` preservation in Full Oasis (`/oasis`), improved Vibe Band active-AI DOM/sidebar detection and clock wakeups, refreshed left sidebar highlight on `/oasis` open/close, serialized `footer-market` symbol writes, and cleared Command Palette live theme previews on query change or non-theme hover.
  - Fixed standalone prebuilt release archive detection in `install.sh` / `install.ps1`, synchronized bundled `agy-node` paths & PowerShell 5.1 error guards in `uninstall.sh` / `uninstall.ps1`, auto-detected `cc`/`clang`/`gcc` in `native/hook-probe/build.sh`, added Windows `EPERM`/`EBUSY` rename retries and `.cmd` shim resolution for Codex/Claude workers, validated Codex `reasoningEffort` against TOML injection, auto-enabled `externalAgents.customApiEnabled` when saving a BYOK provider, and aligned `packs.importPrismpet`, `packs.create` (`overwrite: false`), `pet.importCustom`, `theme.saveCustomCss`, `agy-oasis theme`, and Windows system font discovery.

## 简体中文

### 全栈四路深度审查与工程、审美、桌面伴侣及跨平台全面加固
- **原生 macOS Swift 桌面伴侣与 C Hook 探针（`OasisDesktopPet*.swift`、`agy-oasis-hook.c`）：**
  - 修复全息 Joi 自动展示切入休眠时触发 120Hz `DisplayLink` 与 `AVQueuePlayer` 空转死循环（以及显式全息休眠淡隐后闪回静图）的缺陷，确保休眠期严格归零至 `0.0%` CPU/GPU。
  - 修复自定义 `oasis-pet.json` 越界数值触发 `SIGTRAP` 崩溃；为 Joi 本地视频窗口与 Force Touch 触控板震动补齐静音 / Zen / 投屏静音合规守卫；修复散步/追逐/抛投结束时丢失视觉内边距导致跳位 40–58pt；修复减弱动态效果下临时情绪定时过期未刷新及外接屏热插拔 `CVDisplayLink` 同步。
  - 加固 `agy-oasis-hook.c`：消除 `parse_json_int64` 有符号整数溢出 UB、修复长中文路径截断产生的残缺 UTF-8 字节，并补全 POSIX `poll`/`connect`/`sendto`/`open`/`read`/`write` 的 `EINTR` 重试。
- **主题引擎、输入框光圈、排版与 Studio 审美精雕：**
  - 修复暗色双极旗舰主题拖动亮度滑块时崩色与暗色下底色微染滑块无效问题；切换主题预设时保留用户在「材质与氛围精调」中的个性化偏好（重置按钮仍一键还原默认），同步顶部扁平开关与 `surfaceStyle`，并补齐命令面板 / HTTP / CLI / WebDAV 切主题时的 `inkWarmth` 同步。
  - 将 `[data-oasis-ring="1"]` 焦点互斥扩展至层次/发丝线/精框模式（彻底告别非扁平下外圈与焦点边框双叠加），保留 `none`/`line` 模式静息投影并补齐底横杠过渡动画；修复打字脉冲被定时刷掉、窗口失焦/切换对话时焦点态卡死的问题。
  - 在 `THEME_FLAT_CSS` 中放行 `<dialog>`、Monaco 悬浮提示/补全/查找窗、Radix 表单控件与代码 Diff 色轨；设置自定义界面字体时不再扼杀中文斜体；修复 Shiki 黄色函数名误标与流式复用错色；让主题预览卡实时呈现界面材质、输入框焦点、顶部微光、气泡微染与斜体注释，并修复跨明暗悬停字样对比度、320–420px 窄侧栏排版与宽屏预览侧栏布局。
- **运行时、Full Oasis、Daemon、CLI 与跨平台安装包：**
  - 回收 `stage-ui.js` 约 10 KB 体积（修复 `browser-catalogs.mjs` 中 `\x1f` 字节估重、`SCENE_PICKER_STYLES` 去重与 `plurals.ts` 查表重构），将包体降至 `~1274 / 1280 KB`。
  - 补齐 Full Oasis（`/oasis`）丢失的 `applyMonoToUi` 与伴侣独立行情保留；增强 Vibe Band 运行态 DOM/侧栏识别与时钟唤醒；修复独立预构建发行包无 `node_modules` 安装失败、卸载脚本 `agy-node` 路径与 PowerShell 5.1 容错、Windows `.cmd` 代理拉起与热更新重命名重试、Codex `reasoningEffort` 注入防护及保存 BYOK 模型后自动启用外部自定义 API 代理。

## 2.27.3 (2026-12-29)

## English

### Complete `::before`/`.surface-opaque` Inset-Sheet Rim Dissolution & Mutually Exclusive Focus-Reactive Composer Ring
- **Eliminated Final `1px` Rounded Main-Pane Inset Frame (`preset-syntax.ts`, `css-compiler.ts`):**
  - Replaced invalid CSS Selectors Level 4 `:is(::before,::after)` (silently ignored by Chromium) with valid separate `::before` and `::after` rules across all layout sheets, split-pane wrappers, `main`, and parent wrappers (`div:has(>[data-testid="conversation-view"])`, `div:has(>.agy-sheet)`, `div:has(>.agy-inset-shell)`, `div:has(>[data-testid="side-panel-body"])`), also clearing `border-radius: 0` and `background-image: none` for specular gradient rims.
  - Guarded `THEME_BASE_CSS`'s floating `.surface-opaque`/`.surface-glass` popover glass rule against layout panes and wrappers hosting `[data-testid="conversation-view"]`, `[data-testid="side-panel-body"]`, or `[data-testid="agent-input-box"]`, and included matching layout wrappers in `THEME_FLAT_CSS` border/radius/shadow dissolution while preserving real floating Tahoe Liquid Glass menus and dialogs.
- **Mutually Exclusive & User-Configurable Composer Focus Indicator (`composerFocusStyle: auto | ring | line | none`):**
  - **Default (`auto`)**: Syncs live `data-oasis-ring="1"` on `<html>` when the iridescent `PerimeterRing` is enabled (Studio / Stage default), suppressing the flat bottom horizontal underline (`background-image: none !important`) so outer ring and bottom bar never double-stack. Added 0ms composer focus tracking (`focusin` / `focusout` → `data-focused="1"|"0"`): in flat mode, the composer stays 100% calm and borderless while unfocused & idle, illuminates smoothly with the iridescent outer ring when focused, blooms with live token speed while typing/working, and returns cleanly to calm on blur; turning off the Composer Ring (or switching to Zen mode) hands focus feedback cleanly back to the `2px` Material bottom accent bar.
  - **Configurable in Appearance → Craft & Atmosphere** (and `oasis1:` theme share codes, localized in all 13 locales): choose **`Auto`** (strict mutual exclusion + focus-reactive default), **`Prism Ring`** (iridescent outer ring only, zero bottom bar even at rest/Zen), **`Bottom Bar`** (`2px` bottom accent bar only, suppresses outer ring), or **`None`** (ultra-minimal zero focus chrome).

## 简体中文

### 彻底消除主画布最后 1px 圆角 `::before`/`.surface-opaque` 残框与输入框光圈/底横杠严格互斥
- **根治主对话区外圈最后的 1px 圆角细框（`preset-syntax.ts`、`css-compiler.ts`）：**
  - 修复 CSS Selectors Level 4 不合法的 `:is(::before,::after)` 写法（此前被 Chromium 静默丢弃），拆正为独立的 `::before` 与 `::after` 规则，全量覆盖主画布、侧栏、分栏包裹器及其父级（`div:has(>[data-testid="conversation-view"])` / `div:has(>.agy-inset-shell)` / `div:has(>[data-testid="side-panel-body"])`）并同步清除 `border-radius` 与高光渐变 `background-image`。
  - 为基础层 `.surface-opaque` / `.surface-glass` 浮层毛玻璃规则增加布局画布排除守卫，避免承载主对话区或侧栏的容器误触发浮层 1px 边框与投影，同时完整保留真实浮层菜单/弹窗的 Tahoe 液态毛玻璃质感。
- **输入框「炫彩外框 vs 扁平底横杠」默认严格互斥并支持 4 档自由配置（`composerFocusStyle: auto | ring | line | none`）：**
  - **默认 `自动 (auto)`**：启用炫彩外圈光环时（Studio / Stage 默认）自动写入 `data-oasis-ring="1"` 并隐藏扁平底横杠，彻底杜绝双层叠加；新增 0ms 聚焦态感知（`focusin`/`focusout` → `data-focused="1"`），扁平模式下未聚焦静息极简无框，点击聚焦即平滑点亮炫彩外框，打字与 AI 输出时随 Token 速率流光律动，失焦静息自动回落；关闭外圈光环或切入 Zen 模式时自动切换为干净的 `2px` Material 底部焦点横杠。
  - **开放用户自由配置（外观 → 材质与氛围精调，同步支持 `oasis1:` 主题分享码与 13 国语言）**：可在 **自动**（默认互斥随聚焦切换）、**炫彩外框**（仅保留流光外圈、永不出现底横杠）、**底横杠**（仅保留 `2px` 底部焦点横杠、关闭外圈）与 **极简无**（关闭全部焦点装饰）之间一键切换。

## 2.27.2 (2026-12-29)

## English

### Complete Zero-Border Host, Sidecar & Idle Composer Unity in Flat Mode
- **Solved High-Specificity Base Border Leak (`css-compiler.ts`, `preset-syntax.ts`):**
  - Routed all chrome/pane/separator rules in `THEME_BASE_CSS` through a dedicated `--oasis-chrome-b1` token (`var(--oasis-b1)` in layered/hairline/framed modes, `transparent !important` in flat mode) so high-specificity selectors on `.agy-sheet`, `[data-testid="aux-pane"]`, `[data-testid="side-panel-body"]`, `header`, and resize handles never leak borders over `THEME_FLAT_CSS` while keeping `--oasis-b1` intact for tables, `<kbd>`, and charts.
  - Added dedicated border/radius/shadow dissolution for all Antigravity layout panes — including `[data-testid="aux-pane"]` and `[data-testid="side-panel-body"]` when hosting the Oasis Sidecar `<iframe>`/`<webview>` — plus low-specificity `body :where(*)` neutralization of raw Tailwind opacity borders (`border-white/10`), `--tw-ring-color` rings, `1px` `.h-px`/`.w-px` dividers, `Review` buttons, and `button[data-tab-id]` tab pills while preserving floating Tahoe Liquid Glass overlays, `2px` active rails, diff gutters, checkboxes, and spinners.
- **Borderless Idle Composer Ring (`perimeter-ring.ts`, `composer-stage.tsx`):**
  - Passed flat surface mode (`data-flat="1"`) into `PerimeterRingController` so the 4-sided composer perimeter ring fades cleanly to `opacity: 0` at `idle` in flat mode (eliminating the resting 4-sided outline around the input card) while still blooming smoothly during `typing`, `working`, `waiting`, and context hover `spotlight`.
- **Seamless Studio Sidecar Flat Polish (`styles.ts`, `ThemePreview.tsx`):**
  - Dissolved remaining wireframe borders on Studio inputs, selects, buttons, pills, `Compare`, `⌘K` badge, unselected theme preset cards, group divider rules, and the narrow-sidecar sticky `.oasis-workbench` hairline shadow when `data-flat="1"` is active.

## 简体中文

### 彻底根除扁平模式下宿主三栏、侧栏 `iframe`、静息输入框与 Studio 残余边框
- **根治 `THEME_BASE_CSS` 高权重边框覆盖与含 `iframe` 侧栏漏网（`css-compiler.ts`、`preset-syntax.ts`）：**
  - 为基础层框架边框引入独立 `--oasis-chrome-b1` 变量（非扁平模式继承 `--oasis-b1`，扁平模式一键归零透明），彻底消除 `.agy-sheet`、`[data-testid="aux-pane"]`、`[data-testid="side-panel-body"]`、`header` 与分隔条因选择器权重更高导致的边框残留，同时保留 `--oasis-b1` 供表格、`<kbd>` 与图表使用。
  - 为承载 Oasis Sidecar `<iframe>`/`<webview>` 的右侧栏解绑边框去白名单，并新增 `body` 级低权重 `:where(*)` 溶解规则，全量清除硬编码 `border-white/10`、`ring-1` 阴影、顶部 `.h-px` 分隔线、`Review` 按钮与 `Oasis` 标签胶囊框，同时精准保留浮层液态毛玻璃边界、`2px` 左侧/底侧激活标尺线、Diff 左轨、复选框与加载旋转圈。
- **静息态输入框四边光环扁平隐身（`perimeter-ring.ts`、`composer-stage.tsx`）：**
  - 向 `PerimeterRingController` 同步 `data-flat="1"` 状态：扁平模式空闲（`idle`）时自动将四边 SVG 轮廓隐形归零，告别输入框外圈硬框；一旦开始打字、AI 输出、等待确认或悬停上下文百分比，流光光环依然丝滑亮起。
- **右侧 Studio 侧栏全面无框融合（`styles.ts`、`ThemePreview.tsx`）：**
  - 扁平模式下同步溶解 Studio 顶部与主题搜索框、`Compare` 按钮、`⌘K` 标签、未选中主题卡、分组横线以及窄侧栏下 `.oasis-workbench` 粘性底线阴影，实现全屏幕真正的无框一体视觉。

## 2.27.1 (2026-12-29)

## English

### New Luxury Seamless Theme `Velvet` (`丝绒暮金`, 39 Presets), True Zero-Border Host Unity & Velvet Dark Recalibration
- **Brand-New Adaptive Dual-Polarity Flagship `velvet` (`Velvet` / `丝绒暮金`, 39th Preset, 11th Dual-Polarity Flagship, Seamless `flat: true`):**
  - **Dark (`#121317`)**: Satin anthracite-velvet matte canvas paired with brushed rose-cashmere focal accents (`#D4B49C`), warm silk ivory ink (`inkWarmth: 0.30`), curated couture mineral syntax (`preset-syntax.ts`), matching piano palette (`piano-palettes-dark.ts`), perimeter ring stops (`perimeter-ring.ts`), and full 13-locale translations (`themes-v27.ts`, `zh-TW.ts`).
  - **Light (`#F8F6F3`)**: Gallery cashmere-linen silk paper paired with deep smoked rosewood-bronze (`#7E4D36`) and archival editorial ink.
- **True Material-Style Zero-Border Host Unity (`preset-syntax.ts`, `token-generator.ts`, `overview-panel-views.tsx`, `perimeter-ring.ts`):**
  - Upgraded `THEME_FLAT_CSS` to dissolve every structural wireframe border across the entire Antigravity workspace — setting `--border`, `--color-border`, `--border-default`, `--border-subtle`, `--sidebar-border`, `--card-border`, `--input`, and `--sash-line` to `transparent` while fusing Sidebar, Titlebar, `.agy-sheet`, `.agy-inset-shell`, `+ New Conversation`, and right `[data-testid="overview-panel"]` onto one unbroken `S1` matte plane (floating overlays `[role="menu"]` / `[role="listbox"]` / `[role="dialog"]` / `[role="tooltip"]` retain crisp Tahoe Liquid Glass borders, and the active sidebar row preserves its surgical `2px` left accent rail via low-specificity `:where(...)` border dissolution).
  - Dissolved heavy stacked brick backgrounds on Overview Shadow-DOM tool pills (`.oasis-pill`) and subagent rows (`.oasis-sub`, `• research Done`) into whisper-soft `2.6%–4.5%` tonal washes.
  - Softened global `b1` / `b2` border opacity in `token-generator.ts` (`0.044/0.064` & `0.078/0.108`) for calmer `layered` surfaces too, and calmed the resting idle composer perimeter ring (`stroke-width: 1.05`, `opacity: 0.40`, `filter: none`) so it stays whisper-quiet at rest and blooms smoothly during typing and streaming.
- **Velvet Dark Recalibration & Seamless Defaults (`presets-meta.ts`, `preset-syntax.ts`):**
  - Recalibrated flagship dark canvases (`kanagawa`, `flexoki`, `rams`, `atelier`, `folio`, `inkslate`, `nocturne`) to deeper, richer matte-velvet ink (e.g. `kanagawa` dark deepened from chalky `#1F1F28` to hushed sumi-midnight velvet `#13141B` with warm Fuji silk ivory `#ECE9DF` and restrained mineral sapphire), and promoted `kanagawa`, `flexoki`, and `velvet` to `flat: true` seamless defaults alongside `ocean`, `monolith`, `kanso`, `rams`, `onyx`, `palenight`, `oceanic`, and `darker`.

## 简体中文

### 新增高定一体化主题 `Velvet`（丝绒暮金，全系 39 套）、真·全界面零边框融合与暗色丝绒调色升级
- **全新双极高定一体化旗舰 `velvet`（丝绒暮金，第 39 套预设 / 第 11 位双极旗舰，默认 `flat: true`）：**
  - **暗色（`#121317`）**：哑光丝绒炭黑一体平面，搭配拉丝玫瑰羊绒金强调色（`#D4B49C`）、温润丝绒象牙白文字（`inkWarmth: 0.30`）、专属低疲劳矿物语法和声、配套毛毡钢琴色板、光环配色与完整 13 国语言译名。
  - **浅色（`#F8F6F3`）**：画廊级羊绒宣丝白纸面，搭配烟熏红木古铜强调色（`#7E4D36`）与出版级深炭墨文字。
- **真·Material 风格全域零边框融合（`preset-syntax.ts`、`token-generator.ts`、`overview-panel-views.tsx`、`perimeter-ring.ts`）：**
  - 全面强化 `THEME_FLAT_CSS`：在扁平模式下将 `--border`、`--color-border`、`--border-default`、`--sidebar-border`、`--card-border`、`--input`、`--sash-line` 彻底归零透明，消除左侧栏、`+ New Conversation`、顶栏、`.agy-sheet` 主对话画布与右侧 Overview 面板之间的全部硬边框，将三栏融为一块连续丝滑的 `S1` 哑光平面；同时通过低权重 `:where(...)` 精确保留悬浮毛玻璃菜单/弹窗边界与当前激活会话行的 2px 左侧强调标尺线。
  - 将右侧 Overview Shadow DOM 中的工具胶囊（`.oasis-pill`）与子代理堆叠行（`.oasis-sub`，如 `• research Done`）由厚重灰砖融化为极轻的 `2.6%–4.5%` 微阶色洗，彻底消除“满屏灰框块”割裂感。
  - 全局柔化 `token-generator.ts` 中的 `b1`/`b2` 边框不透明度（`layered` 模式同样告别刺眼线框），并大幅克制空闲静息态的输入框外圈光环（`stroke-width: 1.05`、`opacity: 0.40`、静息零发光），在打字与 AI 输出时自然亮起。
- **旗舰暗色丝绒深度重校准（`presets-meta.ts`、`preset-syntax.ts`）：**
  - 全面下潜并提纯 `kanagawa`、`flexoki`、`rams`、`atelier`、`folio`、`inkslate`、`nocturne` 暗色基底（如 `kanagawa` 告别泛灰紫 `#1F1F28`，升级为沉静松烟丝绒黑 `#13141B` × 暖富士丝绒白 `#ECE9DF` × 克制雾蓝），并将 `kanagawa`、`flexoki` 与 `velvet` 升级为默认扁平无边框一体呈现。

## 2.27.0 (2026-12-29)

## English

### APCA-W3 Perceptual Engine v2, 38 Curated Themes (`Flexoki` · `Kanagawa` · `Rams`), Full Shiki/ANSI/Monaco Host Coverage & Studio Workshop 2.0
- **Perceptual Color Science Engine v2 (`oklch.ts`, `ansi-palette.ts`, `token-generator.ts`):**
  - Added **APCA-W3 (`apcaContrast`, `solveApcaOklch`, `solveDualContrastOklch`)** alongside WCAG 2.1 across all 48 theme variants (`contrastReport.*Lc`), eliminating mid-tone button contrast traps and guaranteeing readable dark/light polarity balance.
  - Added **Bidirectional Light Elevation** (`baseL > 0.960` descends cards to quiet recessed `s2` while floating layers rise cleanly to `s4`), completely eliminating `#FFFFFF` surface collapse on bright architectural light themes (`Monolith`, `Ocean`, `Flexoki`, `Alabaster`).
  - Added **Geodesic Optical Hue Drift** (`244°` shadow anchor / `74°` highlight anchor), 3-layer chromatic ambient-occlusion shadows, independent `--destructive-foreground`, calibrated `inkWarmth` (authentic Fuji parchment `#EEEBDA` on Kanagawa Dark), automatic status-vs-accent hue separation, monochrome-safe `beamOrb` (`Monolith` / `Titanium`), hue-repelled syntax, and contrast-solved **16-color ANSI terminal palettes**.
- **3 New Adaptive Dual-Polarity Flagships (38 Total Presets, 38/38 Curated Syntax Palettes & 13 Locales):**
  - **`flexoki` (`Flexoki` / `墨纸柔光`, Adaptive):** Stephan Ango's warm inky analog paper (`#FFFCF0` / `#100F0F`) paired with quiet ceramic teal.
  - **`kanagawa` (`Kanagawa` / `浮世浪墨`, Adaptive):** Hokusai Sumi ink (`#1F1F28`) with warm Fuji parchment foreground (`#EEEBDA`) paired with Lotus paper (`#F2ECBC`).
  - **`rams` (`Rams` / `博朗极境`, Adaptive Flat):** Dieter Rams / Braun architectural matte stone (`#F1F1EE` / `#18191C`) with surgical Braun Orange focal indicator.
  - Recalibrated `vesper` (`#FFC799` peach-gold / `#99FFE4` mint), `alabaster` (true minimal highlight semantics), and promoted `onyx` to `flat: true` with calibrated muted ink.
- **Full Host Coverage, 4-Way Surface Architecture & CJK Micro-Typography (`host-css-layers.ts`, `css-compiler.ts`, `preset-syntax.ts`, `typography.ts`, `shiki-harmonizer.ts`):**
  - Added **4-way `surfaceStyle` (`layered` | `hairline` | `framed` | `flat`)**, **3-way `glassMaterial` (`opaque` | `subtle` | `liquid`)**, **3-way `ambientWash` (`off` | `subtle` | `luminous`)**, and **3-way `syntaxStyle` (`preset` | `calm` | `mono`)**.
  - Expanded host CSS tokens with 16 `--vscode-terminal-ansi*`, 20+ Monaco/Diff/Gutter/Git tokens, `--shiki-token-*`, CodeMirror 6 `.tok-*`, `[role="dialog"]` glass, semantic diff row washes + gutter bars, `accent-color`, and `<kbd>` chips, plus a zero-idle `MutationObserver` **Shiki Semantic Harmonizer** (`shiki-harmonizer.ts`).
  - Upgraded CJK/Latin editorial typography (`font-synthesis-weight/style: none`, clean non-Regular `monoWeightLocals`, `text-wrap: balance/pretty`, `text-autospace: normal`, `line-break: strict`, and heading tracking preservation).
- **Cross-Surface Sensory & Native macOS Pet Cohesion (`perimeter-ring.ts`, `webgl-border-beam-shaders.ts`, `sidebar-beam.ts`, `desktop-pet-helpers.ts`, `OasisDesktopPet*.swift`):**
  - Made Perimeter Ring & WebGL Border Beam monochrome-safe with linear-RGB blending, live speed-tier prism shifts, and 4-stop theme fidelity; unified `sidebar-beam` waiting amber and Overview 7d quota ring tokens.
  - Fixed native macOS DesktopPet host polarity resolution (`applyToHost` aware), added CSS `oklch()`/`rgb()`/`hex` host color parsing, blended accent into light-mode rim-light, and harmonized floating status pill colors with the active theme.
- **Studio Appearance Workshop 2.0, Command Palette Live Preview & Lossless LZ77 Bundle Packing (`AtelierTab.tsx`, `AtelierCraftDrawer.tsx`, `ThemePreview.tsx`, `AtelierTypographyCard.tsx`, `command-palette.tsx`, `scene-popover-quick.tsx`, `browser-catalogs.mjs`):**
  - Added live syntax + diff + glass + APCA `Lc` workbench preview, instant preset search, collapsible **Craft & Atmosphere** drawer (exposing polarity, surface, glass, wash, syntax, warmth, surface tint, corner radius, circadian, bubble tint, compact + `oasis1:` 1-line Share/Import code), UI Sans Font & Code Size controls, true OKLCH hue slider, Quick Controls Polarity/Surface chips, and zero-write arrow-key live theme preview with `Esc` revert in Command Palette.
  - Replaced legacy dictionary packer with a build-time roundtrip-verified base-90 LZ77 packer, cutting cold build time by ~10× (`~1.0s`) while reclaiming `stage-ui.js` / `studio-ui.js` bundle headroom.

## 简体中文

### APCA-W3 感知色彩引擎 v2、38 套策展主题（`墨纸柔光 Flexoki` · `浮世浪墨 Kanagawa` · `博朗极境 Rams`）、全栈宿主语法/终端覆盖与外观工坊 2.0
- **感知色彩科学引擎 v2（`oklch.ts`、`ansi-palette.ts`、`token-generator.ts`）：**
  - 引入 **APCA-W3 感知对比度算法（`apcaContrast`、`solveApcaOklch`、`solveDualContrastOklch`）** 与 WCAG 2.1 双轨求解并写入全部 48 套变体的 `contrastReport.*Lc`，彻底消除中明度按钮反白/反黑失真。
  - 首创 **浅色双向高程曲线（Bidirectional Light Elevation）**（`baseL > 0.960` 时卡片轻沉至 `s2`、浮层升至 `s4`），根治极亮浅色主题（`极简冷岩`、`深海平境`、`墨纸柔光`、`雪花石膏`）的 `#FFFFFF` 表面塌缩问题。
  - 升级 **测地线光学色相漂移**（`244°` 阴影 / `74°` 高光锚点）、三层带色度环境遮蔽阴影、独立 `--destructive-foreground`、`inkWarmth` 暖墨微调（浮世浪墨暗色富士宣纸墨 `#EEEBDA`）、状态色与主色自动色相分离、黑白系无彩偏光环（`极简冷岩`/`拉丝钛灰`）、色相排斥语法与 **16 色对比度求解 ANSI 终端色板**。
- **新增 3 套双极高定旗舰（全系 38 套预设、38/38 专属语法和声、13 国语言全覆盖）：**
  - **`flexoki`（墨纸柔光 · 双极）：** 致敬温润墨纸手稿美学（`#FFFCF0` 纸白 / `#100F0F` 浓墨 × 青瓷主色）。
  - **`kanagawa`（浮世浪墨 · 双极）：** 致敬浮世绘松烟墨（`#1F1F28` × 暖宣纸字 `#EEEBDA`）与日间莲纸（`#F2ECBC`）。
  - **`rams`（博朗极境 · 双极扁平）：** 致敬 Dieter Rams 博朗工业设计哑光冷灰（`#F1F1EE` / `#18191C`）与手术刀式博朗橙焦点。
  - 同步精校 `vesper`（蜜桃金/薄荷青）、`alabaster`（极简语义高亮）并将 `onyx`（玄墨黑金）默认升级为扁平无边框与柔和次墨色。
- **全宿主渲染覆盖、四档界面材质与中英出版级微排版（`host-css-layers.ts`、`css-compiler.ts`、`preset-syntax.ts`、`typography.ts`、`shiki-harmonizer.ts`）：**
  - 开放 **四档界面材质（层次 / 发丝线 / 精框 / 扁平）**、**三档浮层玻璃（实色 / 微透 / 液态）**、**三档顶部微光（关闭 / 柔和 / 明晰）** 与 **三档语法克制度（预设 / 静谧 / 极简）**。
  - 全量覆盖 16 色 `--vscode-terminal-ansi*`、20+ Monaco / Diff / Gutter / Git 变量、`--shiki-token-*`、CodeMirror 6 `.tok-*`、`[role="dialog"]` 毛玻璃、语义红绿 Diff 行洗与左轨、`accent-color`、`<kbd>` 按键芯片以及零空闲开销的 **Shiki 语义着色协调器（`shiki-harmonizer.ts`）**。
  - 精修中英混排微排版：`font-synthesis-weight/style: none` 杜绝伪粗斜、修复多字重回落 Regular、启用 `text-wrap: balance/pretty`、`text-autospace: normal`、`line-break: strict` 并保护标题负字距。
- **感官引擎与 macOS 桌面伴侣全域配色联动（`perimeter-ring.ts`、`webgl-border-beam-shaders.ts`、`sidebar-beam.ts`、`desktop-pet-helpers.ts`、`OasisDesktopPet*.swift`）：**
  - 光环与 WebGL 流光升级线性 RGB 混合、无彩偏单色主题保护与 4 停点全色板消费；同步统一侧栏流光等待琥珀色与 7 天配额环主题变量。
  - 修复桌面伴侣 `applyToHost` 极性判定、新增宿主 `oklch()`/`rgb()`/`hex` 颜色解析、为浅色壁纸边缘光融入主题强调色，并让原生状态胶囊底色与文字实时跟随当前主题。
- **外观工坊 2.0、命令面板方向键实时预览与无损 LZ77 构建打包（`AtelierTab.tsx`、`AtelierCraftDrawer.tsx`、`ThemePreview.tsx`、`AtelierTypographyCard.tsx`、`command-palette.tsx`、`scene-popover-quick.tsx`、`browser-catalogs.mjs`）：**
  - 预览工作台升级为实时语法 + Diff + 玻璃 + APCA `Lc` 读数；新增主题实时搜索、可折叠「材质与氛围精调」抽屉（全参数可视化 + 一行 `oasis1:` 主题分享/导入码）、界面正文字体栈与代码字号滑块、真实 OKLCH 色相滑轨、快捷面板明暗/材质切换芯片，以及 `⌘K` 命令面板无上限搜索与方向键零写入实时预览（`Esc` 秒撤回）。
  - 构建期引入数学往返校验的无损 Base-90 LZ77 打包器，冷构建耗时骤降约 10 倍（`~1.0s`）并稳稳守住 `stage-ui.js` / `studio-ui.js` 体积门禁。

## 2.26.2 (2026-12-28)

## English

### Technical Token Support (`!2555`) & Standalone Live Focus Cursive (`Rebasing` / `Checking`), plus Deterministic CI Timer Hardening
- **Technical `!` / `?` Tokens in Cursive Activity Recognition (`thought-cursive.ts`):**
  - Replaced blanket `[^\n!?。！？]` rejection with a true prose-punctuation guard (`/[。！？]|[!?](?:\s|$)/`) so technical identifiers such as GitLab MR numbers (`!2555`), negated operators (`!=`, `!flag`), and query strings inside live focus headers (`Rebasing MR !2555 cleanly onto main and pushing 1m 57s`), summary buttons (`Checked task Rebase !2555 onto main and push`, `Rebase !2555 onto main and push finished`), and step titles all receive cursive ligatures while still rejecting conversational prose exclamations (`Checking this out!`).
- **Standalone Live Focus Footer Cursive (`thought-cursive.ts`):**
  - Added `LIVE_FOCUS_VERB` coverage (`Rebasing`, `Checking`, `Running`, `Reading`, `Editing`, `Executing`, `Verifying`, `Building`, `Testing`, `Pushing`, `Merging`, etc.) plus per-view focus caption echoing so bottom live focus footers without a trailing clock (e.g. `Rebasing MR !2555 cleanly onto main and pushing` or `Checking CI pipeline status`) match the top focus header seamlessly.
- **CI Test Determinism (`tests/studio-joi-cutout.test.mjs`):**
  - Enabled mocked timers prior to first Preact mount inside `fixture()` so Preact's real `100ms` `afterPaint` timer cannot leak into mocked-clock tests on loaded Intel macOS CI runners.

## 简体中文

### 技术符号（如 `!2555`）与独立实时焦点行连体字支持（`Rebasing` / `Checking`）及 CI 定时器稳定性加固
- **允许技术标识符中的 `!` / `?` 进入连体斜体（`thought-cursive.ts`）：**
  - 将原先一刀切拦截 `!` / `?` 的正则升级为精准正文标点守卫（仅拒绝句末或空白前的 `!` / `?` 及中文句末标点），使 GitLab MR 编号（如 `Rebasing MR !2555 cleanly onto main and pushing 1m 57s`、`Checked task Rebase !2555 ...`、`Rebase !2555 ... finished`）与 `!=` 等技术短语全部自然启用连体斜体，同时继续严格排除对话感叹句。
- **底部独立实时焦点行连体字补全（`thought-cursive.ts`）：**
  - 补全 `Rebasing`、`Checking`、`Pushing`、`Merging` 等全部工程进行时动词，并引入会话级实时焦点短语回显匹配，使展开区底行不带计时器的实时焦点状态与顶部折叠头风格完全统一。
- **CI 单测时钟隔离加固（`tests/studio-joi-cutout.test.mjs`）：**
  - 将 `t.mock.timers` 前置至首次 Preact 挂载前，彻底消除高负载 Intel macOS CI 环境下 Preact 100ms 真实定时器串入模拟时钟导致的偶发抖动。

## 2.26.1 (2026-12-28)

## English

### Complete Activity Cursive Coverage (`Running` / `Reading` / `Explored` / `Edited` / `Executed`), Aesthetic CSS Polish & Engineering Hardening
- **Full Activity Verb & Nested Flex Header Cursive Engine (`thought-cursive.ts`, `sidebar-session-ops.tsx`):**
  - Expanded cursive ligature recognition to cover all live present-participle and completed tool verbs (`Running`, `Reading`, `Explored`, `Exploring`, `Edited`, `Editing`, `Executed`, `Executing`, `Searching`, `Analyzing`, `Checking`, `Inspecting`, `Building`, `Testing`, `Verifying`, `Probing`, `Viewing`, `Writing`, `Fetching`, `Listing`, plus Chinese equivalents) across both standalone phases and compound tool rows while keeping filenames, inline code, diff counts (`+4 -3`), and numeric elapsed clocks (`23s`) crisp upright.
  - Added shallow leaf-flattening (`depth <= 3`) and decorative icon/dot/chevron filtering so nested React/Tailwind flex disclosure headers (such as `Running search existing S029 tests for instruction_id 23s ⌄`) and mixed direct-text + clock buttons accent cleanly.
  - Hardened `MutationObserver` to climb to the outermost enclosing control (preventing live `23s -> 24s` clock ticks from stripping parent-granted marks), short-circuit streaming mutations inside excluded prose/code containers (~95% less streaming overhead), deduplicate nested roots, and bind to the visible active conversation view via `findConversationView()`.
- **Editorial Markdown, Tahoe Liquid Glass & Studio Flat Polish (`preset-syntax.ts`, `css-compiler.ts`, `styles.ts`, `styles-controls.ts`, `studio-theme.ts`, `ThemePreview.tsx`):**
  - Scoped inline `code` chips strictly to prose/markdown/artifact/user-bubble containers with explicit fenced `<pre>` / `.shiki` / `.hljs` resets so code blocks and tool buttons never pick up stray pill borders.
  - Eliminated Markdown table double header tint (`thead` + `th`), double bottom border on last row, nested `pre > div.border` double framing, first-child heading top gap, and stacked Dark Ambient Top Wash seams.
  - Mode-calibrated Selective Tahoe Liquid Glass (`82%` dark / `88%` light with calibrated specular top rim) with strict browser-hole `backdrop-filter: none` and `[data-oasis-root]` exclusions.
  - Polished Studio flat mode (`data-flat="1"`): removed `.oasis-seg` bevel/border artifacts and sidecar bottom borders, aligned `@container studio (max-width: 749px)` narrow rail indicators to bottom accent underlines, restored keyboard `:focus-visible` rings on active flat controls, aligned `studio-theme.ts` flat preset fallback (`isFlatMaterialPreset`), and squared flat preview composer corners.
- **Engineering Hardening & Bundle Headroom (`composer-stage.tsx`, `dom-applier.ts`, `state-helpers.ts`, `browser-catalogs.mjs`, `build.mjs`):**
  - Fixed stale closure in `WebGLBorderBeamEngine` context-loss/restore callback so `data-beam-active` always reflects live working state.
  - Added automatic self-healing for detached `<style>` nodes and stripped `data-oasis-theme` / `data-oasis-typography` attributes during host DOM reconciles.
  - Added lossless unified single-dictionary packing for `STUDIO_STYLES` and WebGL GLSL shaders, reclaiming ~10+ KB in `stage-ui.js` and `studio-ui.js`.

## 简体中文

### 对话过程连体斜体全动词覆盖（`Running` / `Reading` / `Explored` / `Edited` / `Executed`）、美学细节精雕与工程加固
- **过程动词与嵌套 Flex 头部连体字引擎全面升级（`thought-cursive.ts`、`sidebar-session-ops.tsx`）：**
  - 完整补齐 `Running`、`Reading`、`Explored`、`Edited`、`Executed` 等全部进行时与完成时工具/过程动词（含中英文），并保持文件名、行内代码、`+4 -3` 差异计数与 `23s` 耗时数字挺拔正体。
  - 引入浅层叶子提取（深度 `<= 3`）与装饰性图标/圆点/箭头过滤，彻底修复嵌套 Flex 折叠头（如 `Running search existing S029 tests for instruction_id 23s ⌄`）与混合纯文本 + 计时器按钮漏标问题。
  - 加固 `MutationObserver`：向上回溯至最外层控件防止秒表跳动（`23s -> 24s`）误清连体标记，在正文/代码流式输出时对排除区直接短路降耗，合并嵌套扫描根，并绑定当前可见会话视图。
- **出版级排版、Tahoe 毛玻璃与 Studio 扁平模式精雕（`preset-syntax.ts`、`css-compiler.ts`、`styles.ts`、`styles-controls.ts`、`studio-theme.ts`、`ThemePreview.tsx`）：**
  - 将行内 `code` 芯片规则严格限定在正文/Markdown/气泡容器内，并显式重置围栏代码块与工具按钮内部 `code`，杜绝双边框与误着色。
  - 消除表格 `thead + th` 双重灰底、末行双底线、`pre > div.border` 双层框、首行标题顶距以及暗色顶光双层叠加接缝；校准明暗双极 Tahoe 毛玻璃透明度与高光细边（暗 `82%` / 浅 `88%`），并强化 `browser-hole` 的 `backdrop-filter: none` 隔离。
  - 收口 Studio 扁平无边框细节：清除分段控件阴影/方框与 Sidecar 残留底边，窄栏横排导航切为底线强调，恢复扁平态键盘 `:focus-visible` 焦点环，统一 `studio-theme.ts` 扁平预设默认回退与预览输入框方角底线。
- **工程加固与包体扩容（`composer-stage.tsx`、`dom-applier.ts`、`state-helpers.ts`、`browser-catalogs.mjs`、`build.mjs`）：**
  - 修复 `WebGLBorderBeamEngine` 上下文丢失回调陈旧闭包；为 `<style>` 节点脱落与主题属性丢失增加自动自愈；对 `STUDIO_STYLES` 与 GLSL 着色器启用无损统一字典压缩，为 `stage-ui.js` / `studio-ui.js` 显著释放体积余量。

## 2.26.0 (2026-12-28)

## English

### Editorial Markdown Craft, Selective Tahoe Liquid Glass, Optical OKLCH Elevation & Dual-Polarity Flagships (`Monolith` · `Kanso`)
- **Two New Dual-Polarity Architectural Flat Flagships (35 Total Presets across 4 Curated Schools & 13 Locales):**
  - **`monolith` (`Monolith` / `极简冷岩`, Adaptive Flat):** Linear / Vercel Geist cold monochrome discipline — zero-cast obsidian graphite (`#0D0E0F`, `15.47:1` AAA) with glacial silver-ice focal (`#B6CDE8`, `11.86:1` AAA) paired with Swiss gallery plaster (`#F9FAFB`, `16.98:1` AAA) and razor slate ink (`#2E3F52`, `10.31:1` AAA), complete with mineral syntax, 3D pianos, and perimeter rings.
  - **`kanso` (`Kanso` / `枯山石庭`, Adaptive Flat):** Kinfolk dry-garden 8-hour editorial calm — zero-yellowing warm limestone-washi paper (`#F7F4EF`, `16.17:1` AAA) and charred cedar *Shou Sugi Ban* sumi-slate (`#171412`, `14.72:1` AAA) with quiet Kyoto moss-jade accents (`#376A4E` / `#87B89B`), botanical-mineral syntax, 3D pianos, and perimeter rings.
- **Editorial Markdown Typography & Agentic Cognitive Depth (`preset-syntax.ts`, `css-compiler.ts`):**
  - Tight-tracked headings (`h1`–`h4`, `-0.02em`) with refined `h1`/`h2` hairlines, luminous dark `strong`, accent-tinted `li::marker`, magazine `blockquote` (`2px` primary rail + `3%` tint + right radii), Swiss vertical-borderless `tabular-nums` tables with subtle row hover, tinted `0.9em` inline `code` chips, and low-saturation Git diff tints.
- **Selective Tahoe Liquid Glass + Dark Ambient Top Wash (`css-compiler.ts`, `shadow-theme.ts`):**
  - Applied genuine frosted Liquid Glass (`color-mix(..., 82% transparent) + backdrop-filter: blur(20px) saturate(145%)` + dual optical rim) exclusively to floating overlays (Slash menu, model selector, Command Palette, Quick Controls, tooltips, toasts) while preserving 100% opaque matte sharpness on reading canvases.
  - Added a subtle `3.8%` accent radial ceiling wash on dark conversation sheets (strictly browser-hole guarded) plus physical optical micro-hue elevation drift (`s0` cooler `-4°`, `s1` exact `0°`, `s2`–`s4` gently warmer) and desaturated architectural semantic colors (`error`/`warning`/`success`).
- **Curated Syntax Parity, Live Typography Specimen & Curated School Grouping (`preset-syntax.ts`, `studio-theme.ts`, `AtelierTypographyCard.tsx`, `AtelierTab.tsx`, `browser-catalogs.mjs`):**
  - Added curated low-fatigue syntax palettes across all flagship and mainstream dev presets (`atelier`, `folio`, `monolith`, `kanso`, `tokyonight`, `catppuccin`, `nord`, `rosepine`, `dracula`, `gruvbox`, `solarized`, `latte`) and synced them live to Studio's Typography & Ligatures specimen card (even while previewing with `applyToHost: false`).
  - Grouped Appearance presets into 4 curated aesthetic schools (*Dual-Polarity Flagships*, *Light Editorial*, *Flat & Luxury Dark*, *Classic Dark*) and added lossless build-time packing for `presets-meta.ts` to reclaim bundle headroom in both `stage-ui.js` and `studio-ui.js`.

## 简体中文

### 出版级 Markdown 排版、浮层专属 Tahoe 液态毛玻璃、物理光学高程与双极新旗舰（`极简冷岩` · `枯山石庭`）
- **新增 2 套双极建筑感扁平旗舰（全系 35 套预设，按四大美学流派策展并适配 13 国语言）：**
  - **`monolith`（极简冷岩 · 双极扁平）：** 致敬 Linear / Vercel Geist 建筑极简风——零色偏冷石墨黑（`#0D0E0F`，`15.47:1` AAA）× 冰川冷银焦点（`#B6CDE8`，`11.86:1` AAA），日间配瑞士画廊石膏白（`#F9FAFB`，`16.98:1` AAA）× 锐利墨岩蓝灰（`#2E3F52`）。
  - **`kanso`（枯山石庭 · 双极扁平）：** 致敬 Kinfolk 建筑画册与枯山水书房风——无泛黄暖石宣纸（`#F7F4EF`，`16.17:1` AAA）× 炭烧杉木黑（`#171412`，`14.72:1` AAA）搭配京都苔藓青玉（`#376A4E` / `#87B89B`），专为 8 小时深度调研与长文阅读打磨。
- **对话区出版级 Markdown 排版与五层认知纵深（`preset-syntax.ts`、`css-compiler.ts`）：**
  - 精雕标题微收字距（`-0.02em`）与轻底线、暗色清透 `strong`、强调色列表符 `li::marker`、带 `3%` 浅底与右圆角的杂志感引用块、去竖框瑞士排印等宽数字表格（含柔光行悬停）、`0.9em` 强调微染行内代码芯片以及融入主题低饱和包络的 Git Diff 红绿色洗。
- **浮层专属 Tahoe 液态毛玻璃 + 暗色极微顶光 + 光学色相高程（`css-compiler.ts`、`shadow-theme.ts`、`token-generator.ts`）：**
  - 仅在 Slash 菜单、模型选择器、命令面板、快捷面板与右键菜单等悬浮交互层启用 `82%` 半透明 `blur(20px) saturate(145%)` 与双层光学边界，阅读主画布始终保持 100% 不透明哑光锐度。
  - 为暗色对话区叠加几乎无感的 `3.8%` 顶部环境微光（严格守护浏览器挖洞透明区），高程色阶引入物理微色相漂移（`S0` 沉冷、`S1` 零偏、`S2–S4` 微温），并全系柔化语义色饱和度杜绝塑料荧光徽章。
- **全系主流语法和声、字体预览卡实时联动与四大流派策展（`preset-syntax.ts`、`studio-theme.ts`、`AtelierTypographyCard.tsx`、`AtelierTab.tsx`、`browser-catalogs.mjs`）：**
  - 为旗舰与主流开发主题补齐低疲劳专属语法色，同步打通 Studio 字体预览卡实时着色（预览态同样生效）；外观工坊按四大流派分组呈现，并对 `presets-meta.ts` 引入无损字典压缩大幅回收 `stage-ui.js` / `studio-ui.js` 体积余量。

## 2.25.0 (2026-12-28)

## English

### Monolithic Flat Material Unification (`S1` Single-Canvas Architecture) & Luminous Material Accents (`#80CBC4` / `#C792EA` / `#01796B`)
- **True Monolithic Single-Canvas Unification (`preset-syntax.ts`, `studio-theme.ts`, `styles.ts`, `ThemePreview.tsx`):**
  - Unified Antigravity's entire structural shell (window frame, left sidebar, titlebar, tab bar, flattened edge-to-edge `.agy-sheet`, right Overview/Aux panels, bottom terminal, `--shell-canvas`, and all VS Code / Monaco chrome tokens) AND Oasis Studio's sidebar rail & header onto ONE uninterrupted `S1` plane (`#0F111A`, `#FAFAFA`, `#292D3E`, `#263238`, `#212121`) whenever `flatBorderless` is active—eliminating two-tone sidebar/header seams completely while reserving deepened `S0` chrome + crisp borders for High-Contrast mode (`flatBorderless: false`).
  - Replaced heavy contrasting `S2` card rectangles in flat mode with whisper-light micro-tonal planes (`2.8–3.8%` matte washes), softly recessed `pre` code wells, an editorial 2px left accent rail on user message bubbles echoing the sidebar indicator, classic Material bottom-underline composer focus (`1px` resting → `2px` accent focus), Material underline segmented tabs in Studio, and authentic monolithic flat swatches in the Appearance picker.
- **Iconic Luminous Material Accents via OKLCH `accentL` (`types.ts`, `token-generator.ts`, `presets.ts`, `presets-meta.ts`, `perimeter-ring.ts`, `piano-palettes-light.ts`):**
  - Added optional `accentL` calibration on `OklchThemeSeed` (zero bit-change on existing 29 classic presets) to deliver exact luminous Material Theme accents: **`#80CBC4`** Material Teal 200 on `ocean` Dark (`10.09:1` AAA), `oceanic` (`7.05:1` AAA) & `darker` (`8.63:1` AAA); **`#C792EA`** Palenight Lavender (`5.67:1` AA+); and **`#01796B`** Material Teal 700 on `ocean` Light (`5.09:1` AA+).

## 简体中文

### 扁平一体化单画布重塑（全域统一 `S1` 底色）与通透经典 Material 强调色（`#80CBC4` / `#C792EA` / `#01796B`）
- **真正的一体化单画布扁平架构（`preset-syntax.ts`、`studio-theme.ts`、`styles.ts`、`ThemePreview.tsx`）：**
  - 开启「扁平无边框（`flatBorderless`）」后，将 Antigravity 整个窗口外壳、左侧栏、标题栏、标签栏、去圆角主对话区（`.agy-sheet`）、右侧 Overview/辅助栏、底部终端、`--shell-canvas` 与全部 VS Code / Monaco 界面变量，以及 Oasis Studio 侧栏与顶栏全部融合为**同一块连续 `S1` 画布**（`#0F111A` / `#FAFAFA` / `#292D3E` / `#263238` / `#212121`），彻底消除深浅拼接块；关闭开关时自动切回高对比度压深 `S0` 侧栏 + 细边框层次。
  - 将厚重色块卡片全面收轻为 `2.8%–3.8%` 极轻哑光微色阶面、柔和下沉代码块、与侧栏相呼应的 2px 左侧强调条用户气泡、经典 Material 底部细线输入框（静息 `1px` → 聚焦 `2px` 强调色）、Studio 扁平底线分段标签及单画布色卡预览。
- **OKLCH `accentL` 精校通透 Material 强调色（`types.ts`、`token-generator.ts`、`presets.ts`、`presets-meta.ts`、`perimeter-ring.ts`、`piano-palettes-light.ts`）：**
  - 零影响既有 29 套经典主题的前提下，精准还原标志性通透强调色：`ocean` 深色 / `oceanic` / `darker` 均升级为 **`#80CBC4`**（`10.09:1` / `7.05:1` / `8.63:1` AAA），`palenight` 升级为 **`#C792EA`**（`5.67:1` AA+），`ocean` 浅色升级为 **`#01796B`**（`5.09:1` AA+），同步贯通光环与钢琴色板。

## 2.24.0 (2026-12-28)

## English

### Flat Borderless OKLCH Theme Suite (`Ocean`, `Palenight`, `Oceanic`, `Darker`), Soft-Pastel Syntax Harmony & Universal Flat Borderless Mode
- **Four New Material-Inspired Flat Borderless OKLCH Presets (33 Total Presets across all 13 Locales):**
  - **`ocean` (`Ocean` / `深海平境`, Adaptive Dual-Polarity):** Pairs deep abyssal navy (`#0F111A`, `15.08:1` WCAG AAA) with crisp gallery white (`#FAFAFA` / `#F9FAFB`, `16.98:1` AAA) and serene Material teal accents (`#63B5AE` / `#006D61`), complete with dedicated dark/light 3D felt piano keybeds and perimeter rings.
  - **`palenight` (`Palenight` / `薄暮紫岚`):** Twilight violet-slate (`#292D3E`, `10.93:1` AAA) with luminous lilac accent (`#BF8CE1`).
  - **`oceanic` (`Oceanic` / `沧澜青灰`):** Classic blue-slate (`#263238`, `10.59:1` AAA) with balanced cyan-teal accent (`#63B5AE`).
  - **`darker` (`Darker` / `哑光炭墨`):** Zero-cast neutral matte charcoal (`#212121`, `12.90:1` AAA) with serene teal accent (`#63B5AE`).
- **Curated Soft-Pastel Syntax Harmony & Italic HTML/JSX Attributes (`preset-syntax.ts`, `css-compiler.ts`, `typography.ts`, `agy-cli-themes.ts`):**
  - Harmonized pastel syntax across both Host CSS and `agy` CLI theme exports (`#C792EA` lilac keywords, `#89DDFF` ice-cyan operators/punctuation, `#82AAFF` sky functions, `#C3E88D` sage strings, `#F78C6C` coral numbers, `#FFCB6B` warm gold types, `#F07178` coral-rose tags/JSX attributes, blue-slate italic comments, plus balanced light counterparts).
  - Extended `KEYWORD_ITALIC_SEL` and `THEME_SYNTAX_CSS` with `.hljs-attr` and `.token.attr-name` so HTML/JSX attributes render in cursive italic when `italicKeywords` is enabled.
- **Universal Flat Borderless Toggle (`flatBorderless` across Protocol, Theme Engine, Daemon, Stage-UI, Studio UI & CLI):**
  - Eliminates structural panel/sidebar/header/card borders, splitter hairlines, card drop shadows, and specular bevel glare via a valid CSS zero-shadow token (`0 0 0 0 transparent` — preventing CSS IACVT so floating popover/modal drop shadows stay crisp) while keeping `--oasis-b1` intact for quota rings, sparklines, tables, and form controls.
  - Frames active tabs with a razor-sharp 2px bottom accent underline, selected sidebar rows with a straight 2px left accent bar (synced with `--oasis-row-bg`), and focused composers with a straight 12px-inset bottom accent hairline.
  - Toggle **Flat Borderless** ON/OFF for any of the 33 presets in **Appearance → OKLCH** (including High-Contrast bordered mode on `ocean`/`palenight`/`oceanic`/`darker`, or flat borderless mode on any classic preset), with full Compare, Reset, and Undo support.
- **Engine Calibration & Hardening:**
  - Widened dark `baseL` (`0.32`), `lS4` (`0.44`), `menuHover` (`0.48`), and light `baseL` (`0.986`) OKLCH clamps with zero bit-change to existing 29 presets.
  - Fixed Compare `canApply` baseline diff normalization (`comparison.baseline[key]`) and added `Flat Borderless` / `扁平无边框` keywords to Studio instant `/` search.

## 简体中文

### 扁平无边框 OKLCH 主题矩阵（`深海平境`、`薄暮紫岚`、`沧澜青灰`、`哑光炭墨`）、柔和粉彩语法和声与全域无边框开关
- **新增 4 套扁平无边框 OKLCH 主题预设（全系升级至 33 套，完整适配 13 国语言）：**
  - **`ocean`（深海平境 · 双极自适应）：** 极深藏青近黑（`#0F111A`，`15.08:1` AAA）× 清透浅灰白（`#FAFAFA` / `#F9FAFB`，`16.98:1` AAA）搭配克制青绿强调色（`#63B5AE` / `#006D61`），配备专属深浅双态 3D 毛毡钢琴色板与光环。
  - **`palenight`（薄暮紫岚）：** 紫灰深空薄暮基底（`#292D3E`，`10.93:1` AAA）搭配柔和淡紫强调色（`#BF8CE1`）。
  - **`oceanic`（沧澜青灰）：** 经典蓝灰平衡基底（`#263238`，`10.59:1` AAA）搭配通透青绿强调色（`#63B5AE`）。
  - **`darker`（哑光炭墨）：** 零色偏纯哑光深炭灰（`#212121`，`12.90:1` AAA）搭配柔和青绿强调色（`#63B5AE`）。
- **柔和粉彩语法和声与 HTML/JSX 属性连笔斜体（`preset-syntax.ts`、`css-compiler.ts`、`typography.ts`、`agy-cli-themes.ts`）：**
  - 宿主 CSS 与 `agy` CLI 终端主题同步导出低饱和高对比粉彩语法（`#C792EA` 淡紫关键字、`#89DDFF` 亮青运算符、`#82AAFF` 天蓝函数、`#C3E88D` 浅草绿字符串、`#F78C6C` 珊瑚橙数字、`#FFCB6B` 暖金类型、`#F07178` 珊瑚粉红标签/属性及对应浅色版）。
  - 为 `italicKeywords` 与语法映射补齐 `.hljs-attr` / `.token.attr-name`，开启后 HTML/JSX 属性名自动呈现手写连笔斜体。
- **全域「扁平无边框（Flat Borderless）」模式开关（贯通 Protocol、主题引擎、Daemon、Stage-UI、Studio UI 与 CLI）：**
  - 一键移除侧栏、标题栏、分割线与卡片的割裂边框及顶边高光（采用合法 CSS 零阴影令牌 `0 0 0 0 transparent` 杜绝浮层投影失效，同时保留配额环、折线图、表格与表单控件轮廓）。
  - 以 2px 底部强调色下划线标识当前标签页、2px 左侧直竖强调条标识选中会话行、12px 内缩底部强调细线提示聚焦输入框；任意 33 套预设均可在 **外观 → OKLCH** 自由切换无边框或高对比度有框模式，完整支持对比、重置与撤销。

## 2.23.1 (2026-12-28)

## English

### Vibe Band Background-Task Continuity (>5m Turns & `1 task running`), MotionClock Viewport Recovery & Uniform Overview Checklist Cursive Typography
- **Fix Vibe Band Freezing During Long Background Tasks & Silent >5-Minute Turns (`session-state.ts`, `composer-dom-running.ts`, `state-helpers.ts`, `composer-stage.tsx`, `motion-clock.ts`):**
  - **Daemon `notFullyIdle` & 30-Minute Active Window (`session-state.ts`):** Extended authoritative Antigravity `conversation_summaries.db` active-turn & `notFullyIdle` background-task liveness from 5 minutes to 30 minutes (`SUMMARY_ACTIVE_WINDOW_MS`, matching `conversation-summaries.ts`), preventing `Stop(fullyIdle: false)` sessions with running background commands/subagents from prematurely dropping to `idle` at the 5-minute hook cutoff while still clearing instantly when `notFullyIdle` flips `false` or a task is canceled/killed.
  - **Live `"N tasks running"` DOM Strip Detection (`composer-dom-running.ts`, `state-helpers.ts`):** Added strict read-only detection of Antigravity's live background-task status strip directly above the composer (`"1 task running"`, `"N tasks running"`, plus all 12 localized equivalents, while strictly excluding chat prose/code blocks), automatically keeping the Vibe Band rocking and scaling crew size to match live task count even when the sidebar is collapsed.
  - **Self-Healing MotionClock Wake & Viewport Recovery (`motion-clock.ts`, `composer-stage.tsx`):** Restored `entry.inViewport = true` immediately in `reobserveIfStale()` whenever the element's bounding rect is confirmed visible in viewport, and added zero-timer self-healing wake in `composer-stage.tsx` `onRemountCheck`.
- **Uniform Cursive Ligature Typography Across All Overview & Step-Plan Checklist Items (`overview-panel-views.tsx`, `thought-cursive.ts`):**
  - Applied consistent italic cursive ligature typography (`oasis-cur` / `data-oasis-cursive="1"`) across **completed (`done`)**, **in-progress (`in_progress`)**, and **pending (`pending`)** checklist steps so the entire step list reads as one unified typographic cadence while preserving color/strikethrough state hierarchy.

## 简体中文

### 修复后台长任务（>5 分钟 / `1 task running`）下 Vibe Band 乐队小人停摆、视口唤醒恢复与 Overview 清单统一连体艺术字
- **彻底修复 Vibe Band 乐队小人在长耗时任务与后台命令期间停摆（`session-state.ts`、`composer-dom-running.ts`、`state-helpers.ts`、`composer-stage.tsx`、`motion-clock.ts`）：**
  - **守护进程 `notFullyIdle` 与 30 分钟长任务保活（`session-state.ts`）：** 将 `conversation_summaries.db` 中 `RUNNING` 轮次与 `notFullyIdle` 后台任务的活跃窗口由 5 分钟放宽至 30 分钟（与 `conversation-summaries.ts` 一致），彻底消除「运行超过 5 分钟后 Hook 过期导致小人停摆」的断层；一旦任务结束（`notFullyIdle` 归零）或手动取消仍第一时间平滑回落至 `0%` CPU 静止态。
  - **实时识别输入框上方 `1 task running` / `N 项任务执行中` 状态条（`composer-dom-running.ts`、`state-helpers.ts`）：** 纯只读检测输入框正上方紧凑任务运行条（完整覆盖英文与 12 国本地化文案，严格排除聊天正文与代码块防误触），即使侧边栏收起也能实时保持乐队演奏并随并发任务数扩展人数。
  - **时钟视口自愈唤醒（`motion-clock.ts`、`composer-stage.tsx`）：** 修复 `reobserveIfStale()` 在元素已回到视口内时未立即恢复 `inViewport = true` 导致的偶发停帧，并在 `onRemountCheck` 中加入零定时器自愈唤醒。
- **Overview 与步骤清单全状态统一艺术连体字（`overview-panel-views.tsx`、`thought-cursive.ts`）：**
  - 为清单中的**已完成（`done`）**、**进行中（`in_progress`）**与**待开始（`pending`）**全部步骤统一启用斜体艺术连体字（保留删除线、主题高亮与透明度层级区分），视觉更整齐统一。

## 2.23.0 (2026-12-28)

## English

### New Luxury Pitch-Black Dark Theme `Onyx` (Steinway Black Lacquer × Satin 18K Champagne-Gold)
- **New 29th Curated OKLCH Theme — `Onyx` (`presets-meta.ts`, `config-values.ts`, `css-compiler.ts`, `piano-palettes-dark.ts`, `perimeter-ring.ts`, 13 i18n catalogs):**
  - Crafted a couture pitch-black dark flagship inspired by Steinway black lacquer and black-PVD haute horlogerie: true zero-fog obsidian-lacquer elevation ladder (`H=74, C=0.0025, L=0.140` → `s0=#050404`, `s1=#0A0908`, `s2=#100F0E`, `s3=#141413`, `s4=#1B1A1A`) paired with satin brushed 18K champagne-gold focal accents (`#BFA066`, `7.99:1` AAA on canvas / `7.79:1` dark-ink button legibility) and warm low-halation gallery ivory text (`#E7E6E5`, `15.96:1` WCAG AAA).
  - **Bespoke Curated Metallic Syntax (`ONYX_SYN_DARK`):** Satin champagne-gold keywords (`#D8B779`), frosted sterling-silver functions (`#B6CBE6`), imperial celadon-jade strings (`#8EC5AA`), burnished rose-copper numbers (`#DF9D78`), smoked amethyst-pearl types (`#C6B2DF`), gallery ivory identifiers (`#E5E1D8`), and calm pewter italic comments (`#6E717A`) — balanced within a restrained mineral-metallic chroma envelope for zero-fatigue coding.
  - **Harmonized Craft Across All Surfaces:** Bespoke jet-black lacquer & satin champagne-gold 3D felt piano keybed (`DARK_PIANO_PALETTES.onyx`), champagne-gold composer perimeter ring (`#BFA066`), 13-locale display names (`Onyx` / `玄墨黑金` / `玄墨オニキス` / `오닉스 블랙골드` / `Onyx Or` / …), and full regression + visual QA verification.

## 简体中文

### 新增高定暗黑旗舰主题「玄墨黑金 · Onyx」（施坦威黑漆 × 缎面 18K 香槟金）
- **新增第 29 套 OKLCH 感知主题「玄墨黑金 · Onyx」（`presets-meta.ts`、`config-values.ts`、`css-compiler.ts`、`piano-palettes-dark.ts`、`perimeter-ring.ts` 与 13 国语言包）：**
  - 灵感源自施坦威钢琴黑漆与黑金高定腕表美学：纯净零灰雾的五阶深黑漆面高程（`H=74, C=0.0025, L=0.140` → `s0=#050404`、`s1=#0A0908`、`s2=#100F0E`、`s3=#141413`、`s4=#1B1A1A`），搭配低饱和克制高级的缎面拉丝 18K 香槟金主强调色（`#BFA066`，主画布对比度 `7.99:1` AAA，按钮深墨文字 `7.79:1`）与防眩晕画廊象牙白正文（`#E7E6E5`，`15.96:1` WCAG AAA）。
  - **专属低饱和金属矿物语法色板（`ONYX_SYN_DARK`）：** 香槟金关键字（`#D8B779`）、冷调铂银函数（`#B6CBE6`）、青瓷玉字面量（`#8EC5AA`）、拉丝玫瑰铜数字（`#DF9D78`）、烟熏紫晶类型（`#C6B2DF`）、暖象牙属性（`#E5E1D8`）与冷灰锡斜体注释（`#6E717A`），兼顾暗黑奢感与长时编码零视觉疲劳。
  - **全链路统一工艺：** 配套施坦威黑漆金毡 3D 钢琴键床（`DARK_PIANO_PALETTES.onyx`）、香槟金输入框光环（`#BFA066`）、13 国语言专属命名及全量自动化测试与视觉 QA 校验。

## 2.22.0 (2026-12-28)

## English

### New Flagship Adaptive Theme `Nocturne` (Ghostty & Neovim Glass), +21 KB Bundle Headroom Reclamation & Holistic Final Engineering Hardening
- **New 28th Flagship Adaptive Dual-Polarity Theme — `Nocturne` (`presets-meta.ts`, `config-values.ts`, `css-compiler.ts`, `piano-palettes-dark.ts`, `piano-palettes-light.ts`, `perimeter-ring.ts`, 13 i18n catalogs):**
  - Crafted a 4th adaptive dual-polarity coding & research flagship inspired by the Ghostty + Neovim midnight-indigo glass aesthetic: deep velvet midnight-indigo surfaces (`H=276, C=0.0220, L=0.194`, `s0=#0C0E19` / `s1=#12141F`) with luminous royal-orchid focal accents (`#AC93EB`), curated Neovim syntax tokens (coral-rose keywords `#F284A2`, frost-cyan functions `#68D6EC`, seafoam-mint strings `#7CD8B2`, champagne-gold numbers `#E5BE7A`, periwinkle properties `#92B4F8`, indigo-slate italic comments `#7B88A8`), and a porcelain-lavender Daylight polarity (`H=278, C=0.0105, L=0.967`, `s0=#EAEBF4` / `s1=#F2F4FB`) with deep royal-iris accents (`#634BA0`), WCAG AAA body contrast (`14.71:1` Dark / `16.14:1` Light), bespoke dark/light 3D felt piano keybeds, harmonized perimeter ring, and full 13-locale names.
- **Lossless Bundle Headroom Reclamation & Faster Cold Packing (`scripts/browser-catalogs.mjs`):**
  - Losslessly packed `piano-repertoire-a.ts`, `piano-repertoire-b.ts`, and `LOCALE_PATTERNS` (preserving structured duration-replacement objects and switching `__u` to `$`-pattern-safe `split().join()` expansion) alongside expanded 2-char UTF-8 bigram dictionary packing (`oasis-pack-v3.json`) with mathematical bit-exact roundtrip verification and upper-bound frequency pruning, reclaiming **`> 21 KB`** in `stage-ui.js` (dropping from `1279.4 KB` down to `1258.9 / 1280 KB`) and `~8 KB` in `studio-ui.js` (`889.1 / 960 KB`).
- **Holistic Engineering Hardening & Cross-Platform Gap Plugging:**
  - **Disabled Rules Pack Filter Fix (`sidecar-power-routes.ts`, `rules-helper.ts`, `mcp-tools.ts`):** Filtered all 4 remaining rules-pack mutation paths through `packs.isPackEnabled(p.meta.id)` so toggling a rules pack off, saving Studio rules, or creating/updating packs via MCP never silently re-activates disabled rules packs.
  - **Zero-Idle Hub CDP Payload Deduplication (`stage-sync.ts`):** Added per-target `lastStageExprByTm` caching (cleared on detach and re-injection) so 15s idle daemon ticks skip redundant `Runtime.evaluate` calls whenever the projected Stage payload is unchanged.
  - **Cross-Platform Installer, Doctor & CI Reliability (`doctor.ts`, `install.sh`, `install.ps1`, `plugin-transaction.mjs`, `run-tests.mjs`):** Fixed Windows `PATH` hint & Named Pipe IPC reporting in `agy-oasis doctor` (and gated macOS-only `OasisAudioCompanion` probing to `darwin`), expanded Linux & Windows Antigravity `agy-node` discovery + PowerShell 5.1 stderr safety, enabled standalone `dist/plugin/scripts/install.*` self-install fallback, and raised macOS test-runner timeout to `240s` to eliminate `macos-15-intel` cold `swiftc` probe timeouts.
  - **UI Perf, SVG & Native Swift Hygiene (`composer-workspace.tsx`, `ThemePreview.tsx`, `telemetry-settings-rpc.ts`, `OasisDesktopPetLayout.swift`, `OasisDesktopPet.swift`, `usage.ts`, `commands-theme.ts`, `commands-control.ts`, `zh-tw.ts`):** Eliminated global `keydown` forced layout reflows when intent prediction is idle, scoped adaptive swatch SVG `<clipPath>` IDs with `useId()`, propagated `git.switchBranch` error messages, detached macOS `NSWorkspace` / `NotificationCenter` observers cleanly on `pet off` (preserving wake/unmirror observers during display sleep or mirroring), removed duplicate `zh-tw.ts` entry, and aligned CLI help & `SKILL.md` / README docs to all 28 themes.

## 简体中文

### 新增 Ghostty / Neovim 琉璃双极旗舰主题「星夜琉璃 · Nocturne」、回收 21 KB 核心包余量与全仓最终工程加固
- **新增第 28 套旗舰级明暗自适应主题「星夜琉璃 · Nocturne」（`presets-meta.ts`、`config-values.ts`、`css-compiler.ts`、`piano-palettes-{dark,light}.ts`、`perimeter-ring.ts` 与 13 国语言包）：**
  - 灵感源自 Ghostty + Neovim 午夜靛蓝琉璃美学：深色模式采用深邃午夜靛黑高程基底（`H=276, C=0.0220, L=0.194`，`s0=#0C0E19` / `s1=#12141F`）搭配暮紫兰主强调色（`#AC93EB`）与专属精调代码语法色（珊瑚玫瑰关键字 `#F284A2`、冰青函数 `#68D6EC`、海雾薄荷字符串 `#7CD8B2`、香槟金数字 `#E5BE7A`、长春花蓝属性 `#92B4F8` 与蓝灰斜体注释 `#7B88A8`）；浅色模式采用瓷釉薰衣草宣纸基底（`H=278, C=0.0105, L=0.967`，`s0=#EAEBF4` / `s1=#F2F4FB`）配深鸢尾紫晶强调色（`#634BA0`），全极性正文满足 WCAG AAA（深色 `14.71:1` / 浅色 `16.14:1`）对比度，配套深浅双套 3D 钢琴键床、光环与 13 国语言译名。
- **核心前端包无损瘦身与冷编译提速（`scripts/browser-catalogs.mjs`）：**
  - 将 `piano-repertoire-a.ts`、`piano-repertoire-b.ts` 与 `LOCALE_PATTERNS`（完整保留结构化时长对象替换，并将 `__u` 升级为免疫 `$&` 特殊字符的 `split().join()` 展开）纳入构建期无损字典压缩，启用双字符 UTF-8 二元组打包与上界剪枝（全量数学无损回环校验），为 `stage-ui.js` 净回收 **`21+ KB`** 体积余量（由 `1279.4 KB` 降至 `1258.9 / 1280 KB`），`studio-ui.js` 同步瘦身至 `889.1 / 960 KB`。
- **全仓最终工程审阅与查漏补缺加固：**
  - **修复停用规则包被意外重激活（`sidecar-power-routes.ts`、`rules-helper.ts`、`mcp-tools.ts`）：** 为其余 4 处规则包变更路径补齐 `packs.isPackEnabled(...)` 过滤，关闭规则包、保存 Studio 规则或通过 MCP 创建/更新规则包不再错误激活已停用的规则包。
  - **消除空闲 15 秒重复 CDP 注入（`stage-sync.ts`）：** 为每个 Hub 窗口维护按目标去重的 `lastStageExprByTm` 缓存（断连与重注入自动清理），空闲状态下负载未变化时彻底跳过多余 `Runtime.evaluate`。
  - **跨平台安装、诊断与 macOS CI 防超时加固（`doctor.ts`、`install.sh`、`install.ps1`、`plugin-transaction.mjs`、`run-tests.mjs`）：** 修复 Windows 下 `agy-oasis doctor` 的 `PATH` 提示与 Named Pipe IPC 状态显示（并将 macOS 专属音频伴侣探针限定在 `darwin`），补全 Linux / Windows 的 `agy-node` 路径与 PowerShell 5.1 容错，支持从 `dist/plugin/scripts/` 直接独立安装，并将 macOS 测试运行器超时放宽至 `240s` 消除 Intel macOS CI 冷编译探针超时。
  - **交互性能、SVG 唯一性与原生 Swift 观察器收口（`composer-workspace.tsx`、`ThemePreview.tsx`、`telemetry-settings-rpc.ts`、`OasisDesktopPetLayout.swift`、`OasisDesktopPet.swift`、`usage.ts`、`commands-theme.ts`、`commands-control.ts`、`zh-tw.ts`）：** 全局 `keydown` 提前短路杜绝无关按键触发布局回流，自适应主题卡片 `<clipPath>` 改用 `useId()` 防 ID 冲突，`git.switchBranch` 透传错误详情，`pet off` 时彻底卸载 9 组 `NSWorkspace`/`NotificationCenter` 观察器（保留息屏与镜像唤醒监听），清理 `zh-tw.ts` 重复词条并同步全部 28 套主题文档与 CLI 帮助。

## 2.21.2 (2026-12-28)

## English

### Joi Hologram Smooth Exit & Bounded Auto-Timeout, Plus Persistent `🐾 Walk` Across Concerned Pose & Mood Transitions
- **Joi Hologram Exit & Bounded Auto-Portrait (`OasisDesktopPetPresentation.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetInteractions.swift`, `OasisDesktopPetLocalClip.swift`, `JoiProjection.tsx`, `DesktopPetCard.tsx`):**
  - Bounded `Auto` mode's `waiting` Hologram visit to `24s` (matching the single-visit-per-unbroken-spell `12s` `idle` budget, ignoring `< 750ms` status blips so brief flickers never reset the budget or trap Joi indefinitely in Hologram) and fixed the stranded-exit timer in `PetAutoPortraitClock` when `occupied` or `speaking` delays departure (`deadline = now + 0.35`).
  - Eliminated the Studio `Hologram → Auto` mid-speech lockup (`wasAuto` guard + explicit `dismiss(markAutoVisited)` on both Studio and macOS `applyOnMain`) so switching out of Hologram never gets hijacked back into Hologram.
  - Enabled effortless exit from Hologram on clicks and Quick Play: clicking any outfit pill, `✦ Surprise`, `✦ Rain`, `♪ Dance`, `🐾 Walk`, double-clicking in Studio, 4–5 rapid taps, or macOS Quick Play (`stroll`, `dance`, `signature_trick`, `hologram_morph`) now cleanly steps Joi into a full-body standing look (borrowing a standing pose during macOS Quick Play without overwriting a pinned Hologram preference, while explicit outfit changes immediately switch).
- **Persistent `🐾 Walk` Availability Across Concerned Pose, Hologram & Mood Switches (`OasisDesktopPetWalk.swift`, `OasisDesktopPetModel.swift`, `pet-stage-sheet.ts`, `pet-stage-walk.ts`, `pet-stage-rig.ts`, `pet-stage-gait.ts`, `PetWalkStage.tsx`):**
  - Kept full-body recordings for Coat, Cyber and Billboard and adjusted their loop boundaries. Rain, Noir, Sync and Concerned borrow the bundled Coat recording during walks. A short drag before toe-off settles back to standing. Changing system status keeps the current recording and playback time.
  - Added a bounded `SHEET_CACHE` in `useWalkSheet` (keyed by companion + pose-relevant variant + URI, supporting loopback `/pet-art/` URLs) so routine mood transitions never wipe decoded walk sheets or flicker away `🐾 Walk`.
  - Kept `🐾 Walk` visible and actionable even while Joi is in Hologram (both Studio and macOS Quick Play) and re-triggered `PetWalkStage` patrol handoff across `[patrol, playable, walk]` so starting a walk directly from Hologram seamlessly transitions into continuous coat walking.

## 简体中文

### 修复 Joi 全息投影退出卡死与自动超时问题，彻底解决 `🐾 持续步行` 偶发消失
- **Joi 全息投影丝滑退出与自动限时回位（`OasisDesktopPetPresentation.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetInteractions.swift`、`OasisDesktopPetLocalClip.swift`、`JoiProjection.tsx`、`DesktopPetCard.tsx`）：**
  - 将「自动多态（Auto）」下 `waiting` 状态触发的全息投影改为单次限时 `24 秒`（与 `idle` 12 秒一致，同一段连续状态只出现一次，且忽略 `< 750ms` 短暂状态抖动，不再无限卡在全息态），并修复 `PetAutoPortraitClock` 因占用或说话延迟退出时丢失重试定时器（补齐 `0.35s` 重检）的隐患。
  - 修复 Studio 从「全息投影」切回「自动多态」时若正值台词播放被锁回全息的循环（引入 `wasAuto` 标记并在双端显式调用 `dismiss`），点击任意穿搭、随机盲盒、雨夜特技、欢庆舞、持续步行、Studio 双击、连续轻点 4–5 次或 macOS 右键快速互动均可立刻流畅切出全息形态（macOS 固定全息下快速互动临时借用全身造型，结束后自动归位；显式切换穿搭立即生效）。
- **彻底解决 `🐾 持续步行` 在关切神态、全息态与情绪切换时偶发消失（`OasisDesktopPetWalk.swift`、`OasisDesktopPetModel.swift`、`pet-stage-sheet.ts`、`pet-stage-walk.ts`、`pet-stage-rig.ts`、`pet-stage-gait.ts`、`PetWalkStage.tsx`）：**
  - 调整黑风衣、霓虹风衣与霓虹夜幕的全身步行循环接点。雨衣、旗袍、纱裙和关切神态走路时临时借用内置黑风衣，收步后恢复。起步前松手会回到站姿，途中系统状态变化不会重置步态。
  - 为 Studio `useWalkSheet` 增加有界缓存 `SHEET_CACHE`（按角色与有效变体建键，兼容本地回环 `/pet-art/` 地址），切换状态不再清空已解码步行图集，杜绝 `🐾 Walk` 按钮闪烁消失。
  - 在全息投影态下继续保留并支持直接点击 `🐾 持续步行`（Studio 与 macOS 快捷菜单同步），修复 `PetWalkStage` 在退出全息/解码切换期间的循环接力（依赖 `[patrol, playable, walk]`），点一下即可平滑走出全息并进入持续步行。

## 2.21.1 (2026-12-28)

## English

### Dual-Sidebar Layout Stabilization, Balanced Agent-Activity Calligraphic Cursive, Joi WebGL2 Context Recovery & Metal GPU Frame-Gated Portrait Audio
- **Dual-Sidebar & Sidepanel Stability Hardening (`host-layout.ts`, `cdp-reload.ts`, `stage-injector.ts`, `studio-stream.ts`, `sidecar-launcher.ts`, `composer-stage.tsx`, `composer-workspace.tsx`, `footer-hud-overlay.ts`, `footer-hud.tsx`, `native-page.tsx`, `anchor-registry.ts`, `overview-panel.tsx`):**
  - Added `observeHostLayout` combining ancestor/split-pane `ResizeObserver` with layout-chain-only `transitionstart`/`transitionend`/`transitioncancel` tracking (`0` idle RAF) to eliminate composer Git bar drift (`110px → 0px`) and dual-sidebar toggle misalignment (`62/77 → 0/77`), while closing portaled `gitBranchMenu` on collapse.
  - Restricted CDP reload triggers strictly to main-frame navigations and execution contexts (`!frame.parentId`), added monotonic `__agyOasisRpcGeneration` + `disposeRpc()` isolation, and added a `200ms` collapse grace window in `studio-stream.ts` to prevent transient split collapses from reconnecting framed Sidecars (`8 → 0`).
  - Hardened `openAntigravitySidecarPane` with visibility/non-zero-rect filtering and mid-launch native close cancellation (`method: 'cancelled'`) so manual closes never reopen or trigger fallback toasts; chunked long Overview agent lists with `content-visibility: auto`.
- **Balanced, Complete Agent-Activity Calligraphic Cursive (`thought-cursive.ts`, `typography.ts`, `overview-panel-views.tsx`, `AtelierTypographyCard.tsx`):**
  - Scoped incremental `MutationObserver` updates strictly inside `[data-testid="conversation-view"]` (zero full-transcript rescans on telemetry or sidebar ticks) while fixing all real Antigravity DOM misses: `Thinking...` (`<em>`/`<i>`/`.italic`), multi-word `Message from <Role> (research)`, `Started [icon] <Subagent Role>`, `Explored files, ran commands, edited files`, single-text `Ran ...` / `... finished` summary buttons, multi-unit live focus clocks (`Diagnosing ... 19m 31s` with crisp upright clock), active step-plan items, and Overview active step / subagent working status.
  - Preserved strictly upright typography on outer prose, headings, blockquotes, inline code, `<pre>` terminal blocks (with joined programming ligatures), filenames/arguments in split tool rows (`Read host-layout.ts`, `Ran npm test`), and completed/pending checklist items.
- **Joi WebGL2 Recovery, Native Metal Frame-Gated Audio & Strict Prebuilt Bundle Verification (`joi-cutout.ts`, `JoiProjection.tsx`, `pet-stage-webgl.ts`, `OasisDesktopPetPortrait.swift`, `OasisDesktopPetHologram.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetPresentation.swift`, `OasisDesktopPetWalk.swift`, `plugin-transaction.mjs`, `browser-catalogs.mjs`):**
  - Separated recoverable GPU context loss (`webglcontextlost`/`webglcontextrestored`) from real media errors in Studio's Joi hologram renderer, eliminated 60fps `clientWidth` reflows, and deferred `WEBGL_lose_context` to detached canvases only.
  - Replaced timer-based talk unmuting in macOS `PetPortraitPlayback` with a true Metal GPU command-buffer completion gate (`onTalkFrameRendered` inside `cmd.addCompletedHandler` + `replyGeneration` + 5s watchdog + `muteAndRewind()` + `deinit { close() }`), preventing early taps from releasing audio ahead of the first composited talk frame, alongside guarded frontal walks and smooth drag-walk outro resume.
  - Tightened `plugin-transaction.mjs` to reject empty, blank, or missing `AGY_OASIS_VERSION` / `manifest.version` before stopping the Sidecar; losslessly packed `pet-quips-data.ts` (`stage-ui.js` `1277.9 / 1280 KB`, `studio-ui.js` `904.3 / 960 KB`) and aligned README / `docs/pet-walk.md` specs.

## 简体中文

### 双侧栏切换零漂移稳态加固、均衡精准的 Agent 活动连笔艺术字、Joi WebGL2 上下文无感恢复与 Metal GPU 首帧门控音画同步
- **双侧栏与 Sidepanel 稳定性全面加固（`host-layout.ts`、`cdp-reload.ts`、`stage-injector.ts`、`studio-stream.ts`、`sidecar-launcher.ts`、`composer-stage.tsx`、`composer-workspace.tsx`、`footer-hud-overlay.ts`、`footer-hud.tsx`、`native-page.tsx`、`anchor-registry.ts`、`overview-panel.tsx`）：**
  - 新增 `observeHostLayout` 同时跟踪布局祖先链/分栏 `ResizeObserver` 与自身布局链位置过渡事件（空闲严格零 RAF），彻底消除输入框 Git 栏偏移（`110px → 0px`）与双栏切换错位（`62/77 → 0/77`），并在收起时同步关闭分支菜单。
  - 将 CDP 重载严格限定在主帧导航与主执行上下文（`!frame.parentId`），引入单调递增 `__agyOasisRpcGeneration` + `disposeRpc()` 隔离重注入 RPC，并在 `studio-stream.ts` 为内嵌 Sidecar 增加 `200ms` 短收缩缓冲，杜绝双栏动画触发额外重连（`8 次 → 0 次`）。
  - 加固 `openAntigravitySidecarPane` 的可见性/零宽过滤与中途手动关闭取消逻辑（`cancelled`），杜绝手关后意外重开或误弹警告；Overview 长子代理列表分块并启用 `content-visibility: auto`。
- **均衡且完整的 Agent 工作轨迹连笔艺术字（`thought-cursive.ts`、`typography.ts`、`overview-panel-views.tsx`、`AtelierTypographyCard.tsx`）：**
  - 采用限定在 `[data-testid="conversation-view"]` 内的增量 `MutationObserver`（零整页重扫），并在保持正文、文件名、命令参数、代码块与普通清单直立清晰的前提下，完整补齐并放宽以下 Agent 活动行：`Thinking...`（含 `<em>`/`<i>`/`.italic`）、多词角色 `Message from ... (research)`、`Started` 及其角色名、`Explored files, ran commands, edited files`、单文本 `Ran ...` / `... finished` 摘要按钮、含组合时长（如 `19m 31s`）的实时焦点行（时钟保持直立）、步骤清单当前步骤以及 Overview 活跃状态与进行中子代理状态。
- **Joi WebGL2 上下文恢复、原生 Metal 音画首帧门控与安装包版本严检（`joi-cutout.ts`、`JoiProjection.tsx`、`pet-stage-webgl.ts`、`OasisDesktopPetPortrait.swift`、`OasisDesktopPetHologram.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetPresentation.swift`、`OasisDesktopPetWalk.swift`、`plugin-transaction.mjs`、`browser-catalogs.mjs`）：**
  - 在 Studio 全息 Joi 预览中拆分可恢复的 GPU 上下文丢失（监听 `webglcontextrestored` 静默恢复）与真实媒体错误，消除 60fps `clientWidth` 布局回流，仅在画布脱离 DOM 后释放 WebGL 上下文。
  - 将 macOS 原生 `PetPortraitPlayback` 的开声时机升级为真正的 Metal 命令缓冲区完成门控（`onTalkFrameRendered` 于 `cmd.addCompletedHandler` 触发 + `replyGeneration` + 5 秒防呆 + `muteAndRewind()` 先暂停再 seek + `deinit { close() }`），杜绝早期轻点时音频早于首帧画面出声，同时加固正面步行防误触与拖拽收步续接。
  - 收紧 `plugin-transaction.mjs` 预构建版本一致性校验（拒绝空/缺失/空白版本号），无损打包 `pet-quips-data.ts`（`stage-ui.js` `1277.9 / 1280 KB`、`studio-ui.js` `904.3 / 960 KB`），并统一中英文 README 与 `docs/pet-walk.md` 说明。

## 2.21.0 (2026-12-27)

## English

### Complete Agent-Activity Calligraphic Cursive Tree, Zero-Flicker Sidepanel `Toggle Sidebar (⌘B)`, Spotless Hologram Joi v8.6 & Out-of-the-Box Zero-Dependency Hardening
- **Complete Agent-Activity Calligraphic Cursive Tree (`thought-cursive.ts`, `typography.ts`):**
  - Expanded selective Claude-Code-style calligraphic cursive (`OasisGhosttyItalic` -> `MapleMono-NF-CN-Italic`) across ALL agent-activity chrome: `Worked for ...`, `Thinking...`, `Working...`, `Message from ...`, **every expanded child row** (`Explored files... >`, `Started ✓ ...`, `Ran ... · Exited with code ... >`, `... finished v`), standalone subagent/status rows (`3 subagents running`, `Message from ...`), live step checklist cards (`[data-testid="step-plan"]` and unlabeled icon checklists), and live working focus bars (`Probing ... 51s >`).
  - Reset expanded `<pre>` terminal output blocks (`[data-oasis-cursive="1"] pre`) to crisp upright monospace with live joined programming ligatures (`≤`, `⇒`, `≢`) while keeping outer assistant prose, inline code pills, user bubbles, composer, review bar, and sidebar strictly native upright sans-serif.
- **Zero-Flicker Sidepanel + `Toggle Sidebar (⌘B)` Compositor Stabilization (`runtime.ts`, `composer-stage.tsx`, `footer-hud-overlay.ts`, `styles-full.ts`, `styles-pet-stage.ts`, `styles-pet.ts`, `pet-stage-webgl.ts`, `PianoPlayground.tsx`):**
  - Switched composer-stage and footer-HUD `ResizeObserver` alignment from 1-frame-lagged `requestAnimationFrame` to synchronous pre-paint positioning (0-frame lag during sidebar slides) and debounced WebGL border-beam & 2D Vibe Band canvas backing-store reallocations (`96ms` settle while CSS-scaling smoothly) to eliminate macOS `IOSurface` swaps & `CALayer` compositor drops when the composer resizes beside an open Sidepanel.
  - Removed all `backdrop-filter` GPU render passes inside the `agy-oasis` Sidepanel (`[data-layout="sidecar"]`, `.oasis-pet-quip`, `.oasis-pet-market-pill`), locked Sidecar to a stable single-column top-nav grid (eliminating violent 750px Left-Rail ↔ Top-Nav snaps), quantized Studio `PetStageRig` WebGL2 backing-store allocations into `128px` buckets, and debounced `PianoPlayground` canvas resize reallocations.
- **Spotless, Zero-Flicker Hologram Joi v8.6 (`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`):**
  - Eliminated BOTH remaining left-underarm artifacts while preserving zero-binary-morphology cinema stability: fused temporally-stabilized `mp`/`mf` via a face-tracked partition-of-unity blend (zero upper-left shoulder cavity, zero horizontal arm seam, organic rounded left armpit arch, vivid solid blue hair tips `α >= 0.75`) and smoothly extruded each frame's stabilized left-hollow corridor downward to erase the stationary background rooftop parapet (`α = 0.000` across all 90 idle + 174 talk frames on both Dark & Light backgrounds).
  - Preserved `0.000` right V-cleft clarity, crisp 1px forearm/finger AA (`0` magenta halo on Light desktop), and silky temporal flow (`joi-idle.mov` 2.3 MB, `joi-talk.mov` 5.5 MB, `hologram.webp` 51 KB).
- **Out-of-the-Box Cross-Machine Zero-Dependency Resilience (`install.sh`, `install.ps1`, `font-discovery.ts`, `typography.ts`, `commands-theme.ts`, `piano-palettes-light.ts`, `browser-catalogs.mjs`):**
  - Both `install.sh` and `install.ps1` now auto-detect prebuilt `dist/plugin` bundles when `node_modules` is absent on fresh machines; `discoverLocalTypography()` fails safely to empty defaults if `$HOME`, Ghostty, Neovim, or font dirs are missing/unreadable (`HOME || USERPROFILE`); `DEFAULT_ITALIC_FALLBACKS` includes cross-platform `Cascadia Code`/`SF Mono`/`Menlo`/`Consolas` so machines without custom coding fonts degrade seamlessly with zero crashes; extracted and losslessly packed `LIGHT_PIANO_PALETTES` (`stage-ui.js <= 1276 KB`, `studio-ui.js <= 906 KB`).

## 简体中文

### 全量 Agent 工作轨迹连笔艺术字、Sidepanel 展开态 `Toggle Sidebar (⌘B)` 合成器稳态防闪、零瑕疵全息 Joi v8.6 与跨机器零依赖开箱即用加固
- **全量 Agent 工作轨迹精准连笔艺术字（`thought-cursive.ts`、`typography.ts`）：**
  - 将 Claude Code 风格精准连笔斜体（`OasisGhosttyItalic` -> `MapleMono-NF-CN-Italic`）完整覆盖到 `Worked for ...`、`Thinking...`、`Working...`、`Message from ...`、展开后的**全部子步骤行**（`Explored ... >`、`Started ✓ ...`、`Ran ... >`、`... finished v`）、独立状态行（`3 subagents running` 等）、任务进度清单卡片以及底部工作态状态行（如 `Probing ... 51s >`）。
  - 展开树内的 `<pre>` 终端日志重置为直立等宽与清晰编程连体符（`≤`、`⇒`、`≢`），同时严格保护外层对话正文、行内代码胶囊、用户气泡、输入框、改动审核条与侧边栏维持原生无衬线字体。
- **根治开启 `agy-oasis` Sidepanel 时 `Toggle Sidebar (⌘B)` 闪烁与过渡不自然（`runtime.ts`、`composer-stage.tsx`、`footer-hud-overlay.ts`、`styles-full.ts`、`styles-pet-stage.ts`、`styles-pet.ts`、`pet-stage-webgl.ts`、`PianoPlayground.tsx`）：**
  - 主窗口将输入框舞台与底部 HUD 的 `ResizeObserver` 对齐由延迟 1 帧的 `requestAnimationFrame` 改为绘制前同步零延迟锁定，并在侧栏滑动宽度变化期间用 CSS 平滑缩放画布、将 WebGL 流光与 2D 乐队画布的底层显存重建延迟 `96ms` 防抖合并，消除 macOS `IOSurface` 频繁重建引发的跨窗掉帧与闪烁。
  - Sidepanel（`WebContentsView`）内部彻底移除全部 `backdrop-filter` 离屏模糊渲染通道（`[data-layout="sidecar"]`、台词胶囊、行情胶囊），锁定 Sidecar 为稳定顶部导航布局（杜绝跨越 750px 时左栏/顶栏剧烈跳变），将 Studio `PetStageRig` WebGL2 缓冲按 `128px` 分档量化避免随宽度微调重建显存，并对 `PianoPlayground` 画布缩放做 `90ms` 防抖。
- **零瑕疵、零闪烁原片级全息投影 Joi v8.6（`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`）：**
  - 采用追踪人脸偏移的单一互补混合（partition-of-unity）融合双通道时域稳态遮罩，彻底消除侧身左臂空洞与过渡细缝、保留自然圆润的腋下拱顶与饱和蓝发梢；并将每帧稳态腋下空洞走廊平滑向下外推，在 90 帧待机与 174 帧说话全片中完全清除背景屋顶矮墙（暗/浅双底左右腋下均为纯透明 `0.000`），手臂指尖 1px 利落无紫边。
- **跨机器零依赖开箱即用加固（`install.sh`、`install.ps1`、`font-discovery.ts`、`typography.ts`、`commands-theme.ts`、`piano-palettes-light.ts`、`browser-catalogs.mjs`）：**
  - `install.sh` / `install.ps1` 在新机器无 `node_modules` 时自动识别预编译 `dist/plugin` 直接安装；`discoverLocalTypography()` 增加全量异常兜底并兼容 Windows `USERPROFILE`，无 Ghostty/Neovim/Maple/FiraCode 字体或无私有视频时自动优雅降级为跨平台系统等宽斜体与内置全息片段，绝不崩溃；拆分无损打包亮色钢琴配色（`stage-ui.js <= 1276 KB`，`studio-ui.js <= 906 KB`）。

## 2.20.0 (2026-12-27)

## English

### Subtly Prismatic Token-Speed Perimeter Ring, Movie-Faithful Stable Hologram Joi v8.4, Sidepanel `Toggle Sidebar (⌘B)` Flicker Elimination, Queued-Message Footer HUD Persistence & Claude-Code Selective Calligraphic Cursive
- **Subtly Richer, Token-Speed-Reactive Composer Perimeter Ring (`perimeter-ring.ts`, `composer-stage.tsx`, `composer-stage-styles.ts`):**
  - Anchors `c1`/`c2` strictly to the active OKLCH theme while weaving restrained jewel-prism harmonics (`c3`/`c4`) and 4 smooth decode-speed tiers (`data-speed-tier="0..3"` for `0`, `1–59`, `60–179`, `>= 180 t/s`) that gently elevate stroke luminescence, halo bloom, sheen opacity, and gradient orientation with live `tokensPerSec` — strictly `0 fps` pure SVG DOM, cohesive and never distracting.
- **Rock-Solid Movie-Faithful Hologram Joi v8.4 (`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`):**
  - Replaced `v8.3`'s discrete per-frame binary morphology (which introduced silhouette popping across 64 frames) with pure continuous Blade Runner 2049 cinema optics + face-aligned temporal median-5 & Gaussian mask stabilization + continuous Difference-of-Gaussians edge ring: `joi-idle.mov` achieves **0 pixel flips** across all 90 frames (`max_dArea=68`), and `joi-talk.mov` cuts matte spikes by **98.4%** (`64 -> 1`, `p95_flips 2113 -> 346`) with silky ghost-free film continuity.
- **Zero-Flicker `Toggle Sidebar (⌘B)` With `agy-oasis` Sidepanel Open (`css-compiler.ts`, `styles.ts`, `styles-full.ts`, `pet-stage-webgl.ts`, `PetWalkStage.tsx`, `webgl-border-beam.ts`, `runtime.ts`):**
  - Excluded `.browser-hole-ancestor` and `:has([data-has-browser-hole="true"],iframe,webview)` from `[data-testid="side-panel-body"]` / `[data-testid="aux-pane"]` / `.bg-background` / `html` / `body` / `.agy-shell` opaque background overrides and expanded the trailing mandatory browser-hole transparency guard to cover `html` and standalone `.browser-hole-ancestor` elements so Antigravity's native Electron `WebContentsView` Sidepanel never flashes during `⌘B` layout shifts.
  - Added CSS layout/paint containment (`contain: layout paint style`) on `.oasis-shell`, replaced `100dvh` with `100%`, removed redundant narrow-Sidecar header `backdrop-filter` GPU readback, enabled `preserveDrawingBuffer: true` on the Studio pet WebGL2 & composer beam canvases, memoized `PetWalkStage` resize width, and short-circuited no-op `onPolarityChange` layout flushes.
- **Persistent Composer Footer HUD While Messages Are Queued (`footer-hud-overlay.ts`, `anchor-registry.ts`):**
  - Anchored `footer-hud-overlay` strictly to the real composer card (`findOuterComposerCard() ?? findRawComposerCard()`) instead of `findComposerCard()` (which switches to `[data-testid="queued-messages-card"]` when messages are queued), verified `ovHost.contains(toolbar)`, ignored queued-card buttons inside `findComposerBottomToolbar()`, and re-aligned `toolbar` vertically whenever a queued/takeover card appears, grows, or dismisses — while keeping strict zero-layout-read short-circuiting on normal streaming ticks.
- **Claude-Code-Style Selective Calligraphic Cursive Typography (`typography.ts`, `thought-cursive.ts`, `sidebar-session-ops.tsx`, `AtelierTypographyCard.tsx`):**
  - Preserves clean native proportional sans-serif on outer conversation prose, sidebar lists, user bubbles, and composer input (`applyMonoToUi` defaults to `false`), while applying genuine flowing calligraphic cursive (`OasisGhosttyItalic` -> `MapleMono-NF-CN-Italic` across weights `300–700` with `calt`/`liga`) specifically to `Worked for 17s` / `Thought for ...` / `Explored ...` / `Message from ...` disclosure headers, their expanded inner step/tool/reasoning rows (`Run`, `Ran`, `Edited`, `Analyzed`, `Checked`, thinking prose), blockquotes, `<em>`/`<i>`, and code comments — alongside crisp `OasisGhosttyMono` ligatures in code blocks and inline `code` pills.

## 简体中文

### 令牌速率联动微彩输入框轮廓、原片级稳态全息 Joi v8.4、Sidepanel 展开态 `Toggle Sidebar (⌘B)` 闪烁根治、排队消息保留底部 HUD 与 Claude Code 风格精准连笔艺术字
- **输入框外围轮廓微彩升级并关联 Token 速率（`perimeter-ring.ts`、`composer-stage.tsx`、`composer-stage-styles.ts`）：**
  - 在严格锚定当前 OKLCH 主题主色（`c1`/`c2`）的前提下，于 `c3`/`c4` 融入克制的宝石微彩谐波，并随实时解码速率 `tokensPerSec` 分 4 档（`0` / `1–59` / `60–179` / `>= 180 t/s`）轻柔调节线宽、柔光晕、高光光泽与渐变角度；保持严格 `0 fps` 纯 SVG DOM，丰富有质感而绝不喧宾夺主。
- **全面回归原片级稳态的全息投影 Joi v8.4（`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`）：**
  - 移除 `v8.3` 导致逐帧闪烁的离散二值形态学阈值操作，全面回归《银翼杀手 2049》原片连续光学合成 + 人脸对齐时域 5 帧中值与高斯遮罩稳态化 + 连续高斯差分边缘光：`joi-idle.mov` 全 90 帧 **0 像素跳变**，`joi-talk.mov` 遮罩突刺骤降 **98.4%**（`64 -> 1`），动作与轮廓丝滑稳如原片。
- **根治打开 `agy-oasis` Sidepanel 时的 `Toggle Sidebar (⌘B)` 闪烁（`css-compiler.ts`、`styles.ts`、`styles-full.ts`、`pet-stage-webgl.ts`、`PetWalkStage.tsx`、`webgl-border-beam.ts`、`runtime.ts`）：**
  - 在 `html`、`body`、`.agy-shell`、`.bg-background` 及 `[data-testid="side-panel-body"]` / `[data-testid="aux-pane"]` 背景覆盖规则中补齐 `.browser-hole-ancestor` 与 `:has([data-has-browser-hole="true"],iframe,webview)` 排除，并加强末尾强制透明防线，彻底避免 `⌘B` 缩放时主窗背景与 Electron 原生 Sidepanel 浏览器洞冲突闪烁。
  - 在 Sidepanel 内部补充 `contain: layout paint style`、以 `100%` 替代 `100dvh`、移除窄侧栏顶栏无意义的 `backdrop-filter` 离屏模糊、为桌宠 WebGL2 与边框流光画布开启 `preserveDrawingBuffer: true`、记忆化 `PetWalkStage` 宽度并在 `onPolarityChange` 短路无效布局刷新。
- **发送排队消息时完整保留输入框底部 HUD（`footer-hud-overlay.ts`、`anchor-registry.ts`）：**
  - 修复 `footer-hud-overlay` 误锚定到 `findComposerCard()`（排队时会切换为 `queued-messages-card`）导致底部 HUD 整体消失的缺陷：改用真实输入框 `findOuterComposerCard() ?? findRawComposerCard()` 并校验 `ovHost.contains(toolbar)`，同时在排队卡片出现/增高/消失时自动同步对齐 `toolbar` 纵坐标（常规流式输出仍保持零布局读取短路）。
- **Claude Code 风格精准连笔艺术字（`typography.ts`、`thought-cursive.ts`、`sidebar-session-ops.tsx`、`AtelierTypographyCard.tsx`）：**
  - 外部对话正文、侧边栏列表、用户气泡与输入框保持干净自然的原生无衬线字体（默认关闭全局等宽）；仅对 `Worked for 17s` / `Thought for ...` / `Explored ...` / `Message from ...` 折叠标题及其展开后的内部思考与工具步骤（`Run` / `Ran` / `Edited` / `Analyzed` 等）、引用块、斜体与代码注释精准应用真正的 `Maple Mono NF CN Italic`（`OasisGhosttyItalic` 覆盖 `300–700` 全字重 + `calt`/`liga` 连笔），同时保留代码块与行内代码的高清编程连笔。

## 2.19.0 (2026-12-27)

## English

### Holistic Unified Default Theme, Surgical Hologram Joi v8.3 Matte Cleanup, Upgraded Non-Default Joi Walks, Zero-Flicker `Toggle Sidebar (⌘B)` & Whole-Page Antigravity Ligature Typography
- **Holistic Unified Default Theme Across the Entire Antigravity App (`types.ts`, `token-generator.ts`, `css-compiler.ts`, `styles-pet.ts`, `styles-pet-stage.ts`, `styles-pages.ts`, `scene-art.ts`, `ScenePicker.tsx`, `StageControlsTab.tsx`, `scene-popover-view.tsx`, `perimeter-ring.ts`):**
  - **OKLCH-Harmonized Syntax Tokens for All 27 Presets (Including Default `Atelier`)**: Added `buildSyntaxTokens()` computing 8 WCAG-checked syntax colors (`comment`, `keyword`, `string`, `number`, `fn`, `type`, `property`, `punct`) derived from each preset's `surfaceHue`/`accentHue` so code blocks harmonize seamlessly with every theme (while preserving `inkslate`'s exact Ghostty/Neovim palette).
  - **Full Antigravity Window Chrome Coverage**: Styled titlebars (`header`, `[data-testid="pane-titlebar-toolbar"]`), aux/sidecar tab bars & active tabs, side panels, overview panel, muted/secondary cards, review/changes bars (`[data-testid="review-changes-bar"]`), `--surface-0..4`, `--shiki-*`, and full `--vscode-*` workbench variables.
  - **Zero Visual Clashes in Studio & Mode Cards**: Replaced structural hot-pink `#f472b6` accents on Studio pet stage, quip pill, active mood/style chips, Surprise button, roster selection, bond pill, and market pill with `var(--oasis-accent)` / `var(--oasis-week)`, harmonized Focus sky stops, added `'inkslate'` fallback to Perimeter Ring, and wired dynamic `SceneArtTheme` into `Zen`/`Studio`/`Stage` mode cards so illustrations mirror the active theme's exact surfaces and accent in both Dark & Light modes.
- **Surgical Hologram Joi v8.3 Underarm/Chin Matte Cleanup (`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`, `OasisDesktopPetHologram.swift`):**
  - Rebuilt 640×640 HEVC-with-alpha clips (`joi-idle.mov` 2.30 MB, `joi-talk.mov` 5.51 MB) and `hologram.webp` (47.9 KB) with bottom-connected left-underarm hollow carving, apex chimney smoothing, seamless dilated hole-fill (eliminating wrist pinholes and shoulder dips), V-cleft purple-fog removal, crisp chin/front-hair edges (zero vertical stalactites), Hollywood VFX inward-bleed edge color decontamination (zero magenta forearm/finger collar), lush light-BG hair opacity (`0` dropouts), and zero floating bokeh specks; tightened Metal volumetric `bloomA` radius and Light-mode alpha so real-time airglow never refills carved armpits.
- **Upgraded Non-Default Joi Walking Animations (`OasisDesktopPetWalk.swift`, `OasisDesktopPetRigChoreography.swift`, `pet-stage-gait.ts`, `pet-stage-arms.ts`, `pet-stage-rig.ts`, `pet-stage-walk.ts`):**
  - Increased procedural gait amplitude, alternating boot/heel/sandal lift, vertical cadence bounce, poised hip sway, billowing coat/ribbon inertia, and opposing sleeve/arm swing across `rain`, `noir`, and `sync` in both macOS Native Metal and Studio WebGL while passing all 25 strict zero-fold connected-mesh invariants.
- **Zero-Flicker `Toggle Sidebar (⌘B)` Hardening (`css-compiler.ts`, `composer-stage.tsx`, `footer-hud-overlay.ts`, `sidebar-nav.tsx`, `sidebar-session-ops.tsx`):**
  - Aligned `html`, `body`, and `.agy-shell` on `var(--oasis-s0)` (matching `aside.bg-sidebar`) and excluded `.agy-shell`/`.agy-sheet`/`.bg-sidebar` from `.surface-opaque` popover styling so collapsing or expanding the sidebar never flashes mismatched backdrop tones.
  - Separated horizontal position updates (`posKey`) from size updates (`sizeKey`) in `composer-stage.tsx` so shifting the centered composer never triggers unnecessary band-canvas/ring/living-stage resizes, guarded transient disconnect frames against violent teardown, stopped `footer-hud-overlay.ts` from flipping overlay→inline during zero-width transition frames, decoupled `sidebar-nav.tsx` nav mounting from top-titlebar repaints, and made turn action-bar title updates strictly idempotent.
- **Whole-Page Antigravity Ligature & Cursive Typography (`config.ts`, `config-defaults.ts`, `typography.ts`, `css-compiler.ts`, `AtelierTypographyCard.tsx`, `commands-theme.ts`, `studio-theme.ts`, `sidecar-config-routes.ts`, `snapshot-builder.ts`, `stage-rpc-patches.ts`):**
  - Added the `applyMonoToUi` (`Chat & UI Pages` / `会话与界面正文`, CLI `agy-oasis theme font ui-on|ui-off`) setting routing Antigravity's main conversation prose, step checklists, tool rows, review bar, composer, and sidebar through the composite `OasisGhosttyMono` ligature & cursive font stack with `letter-spacing: 0 !important` and `calt`/`liga` enabled while excluding `.codicon` and `svg` icons; added exact macOS `MapleMono-NF-CN-*` PostScript weight locals and wrapped `UI_LIGATURE_SURFACES` inside `:where(...)` so cursive italic comments, keywords, and quotes always win CSS cascade.

## 简体中文

### 默认主题全域一体化、全息投影 Joi v8.3 腋下精修、非默认 Joi 行走升级、`Toggle Sidebar (⌘B)` 闪烁彻底根治与主对话页全域连笔字体
- **默认主题全域一体化与 Studio 配色统一（`types.ts`、`token-generator.ts`、`css-compiler.ts`、`styles-pet.ts`、`styles-pet-stage.ts`、`styles-pages.ts`、`scene-art.ts`、`ScenePicker.tsx`、`StageControlsTab.tsx`、`scene-popover-view.tsx`、`perimeter-ring.ts`）：**
  - **全 27 套预设（含默认 `Atelier`）OKLCH 协调代码语法配色**：新增 `buildSyntaxTokens()` 按每套主题的底色/强调色相自动求解 8 组 WCAG 达标语法色（注释/关键字/字符串/数字/函数/类型/属性/符号），同时保留 `inkslate` 原生 Ghostty/Neovim 语法色。
  - **Antigravity 整窗框架全覆盖**：统一覆盖顶栏、右侧边栏标签栏及激活标签、侧边面板、概览面板、改动审核条（`review-changes-bar`）、次级卡片及完整 `--vscode-*` / `--shiki-*` 变量。
  - **消除 Studio 视觉割裂与热粉冲突**：全面移除桌宠舞台、台词胶囊、状态/造型激活标签、惊喜按钮、角色卡与亲密度/行情条的硬编码热粉 `#f472b6`，统一改为随主题响应的 `var(--oasis-accent)` / `var(--oasis-week)`；同时让 `Zen` / `Studio` / `Stage` 模式插画卡片实时跟随当前主题明暗与强调色。
- **全息投影 Joi v8.3 腋下/下颌边缘手术级精修（`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`、`OasisDesktopPetHologram.swift`）：**
  - 重编 640×640 透明 HEVC 视频与静帧（`joi-idle.mov` 2.30 MB、`joi-talk.mov` 5.51 MB、`hologram.webp` 47.9 KB）：采用底部连通左腋空洞精雕、穹顶 4px 尖刺平滑、无缝外扩内洞修复（彻底根治手腕针孔与左肩淡圈）、右 V 型腋下紫雾清除、下颌/前发竖向锯齿清理、电影 VFX 内色外扩边缘去污（彻底消除小臂/手指紫红毛边）、浅色背景蓝发饱满不透底且零悬浮光斑；同时收敛 Metal 实时空气辉光半径与浅色模式透明度，避免二次回填腋下。
- **非默认 Joi 造型步行动画全面增强（`OasisDesktopPetWalk.swift`、`OasisDesktopPetRigChoreography.swift`、`pet-stage-gait.ts`、`pet-stage-arms.ts`、`pet-stage-rig.ts`、`pet-stage-walk.ts`）：**
  - 在 macOS 原生 Metal 与 Studio WebGL 双端同步提升 `rain`、`noir`、`sync` 行走步幅、交替抬脚/抬靴高度、纵向步态起伏、髋部摇曳、透明风衣/丝带飘逸惯性与反向摆臂幅度，并通过全部 25 项连接网格零翻折校验。
- **`Toggle Sidebar (⌘B)` 残余闪烁彻底根治（`css-compiler.ts`、`composer-stage.tsx`、`footer-hud-overlay.ts`、`sidebar-nav.tsx`、`sidebar-session-ops.tsx`）：**
  - 将 `html`、`body` 与 `.agy-shell` 统一至 `var(--oasis-s0)`（与侧边栏完全一致），并将 `.agy-shell`/`.agy-sheet`/`.bg-sidebar` 移出浮层 `.surface-opaque` 选择器，杜绝侧栏切换时的底色闪烁。
  - 在 `composer-stage.tsx` 拆分位置（`posKey`）与尺寸（`sizeKey`）变更，水平平移时零画布重设/零重绘，并对瞬态失联帧防误销毁；修复 `footer-hud-overlay.ts` 零宽过渡帧误切回内联挂载导致的抖动；解耦侧栏导航与顶栏重绘；对用户消息操作栏属性写入做严格幂等防护。
- **Antigravity 主对话页全域连笔与手写斜体（`config.ts`、`config-defaults.ts`、`typography.ts`、`css-compiler.ts`、`AtelierTypographyCard.tsx`、`commands-theme.ts`、`studio-theme.ts`、`sidecar-config-routes.ts`、`snapshot-builder.ts`、`stage-rpc-patches.ts`）：**
  - 新增「会话与界面正文（`applyMonoToUi`，CLI 支持 `agy-oasis theme font ui-on|ui-off`）」开关，将配置好的 Ghostty/Neovim `OasisGhosttyMono` 连笔与手写斜体字体同步应用至 Antigravity 对话正文、步骤清单、工具行、审核条、输入框与侧栏（强制 `letter-spacing: 0` 开启真 `calt`/`liga` 连笔并严格保护 `.codicon` 与 `svg` 图标）；补齐 macOS `MapleMono-NF-CN-*` 精确 PostScript 字重映射并将 UI 规则包裹在零优先级 `:where(...)` 内确保斜体注释、关键字与引用始终胜出。

## 2.18.1 (2026-12-27)

## English

### True Ghostty/Neovim Cursive Italics (`@font-face` Composite Family) & Zero-Flicker `Toggle Sidebar (⌘B)`
- **True Ghostty + Neovim Calligraphic Cursive Italics & Ligatures in Antigravity (`typography.ts`, `stage-injector.ts`, `index.ts`):**
  - **Composite `@font-face` Family (`OasisGhosttyMono`)**: Replicates Ghostty's `font-family` + `font-family-italic` pairing directly in Chromium by binding upright weights (`400–700`) to the user's primary monospace font (e.g. `FiraCode Nerd Font Mono`) and all italic weights (`300–700`) to their calligraphic cursive italic face (e.g. `Maple Mono NF CN Italic`), stopping Chromium from synthetically slanting upright FiraCode on Shiki, Monaco, CodeMirror, Prism, or inline italics.
  - **Fixed CSS Specificity Inversion**: Wrapped `CODE_SURFACES` and `CODE_DESCENDANTS` inside `:where(...)` so the base code rule drops from `(0, 5, 2)` to `(0, 1, 1)` and never overrides comment/keyword/italic cursive rules.
  - **Full Chat & Code Coverage**: Extended cursive italic styling to Highlight.js, Prism, Shiki, CodeMirror 6 (`.tok-comment` / `.tok-keyword`), Monaco `.mtki`, and Antigravity chat Markdown `<em>`, `<i>`, `.italic`, and `<blockquote>` (matching Neovim `@comment` / `@keyword` / `@markup.quote` and Ghostty recap italic styling) while preserving `.codicon` icons; also wired standalone `applyTypographyToHost` injection into Swarm/IDE/Monaco windows.
- **Eliminated Whole-Page Flicker on `Toggle Sidebar (⌘B)` (`css-compiler.ts`, `dom-applier.ts`, `shadow-theme.ts`, `composer-stage.tsx`, `footer-hud.tsx`, `footer-hud-overlay.ts`, `composer-workspace.tsx`, `sidebar-beam.ts`, `native-page.tsx`):**
  - **Removed Positional `:nth-child(2)` Split Layout Bomb**: Replaced `[data-testid="sidebar-split"] > div:nth-child(2):not([data-sash-handle]) { width: 1px !important }` (which momentarily matched the main Antigravity content pane during `⌘B` sidebar unmount/mount transitions and flashed the entire page) with a strictly semantic `[role="separator"], [data-panel-resize-handle-id]` background tint that never mutates pane width.
  - **Zero-Thrash Resize & Style Updates**: Changed `composerStage.onCardResize` to pure geometry alignment (no per-frame full `syncEngines` or 3× `elementsFromPoint` layout reflows), coalesced `footer-hud-overlay` `ResizeObserver` callbacks via `requestAnimationFrame` with conditional repaints, made `dom-applier.ts`, `applyShadowScheme`, `composer-workspace`, and `SidebarBeamController` writes strictly idempotent, cached sidebar chrome language in `detectNativeHostLang` so collapsing the sidebar never flips locale, and re-bound `native-page` `ResizeObserver` when the sidebar remounts.

## 简体中文

### Ghostty / Neovim 真手写连笔斜体（`@font-face` 复合字体）与 `Toggle Sidebar (⌘B)` 整页闪烁根治
- **Antigravity 内真实还原 Ghostty + Neovim 连体艺术字与编程连笔（`typography.ts`、`stage-injector.ts`、`index.ts`）：**
  - **复合 `@font-face` 字体族（`OasisGhosttyMono`）**：在 Chromium 内精确复刻 Ghostty 的 `font-family` + `font-family-italic` 映射，将正体字重（`400–700`）绑定至主等宽字体（如 `FiraCode Nerd Font Mono`），将全部斜体字重（`300–700`）自动路由至真手写连笔斜体（如 `Maple Mono NF CN Italic`），彻底消除 FiraCode 缺失斜体字形时被 Chromium 强行倾斜伪造的问题。
  - **修复 CSS 优先级倒挂**：将 `CODE_SURFACES` 与 `CODE_DESCENDANTS` 包裹进 `:where(...)`（优先级从 `(0, 5, 2)` 降至 `(0, 1, 1)`），不再覆盖注释、关键字与斜体连笔规则。
  - **全场景代码与聊天斜体覆盖**：完整覆盖 Highlight.js、Prism、Shiki、CodeMirror 6（`.tok-comment` / `.tok-keyword`）、Monaco `.mtki` 以及 Antigravity 聊天与文档中的 Markdown `<em>`、`<i>`、`.italic`、`<blockquote>`（对齐 Neovim `@comment` / `@keyword` / `@markup.quote` 与 Ghostty recap 斜体连笔），严格保护 `.codicon` 图标；同时为 Swarm / IDE / Monaco 窗口补齐独立字体模式（`applyTypographyToHost`）注入。
- **彻底消除 `Toggle Sidebar (⌘B)` 整页闪烁（`css-compiler.ts`、`dom-applier.ts`、`shadow-theme.ts`、`composer-stage.tsx`、`footer-hud.tsx`、`footer-hud-overlay.ts`、`composer-workspace.tsx`、`sidebar-beam.ts`、`native-page.tsx`）：**
  - **移除误伤主内容区的 `:nth-child(2)` 布局规则**：彻底移除 `[data-testid="sidebar-split"] > div:nth-child(2):not([data-sash-handle]) { width: 1px !important }`（该规则在 `⌘B` 折叠/展开侧栏过渡帧会误命中整个主内容面板导致整页闪动），改为仅对语义分隔条 `[role="separator"], [data-panel-resize-handle-id]` 着色且永不篡改宽度。
  - **零抖动缩放与幂等 DOM 同步**：将 `composerStage.onCardResize` 收敛为纯几何对齐（消除缩放帧上的全量引擎重同步与 3 次 `elementsFromPoint` 强制回流），以 `requestAnimationFrame` 合并 `footer-hud-overlay` 缩放回调并按需重绘，使 `dom-applier.ts`、`applyShadowScheme`、`composer-workspace` 与 `SidebarBeamController` 的属性/样式写入严格幂等，在 `detectNativeHostLang` 中记忆侧栏语言避免折叠侧栏误触语言切换，并在侧栏重建时同步重绑 `/oasis` 布局监听。

## 2.18.0 (2026-12-27)

## English

### Zero-White-Screen Stage→Studio Transitions, Live DOM-Synced Vibe Band, Out-of-the-Box GitHub Hologram Joi v8.1, Upgraded Joi Outfits & Dual-Polarity `Inkslate` Theme + True Antigravity Ligatures
- **Zero-White-Screen `Stage → Studio` Transition & Always-Live Vibe Band (`composer-workspace.tsx`, `composer-workspace-views.tsx`, `composer-dom-running.ts`, `composer-stage.tsx`, `composer-stage-input.ts`, `state-helpers.ts`, `webgl-border-beam.ts`, `piano-engine.ts`, `browser-catalogs.mjs`):**
  - **External Fixed Shadow Host for `composer-workspace`**: Moved `composer-workspace` out of Antigravity's React-managed `card.parentElement` onto an external `position: fixed` body overlay tracked via `getBoundingClientRect()`, eliminating React reconciliation `NotFoundError` white-screen flashes and 28 px layout jumps when switching `Stage → Studio`.
  - **Non-Destructive WebGL Border Beam Suspend/Resume**: Added `suspend()` / `resume()` to `WebGLBorderBeamEngine` so mode transitions hide and sleep the canvas cleanly at `0 fps` without calling `WEBGL_lose_context.loseContext()` mid-transition, and reset stale multi-worker telemetry inside `piano-engine.ts` when returning to idle.
  - **Live Antigravity DOM Activity Sync (`composer-dom-running.ts`)**: Added read-only DOM running detection (visible enabled Stop/Cancel button + spinning sidebar indicator + daemon `overview.orbMode`) wired into `onRemountCheck`, keeping Vibe Band musicians actively playing even during long silent thinking/tool turns where hooks haven't fired recently.
  - **Build-Time Label Packing (`browser-catalogs.mjs`)**: Losslessly packed static Studio/Stage label catalogs at build time, reclaiming `stage-ui.js` bundle headroom (`1267.9 / 1280 KB`) with zero runtime or Node source changes.
- **Hologram Joi v8.1 Second-Half Smoothness & Out-of-the-Box GitHub Bundle (`OasisDesktopPetHologram.swift`, `OasisDesktopPetPortrait.swift`, `OasisDesktopPetLocalClip.swift`, `plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`, `encode-pet-clip.swift`):**
  - **Silky Second-Half Motion & Zero IOSurface Starvation**: Added per-frame `CVMetalTextureCacheFlush` inside `PetHologramMetalPass.render()`, removed synchronous `idlePlayer?.seek(.zero)` stalls during active speech, and rebuilt Hologram Joi v8.1 (`640×640` HEVC-with-alpha) with temporally stabilized masks, continuous C² cosine body glide, face-tracked PCHIP syllable-locked mouth articulation, and zero double-exposure crossfades (Part 2 smoothness avg `0.389`, tail avg `0.216`).
  - **Bundled for Every GitHub User**: Shipped `hologram.webp`, `joi-idle.mov`, and `joi-talk.mov` directly in `plugin/assets/pet/joi/` with automatic bundled fallback in `OasisDesktopPetLocalClip.swift` while preserving full override priority for `~/.gemini/oasis/pet-local/`.
- **Non-Default Joi Outfits Walk & Interaction Parity (`walk_cyber.webp`, `walk_billboard.webp`, `greet_cyber.webp`, `greet_billboard.webp`, `OasisDesktopPetWalk.swift`, `OasisDesktopPetRigChoreography.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetJoi.swift`, `pet-pose-map.ts`, `pet-stage-gait.ts`, `pet-stage-arms.ts`):**
  - **Regenerated & Edge-Decontaminated `Cyber` & `Billboard` Walk/Greet Sheets**: Rebuilt `walk_cyber.webp` (`14..<55` 41-frame natural bent-elbow opposing arm swing) and `walk_billboard.webp` (`14..<58` 44-frame centered relaxed-arm walk) plus edge-decontaminated `greet_cyber.webp` and `greet_billboard.webp` via interior-color edge extend (eliminating white/cyan/green matte halos, dropped-frame hitches, and flared-arm/broken-seam artifacts).
  - **Articulated Full-Body Walking & Interactions for `Rain`, `Noir`, & `Sync`**: Connected `PetSleeveRig` inverse-kinematics (`reachL`/`reachR`) into `PetRigChoreographer` for opposing arm swing during procedural `rain`/`sync` walks and graceful hand/arm gestures across `hoverGreet`, `poke`, `headPat`, `hemSwish`, `celebrate`, and `speech` on all Joi outfits; refined `PetWalkProfile` with below-hem knee-lead, poised hip weight-transfer, fluid hem inertia, and coherent clasped-hand cadence on `noir` (plus matching Studio WebGL gait & arms and CG fallback per-outfit blink).
- **New Dual-Polarity Ghostty + Neovim Theme `Inkslate` (`幽蓝墨境`) & True Antigravity Ligatures (`config-values.ts`, `presets-meta.ts`, `typography.ts`, `css-compiler.ts`, `cdp-types.ts`, `piano-palettes*.ts`, `App.tsx`, `AtelierTab.tsx`, `AtelierTypographyCard.tsx`, 13 locales):**
  - **Permanent Antigravity Ligature Fix**: Forced `letter-spacing: 0 !important;` on all code surfaces & descendants (eliminating the Chromium/HarfBuzz `calt`/`liga` shaping bug caused by inherited `0.003em` prose tracking), expanded selectors across `[class*="font-mono"]`, `[data-language]`, `.prism-code`, `.cm-editor`, `.monaco-editor .view-line`, `.xterm`, and CSS mono vars, attached `vscode-file:` `workbench` code editors as read-only `'swarm'` targets for theme + ligatures, and kept typography CSS vars active in Studio even when host color theming is off.
  - **27th Preset `Inkslate` (`幽蓝墨境`, Adaptive Dual-Polarity)**: Faithfully captures the Ghostty + Neovim Cyberpunk slate palette (`Dark`: `#0B1118 → #191E25` slate with `#00BAC8` cyan accent, AAA `14.44:1`, plus matching Dark/Light Ghostty/Neovim syntax token colors; `Light`: `#E8EDF1` paper slate with `#006A74` deep cyan, AAA `16.12:1`), harmonized Grand Piano palettes, Studio cursive-italic ligature specimen, and adaptive theme visibility in both Light & Dark filters across all 13 locales.

## 简体中文

### `Stage → Studio` 零白屏切换、实时 DOM 同步编程乐队、GitHub 开箱即用全息 Joi v8.1、全造型 Joi 步行与互动升级、Ghostty/Neovim 双极主题「幽蓝墨境 · Inkslate」与真连笔根治
- **`Stage → Studio` 零白屏根治与编程乐队防卡死（`composer-workspace.tsx`、`composer-workspace-views.tsx`、`composer-dom-running.ts`、`composer-stage.tsx`、`composer-stage-input.ts`、`state-helpers.ts`、`webgl-border-beam.ts`、`piano-engine.ts`、`browser-catalogs.mjs`）：**
  - **外置固定 Shadow 宿主彻底隔离 `composer-workspace`**：将底部工作条移出 Antigravity React 管理的输入框父节点，改为独立 `position: fixed` 外置悬浮层并通过 `getBoundingClientRect()` 对齐，彻底杜绝从 `Stage` 切回 `Studio` 时的 React 协调白屏与 28 px 跳动。
  - **WebGL 光束无损休眠与残余乐手清理**：为 `WebGLBorderBeamEngine` 增加 `suspend()` / `resume()`，切态时静默清屏归零而不误触发 `WEBGL_lose_context`，并在停止动画时清理残留并发乐手状态。
  - **Antigravity 实时运行态只读 DOM 同步（`composer-dom-running.ts`）**：纯只读检测可见停止按钮、侧边栏运行旋转指示与后台 `orbMode`，即使长时间深度思考未触发新 Hook，编程乐队小人依然实时灵动演奏，任务结束即平滑归于静默。
  - **构建期字典无损压缩（`browser-catalogs.mjs`）**：无损打包静态标签表，为 `stage-ui.js` 释放充足体积余量（`1267.9 / 1280 KB`）。
- **全息 Joi v8.1 后半段丝滑重构与 GitHub 开源仓库开箱即用（`OasisDesktopPetHologram.swift`、`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLocalClip.swift`、`plugin/assets/pet/joi/{hologram.webp,joi-idle.mov,joi-talk.mov}`、`encode-pet-clip.swift`）：**
  - **彻底消除后半段卡顿与重影**：在 `PetHologramMetalPass.render()` 每帧执行 `CVMetalTextureCacheFlush` 防止 CoreVideo IOSurface 纹理池耗尽，移除说话期同步回卷阻塞，并重制全息 Joi v8.1（`640×640` 透明 HEVC）：时序稳定抠图、消除双曝光溶图重影、后半段连续 C² 余弦流畅运镜与人脸跟踪音节口型同步（后半段平均帧差 `0.389`、尾段 `0.216`）。
  - **随 GitHub 仓库默认内置**：将 `hologram.webp`、`joi-idle.mov`、`joi-talk.mov` 直接打入 `plugin/assets/pet/joi/` 并在 `OasisDesktopPetLocalClip.swift` 自动兜底加载（同时保留 `~/.gemini/oasis/pet-local/` 本地自定义最高优先级），新用户克隆安装即可直接体验完整全息投影 Joi。
- **Joi 全部非默认造型步行与互动质感对齐默认态（`walk_cyber.webp`、`walk_billboard.webp`、`greet_cyber.webp`、`greet_billboard.webp`、`OasisDesktopPetWalk.swift`、`OasisDesktopPetRigChoreography.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetJoi.swift`、`pet-pose-map.ts`、`pet-stage-gait.ts`、`pet-stage-arms.ts`）：**
  - **重制并去白边净化的 `Cyber` 与 `Billboard` 步行/问候图集**：重录 `walk_cyber.webp`（`14..<55` 41 帧自然屈肘反向摆臂循环）与 `walk_billboard.webp`（`14..<58` 44 帧居中松弛自然步态），并对 `greet_cyber.webp` / `greet_billboard.webp` 执行内部色外扩边缘去污，彻底清除白边/绿边光晕、24 帧跳帧卡顿、僵硬外撇手臂与断层循环接缝。
  - **`Rain`、`Noir`、`Sync` 全身协调步行与全造型关节袖臂互动**：将 `PetSleeveRig` 逆运动学袖臂管线接入 `PetRigChoreographer`，让 `sync`/`rain` 步行时具备自然反向摆臂，且全部造型在悬停问候、轻点、摸头、拂衣摆、庆祝与说话时均有优雅手部回应；同步升级 `PetWalkProfile` 下摆以下膝部引导、髋部重心转移、飘逸衣摆惯性与 `noir` 交握双手步态（并同步升级 Studio WebGL 与 CG 兜底眨眼）。
- **新增 Ghostty + Neovim 双极主题「幽蓝墨境 · Inkslate」与 Antigravity 编程连笔根治（`config-values.ts`、`presets-meta.ts`、`typography.ts`、`css-compiler.ts`、`cdp-types.ts`、`piano-palettes*.ts`、`App.tsx`、`AtelierTab.tsx`、`AtelierTypographyCard.tsx` 与全部 13 语言）：**
  - **彻底修复 Antigravity 编程连笔不生效**：根除因正文继承 `letter-spacing: .003em` 导致 Chromium/HarfBuzz 关闭 `calt`/`liga` 的底层问题，为全部代码容器与子节点强制 `letter-spacing: 0 !important;`，扩展覆盖 `[class*="font-mono"]`、`[data-language]`、`.prism-code`、`.cm-editor`、`.monaco-editor .view-line`、`.xterm` 与等宽变量，将 `vscode-file:` 代码编辑器窗口以只读 `'swarm'` 目标挂载同步主题与连笔，并在未开启宿主配色时仍保留 Studio 字体预览变量。
  - **第 27 套自适应双极主题「幽蓝墨境 · Inkslate」**：深度还原 Ghostty + Neovim 赛博墨蓝审美（深色 `#0B1118 → #191E25` 墨蓝层级 × `#00BAC8` 霓虹青强调，AAA 对比度 `14.44:1`，内置深浅双极 Ghostty/Neovim 代码语法高亮色；浅色 `#E8EDF1` 雾蓝宣纸 × `#006A74` 深青，AAA `16.12:1`），配套专属深浅钢琴配色、Studio 手写斜体+连笔语法预览标本，并支持自适应主题同时在明/暗筛选页签展示。

---

## 2.17.0 (2026-12-27)

## English

### Silky Live Hologram Joi Video Clock & Lip-Sync Fix, Full-Depth Ghostty/Neovim Ligatures & Museum-Grade Coding/Research Themes (`Atelier` + `Folio`)
- **Hologram Joi Live Video Playback & 0 ms Lip-Sync Fix (`OasisDesktopPetPortrait.swift`, `OasisDesktopPetLocalClip.swift`, `OasisDesktopPetLife.swift`, `joi-cutout.ts`, `tests/PetLocalClipProbe.swift`):**
  - Fixed the root cause behind frozen Hologram Joi playback and desynced speech: `pollVideoBuffers()` now queries `AVPlayerItemVideoOutput.itemTime(forHostTime: CACurrentMediaTime())` (monotonic Mach media time) instead of `CFAbsoluteTimeGetCurrent()`, with synchronous replica-item output re-attachment across `AVPlayerLooper` boundaries and `player.currentTime()` seam fallback.
  - Re-tuned `startTalkPlayback()` and `rewindTalkItem()` to clear stale final talk frames after rewind, snap-unmute in `15 ms` on first decoded talk frame, crossfade in `110 ms` (both macOS Metal and Studio WebUI `joi-cutout.ts`), and drive active Hologram playback at Nyquist `60–120 Hz` (zero 30 Hz/24 fps beat judder) while keeping strict `0.0%` CPU/GPU when occluded or sleeping.
  - Upgraded `PetLocalClipProbe.swift` to hard-assert `portraitIdleFrameCount >= 4` and `portraitTalkFrameCount >= 4` against real HEVC-with-alpha hardware playback.
- **Full-Depth Ghostty / Neovim Ligatures & Font Stack Inheritance (`typography.ts`, `styles.ts`):**
  - Expanded `compileTypographyRules` to apply `--oasis-mono`, `--font-code`, `--vscode-editor-font-family`, `font-feature-settings`, and `font-variant-ligatures` across both code containers AND nested syntax-highlight token spans (`pre`, `code`, `.shiki`, `.hljs`, `.cm-content`, `.monaco-editor .view-lines`, `.xterm-rows`, `.font-mono`, strictly excluding `.codicon` icons), plus Studio `.oasis-mono` / `code` / `pre`.
  - Prioritized ligature-capable coding fonts (`FiraCode Nerd Font Mono`, `Fira Code`, `Maple Mono NF CN`, `Maple Mono`, `JetBrainsMono Nerd Font`, `JetBrains Mono`) ahead of ligature-less `SF Mono`/`Menlo` in `DEFAULT_MONO_FALLBACKS`.
- **Museum-Grade Dual-Polarity Coding & Research Themes — Elevated `Atelier` + Brand-New `Folio` (`presets-meta.ts`, `token-generator.ts`, `css-compiler.ts`, `studio-theme.ts`, `styles-full.ts`, `styles-scenes.ts`, `piano-palettes.ts`, `piano-palettes-dark.ts`, `perimeter-ring.ts`, 13 locales):**
  - **Refined `Atelier` (`静域青石`, Default Adaptive Coding Flagship)**: Replaced murky teal-slate & bright baby-cyan with neutral **Architectural Obsidian Graphite** (`#15171A`, `H=264, C=0.0072`) + **Nordic Periwinkle** (`#8AA4DE`, `7.22:1` AAA) in Dark mode and **Gallery Alabaster** (`#F5F3F0`) + **Savile Prussian Indigo** (`#415B99`, `5.96:1`) in Light mode — zero halation, harmonized across Grand Piano & Perimeter Ring.
  - **New `Folio` (`墨笺书房`, Adaptive Coding & Research Flagship — 26 presets total)**: Inspired by Flexoki Ink-on-Paper × Kanagawa Sumi × Leica satin brass — pairs **Archival Cotton Paper** (`#F6F2EB`) + **Antique Letterpress Bronze** (`#7E531F`) in Light mode with zero-blue-glare **Japanese Sumi-Carbon** (`#181613`) + **Satin Champagne-Bronze** (`#C89B6A`, `7.18:1`) & warm parchment ink (`#E8E6E3`) in Dark mode for fatigue-free long-form research, paper reading, and late-night coding.
  - **Quiet-Luxury Studio Chrome**: Refined dark hairline borders (`0.068/0.125`), clean neutral specular top-edges, restrained `--oasis-accent-soft` (`11%`/`9%`), elevated satin graphite active navigation tabs (removing muddy tinted tab fills), and single-hairline selected Mode cards (removing heavy double-ring glow).

## 简体中文

### 全息 Joi 丝滑实时帧时钟与 0 ms 音画口型同步、全链路 Ghostty/Neovim 编程连笔、以及双极编程科研旗舰配色（`静域青石 · Atelier` 升级 + 全新 `墨笺书房 · Folio`）
- **全息 Joi 实时播放与精准音画口型同步根治（`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLocalClip.swift`、`OasisDesktopPetLife.swift`、`joi-cutout.ts`、`tests/PetLocalClipProbe.swift`）：**
  - 根除全息 Joi 画面定格与口型脱节的底层原因：`pollVideoBuffers()` 改为使用单调媒体时钟 `CACurrentMediaTime()` 查询 `AVPlayerItemVideoOutput.itemTime(forHostTime:)`（修复此前误传 `CFAbsoluteTimeGetCurrent()` 导致视频停在第 0 帧的问题），并在 `AVPlayerLooper` 循环切片边界同步重挂输出与 `player.currentTime()` 兜底取帧。
  - 重构 `startTalkPlayback()` 与 `rewindTalkItem()`：回卷后清理旧尾帧，首个真实解码口型帧到达即以 `15 ms` 无爆音启音并配合 `110 ms` 利落溶图（macOS 原生 Metal 与 Studio WebUI 同步升级），全息播放期按 `60–120 Hz` 奈奎斯特采样彻底消除 30 Hz/24 fps 拍频卡顿，遮挡与休眠仍严守 `0.0%` CPU/GPU。
  - 升级 `PetLocalClipProbe.swift` 真机硬件探针，强断言 `idle` 与 `talk` 实际解码帧数均 `≥ 4`，彻底杜绝静态锁帧回归。
- **Ghostty / Neovim 编程连笔全链路生效（`typography.ts`、`styles.ts`）：**
  - 扩展 `compileTypographyRules`，将 `--oasis-mono`、`--font-code`、`--vscode-editor-font-family`、`font-feature-settings` 与 `font-variant-ligatures` 同时下钻至所有代码容器及其语法高亮子 `<span>`（覆盖 `pre`、`code`、`.shiki`、`.hljs`、`.cm-content`、`.monaco-editor .view-lines`、`.xterm-rows`、`.font-mono` 与 Studio `.oasis-mono`，严格排除 `.codicon` 图标字体）。
  - 在 `DEFAULT_MONO_FALLBACKS` 中将支持编程连笔的字体（`FiraCode Nerd Font Mono`、`Fira Code`、`Maple Mono NF CN`、`JetBrains Mono`）置于无连笔的 `SF Mono`/`Menlo` 之前，开启主题或字体即可立见 `=>`、`!==`、`>=`、`===` 连笔。
- **编程与科研级高定双极主题矩阵——全面重塑 `Atelier` + 新增 `Folio · 墨笺书房`（`presets-meta.ts`、`token-generator.ts`、`css-compiler.ts`、`studio-theme.ts`、`styles-full.ts`、`styles-scenes.ts`、`piano-palettes.ts`、`piano-palettes-dark.ts`、`perimeter-ring.ts` 与全部 13 语言）：**
  - **重构默认双极旗舰「静域青石 · Atelier」**：彻底移除廉价暗青底色与高饱和天蓝边框，深色升级为 **建筑曜石黑灰（`#15171A`）× 北欧雾蓝（`#8AA4DE`，7.22:1 AAA）**，浅色为 **画廊雪花石纸（`#F5F3F0`）× 萨维尔普鲁士靛蓝（`#415B99`）**，长时编码零眩光、与 Ghostty/Neovim 及钢琴/光环浑然一体。
  - **全新推出双极科研与编程主题「墨笺书房 · Folio」（共 26 套主题）**：汲取 Flexoki 墨纸哲学、Kanagawa 墨炭与 Leica 缎面黄铜灵感——浅色为 **典藏棉纸（`#F6F2EB`）× 活字古铜墨（`#7E531F`）**，深色为 **零蓝光和墨炭（`#181613`）× 缎面香槟古铜（`#C89B6A`，7.18:1）× 暖羊皮纸银字（`#E8E6E3`）**，专为长篇论文研读、深度写作与深夜编程打造，显著降低光晕与眼疲劳。
  - **Studio 控件与卡片质感精修**：收细深色发丝级边框（`0.068/0.125`）与纯净中性顶高光、降低强调底色透明度（`11%/9%`）、将选中导航标签升级为缎面黑灰质感底块（仅图标微亮强调色），并将选中模式卡片改为利落单层发丝边框与沉静投影（去除厚重双层发光外框）。

---

## 2.16.0 (2026-12-27)

## English

### Zero-Copy Metal 3.0 Hologram Joi, Interactive Token-Driven Vibe Band, Stage↔Studio Fixes & Ghostty/Neovim Typography Engine
- **Zero-Copy Metal 3.0 Volumetric Hologram Joi & Stability Overhaul (`OasisDesktopPetHologram.swift`, `OasisDesktopPetPortrait.swift`, `OasisDesktopPetLocalClip.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetPresentation.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetLayout.swift`, `OasisDesktopPetLife.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetInteractions.swift`, `DesktopPetCard.tsx`, `joi-cutout.ts`, `JoiProjection.tsx`, `styles-pet-stage.ts`):**
  - **Unified Metal 3.0 Hologram Pipeline**: Replaced stacked `AVPlayerLayer` sublayers with a zero-copy `AVPlayerItemVideoOutput` → `CVMetalTextureCache` → `petHologramVertex`/`petHologramFragment` shader directly on `metalLayer (zPosition = 1)` (`+14%` padded quad eliminating all clipping and Z-fighting).
  - **Authentic *Blade Runner 2049* Volumetric Optics**: Auto-detects straight vs. premultiplied HEVC alpha (`kCVImageBufferAlphaChannelModeKey`), renders premultiplied zero-flash GPU `idle ↔ talk` crossfades with 180 ms optical refocus sweeps, dual-tone magenta (`#F44BB8`) + cyan (`#4FC3FF`) volumetric airglow bloom adapted to Light/Dark wallpapers, organic rising vapor dissipation along crop edges, Fresnel rim luminosity, localized fingertip/hair contact light-field ripples, and authentic RGB horizontal slice-shear Emanator glitches.
  - **Bulletproof Playback & Framing Stability**: Dynamically re-attaches `AVPlayerItemVideoOutput` across every `AVPlayerLooper` replica item, holds the last valid `CVPixelBuffer` across loop seams/seeks (zero blank flash), adds playback-stall watchdog + macOS Space-switch occlusion recheck (`+150 ms`), 35 ms click-free audio ramp, smooth `0.38 s` sleep dissolve, debounced 2-stat atomic hot-reload, keeps pinned Hologram mode during `error` mood & Quick Play `hologram_morph`, anchors `PetPillLayer` tightly to Joi's visible head bounds, restores double/triple click on Hologram Joi, and runs at calm 30 Hz (matching 30 fps video) with strict `0.0%` occluded/sleeping CPU & GPU.
- **Stage ↔ Studio Mode-Switching & Footer-HUD Clipping Fixes (`entry.ts`, `composer-workspace.tsx`, `scene-popover.tsx`, `composer-stage.tsx`, `composer-stage-input.ts`, `footer-hud.tsx`, `footer-hud-overlay.ts`, `state-helpers.ts`, `progress-orb.ts`, `living-stage.ts`, `living-stage-dom.ts`, `audio-bridge.ts`, `mcp-tools.ts`, `snapshot-builder.ts`, `useStageWrites.ts`):**
  - Fixed `stage ↔ studio` transition glitches: ordered `composerWorkspace` before `composerStage`/`footerHud` with explicit overlay refresh on Git bar mount/unmount, guarded just-committed scene writes (`settledSceneGuard`), reset and immediately repainted `ProgressOrbEngine` on `attach`/`detach`/`setMode`, reset `LivingStageEngine` squad/FSM transitions & hid actors when muted, stopped in-flight melody preview & native grand audio on mode/mute switch, shared `data-oasis-pos-prev` host-position cleanup between `composerStage` and `footerHud`, guarded `WebGLBorderBeamEngine` fallback state, and fixed `footer-hud` right-edge market ticker clipping via 44 px separator headroom.
- **Interactive Default Composer Vibe Band (`band`) & Token-Speed Musical Groove (`band-quips.ts`, `band-physics.ts`, `band-renderer.ts`, `piano-engine.ts`, `composer-stage.tsx`):**
  - Upgraded the default `band` composer stage with **hover spotlight & role hints**, **role-specific solo clicks** (keys/guitar/bass/drums/sax), **pointer-drag cascading wave sweeps**, **4-tier live token-speed (`tps`) generative Dmaj9 chord groove** (auto-ducking 560 ms behind typing melody and strictly silent when muted/Zen/blurred), musical note glyphs above musicians (eliminating stray `'0x'` on the drummer), instant squad-snap on idle mode switch, and high-contrast banter bubbles while keeping Matrix Rain flowing naturally over live metrics.
- **Refined Dual-Polarity `Atelier` Theme & Ghostty / Neovim Typography & Ligatures Engine (`typography.ts`, `font-discovery.ts`, `presets-meta.ts`, `token-generator.ts`, `css-compiler.ts`, `dom-applier.ts`, `AtelierTypographyCard.tsx`, `AtelierTab.tsx`, `ThemePreview.tsx`, `studio-theme.ts`, `commands-theme.ts`, `commands-control.ts`):**
  - Elevated `atelier` Dark into **Atmospheric Inkslate Obsidian** (`H=246, C=0.0125, L=0.190, accent H=214`) with improved dark-mode elevation chroma retention (`0.94/0.88/0.82`), calibrated dark `mutedForeground`, recessed `--oasis-code-bg`, and cool-dark Inkslate piano chassis harmony.
  - Added the **Ghostty / Neovim Typography & Ligature Engine**: pure read-only `node:fs` auto-discovery of `~/.config/ghostty/config`, `~/.config/nvim/lua/{chadrc,options}.lua`, and installed coding fonts; one-click **Import Ghostty / Nvim** in Studio & `agy-oasis theme font import-ghostty` in CLI; 6 curated presets (`FiraCode + Maple Cursive`, `Maple Mono NF CN`, `JetBrains Mono`, `Monaspace Neon + Radon`, `Iosevka`, `Host Native`); OpenType feature chips (`calt`, `liga`, `zero`, `ss01`, `ss02`, `dlig`); Ghostty/Neovim cursive italic comments/keywords & Retina optical thicken; and independent opt-in **Apply to Antigravity** (`applyTypographyToHost`, default `false`) so coding fonts & ligatures can be applied even while keeping native host colors.

## 简体中文

### 零拷贝 Metal 3.0 全息 Joi、Token 速率驱动交互编程乐队、模式切换根治与 Ghostty/Neovim 字体连笔引擎
- **零拷贝 Metal 3.0 体积光全息 Joi 与稳定性彻底重构（`OasisDesktopPetHologram.swift`、`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLocalClip.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetPresentation.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetLayout.swift`、`OasisDesktopPetLife.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetInteractions.swift`、`DesktopPetCard.tsx`、`joi-cutout.ts`、`JoiProjection.tsx`、`styles-pet-stage.ts`）：**
  - **统一 Metal 3.0 全息渲染管线**：弃用叠加 `AVPlayerLayer` 子层，改用零拷贝 `AVPlayerItemVideoOutput` → `CVMetalTextureCache` → `petHologramVertex`/`petHologramFragment` 直接在 `metalLayer (zPosition = 1)` 渲染（`+14%` 留白网格，彻底消除边缘裁切与层级闪烁）。
  - **电影级《银翼杀手 2049》体积光光学效果**：自动识别 HEVC 透明通道直通/预乘模式消除紫黑边，实现零闪黑 GPU 预乘 `idle ↔ talk` 溶图与 180 ms 光学对焦扫光、自适应深浅壁纸的粉紫（`#F44BB8`）× 霓虹青（`#4FC3FF`）双色空气辉光、左下裁切边界有机雾化消散、菲涅尔发梢/轮廓光、指尖点击局部光场折射涟漪，以及原生 RGB 水平切片错位 Emanator 相位故障特效。
  - **稳定性与构图全链路加固**：动态为每个 `AVPlayerLooper` 副本重挂视频输出、跨循环/seek 保持上一帧避免闪黑、内置卡顿自恢复与 macOS 切换桌面空间 `+150 ms` 遮挡复检、35 ms 无爆音音量渐变、`0.38 s` 平滑休眠溶出、双次防抖原子热重载；固定全息模式在 `error` 状态与快速互动中不再跳切回普通立绘；气泡精准贴合人物头顶消除 37pt 悬空缝隙；恢复全息模式双击置前与三击招牌动作；常态 30 Hz 对齐原片帧率，遮挡/休眠严守 `0.0%` CPU/GPU。
- **Stage ↔ Studio 模式切换与底栏行情裁切修复（`entry.ts`、`composer-workspace.tsx`、`scene-popover.tsx`、`composer-stage.tsx`、`composer-stage-input.ts`、`footer-hud.tsx`、`footer-hud-overlay.ts`、`state-helpers.ts`、`progress-orb.ts`、`living-stage.ts`、`living-stage-dom.ts`、`audio-bridge.ts`、`mcp-tools.ts`、`snapshot-builder.ts`、`useStageWrites.ts`）：**
  - 根治 `stage ↔ studio` 切态残留与跳闪：保证 Git 工具条优先于悬浮舞台/底栏测量并联动刷新、为刚提交的场景写操作加 450 ms 竞态护栏、`ProgressOrbEngine` 切态立即重置并重绘、`LivingStageEngine` 阵容变更完整重置状态机并在静音/Zen 下隐藏角色、切离模式立即终止曲目试听与原生钢琴音频、共享 `data-oasis-pos-prev` 清理避免输入框定位残留、`WebGLBorderBeamEngine` 降级保护，并修正底栏外置模式 44 px 分隔符预算彻底杜绝右侧行情截断。
- **默认编程乐队（Vibe Band）交互与 Token 速率音乐律动升级（`band-quips.ts`、`band-physics.ts`、`band-renderer.ts`、`piano-engine.ts`、`composer-stage.tsx`）：**
  - 为默认 `band` 输入框舞台升级 **悬停聚光灯与乐手身份提示**、**分乐器独奏点击**（键盘/吉他/贝斯/鼓手/萨克斯各具音色与动作）、**指针滑扫人浪**、**4 档实时 Token 速率（`tps`）生成式 Dmaj9 和声律动**（打字演奏优先自动闪避 560 ms，静音/Zen/失焦严格零发声），修复鼓手头顶误现 `'0x'`（乐手改为音符符号）、修复切态半入场残影、提升吐槽气泡清晰度，同时自然保留代码雨流经实时速率读数的视觉层次。
- **高定双极「静域青石 · Atelier」升级与 Ghostty / Neovim 字体连笔引擎（`typography.ts`、`font-discovery.ts`、`presets-meta.ts`、`token-generator.ts`、`css-compiler.ts`、`dom-applier.ts`、`AtelierTypographyCard.tsx`、`AtelierTab.tsx`、`ThemePreview.tsx`、`studio-theme.ts`、`commands-theme.ts`、`commands-control.ts`）：**
  - 将 `atelier` 深色升级为 **曜蓝墨石（Atmospheric Inkslate Obsidian）**（`H=246, C=0.0125, L=0.190, accent H=214`），修复深色高阶卡片色度流失（`0.94/0.88/0.82`）、精准校准深色次级灰墨、新增内嵌代码块底色 `--oasis-code-bg` 并统一冷深色钢琴木框色调。
  - 推出 **Ghostty / Neovim 字体与编程连笔引擎**：纯只读 `node:fs` 自动发现 `~/.config/ghostty/config`、`~/.config/nvim/lua/{chadrc,options}.lua` 与本机已装编程字体；Studio 与 CLI（`agy-oasis theme font import-ghostty`）支持 **一键导入 Ghostty / Nvim 配置**；内置 6 套精选字体预设（`FiraCode + Maple 连笔`、`Maple Mono 连笔中文`、`JetBrains Mono`、`Monaspace 手写斜体`、`Iosevka`、`原生默认`）、OpenType 特性标签芯片（`calt`/`liga`/`zero`/`ss01`/`ss02`/`dlig`）、手写斜体注释/关键字与 macOS Retina 光学加粗，并支持 **独立于配色将字体连笔应用到 Antigravity App**（默认关闭，完全按需开启）。

---

## 2.15.0 (2026-12-27)

## English

### Composer Crash-Resilience Hardening & Flagship Adaptive Dual-Polarity `Atelier` Theme
- **Composer Blank-Box & CDP Lifecycle Hardening (`footer-hud-overlay.ts`, `footer-hud.tsx`, `footer-hud-styles.ts`, `footer-hud-views.tsx`, `composer-stage.tsx`, `cdp-reload.ts`, `cdp-bridge.ts`, `scope-bridge.ts`, `native-page.tsx`):**
  - **Zero-Mutation External Footer HUD Overlay**: Moved `footer-hud` out of Antigravity's React-owned `[data-testid="input-box-bottom-toolbar"]` onto `findUnclippedOverlayHost(card)` (`data-overlay="1"`), reading the toolbar free horizontal gap read-only via `measureToolbarFreeSlot()` + `availW` layout budgeting so Oasis never inserts or removes DOM nodes inside React's composer subtree (while preserving strict zero-layout-read `onRemountCheck` short-circuiting).
  - **Main-Frame-Only CDP Context Reloads**: Captured `mainFrameId` from `Page.getFrameTree` and top-level `Page.frameNavigated` (`!frame.parentId`) in `cdp-reload.ts`, ignoring subframe `Runtime.executionContextCreated` events (such as Sidecar/preview iframes) that previously triggered redundant full Hub teardown & re-injection cycles.
  - **Passive Startup Scope Probing**: Added `allowDebuggerPause` gating to `probeClosureScope()` and set `allowDebuggerPause: false` during automatic Hub attach/reload so Oasis no longer calls `Debugger.enable`, pauses the renderer main thread, or invokes host `createFileRoute('/__oasis_scope_probe')` on boot/reload.
  - **Removed Live TanStack Router Mutation**: Removed `tryRegisterRouterRoute()` (`parent.addChildren`, `router.routeTree = null`, `router.update`) from `native-page.tsx`; Full Oasis renders cleanly as a fixed Shadow DOM overlay without mutating host router state.
- **Flagship Adaptive Dual-Polarity Default Theme `Atelier` (静域青石) & Cross-Surface Cohesion (`config-values.ts`, `config.ts`, `config-defaults.ts`, `theme-engine/*`, `sensory-engine/*`, `stage-ui/*`, `studio-ui/*`, `daemon/*`, `i18n/*`):**
  - **Adaptive Dual-Polarity Preset (`atelier`)**: Introduced **Atelier (静域青石)** as Oasis's flagship default preset (expanding the curated library to **25 perceptual OKLCH themes**: 10 Light-listed including adaptive `atelier` + 15 Dark), pairing curated **Light** limestone (`#F3F1ED`) + mineral fjord (`#0F6781`) with curated **Dark** anodized obsidian-graphite (`#121518`) + luminous fjord (`#64B0CD`). Follows Antigravity's Light/Dark polarity seamlessly under `mode: 'auto'` while preserving user OKLCH tuning deltas across polarity switches, keeping `applyToHost: false` strictly opt-in on fresh installs, and shipping diagonal Light/Dark split swatches in Studio plus complete translations across all **13 locales**.
  - **OKLCH & APCA Engine Refinements**: Lifted dark-mode ink lightness (`fg L=0.925`, `fg2 L=0.825`, `muted L=0.755` for stronger APCA legibility), added anti-mud dark-polarity surface chroma clamping for single-polarity warm light presets under `mode: 'auto'`, tinted light shadows from the active surface hue, unified `--card: var(--oasis-s2)`, emitted `--oasis-theme-week`, and refined `.surface-composer-card:focus-within`, OKLab user bubbles, sidebar row hover fills, and prose markdown styling.
  - **End-to-End Sensory & Swarm Cohesion**: Added curated Light & Dark Grand Piano palettes for `atelier`, fixed `pianoPaletteFromThemeTokens` polarity/cache alignment, wired `tokens.beamOrb.stops` into `PerimeterRingController`, `WebGLBorderBeamEngine` (`oasis` palette), and `SidebarBeamController` (`var(--oasis-beam-0..3)`), harmonized `--oasis-ring-7d` with `--oasis-theme-week`, lowered MelodyHop/Ring saturation floor (`0.36 → 0.28`) for refined mineral pigments, and synchronized live host `systemMode` to Swarm windows and Desktop Companion accent rims.

## 简体中文

### 输入框稳定性根因加固与自适应双极旗舰默认主题「静域青石 · Atelier」
- **输入框空白崩溃隐患与 CDP 生命周期根因加固（`footer-hud-overlay.ts`、`footer-hud.tsx`、`footer-hud-styles.ts`、`footer-hud-views.tsx`、`composer-stage.tsx`、`cdp-reload.ts`、`cdp-bridge.ts`、`scope-bridge.ts`、`native-page.tsx`）：**
  - **零侵入外置 Footer HUD 悬浮层**：将 `footer-hud` 移出 Antigravity React 管理的 `[data-testid="input-box-bottom-toolbar"]` 内部，改挂载至卡片外侧无裁剪容器 `findUnclippedOverlayHost(card)`（`data-overlay="1"`），通过纯只读 `measureToolbarFreeSlot()` 与 `availW` 预算精准贴合底栏空隙，彻底做到不对 React 输入框子树做任何 DOM 增删（并保持 `onRemountCheck` 零布局读取短路）。
  - **CDP 仅监听主框架上下文重载**：通过 `Page.getFrameTree` 与顶层 `Page.frameNavigated` 记录 `mainFrameId`，忽略 Sidecar / 预览等子 iframe 的 `Runtime.executionContextCreated` 事件，消除子框架触发主窗口反复整包卸载重注。
  - **冷启动/重载被动探测**：为 `probeClosureScope()` 新增 `allowDebuggerPause` 开关并在自动挂载与重载时设为 `false`，启动阶段不再开启 V8 `Debugger.enable`、不再暂停渲染主线程，也不再调用宿主 `createFileRoute('/__oasis_scope_probe')`。
  - **移除宿主 TanStack Router 实时树改写**：移除 `native-page.tsx` 中的 `tryRegisterRouterRoute()`（`addChildren` / `routeTree = null` / `router.update`），Full Oasis 纯粹以固定 Shadow DOM 浮层呈现，零侵入宿主路由状态。
- **自适应双极旗舰默认主题 `Atelier`（静域青石）与全链路色彩共鸣（`config-values.ts`、`config.ts`、`config-defaults.ts`、`theme-engine/*`、`sensory-engine/*`、`stage-ui/*`、`studio-ui/*`、`daemon/*`、`i18n/*`）：**
  - **双极旗舰预设（`atelier`）**：推出 **静域青石（Atelier）** 作为全新旗舰默认主题（预设库扩充至 **25 套 OKLCH 感知主题**：10 套浅色含自适应双极 `atelier` + 15 套深色），精雕 **浅色·温润石灰石（`#F3F1ED`）× 矿石青（`#0F6781`）** 与 **深色·阳极氧化曜石石墨（`#121518`）× 澄澈峡湾青（`#64B0CD`）** 两套独立母版。`mode: 'auto'` 下随系统深浅色无缝切换且保留用户 OKLCH 微调增量，新装仍严守 `applyToHost: false` 零侵入原则；Studio 色卡新增双极对角斜切预览，并补全全部 **13 国语言** 本地化译名。
  - **OKLCH 与 APCA 引擎精调**：提升深色墨阶亮度与 APCA 可读性（`fg L=0.925`、`fg2 L=0.825`、`muted L=0.755`），为单极暖浅色预设在自动深色模式下增加防浑浊色度护栏，浅色阴影改为跟随表面色相着色，统一 `--card: var(--oasis-s2)`、输出 `--oasis-theme-week`，并打磨输入框焦点光晕、OKLab 混色用户气泡、侧栏行悬停与 Markdown 排版细节。
  - **全表面感官与 Swarm 色彩统一**：为 `atelier` 精配深浅双套钢琴色板并修复 `pianoPaletteFromThemeTokens` 极性与缓存键对齐；将主题 `beamOrb.stops` 贯通至 `PerimeterRingController`、`WebGLBorderBeamEngine`（`oasis` 色板）与 `SidebarBeamController`（`var(--oasis-beam-0..3)`）；7 天配额环 `--oasis-ring-7d` 同步消费 `--oasis-theme-week`；适度降低 MelodyHop/光环饱和度下限（`0.36 → 0.28`）以呈现克制的矿物质感，并同步宿主实时深浅极性至 Swarm 子窗口与桌面伴侣环境边缘光。

---

## 2.14.0 (2026-12-27)

## English

### Interactive Cinema Hologram Joi & Comprehensive Full-Stack Hardening
- **Interactive Hologram Joi (macOS Native + Studio WebUI — `OasisDesktopPetPortrait.swift`, `OasisDesktopPetLocalClip.swift`, `OasisDesktopPetInteractions.swift`, `OasisDesktopPetPointer.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetFX.swift`, `OasisDesktopPet.swift`, `JoiProjection.tsx`, `DesktopPetCard.tsx`, `styles-pet-stage.ts`, `tests/PetLocalClipProbe.swift`):**
  - Added GPU-accelerated **2.5D cursor perspective parallax & magnetic lean-in** (`CATransform3D` with `m34 = -1/640`, spring settle back to `CATransform3DIdentity` at rest for strict `0.0%` idle CPU/GPU, honoring Reduce Motion).
  - Upgraded Hologram Joi taps to **zone-aware interaction** (outstretched fingertip resonance vs. translucent blue hair brush vs. face gaze) with Force Touch haptics, pixel-aligned cyan-magenta prism bursts on `frontFXLayer` mapped directly onto wide `spriteRect`, and synced bilingual (`en`/`zh-CN`/`zh-TW`) *Blade Runner 2049* captions — never interrupting active movie dialogue or masking her voice with chimes.
  - Added **380 ms long-press intimate cuddle warmth**, **scroll-wheel 170 ms Emanator phase-glitch recalibration**, dedicated Hologram Quick Play flourishes (`signature_trick`, `dance`, `spin`, `treat`), and live Antigravity `done`/`waiting`/`error` aura & glitch reactions, mirrored with 2.5D cursor parallax & phase-glitch in Studio preview.
- **Backend, Power-Services & Proxy Hardening (`wakeup-coordinator.ts`, `webdav-sync.ts`, `accounts-proxy-sync-rpc.ts`, `credential-vault.ts`, `snapshot-sections.ts`, `assist-tasks.ts`, `worker-orchestrator.ts`, `rpc-power.ts`, `sidecar-server.ts`, `daemon-loops.ts`, `proxy-redirect.ts`, `proxy-url.ts`, `process-limits.ts`):**
  - **Dead-worker reconciler**: Persisted terminal `stale` state before owner wakeup and gracefully skipped wakeup when `ownerConversationId` is empty so orphaned Studio workers never wedge the reaping loop.
  - **Cross-machine WebDAV restore**: Published a remote `latest.json` pointer on `uploadSnapshot` and added `discoverLatestFingerprint()` so secondary machines can preview and restore remote snapshots with zero prior upload.
  - **macOS Keychain & Accounts**: Fixed `DarwinKeychainVault.read()` lossless UTF-8 hex decoding for non-ASCII and multiline secrets while preserving ASCII hex API keys; hardened `accounts.add` against vault write failures, stale `hasCredential`, and non-ASCII label collisions; stopped SSH-scoped capture/switch from mutating local `activeAccountId`; preserved persisted auto-switch cooldown across daemon restarts.
  - **External Workers & AI Assist**: Surfaced `meta.summary`/`meta.error` in `buildSnapshotWorkers()`; enforced `externalAgents.maxConcurrentWorkers`; expanded `ExternalBackendIdSchema` for `backend::model` and companion mod IDs; added `BoundedLineReader.flush()` on worker process close; wired `thinkingTranslatorMode: 'free-edge'` through to Microsoft Edge translation transport first.
  - **Proxy & Offline CLI Parity**: Forced manual redirect handling on hop-0 bypassed origins when a proxy is configured so external redirects never leak direct; enforced proxy protocol scheme matching in `doesEnvMatchProxySpec()`; routed `ExchangeRateCache` and offline `agy-oasis update` through the configured proxy; wired offline `agy-oasis relaunch` to load vault proxy passwords & execute deferred account switches; synced `agy-oasis update --channel` with live Sidecar.
- **Frontend, CLI & i18n Fixes (`sidebar-session-ops.tsx`, `footer-market.tsx`, `DesktopPetCard.tsx`, `PetWalkStage.tsx`, `pet-micro-play.ts`, `PowerHealthSection.tsx`, `PowerAccountsProxySection.tsx`, `stage-rpc-patches.ts`, `entry.ts`, `usage.ts`, `completion.ts`, `commands-pet.ts`, `zh-tw.ts`, `band-quips.ts`, `studio.ts`):**
  - Wired `autoAllow?.scan()` into `onRemountCheck`; prevented `OFFICE_FILE_RE` from intercepting `http(s)://`/`mailto:` links; fixed `footer-market` soft RPC error rollback; fixed `🐾 Walk` button stickiness under `prefers-reduced-motion`; paused hidden-tab Studio blink timers on `visibilitychange`; surfaced custom-pet delete errors; added pending guards on account switch/delete & immediate installing state label; preserved `circadianWarmth` in theme patches.
  - Fixed `agy-oasis pet --temperament <quiet|calm|playful>` parsing/validation/completions/status output and enabled multi-word `agy-oasis pet chat <text>`.
  - Closed Traditional Chinese (`zh-TW`) Simplified leaks across `zh-tw.ts` (30+ pet/UI chars & phrases) and Vibe Band (`band-quips.ts`), aligned Studio i18n dotted placeholder syntax, and refreshed `README.md` & `README.zh-CN.md` with complete feature highlights and CLI reference.

## 简体中文

### 电影级全息 Joi 互动升级与全栈查漏补缺加固
- **全息投影 Joi 高互动体验（macOS 原生 + Studio 展台——`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLocalClip.swift`、`OasisDesktopPetInteractions.swift`、`OasisDesktopPetPointer.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetFX.swift`、`OasisDesktopPet.swift`、`JoiProjection.tsx`、`DesktopPetCard.tsx`、`styles-pet-stage.ts`、`tests/PetLocalClipProbe.swift`）：**
  - 新增 GPU **2.5D 光标透视视差与微倾凝视**（`CATransform3D` 透视矩阵，离开后弹簧平滑归零至 `CATransform3DIdentity`，静息严守 `0.0%` CPU/GPU 并完整尊重减弱动态效果）。
  - 升级全息 Joi **分区触控互动**（伸出的指尖共振 / 半透明蓝发轻拂 / 侧颜凝视），触发差异化 Force Touch 震动、精准对齐宽幅 `spriteRect` 的 `frontFXLayer` 青粉全息粒子火花与同步中英双语《银翼杀手 2049》台词（播放原声时绝不打断台词且不叠加钢琴音遮盖人声）。
  - 新增 **380 ms 长按贴近抱抱**、**滚轮 170 ms Emanator 全息相位闪烁校准**、全息专属快速互动（招牌光雨 / 欢庆波纹 / 旋转 / 指尖光球）及 Antigravity `done`/`waiting`/`error` 实时状态联动，Studio 展台同步提供 2.5D 视差与滚轮闪烁。
- **后端、Power Services 与代理全链路加固（`wakeup-coordinator.ts`、`webdav-sync.ts`、`accounts-proxy-sync-rpc.ts`、`credential-vault.ts`、`snapshot-sections.ts`、`assist-tasks.ts`、`worker-orchestrator.ts`、`rpc-power.ts`、`sidecar-server.ts`、`daemon-loops.ts`、`proxy-redirect.ts`、`proxy-url.ts`、`process-limits.ts`）：**
  - **死进程回收器修复**：先落盘 `stale` 再唤醒拥有者，无 `ownerConversationId` 的 Studio Worker 退出时优雅跳过唤醒，彻底消除回收循环卡死。
  - **WebDAV 跨机恢复打通**：上传快照时同步写入远端 `latest.json` 指针并新增 `discoverLatestFingerprint()`，新机器零预先上传即可直接预览并恢复云端快照。
  - **macOS 钥匙串与多账号加固**：修复 `DarwinKeychainVault.read()` 对含非 ASCII 字符或换行符密钥的十六进制无损解码（同时完整保留纯 ASCII 十六进制 API 密钥）；修复 `accounts.add` 忽略写入失败、返回过期 `hasCredential` 及中文别名碰撞问题；防止 SSH 作用域捕获/切换污染本机 `activeAccountId`；修复重启后自动切号冷却归零问题。
  - **外部 Agent 与 AI 助手完善**：修复 Studio 快照丢失外部 Worker `summary`/`error`；真正强制执行 `externalAgents.maxConcurrentWorkers` 并发上限；放行 `backend::model` 与 Companion Mod ID 校验；新增 `BoundedLineReader.flush()` 防止末行无换行符丢失；打通 `thinkingTranslatorMode: 'free-edge'` 优先走 Microsoft Edge 翻译通路。
  - **代理与离线 CLI 对齐**：修复首跳旁路域名重定向至外网时绕过代理泄露的问题；`doesEnvMatchProxySpec()` 增加协议（`http` vs `socks5`）校验；`ExchangeRateCache` 与离线 `agy-oasis update` 均改走已配置代理；离线 `agy-oasis relaunch` 读取钥匙串代理密码并执行待切账号；`agy-oasis update --channel` 同步通知运行中 Sidecar。
- **前端、CLI 与多语言收口（`sidebar-session-ops.tsx`、`footer-market.tsx`、`DesktopPetCard.tsx`、`PetWalkStage.tsx`、`pet-micro-play.ts`、`PowerHealthSection.tsx`、`PowerAccountsProxySection.tsx`、`stage-rpc-patches.ts`、`entry.ts`、`usage.ts`、`completion.ts`、`commands-pet.ts`、`zh-tw.ts`、`band-quips.ts`、`studio.ts`）：**
  - 修复 `onRemountCheck` 漏扫 `autoAllow?.scan()`、`OFFICE_FILE_RE` 误拦截 `http(s)://`/`mailto:` 外链、`footer-market` 忽略 RPC 软错误、减弱动态效果下「持续步行」按钮卡死、隐藏标签页眨眼定时器空转、删除自定义伴侣吞错、账号切删按钮防连点、更新中即时状态文案与主题 `circadianWarmth` 字段保留。
  - 修复 `agy-oasis pet --temperament` 命令不可达问题并补齐补全/状态输出，放行 `agy-oasis pet chat` 多词输入。
  - 补全 `zh-tw.ts` 30+ 繁中缺失字词与 Vibe Band 繁中吐槽（零简中漏网），对齐 Studio i18n 占位符正则，并全面更新中英文 `README` 覆盖全部核心亮点与完整 CLI 参考。

---

## 2.13.1 (2026-12-27)

## English

### Native Pointer Architecture Modularization & Local Hologram Portrait Hot-Reload
- **Controller Modularization (`OasisDesktopPet.swift`, `OasisDesktopPetPointer.swift`, `native/audio-macos/build.sh`):**
  - Extracted mouse, pill, satellite, proximity-gaze, click-scheduling, and reverse `pet.action` emission handlers into a dedicated `OasisDesktopPetPointer.swift`, reducing `OasisDesktopPet.swift` from `1,199 LOC` down to `991 LOC` (`maxSwiftLoc = 1,097 / 1,200`) for long-term maintainability headroom.
- **Zero-Idle Local Hologram Portrait Hot-Reload (`OasisDesktopPetLocalClip.swift`, `tests/PetLocalClipProbe.swift`):**
  - Added `PetLocalClipChoice.portraitSignature` (`mtime` + byte size) throttled at `2.5s` inside active `sync` ticks (zero steady-state idle I/O) so updating local `~/.gemini/oasis/pet-local/joi-{idle,talk}.mov` files reloads cleanly in-place without restarting Sidecar, verified by new `PetLocalClipProbe` signature-invalidation coverage.

## 简体中文

### 原生指针交互模块解耦与本地全息人像无感热重载
- **核心控制器架构瘦身（`OasisDesktopPet.swift`、`OasisDesktopPetPointer.swift`、`native/audio-macos/build.sh`）：**
  - 将鼠标交互、胶囊/卫星点点击、近场视线追踪、单击/双击调度与反向 `pet.action` 上报拆分为独立模块 `OasisDesktopPetPointer.swift`，`OasisDesktopPet.swift` 从 `1,199 LOC` 精简至 `991 LOC`（全仓库最大 Swift 单文件降至 `1,097 / 1,200`），显著提升长期工程可维护性。
- **本地全息人像零空闲热重载（`OasisDesktopPetLocalClip.swift`、`tests/PetLocalClipProbe.swift`）：**
  - 为 `PetLocalClipChoice` 新增基于文件修改时间与字节大小的 `portraitSignature` 签名校验（仅在活跃渲染期按 `2.5s` 节流检测，静息状态严格零 I/O）：当本机 `~/.gemini/oasis/pet-local/joi-{idle,talk}.mov` 替换升级时自动原地重载，无需重启 Sidecar，并补齐 `PetLocalClipProbe` 回归测试。

---

## 2.13.0 (2026-12-27)

## English

### Continuous Looping Walk, Distortion-Free Multi-Outfit Walks, Canon *Project Hail Mary* Rocky Overhaul & Authentic *Interstellar* TARS Locomotion
- **Continuous Looping Walk on macOS & Studio (`OasisDesktopPetPhysics.swift`, `OasisDesktopPetWalk.swift`, `OasisDesktopPetInteractions.swift`, `OasisDesktopPetLife.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetLayout.swift`, `pet-stage-walk.ts`, `PetWalkStage.tsx`, `DesktopPetCard.tsx`):**
  - Walking now loops continuously while dragging (generous `0.38s` clip / `0.22s` rig trackpad grace window without dropping mid-loop) and during explicit Walk mode (`Quick Play → Start/Stop Walk` on macOS, `🐾 Walk / ⏹ Stop Walk`, `Space`, or ground click in Studio) until explicitly stopped, released, or interrupted by sleep, Zen mode, occlusion, outfit change, or macOS Reduce Motion (strict `0.0%` occluded/idle CPU & GPU preserved).
  - Fixed front-facing non-clip walker (`tars` & `joi/{sync,rain,noir}`) continuous stop settling so stopping finishes cleanly on the next foot contact, added `onLoopChange` synchronization in `PetWalkStage` so keyboard/ground/drag toggles never invert Studio's Walk button state, preserved custom imported pet stroll triggers, and guarded negative-modulo frame clamping at drag-loop seams.
- **Distortion-Free Non-Default Outfit Walks (`OasisDesktopPetWalk.swift`, `OasisDesktopPetWalkClip.swift`, `pet-greeting.ts`, `pet-stage-rig.ts`, `pet-stage-gait.ts`):**
  - Routed all non-chibi Blue Whale outfits (`hoodie`, `r1`, `plush`, `working`, etc.) through the bundled 24 fps `whale/walk.webp` loop (while keeping `chibi` on `walk_chibi.webp`), eliminating torso/skirt mesh deformation.
  - Confined `joi/{sync,rain,noir}` procedural walking strictly below each dress/coat hem (`hemCut = 430 / 498 / 522`) with zero thigh/hip/dress warp and verified zero folded triangles at 60/120 Hz.
- **Canon *Project Hail Mary* Rocky Overhaul & Eridian Easter Eggs (`plugin/assets/pet/rocky/*`, `scripts/rebuild-pet-rigs.mjs`, `OasisDesktopPetSkeleton.swift`, `OasisDesktopPetZones.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetTricks.swift`, `pet-pose-map.ts`, `pet-stage-motion.ts`, `pet-stage-rig.ts`, `pet-quips-micro-studio.ts`, `pet-quips-studio.ts`, `pet-quip-spontaneous.ts`):**
  - Rebuilt all 10 Rocky portraits (`idle`, `talk`, `happy`, `waiting`, `working`, `reading`, `error`, `sleep`, `xenonite`, `eva`), calibrated `rig.png`, 24 fps Jazz Hands `greet.webp` (`9×8`, 256 px), and 24 fps 5-leg pentapod `walk.webp` (`9×8`, 320 px, seamless loop `18..54`) to align strictly with *Project Hail Mary* canon: pentagonal matte-basalt carapace with five dorsal radiator vents, zero eyes/face/LEDs, five radial articulated legs with 3-fingered tridactyl claws, earthy woven sleeveless celebration tunic, translucent geodesic Xenonite crystal orb, and sealed pressurized EVA pod.
  - Added canon bilingual (`en` / `zh-CN` / `zh-TW`) Easter Eggs (*Fist my bump!*, *Amaze!*, *Jazz hands!*, *Question?*, *You sleep, I watch.*, *25.984 µm IR Astrophage*, *Blip-A*, *Taumoeba*, Base-6 `ℓ I V λ + ∀`) and recalibrated claw/carapace touch zones & pivots across macOS Metal and Studio.
- **Canon *Interstellar* TARS 2+2 Crutch-Stride & 360° Miller's Planet Pinwheel Roll (`OasisDesktopPetMetalRig.swift`, `OasisDesktopPetTricks.swift`, `pet-stage-rig.ts`, `pet-stage-gait.ts`, `pet-stage-motion.ts`, `pet-stage-webgl.ts`, `pet-tricks-studio.ts`, `pet-quips-studio.ts`, `pet-quip-spontaneous.ts`):**
  - Replaced alternating-leg wobble with authentic *Interstellar* **2+2 Crutch-Stride** (Phase A: outer titanium crutches `{0, 3}` plant & rock while inner OLED core `{1, 2}` stays coplanar and vaults forward; Phase B: inner core plants while outer crutches lift & swing forward, C1-continuous across handoffs) on both macOS Metal 6-face 3D rigid slabs and Studio WebGL2 (with premultiplied alpha blending enabled for clean spoke overlap).
  - Upgraded TARS Dance / Pinwheel to the iconic **360° 8-Spoke Miller's Planet Pinwheel Cartwheel Roll** with eased monotonic `0 → 4π` spin (zero backwards whip-rewind), smooth hub pivot blending (`styleParams.w`), and synced canon bilingual *Interstellar* Easter Eggs (*67 RPM — necessary*, *Honesty 90%*, *Knock, knock, Cooper*, *Morse STAY*, *Gargantua*, *CASE*).
- **Regression Coverage (`tests/PetWalkProbe.swift`, `tests/PetTarsWalkProbe.swift`, `tests/PetWalkClipProbe.swift`, `tests/PetStrideProbe.swift`, `tests/PetPresentationProbe.swift`, `tests/studio-pet-motion.test.mjs`):**
  - Added native macOS Swift & Studio regression probes covering continuous walk looping + prompt front-facing settle, C1-continuous TARS 2+2 Crutch-Stride & monotonic Pinwheel roll, Rocky 5-leg/claw alignment, zero-warp Joi hem confinement, and Whale non-chibi walk routing.

## 简体中文

### 持续循环步行、全穿搭零变形走步、《挽救计划》原著 Rocky 全面重塑与《星际穿越》TARS 经典步态
- **macOS 与 Studio 持续循环步行（`OasisDesktopPetPhysics.swift`、`OasisDesktopPetWalk.swift`、`OasisDesktopPetInteractions.swift`、`OasisDesktopPetLife.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetLayout.swift`、`pet-stage-walk.ts`、`PetWalkStage.tsx`、`DesktopPetCard.tsx`）：**
  - 拖拽移动（宽容 `0.38s` 图集 / `0.22s` 骨架触控板缓冲，不中途断步）与显式步行模式（macOS 右键「开始/停止持续步行」、Studio「🐾 持续步行 / ⏹ 停止步行」、空格键或点击地面）均持续流畅循环迈步，直至手动停止、松手或进入休眠/Zen/窗口遮挡/切换穿搭/系统减弱动态效果（严格保持空闲与遮挡 `0.0%` CPU/GPU）。
  - 修复正面非图集角色（`tars` 与 `joi/{sync,rain,noir}`）停止持续步行时的多步滑行问题，使其在下一个落脚点立即平稳收步；新增 `PetWalkStage` 的 `onLoopChange` 双向同步，避免空格/点地面/拖拽导致按钮状态反转；保留自定义导入伴侣漫步并修复循环接缝负取模防护。
- **非默认穿搭零变形优雅走步（`OasisDesktopPetWalk.swift`、`OasisDesktopPetWalkClip.swift`、`pet-greeting.ts`、`pet-stage-rig.ts`、`pet-stage-gait.ts`）：**
  - 蓝鲸娘非 Q 版全部造型（卫衣、R1、玩偶、工作等）统一路由至内置 24fps `whale/walk.webp` 循环（Q 版保持 `walk_chibi.webp`），彻底消除躯干与裙摆网格变形。
  - 将 `joi/{sync,rain,noir}` 程序化走步严格约束在裙摆/雨衣下沿之下（`hemCut = 430 / 498 / 522`），上半身、胯部与裙摆零拉伸畸变，60/120 Hz 全帧零三角形翻折。
- **《挽救计划》原著 Rocky 全面重塑与厄里迪亚彩蛋（`plugin/assets/pet/rocky/*`、`scripts/rebuild-pet-rigs.mjs`、`OasisDesktopPetSkeleton.swift`、`OasisDesktopPetZones.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetTricks.swift`、`pet-pose-map.ts`、`pet-stage-motion.ts`、`pet-stage-rig.ts`、`pet-quips-micro-studio.ts`、`pet-quips-studio.ts`、`pet-quip-spontaneous.ts`）：**
  - 全部 10 套立绘（`idle`/`talk`/`happy`/`waiting`/`working`/`reading`/`error`/`sleep`/`xenonite`/`eva`）、标定 `rig.png`、24fps 爵士手 `greet.webp`（`9×8`，256 px）与 24fps 五足步行 `walk.webp`（`9×8`，320 px，无缝循环 `18..54`）彻底对齐《挽救计划》原著：五边形火山岩背甲 + 顶部五孔散热缝、零眼睛/零人脸/零 LED、五条辐射状关节足与三指石爪、素色织物无袖庆祝礼服、半透明测地线氙石水晶球与加压 EVA 舱。
  - 补齐中英双语原著彩蛋台词（*碰个拳！*、*绝妙！*、*爵士手！*、*问题？*、*你睡，我来守着*、*25.984 微米嗜星体*、*光点 A 号*、*噬星虫*、六进制 `ℓ I V λ + ∀`）并同步校准前爪与背甲触碰热区。
- **《星际穿越》TARS 2+2 拐杖支撑步态与 360° 米勒星风车翻滚（`OasisDesktopPetMetalRig.swift`、`OasisDesktopPetTricks.swift`、`pet-stage-rig.ts`、`pet-stage-gait.ts`、`pet-stage-motion.ts`、`pet-stage-webgl.ts`、`pet-tricks-studio.ts`、`pet-quips-studio.ts`、`pet-quip-spontaneous.ts`）：**
  - 在 macOS Metal 六面 3D 刚体钛板与 Studio WebGL2（开启预乘 Alpha 混合防辐条镂空）双端实现原片 **2+2 拐杖支撑步态**（阶段 A 外侧双钛板支撑撑起、内侧 OLED 双板共面零撕裂向前跃进；阶段 B 内侧支撑、外侧抬起前摆，交接处 C1 连续零跳变）。
  - 欢庆舞升级为《星际穿越》标志性 **360° 八角米勒星风车翻滚**，采用单调平滑 `0 → 4π` 旋转（零反向抽回）与平滑枢轴混合（`styleParams.w`），并同步全套中英原片彩蛋（*67 转/分——必须的*、*诚实度 90%*、*笃笃，库珀*、*摩斯 STAY*、*卡冈图雅*、*CASE*）。
- **全链路回归验证（`tests/PetWalkProbe.swift`、`tests/PetTarsWalkProbe.swift`、`tests/PetWalkClipProbe.swift`、`tests/PetStrideProbe.swift`、`tests/PetPresentationProbe.swift`、`tests/studio-pet-motion.test.mjs`）：**
  - 新增 macOS Swift 与 Studio 单测，完整覆盖持续循环步行与正面角色即时收步、TARS 2+2 步态 C1 连续性与单调风车翻滚、原著 Rocky 五足与爪部热区、Joi 非黑风衣裙摆零变形及蓝鲸娘非 Q 版步行路由。

---

## 2.12.0 (2026-12-27)

## English

### Joi All-Outfit Smooth Walking, Widescreen Cinema Hologram Support & Dynamic 4→10 Vibe Band Tempo
- **Joi Non-Coat Drag-to-Walk Fix & Full Multi-Outfit Walking (`OasisDesktopPetWalk.swift`, `OasisDesktopPetWalkClip.swift`, `OasisDesktopPetPresentation.swift`, `OasisDesktopPetLocalClip.swift`, `pet-greeting.ts`, `pet-stage-approach.ts`, `pet-stage-walk.ts`, `pet-stage-rig.ts`, `pet-stage-gait.ts`):**
  - Fixed the bug where dragging Joi in `Sync`, `Rain`, or `Noir` outfits fell back to black `Coat` (`walk.webp`): `PetWalkClip.load` and `poseWalkArt` now strictly require an outfit-matched sheet and never substitute black Coat, and `PetGaitClock.canWalk` + `canWalkCurrentLook` guard `error`/`hologram` across drag, stroll, roam, and Option-click.
  - Added calibrated procedural front-facing runway walking (`PetWalkProfile` `.joiSync`, `.joiRain`, `.joiNoir` on macOS Metal 72×96 GPU mesh + WebGL split-leg rig & gait in Studio) with zero folded triangles across all 60/120 Hz frames and pinned active-walk pose so session mood shifts never freeze a stride mid-drag. All 6 standing Joi outfits (`coat`/`cyber`/`billboard` via 24 fps sheets; `sync`/`rain`/`noir` via 60–120 Hz GPU mesh) now walk smoothly in their own outfit.
- **Widescreen Local Cinema Hologram Support (`OasisDesktopPetPortrait.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetLayout.swift`, `OasisDesktopPetDisplayLink.swift`, `OasisDesktopPetRenderers.swift`, `scripts/encode-pet-clip.swift`):**
  - Extended local transparent portrait clips and `encode-pet-clip.swift` (`--size WxH`) to support widescreen 16:9 cinema viewports up to `1280×720` (`aspect ∈ [0.8, 2.0]`, `0.5–16s` duration) alongside existing `640×640` clips, with synchronized widescreen sprite layout, pixel-exact hit-testing, snug pill positioning (`spriteTopY`), and anchor edge-inset awareness so widescreen clips never overhang screen edges.
- **Dynamic 4→10 Vibe Band Crew & Token-Rate Tempo (`packages/sensory-engine/src/{types.ts,band-quips.ts,band-physics.ts,band-renderer.ts,piano-engine.ts}`, `packages/stage-ui/src/{state-helpers.ts,modules/composer-stage.tsx}`):**
  - Expanded Vibe Band from a fixed 4-piece quartet to a dynamic **4–10 musician** crew (`keys`, `guitar`, `bass`, `drums`, plus guest `keytar`, `sax`, `dj`, `violin`, `perc`, `vocal`) that scales automatically as concurrent Antigravity windows, subagents, and external workers run in parallel (`resolveStageBandTelemetry` with ID deduplication & NaN guards), smoothly fading musicians in/out with zero `roundRect`/`clip` calls and settling cleanly to `0 FPS` when idle.
  - Added smooth token-rate (`tps`) EMA tempo scaling (`bandTempoMul`, `0.76×–2.6×`) driving stage phase, AI jam cadence, and Matrix rain velocity in lockstep with live generation speed, displaying compact `6x · 118t/s` telemetry in the HUD.
- **Bundle Efficiency & Regression Suite (`scripts/build.mjs`, `tests/PetWalkProbe.swift`, `tests/studio-pet-motion.test.mjs`, `tests/release-motion.test.mjs`):**
  - Extended `scripts/build.mjs` lossless `__oasisCssU` chunk packing to interpolated CSS template literals, trimming `stage-ui.js` by `~21 KB` (`1259.9 KB / 1280 KB`) with zero runtime or style change.
  - Added macOS Metal geometry & 60/120 Hz drag probes for `joi/{sync,rain,noir}`, non-fallback walk tests across Swift and Studio, and dynamic 4→10 Band crew + token-rate tempo + deduplicated telemetry tests.

## 简体中文

### Joi 全穿搭丝滑步行、宽屏电影全息支持与编程乐队 4→10 动态扩容随速律动
- **修复 Joi 非黑风衣拖动切装 Bug 并支持全穿搭丝滑步行（`OasisDesktopPetWalk.swift`、`OasisDesktopPetWalkClip.swift`、`OasisDesktopPetPresentation.swift`、`OasisDesktopPetLocalClip.swift`、`pet-greeting.ts`、`pet-stage-approach.ts`、`pet-stage-walk.ts`、`pet-stage-rig.ts`、`pet-stage-gait.ts`）：**
  - 修复在 `Sync`、`Rain`、`Noir` 穿搭下拖动走路时意外切回黑色 `Coat`（`walk.webp`）的问题：`PetWalkClip.load` 与 `poseWalkArt` 严格按当前穿搭匹配图集，绝不回退黑风衣；`PetGaitClock.canWalk` 与 `canWalkCurrentLook` 同步覆盖拖拽、漫步与 Option 引导，并对 `error` / `hologram` 态安全拦截。
  - 为 `Joi Sync`、`Joi Rain`、`Joi Noir` 新增标定级 60/120 Hz 程序化正面走步引擎（macOS Metal 72×96 分腿网格 + Studio WebGL 分腿骨架），全帧零三角形翻折，并在行走期间锁定当前穿搭，避免会话状态变化中途卡步。至此 Joi 全部 6 套站立穿搭均可在自身服装下丝滑走路。
- **宽屏电影级本地全息投影支持（`OasisDesktopPetPortrait.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetLayout.swift`、`OasisDesktopPetDisplayLink.swift`、`OasisDesktopPetRenderers.swift`、`scripts/encode-pet-clip.swift`）：**
  - 扩展本地透明人像视频解码与 `encode-pet-clip.swift`（新增 `--size WxH`）以原生支持高达 `1280×720`（纵横比 `0.8–2.0`、最长 `16s` 含音轨）的 16:9 宽屏全息视口，同步升级宽屏布局、像素级点击命中、胶囊紧贴顶边定位（`spriteTopY`）与屏幕锚点防裁切保护，完整兼容既有 `640×640` 片段。
- **编程乐队（Vibe Band）4→10 动态加人与 Token 速率变速（`packages/sensory-engine/src/{types.ts,band-quips.ts,band-physics.ts,band-renderer.ts,piano-engine.ts}`、`packages/stage-ui/src/{state-helpers.ts,modules/composer-stage.tsx}`）：**
  - 默认保持 4 人经典编制（键盘、吉他、贝斯、鼓手），当检测到多个并发工作窗口、子代理或外部 Worker 同时运行时，自动平滑扩编至最多 **10 人全编制**（依次加入肩背合成器、萨克斯、DJ 打碟台、小提琴、打击乐与主唱），并发结束后优雅退场并归零至 `0 FPS` 零空闲消耗，继续严格保持 `0 roundRect / 0 clip`。
  - 节奏与代码雨速度随实时生成速率（`tps`）平滑变频（`0.76×–2.6×`），并在状态栏紧凑展示 `6x · 118t/s` 实时编制与速率。
- **构建体积优化与全链路回归测试（`scripts/build.mjs`、`tests/PetWalkProbe.swift`、`tests/studio-pet-motion.test.mjs`、`tests/release-motion.test.mjs`）：**
  - 扩展 `scripts/build.mjs` 无损 `__oasisCssU` 分块压缩至含插值的 CSS 模板，为 `stage-ui.js` 净瘦身约 `21 KB`（`1259.9 KB / 1280 KB`）。
  - 补齐 `joi/{sync,rain,noir}` 的 Metal 零翻折与 60/120 Hz 拖拽探针、双端防黑风衣回退单测，以及乐队 4→10 动态编制、TPS 变频与多窗口去重遥测回归测试。

---

## 2.11.0 (2026-12-27)

## English

### Silky Cross-Companion Transitions, Cinema-Grade Hologram Dissolves & Race-Hardened Portrait Playback
- **Cross-Companion GPU Morphing on macOS (`OasisDesktopPet.swift`, `OasisDesktopPetModel.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetJoi.swift`, `OasisDesktopPetRenderers.swift`, `OasisDesktopPetTarsWhale.swift`):**
  - Replaced 0ms hard cuts when switching between companions (`pup` ↔ `golden` ↔ `whale` ↔ `rocky` ↔ `joi` ↔ `tars`) with a smooth `0.38s` Metal GPU crossfade (`previousCharacter` + `previousPoseKey`) and a subtle optical scale breath (`0.974–1.0`), settling cleanly back to `0.0%` idle CPU/GPU.
  - Fixed TARS 3D articulated 4-slab transitions (`tarsArticulated`): switching TARS skins (`tars` ↔ `case` ↔ `endurance`) or switching into/out of TARS now runs cleanly through the Metal sprite crossfade shader instead of snapping, and disabled cross-character rig warping (`!isCrossCharMorph`) so outgoing silhouettes are never distorted by incoming rig maps.
  - Updated all CPU fallback renderers (`drawPup`, `drawRocky`, `drawWhale`, `drawTars`, `drawJoi`) to preserve cross-character crossfades seamlessly.
- **Cinema-Grade Hologram Joi Dissolves & Race Hardening (`OasisDesktopPetPortrait.swift`, `OasisDesktopPetLocalClip.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPet.swift`):**
  - Added `PetLocalClip.dismissAnimated(originShift:)` so switching away from an active Hologram Joi portrait (to another Joi outfit or another companion) smoothly cross-dissolves the paused projection frame out over `0.30s` (`projectionFade`) while keeping its screen coordinates pixel-locked across panel size changes, rather than blinking off in 1 frame.
  - Eliminated a critical dissolve race in `PetPortraitPlayback`: gated `showReadyLayer()` and `returnToIdle()` async completions on `available`, added `isDisplayed` gating so pre-decode switches fall through to Metal's normal crossfade cleanly, and cleared `closingPortrait` immediately if macOS Reduce Motion is toggled mid-dissolve.
- **Silky Studio WebUI Companion & Hologram Transitions (`packages/studio-ui/src/components/{pet-preview.ts,joi-cutout.ts}`, `packages/studio-ui/src/{styles-pet.ts,styles-pet-stage.ts}`):**
  - Extended `usePortraitFade` to crossfade smoothly across companion switches (not only same-actor outfit/mood changes) over `320ms cubic-bezier(0.22, 1, 0.36, 1)` with synchronized `width`/`height` hero-size gliding and optical scale settle, while fully honoring `prefers-reduced-motion: reduce`.
  - Raised Studio hologram cutout idle↔talk GPU smoothstep handoff to `220ms`, hologram mount/unmount transitions to `300ms`, and walk-sheet handoffs to `180ms`.
- **Regression Coverage (`tests/PetLocalClipProbe.swift`, `tests/PetPointerProbe.swift`, `tests/studio-pet-preview.test.mjs`):**
  - Added macOS GUI probes covering cross-character morph arming & idle settle plus mid-`returnToIdle()` `joi/hologram → pup` dissolve race safety, alongside Studio cross-companion `usePortraitFade` + reduced-motion tests.

## 简体中文

### 全阵容伴侣丝滑切换、全息 Joi 电影级溶图与播放器竞态加固
- **macOS 跨角色 Metal GPU 丝滑切换（`OasisDesktopPet.swift`、`OasisDesktopPetModel.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetJoi.swift`、`OasisDesktopPetRenderers.swift`、`OasisDesktopPetTarsWhale.swift`）：**
  - 彻底消除在 6 位伴侣之间切换（`小白` ↔ `小金毛` ↔ `蓝鲸娘` ↔ `Rocky` ↔ `Joi` ↔ `TARS`）时的 0ms 生硬闪切，升级为 `0.38s` Metal GPU 平滑溶图（`previousCharacter` + `previousPoseKey`）配合克制的光学呼吸微缩放（`0.974–1.0`），完成后自动归零至 `0.0%` 静息 CPU/GPU。
  - 修复 TARS 3D 四柱切换硬跳（`tarsArticulated`）：TARS 换肤（`tars` ↔ `case` ↔ `endurance`）与跨角色切入/切出均经由 Metal 精灵溶图管线平滑过渡，并在跨角色过渡期隔离 `rig.png` 权重映射（`!isCrossCharMorph`），杜绝新角色骨架错位牵扯旧轮廓。
  - 同步升级全部 CPU 回退渲染器（`drawPup`、`drawRocky`、`drawWhale`、`drawTars`、`drawJoi`），确保无 Metal 环境同样具备平滑跨角色溶图。
- **全息 Joi 电影级丝滑出入场与竞态加固（`OasisDesktopPetPortrait.swift`、`OasisDesktopPetLocalClip.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPet.swift`）：**
  - 新增 `PetLocalClip.dismissAnimated(originShift:)`：当用户从运行中的全息 Joi 切往其他穿搭或其他伴侣时，在 `0.30s`（`projectionFade`）内平滑溶出，并在面板尺寸变化时自动补偿屏幕坐标（`originShift`），彻底消除 1 帧突兀消失或水平位移。
  - 根除 `PetPortraitPlayback` 溶出期异步竞态：`showReadyLayer()` 与 `returnToIdle()` 回调严格校验 `available`，引入 `isDisplayed` 精准判定仅在投影已呈像时走视频溶出（未解码完成则自然回落至 Metal 溶图），并在中途开启系统「减弱动态效果」时立即回收 `closingPortrait`。
- **Studio 展台跨伴侣与全息丝滑过渡（`packages/studio-ui/src/components/{pet-preview.ts,joi-cutout.ts}`、`packages/studio-ui/src/{styles-pet.ts,styles-pet-stage.ts}`）：**
  - 升级 `usePortraitFade` 支持跨伴侣平滑预加载溶图（`320ms cubic-bezier(0.22, 1, 0.36, 1)`），同步联动 `width`/`height` 展台尺寸平滑缩放与微光学落位，并完整遵循 `prefers-reduced-motion: reduce`。
  - 将 Studio 全息抠像待机↔说话 GPU 溶图窗口调优至 `220ms`、全息入场/退场过渡提升至 `300ms`、步行图集切换过渡提升至 `180ms`。
- **回归测试覆盖（`tests/PetLocalClipProbe.swift`、`tests/PetPointerProbe.swift`、`tests/studio-pet-preview.test.mjs`）：**
  - 新增 macOS GUI 跨角色溶图与静息归零探针、`returnToIdle()` 中途切角色的底图层不透明竞态回归测试，以及 Studio 跨角色 `usePortraitFade` 与减弱动态效果单测。

---

## 2.10.0 (2026-12-26)

## English

### Flagship 24fps Companion Motion Upgrade, Full-Outfit Joi Smoothness & Pixel-Locked Multi-Outfit Expressions
- **Upgraded 24fps Recorded Walks & Greetings Across the Entire Roster (`plugin/assets/pet/*`, `OasisDesktopPetWalkClip.swift`, `OasisDesktopPetWalk.swift`, `pet-pose-map.ts`, `pet-walk-art.ts`, `pet-greeting.ts`):**
  - **Maltese (`pup/walk.webp` & `pup/wake.webp`):** Re-recorded a 72-frame (`9×8`, 320 px, 24 fps) Moonlab walk with upright ears on 72/72 frames (zero ear droop, pure monochrome white + broken black ink, seamless loop `14..38`) and rebuilt `pup/wake.webp` with clean pillow/quilt fade and zero double-outline ghosting on frames `33–34`.
  - **Golden Retriever (`golden/walk.webp`):** Added a brand-new 72-frame (`9×8`, 320 px, 24 fps, loop `22..44`) recorded Moonlab walk in flat warm tan with intact red collar—Golden now walks smoothly on both macOS desktop and Studio.
  - **Blue Whale Girl (`whale/walk.webp`, `whale/walk_chibi.webp`, `whale/greet_chibi.webp`):** Added recorded 72-frame (`9×8`, 320 px, 24 fps) walks for both Sailor (`19..59`) and Chibi (`21..46`) styles with natural arm swing, alternating knees, and locked plushie placement; re-recorded `whale/greet_chibi.webp` to eliminate mid-wave plushie hand-swap teleporting, while keeping non-sheet outfits (`hoodie`, `r1`, `plush`) on the smooth procedural gait without snapping to Sailor.
  - **Rocky (`rocky/walk.webp`):** Upgraded to a lively 72-frame (`9×8`, 320 px, 24 fps, loop `23..46`) pentapod walk with all five basalt legs actively cycling and unified centered `1.125×` framing.
  - **TARS (`tars/greet.webp`):** Re-recorded a crisp 72-frame symmetric V-tilt outer-slab mechanical salute with a clean matte-black chest OLED (zero cyan glare streak).
  - **Joi (`joi/walk*.webp`, `joi/greet*.webp`):** Upgraded `joi/walk.webp` to razor-sharp `352 px` (`3168×2816`, `9×8=72f @ 24 fps`, loop `14..54`), added `joi/greet.webp`, and added dedicated `352 px` walks & `256 px` greetings for Cyber (`walk_cyber.webp` loop `31..56`, `greet_cyber.webp`) and Billboard (`walk_billboard.webp` loop `24..58`, `greet_billboard.webp`).
- **Full-Outfit Pixel-Locked Blink, Lip-Sync & Calibrated 2.5D Rig Maps (`plugin/assets/pet/{joi,whale}/*`, `OasisDesktopPetSpeech.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPet.swift`, `pet-lip-sync.ts`, `scripts/rebuild-pet-rigs.mjs`):**
  - Added 12 pixel-locked expression sprites (`blink_{rain,noir,sync,billboard,cyber}.webp`, `talk_{rain,noir,sync,billboard,cyber}.webp`, `whale/blink_chibi.webp`, `whale/talk_chibi.webp`) and 6 calibrated RGBA8 2.5D rig maps (`joi/rig_{rain,noir,sync,billboard,cyber}.png`, `whale/rig_chibi.png`).
  - Wired per-outfit `blink_<pose>`, `talk_<pose>` (with accurate non-inverted polarity for `whale/chibi` and all Joi outfits), and `rig_<pose>` across both macOS Metal and Studio WebUI, gating blink/talk cleanly during cross-outfit morphs and keeping Joi in her chosen outfit during sleep (`blink_<pose>`).
- **Silky Motion Engine Polish (`OasisDesktopPetSkeleton.swift`, `OasisDesktopPetSleeves.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetLife.swift`, `OasisDesktopPetLocalClip.swift`, `DesktopPetCard.tsx`, `PetStageRig.tsx`, `pet-stage-rig.ts`, `joi-cutout.ts`, `styles-pet.ts`):**
  - Calibrated per-outfit Joi skeleton bones (`faceX`/`torsoX`/`hemY`, fixing `rain` cheek warp and `billboard` alignment), harmonized Joi springs (`10.2–13.0`), retuned sleeve drives from robotic `omega=36` to graceful `13.5–16.5 (zeta=0.84)`, fixed Metal Ambient Rim Light `t=0.5` morph pop via smooth texture blending, shifted Whale `tail_back` hip sampling to the true pelvis anchor, upgraded Joi active awake cadence to full `60–120 Hz` (still `0.0%` CPU/GPU at idle/sleep/occluded), and added smooth fade-out on manual hologram exit.
  - Upgraded Studio WebUI: kept `<PetStageRig>` mounted across outfit morphs (zero WebGL teardown flash), prevented CSS micro-animation collision when WebGL rig is active, raised settled rig cadence to smooth `60 fps`, and upgraded `joi-cutout.ts` to a WebGL2 GPU packed-alpha shader with automatic Canvas 2D fallback.

## 简体中文

### 全阵容 24fps 动作丝滑升级、Joi 全穿搭交互打磨与逐像素多造型表情
- **全员 24fps 实录步行与问候全面升级（`plugin/assets/pet/*`、`OasisDesktopPetWalkClip.swift`、`OasisDesktopPetWalk.swift`、`pet-pose-map.ts`、`pet-walk-art.ts`、`pet-greeting.ts`）：**
  - **小白（`pup/walk.webp` 与 `pup/wake.webp`）：** 全新重制 72 帧（`9×8`，320 px，24 fps）Moonlab 步行，72/72 帧双耳全程直立零下垂、纯黑白断线笔触无粉肉垫、丝滑循环区间 `14..38`；重绘 `pup/wake.webp` 消除第 `33–34` 帧双轮廓灰影，枕被自然收拢。
  - **小金毛（`golden/walk.webp`）：** 新增 72 帧（`9×8`，320 px，24 fps，循环 `22..44`）Moonlab 实录步行，保留扁平暖棕底色与完整红项圈，macOS 桌面与 Studio 展台均可流畅行走。
  - **蓝鲸娘（`whale/walk.webp`、`whale/walk_chibi.webp`、`whale/greet_chibi.webp`）：** 为水手服（`19..59`）与 Q 版（`21..46`）新增 72 帧（`9×8`，320 px，24 fps）实录步行，自然垂臂摆动、真双膝交替迈步、玩偶稳固锁定在右侧；重制 `whale/greet_chibi.webp` 根除挥手时玩偶左右瞬移；卫衣/R1/玩偶等其他穿搭步行时保持当前服装走程序步态，不再切回水手服。
  - **Rocky（`rocky/walk.webp`）：** 升级为五条火山岩足全员积极交替迈步的 72 帧（`9×8`，320 px，24 fps，循环 `23..46`）步态，并统一采用中心对齐 `1.125×` 构图基准。
  - **TARS（`tars/greet.webp`）：** 重制 72 帧对称外侧钛金板 V 字倾角敬礼，胸口纯哑光黑 OLED 零斜向青色眩光。
  - **Joi（`joi/walk*.webp`、`joi/greet*.webp`）：** 将黑风衣步行 `joi/walk.webp` 升级为 `352 px` 高清画幅（`3168×2816`，`9×8=72f @ 24 fps`，循环 `14..54`），新增 `joi/greet.webp`，并为霓虹风衣（`walk_cyber.webp` 循环 `31..56`、`greet_cyber.webp`）与霓虹夜幕（`walk_billboard.webp` 循环 `24..58`、`greet_billboard.webp`）新增专属 352 px 步行与 256 px 问候片段。
- **全穿搭逐像素眨眼、口型同步与校准 2.5D 权重图（`plugin/assets/pet/{joi,whale}/*`、`OasisDesktopPetSpeech.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPet.swift`、`pet-lip-sync.ts`、`scripts/rebuild-pet-rigs.mjs`）：**
  - 新增 12 张逐像素锁定表情差分（`joi/blink_{rain,noir,sync,billboard,cyber}.webp`、`joi/talk_{rain,noir,sync,billboard,cyber}.webp`、`whale/blink_chibi.webp`、`whale/talk_chibi.webp`）与 6 张校准 RGBA8 权重图（`joi/rig_{rain,noir,sync,billboard,cyber}.png`、`whale/rig_chibi.png`）。
  - macOS Metal 与 Studio WebUI 双端打通多穿搭 `blink_<pose>`、`talk_<pose>`（精确区分蓝鲸娘标准版与 Q 版的口型极性）及 `rig_<pose>`，并在跨造型溶图期间隔离眼口叠加，休眠态直接以当前穿搭闭眼（`blink_<pose>`）不再回跳黑风衣。
- **双端丝滑运动引擎精调（`OasisDesktopPetSkeleton.swift`、`OasisDesktopPetSleeves.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetLife.swift`、`OasisDesktopPetLocalClip.swift`、`DesktopPetCard.tsx`、`PetStageRig.tsx`、`pet-stage-rig.ts`、`joi-cutout.ts`、`styles-pet.ts`）：**
  - 按每套 Joi 穿搭校准骨架 `faceX`/`torsoX`/`hemY`（根除 `rain` 脸颊牵扯与 `billboard` 偏移），调和 Joi 弹簧刚度（`10.2–13.0`）与衣袖阻尼（由生硬的 `omega=36` 调柔至 `13.5–16.5, zeta=0.84`），修复 Metal 边缘光在 `t=0.5` 处的溶图跳变，将蓝鲸娘后层鲸尾采样点归位至真实骨盆，提升 Joi 清醒互动态至满血 `60–120 Hz`（静息/休眠/遮挡仍严守 `0.0%` CPU/GPU），并为手动退出全息投影补齐平滑淡出。
  - Studio 展台跨换装保持 `<PetStageRig>` 持久挂载（消除 WebGL 重建闪烁），消除 WebGL 骨架与 CSS 微动效叠加冲突，将稳态骨架帧率提升至丝滑 `60 fps`，并将 `joi-cutout.ts` 升级为 WebGL2 GPU 打包 Alpha 着色器（自动保留 Canvas 2D 回退）。

---

## 2.9.0 (2026-12-26)

## English

### 24fps Companion Greetings, Drag-to-Walk Loops, Local Private Joi Hologram Projection & Pre-Release Audit Hardening
- **Bundled 24fps Greeting Clips & Upgraded 117-Frame Joi Walk (`OasisDesktopPetWalkClip.swift`, `OasisDesktopPetWalk.swift`, `OasisDesktopPetPresentation.swift`, `pet-greeting.ts`, `pet-stage-sheet.ts`, `plugin/assets/pet/*/greet*.webp`, `plugin/assets/pet/joi/walk.webp`):**
  - Added bundled 24fps greeting takes across all companions (`pup/greet.webp`, `golden/greet.webp`, `rocky/greet.webp`, `tars/greet.webp`, `whale/greet.webp`, and `whale/greet_chibi.webp`), synchronized across macOS Metal and Studio WebUI (`112.5%` / `-6.25%` calibrated framing with zero shrink pop).
  - Upgraded Joi's recorded walk loop to a smooth 117-frame `13×9` sheet (`joi/walk.webp`) with seamless turnaround/loop seams, removed all detached boot artifacts and green-screen bounce across `joi/walk.webp` and `whale/greet*.webp`, and introduced direct **drag-to-walk** desktop repositioning (`PetDragWalk`) plus horizontal drag-to-walk in Studio (`PetWalkStage.tsx`).
- **Local Private Joi Transparent Video Projection & Offline Full-Motion Preview (`OasisDesktopPetLocalClip.swift`, `OasisDesktopPetPortrait.swift`, `JoiProjection.tsx`, `joi-cutout.ts`, `PetMarketPreview.tsx`, `scripts/encode-pet-clip.swift`, `scripts/preview-studio.mjs`, `docs/pet-walk.md`):**
  - Added optional local-only video projection for Joi supporting native transparent HEVC-with-alpha (`*.mov`) and Chromium-friendly packed-alpha H.264 (`*.mp4`), kept strictly private on disk (never bundled or uploaded), paired with `scripts/encode-pet-clip.swift` for local clip encoding and macOS auto-portrait playback.
  - Added `PetMarketPreview.tsx` for clean companion market preview rendering and `--full-motion` offline Studio preview support (`scripts/preview-studio.mjs`).
- **Pre-Release Engineering & Audit Hardening (`OasisDesktopPet*.swift`, `JoiProjection.tsx`, `joi-cutout.ts`, `DesktopPetCard.tsx`, `PetWake.tsx`, `PetWalkStage.tsx`, `pet-walk-art.ts`, `scripts/encode-pet-clip.swift`, `scripts/build.mjs`, `tests/studio-joi-cutout.test.mjs`):**
  - Hardened macOS local clip playback: replaced modal `NSAlert.runModal()` in the `.accessory` daemon with non-blocking companion error quips, added 64 MB clip size caps, `0o700` `pet-local/` directory permission enforcement, screen-bound & aspect-ratio validation, immediate `closingPortrait` teardown, `occluded`/`mirrored` pause & mute gating, finite `1–120 fps` validation, cancellable portrait close transitions, and `localClip.playing` sleep deferral.
  - Hardened native motion & presentation invariants: gated shake-to-dizzy strictly to lifted drags (skipping Joi portrait and Reduce Motion), reset fallback/Metal layer opacity in `releaseSurface()`, marked active greetings in `isAtlasActive`, widened Reduce Motion observation to all visible companions, suppressed occluded auto-portrait timers, and rejected symlinks & out-of-range frame counts in `encode-pet-clip.swift`.
  - Hardened Studio UI & daemon edges: added full `try/catch` + scratch canvas cleanup in `joi-cutout.ts` (with unit regression coverage), localized `JoiProjection.tsx` including `zh-TW`, replaced `hidden` cutout `<video>` with visually-hidden framing to prevent Chromium decode suspension, aligned Joi video audio gating with daemon `canPlayPetAudio`, paused hidden stage rigs during greets/wakes, added `PetWalkStage` cleanup `onMoving(false)`, fixed `PetWake` sequence phase reset & 1200ms cold decode timeout, guarded short buffers in `isAnimatedWebp`, and tuned lossless CSS packing in `scripts/build.mjs` to keep `stage-ui.js` cleanly within budget.

## 简体中文

### 24fps 全员打招呼片段、拖拽步行循环、本地私密 Joi 透明影像与发版前深度审计加固
- **全阵容内置 24fps 打招呼动画与 117 帧 Joi 步行升级（`OasisDesktopPetWalkClip.swift`、`OasisDesktopPetWalk.swift`、`OasisDesktopPetPresentation.swift`、`pet-greeting.ts`、`pet-stage-sheet.ts`、`plugin/assets/pet/*/greet*.webp`、`plugin/assets/pet/joi/walk.webp`）：**
  - 新增全员 24fps 内置打招呼片段（`pup/greet.webp`、`golden/greet.webp`、`rocky/greet.webp`、`tars/greet.webp`、`whale/greet.webp` 与 `whale/greet_chibi.webp`），macOS Metal 与 Studio 展台统一 `112.5%` / `-6.25%` 构图基准，零缩放跳变。
  - 将 Joi 步行循环升级为更顺滑的 117 帧 `13×9` 图集（`joi/walk.webp`），彻底清除靴底游离噪点及 `joi/walk.webp`、`whale/greet*.webp` 边缘绿幕反光，并新增桌面直接**拖拽带路步行（`PetDragWalk`）**与 Studio 横向拖拽试走（`PetWalkStage.tsx`）。
- **本地私密 Joi 透明视频投影与全动效离线预览（`OasisDesktopPetLocalClip.swift`、`OasisDesktopPetPortrait.swift`、`JoiProjection.tsx`、`joi-cutout.ts`、`PetMarketPreview.tsx`、`scripts/encode-pet-clip.swift`、`scripts/preview-studio.mjs`、`docs/pet-walk.md`）：**
  - 为 Joi 新增可选的纯本地视频投影通道，支持 macOS 原生透明通道 HEVC（`*.mov`）与 Chromium 友好的打包 Alpha H.264（`*.mp4`），所有私密影像仅保存在本机（绝不随插件打包或上传），并配套 `scripts/encode-pet-clip.swift` 本地转码脚本与桌面自动定时呈现。
  - 拆分独立的伴侣行情预览组件 `PetMarketPreview.tsx`，并为离线预览脚本 `scripts/preview-studio.mjs` 新增 `--full-motion` 全动效模式。
- **发版前全栈审计与工程加固（`OasisDesktopPet*.swift`、`JoiProjection.tsx`、`joi-cutout.ts`、`DesktopPetCard.tsx`、`PetWake.tsx`、`PetWalkStage.tsx`、`pet-walk-art.ts`、`scripts/encode-pet-clip.swift`、`scripts/build.mjs`、`tests/studio-joi-cutout.test.mjs`）：**
  - 加固 macOS 本地影像管线：用非阻塞伴侣错误气泡替换 `.accessory` 后台进程中的模态 `NSAlert.runModal()`，补齐 64 MB 体积上限、`pet-local/` 目录 `0o700` 权限收敛、屏幕边界与宽高比校验、`closingPortrait` 立即回收、遮挡/投屏自动暂停与静音、有限 `1–120 fps` 帧率校验、可取消的退场定时以及播放期间禁止自动休眠。
  - 加固原生动作与呈现不变量：将晃动眩晕严格限制在拎起态（并跳过 Joi 影像与 Reduce Motion），在 `releaseSurface()` 复位图层不透明度，将打招呼纳入 `isAtlasActive`，将 Reduce Motion 监听扩展至全部可见角色，遮挡态停用自动影像计时，并在 `encode-pet-clip.swift` 拒绝符号链接与越界帧数。
  - 加固 Studio UI 与守护进程边界：为 `joi-cutout.ts` 补齐 `try/catch` 异常兜底与离屏画布显存释放（附回归单测），为 `JoiProjection.tsx` 接入全量 `locale`/`zh-TW` 本地化、改用 1×1 视觉隐藏替代 `hidden` 防止 Chromium 挂起视频解码、将 Joi 音量门控与守护进程 `canPlayPetAudio` 对齐、打招呼/唤醒期间暂停底层隐藏骨架、补齐 `PetWalkStage` 卸载清理回调、`PetWake` 序列复位与 1200ms 冷解码超时、`isAnimatedWebp` 短缓冲区防护，并优化 `scripts/build.mjs` 无损 CSS 压缩阈值以保持 `stage-ui.js` 充裕预算空间。

---

## 2.8.0 (2026-12-26)

## English

### Living Walk & Wake Choreography, 16-Joint Articulated WebGL2/Metal Rig, Whale Chibi Style & Audit Hardening
- **Recorded 24fps Walk Clips, Sleep-to-Wake Animations & Whale Chibi Style (`OasisDesktopPetWalk.swift`, `OasisDesktopPetWalkClip.swift`, `OasisDesktopPetPresentation.swift`, `plugin/assets/pet/*`, `docs/pet-walk.md`, `scripts/import-pet-walk.mjs`):**
  - Added bundled 24fps recorded walk takes for Maltese (`pup/walk.webp`, 48 frames), Joi (`joi/walk.webp`, 80 frames across all 7 outfits with zero hologram base), and Rocky (`rocky/walk.webp`, 72 lateral frames with mirrored reversal), plus 15fps sleep-to-wake sequences for Maltese (`pup/wake.webp`, floor-folded quilt & premultiplied-alpha seamless idle blend) and Golden Retriever (`golden/wake.webp`), and a new DeepSeek **Chibi** style (`whale/chibi.webp`) for Blue Whale Girl.
  - Added `PetGaitClock` (stride-locked lateral pacing, 3-step frontal approach for Whale & TARS, `⌥ Option` click/drag desktop walk guide, and Space/arrow/drag runway controls in Studio) and `PetSceneClock` / `PetPresentation` (hysteresis mood debouncing so transient tool flickers stay calm while status pills and Activity menus stay live, plus non-interruptible wake sequences and 15s post-wake sleep cooldown).
  - Shipped a local walk video importer (`scripts/import-pet-walk.mjs` + macOS Vision helper `scripts/pet-walk-vision.swift`) with strict confinement, protocol/format allowlists, per-cell desktop-scale alpha validation, and cross-platform atomic publish fallback.
- **16-Joint Interactive Rig, Articulated Sleeves, Perspective TARS Walk & Composer Stage Stability (`OasisDesktopPetSleeves.swift`, `OasisDesktopPetMetalRig.swift`, `OasisDesktopPetTouch.swift`, `PetStageRig.tsx`, `PetWalkStage.tsx`, `PetWake.tsx`, `PetMoodPicker.tsx`, `pet-stage-*.ts`, `living-stage-portraits.ts`):**
  - Expanded both macOS Metal and Studio WebGL2 rigs to 16 articulated joints with shoulder→elbow→wrist sleeve IK/FK across all 7 Joi outfits and Chibi Whale, hip-synchronized 2-layer Whale back-tail walk tracking, perspective bevel back-face culling and sole-height-locked 4-slab walk for TARS (`PetTarsWalk`), Jacobian Newton inverse pointer hit-testing on the 72×96 split-column walk mesh, and crisp directional atlas turns (`walkLeft`/`walkRight`).
  - Stabilized Composer Stage portraits (`StagePortraits` debounce/dwell, `WeakMap` `renderedArt`, steady mounted `working_b`, lip-sync identity guard) and added manual-first Studio mood preview with 13-locale **Follow system** toggle (`PetMoodPicker.tsx`).
- **Pre-Release Engineering & Audit Hardening (`OasisDesktopPet*.swift`, `pet-preview.ts`, `pet-walk-art.ts`, `pet-assets.ts`, `zh-tw.ts`, `tests/Pet*Probe.swift`):**
  - Eliminated `Option`-drag style-change 120Hz infinite walk loops, Reduce Motion sleep-exit mood overwrite & DisplayLink spins, IPC wake duplicate bursts/chat deferral gaps, random-UUID ~125 MB GPU walk-texture retention, occluded auto-roam rescheduling, non-dog wake double-morph flicker, and fast-math/perspective numerical edge cases; added synchronous Metal 3.0 shader-library compile verification in `PetPresentationProbe`.
  - Fixed Studio `usePortraitFade` `image.onerror` stall, `PetWake` `drawImage` fault soft-lock, `PetWalkStage` off-runway pointer release & micro-play drag conflict, daemon walk-sheet cache thrashing (`48 MiB` budget) & PNG `acTL`/`tRNS` chunk scanning, and `zh-TW` Simplified leaks (`懒/拨/摆`).

## 简体中文

### 24fps 步行与唤醒演出、16 关节 Metal/WebGL2 骨架、蓝鲸娘 Q 版造型与全链路审计加固
- **内置 24fps 步行片段、休眠唤醒动画与蓝鲸娘 Q 版造型（`OasisDesktopPetWalk.swift`、`OasisDesktopPetWalkClip.swift`、`OasisDesktopPetPresentation.swift`、`plugin/assets/pet/*`、`docs/pet-walk.md`、`scripts/import-pet-walk.mjs`）：**
  - 内置小白（`pup/walk.webp` 48 帧）、Joi（`joi/walk.webp` 80 帧，7 套造型共用黑风衣真实落地步行且零全息底座）与 Rocky（`rocky/walk.webp` 72 帧左右横行）三套 24fps 步行循环，新增小白与小金毛 15fps 起床动画（`pup/wake.webp` 沿地面自然折收被子并采用预乘 Alpha 线性插值无缝衔接待机、`golden/wake.webp`），并新增蓝鲸娘 **Q 版（`chibi`）**造型（`whale/chibi.webp`）。
  - 新增 `PetGaitClock` 步态时钟（步幅锁帧横行、蓝鲸娘与 TARS 三步走近、macOS `⌥ Option` 点击/拖动带路及 Studio 空格/方向键/拖拽试走）与 `PetSceneClock` / `PetPresentation` 呈现时钟（对瞬时情绪抖动做防抖驻留而状态胶囊与活动菜单保持实时，唤醒过程防打断且带 15 秒休眠冷却）。
  - 提供离线本地步行视频导入工具（`scripts/import-pet-walk.mjs` + macOS Vision 抠图辅助 `scripts/pet-walk-vision.swift`），内置路径约束、FFmpeg 协议/格式白名单、桌面尺寸逐格透明通道校验与跨平台安全落盘回退。
- **16 关节互动骨架、Joi 关节袖口层、TARS 透视四板步态与 Composer 舞台防抖（`OasisDesktopPetSleeves.swift`、`OasisDesktopPetMetalRig.swift`、`OasisDesktopPetTouch.swift`、`PetStageRig.tsx`、`PetWalkStage.tsx`、`PetWake.tsx`、`PetMoodPicker.tsx`、`pet-stage-*.ts`、`living-stage-portraits.ts`）：**
  - macOS Metal 与 Studio WebGL2 同步升级为 16 关节骨架与肩-肘-腕联动链路，覆盖 Joi 全部 7 套服装与蓝鲸娘 Q 版手部互动；蓝鲸娘双层鲸尾与步行髋部位移精准同步；TARS 新增透视背面剔除与鞋底高度锁定的四板步态（`PetTarsWalk`）；72×96 分列步行网格配套雅可比牛顿逆解命中检测，并升级社区图集方向行转身（`walkLeft`/`walkRight`）。
  - 全面稳固输入框 Composer 舞台肖像（`StagePortraits` 650ms 防抖 / 1.8s 驻留、`WeakMap` 渲染追踪、`working_b` 零重挂与口型防覆写），Studio 展台新增手动优先预览与全 13 语言 **跟随系统（Follow system）** 切换（`PetMoodPicker.tsx`）。
- **发版前深度审计与工程加固（`OasisDesktopPet*.swift`、`pet-preview.ts`、`pet-walk-art.ts`、`pet-assets.ts`、`zh-tw.ts`、`tests/Pet*Probe.swift`）：**
  - 根除 `Option` 拖拽遇换装 120Hz 死循环、Reduce Motion 休眠切待确认被覆写回 `idle` 及 DisplayLink 空转、IPC 唤醒重复粒子与 `chat` 未延迟、步行图集随机 UUID 导致的约 125 MB 显存滞留、遮挡态漫步重调、非小狗唤醒双溶图闪烁及 fast-math/透视数值边界隐患；在 `PetPresentationProbe` 新增 Metal 3.0 全量着色器同步编译自检。
  - 修复 Studio `usePortraitFade` 图片加载失败永久卡死、`PetWake` `drawImage` 异常软锁、`PetWalkStage` 拖出跑道释放漏收尾及与微交互手势冲突、守护进程大图集缓存抖动（提升至 48 MiB）与规范 PNG `acTL`/`tRNS` chunk 校验，并补全 `zh-TW` 繁化字符（`懒/拨/摆`）。

---

## 2.7.0 (2026-12-25)

## English

### Full-Stack Engineering Hardening, Pixel-Exact Click-Through & 120fps Dynamic Companion Motion Upgrade
- **Visual Fidelity & Pixel-Exact Silhouette Click-Through (`OasisDesktopPetHitMask.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPet.swift`, `plugin/assets/pet/*`):**
  - Rebuilt 21 misrendered companion sprites across `golden`, `pup`, `whale`, `rocky`, and `tars` with visual QA verification so every working, reading, waiting, sleep, and error pose matches canonical artwork.
  - Replaced rectangular panel hit-testing with a cached `128×128` 1px-dilated silhouette alpha mask (`PetAlphaHitMaskCache` with ABA-safe `CacheKey`), exact inverse rigid/tail/atlas UV transform (`PetLiveHitGeometry` including pre-flip Whale tail tip-bend and TARS 4-slab splay forgiveness), rounded-capsule SDF pill hit-test, and dynamic WindowServer `NSPanel.ignoresMouseEvents` toggling (`PetMousePassthroughController`).
  - Added a transparent hover-to-pill corridor bridge (`isInHoverPillCorridor`) so hovering up to the telemetry pill never vanishes mid-gap while remaining 100% click-through, a ~200ms double-click hold (`isNearVisibleSilhouette`), right-click/Ctrl-click exclusion, stranded pointer recovery, and deterministic `--probe` `hitMaskSelfTest`.
- **120fps Dynamic Companion Motion Engine & Studio WebUI Parity (`OasisDesktopPetSkeleton.swift`, `OasisDesktopPetRigChoreography.swift`, `OasisDesktopPetMetalRig.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetPhysics.swift`, `OasisDesktopPetInteractions.swift`, `OasisDesktopPetLife.swift`, `OasisDesktopPetRoam.swift`, `pet-micro-play.ts`, `pet-living-fx.ts`, `pet-tricks-studio.ts`, `DesktopPetCard.tsx`, `styles-pet.ts`):**
  - Added per-character spring physics profiles, parent-to-child acceleration inertial coupling, smooth rest-pose blending, scruff-pickup whip + velocity-scaled landing choreography (`landSettle`, landing puff particles, ear/tail/hem whip-back, TARS hydraulic lock), 3-stage S-curve petting purr-melt (`3.8 → 2.4 Hz`) with 1.35s cozy afterglow, and mood-transition anticipations (`focusLeanIn`, `expectantPerk`, `triumphRebound`, `concernRecoil`).
  - Upgraded TARS to full 4-slab analytical springs (`PetTarsSlabSpringState`) with stride-locked 2+2 walk, outer-slab humor salute, and 100% Endurance Windmill Flourish; added Whale figure-8 tail heave (`tailHeaveY`), Rocky non-hero claw wave fallback, smooth `rigWeight` morph crossfades, center-face gaze dead-zone with delayed torso follow (`torsoGazeX`), live typing/tool-burst flow resonance across all 6 companions (zero rubber squash on Joi/Rocky/TARS), monotonic 4-tier click escalation (`1 → 2 → 3–4 → 5`), P0 125Hz empty-margin Metal redraw prevention, and silhouette-scaled Edge Peek tuck depth with 220ms leave grace.
  - Synced Studio WebUI with `0ms` press anticipation, hold-drag tilt + landing squash, directional `wheelUp`/`wheelDown`, full anatomical zone animations (`tailWag`/`clawTap`/`hemSwish`), continuous `--pet-warmth` melt with smooth pointer-leave recovery, TARS wheel daemon sync, and celebratory `Lv.` up pill glow.
- **Daemon, Store, Host-Bridge & Release Pipeline Hardening (`desktop-pet-sync.ts`, `desktop-pet-helpers.ts`, `pet-bond.ts`, `pet-mind.ts`, `hook-receiver.ts`, `oasis-db.ts`, `sidecar-server.ts`, `sidecar-routes.ts`, `launcher-updater.ts`, `scope-pause.ts`, `cdp-session.ts`, `bump-version.mjs`, `package-release.mjs`, `package-macos.mjs`, `release.yml`):**
  - Fixed inverted `Stop` hook `isDoneStop` celebration detection (`isDoneStopEnvelope`), enabled bond level-up ceremonies with native `dance` echo suppression, fixed crash-loop respawn window reset, wired typing cadence & custom-pet bond cleanup, protected `PetBondLedger` against clock rollback and transient `SQLITE_BUSY`, added transactional memory rollback in `HookReceiver.ingestBatchLines` and safe `SAVEPOINT` depth tracking in `OasisDb`, hardened CDP/scope-pause/macOS relaunch teardown, and fixed `release.yml` bilingual changelog lookahead, universal macOS `--universal` packaging, `package-lock.json` nested workspace version sync, and platform binary validation.

## 简体中文

### 全栈工程查漏补缺、像素级精准点击穿透与 120fps 桌面伴侣动态交互全面升级
- **全阵容立绘精修与像素级轮廓点击穿透（`OasisDesktopPetHitMask.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPet.swift`、`plugin/assets/pet/*`）：**
  - 重绘修复 21 张偏离官方形象的立绘（覆盖小金毛、小白、蓝鲸娘、Rocky 与 TARS 的工作/阅读/等待/休眠/报错姿态），通过自动化视觉质检确保全状态画风一致。
  - 将桌面伴侣由矩形点击框全面升级为 `128×128` 1px 膨胀缓存透明通道轮廓遮罩（`PetAlphaHitMaskCache` + ABA 安全 `CacheKey`）、精确逆向刚体/摆尾/图集 UV 映射（`PetLiveHitGeometry`，含蓝鲸双层尾弯曲与 TARS 外板展翼宽容度）、圆角胶囊 SDF 气泡命中检测及事件驱动动态 WindowServer `NSPanel.ignoresMouseEvents` 切换（`PetMousePassthroughController`）。
  - 新增角色头顶到悬浮气泡的 **透明走廊桥接（`isInHoverPillCorridor`）**（保持空白处 100% 穿透的同时防止上移悬停胶囊中途消失）、约 `200ms` 双击缓冲保护（`isNearVisibleSilhouette`）、右键/Ctrl 点击防误判、异常指针状态自愈，以及 `--probe` 确定性 `hitMaskSelfTest` 自检。
- **120fps 动态伴侣肢体引擎与 Studio 展台全量对齐（`OasisDesktopPetSkeleton.swift`、`OasisDesktopPetRigChoreography.swift`、`OasisDesktopPetMetalRig.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetPhysics.swift`、`OasisDesktopPetInteractions.swift`、`OasisDesktopPetLife.swift`、`OasisDesktopPetRoam.swift`、`pet-micro-play.ts`、`pet-living-fx.ts`、`pet-tricks-studio.ts`、`DesktopPetCard.tsx`、`styles-pet.ts`）：**
  - 引入按角色分化的物理弹簧阻尼曲线、父子骨骼加速度惯性耦合、静态骨架平滑插值、拎起甩尾与速度感知落地缓冲编排（`landSettle`、落地微尘粒子、耳/尾/衣摆回弹、TARS 液压锁止）、三段式 S 曲线抚摸呼噜融化（`3.8 → 2.4 Hz` + `1.35s` 温暖余韵）与情绪切换预备微动作（`focusLeanIn` / `expectantPerk` / `triumphRebound` / `concernRecoil`）。
  - 升级 TARS 为全 4 块钛金板解析弹簧系统（`PetTarsSlabSpringState`），支持步幅锁帧 2+2 剪刀步、外板幽默敬礼与 100% 永恒号风车展翼；补齐蓝鲸娘 8 字尾鳍浮沉（`tailHeaveY`）、Rocky 非默认装挥爪回退、`rigWeight` 跨态平滑渐变、面部中心视线死区与滞后躯干跟随（`torsoGazeX`）、全 6 伴侣材质诚实型打字/工具心流共鸣（Joi/Rocky/TARS 零果冻拉伸）、单调 4 阶点击升级（`1 → 2 → 3–4 → 5`）、修复空边缘 125Hz Metal 误重绘风暴，以及按实际可见轮廓宽度缩放的 Edge Peek 探头深度与 220ms 离场缓冲。
  - 同步升级 Studio 展台：补齐 `0ms` 按压预备形变、按住拖拽倾角与松手落地缓冲、方向感知 `wheelUp`/`wheelDown`、全解剖分区动效（`tailWag`/`clawTap`/`hemSwish`）、连续 `--pet-warmth` 温暖融化与丝滑离场复位、TARS 滚轮同步守护进程，以及升级 `Lv.` 徽章光晕动效。
- **守护进程、存储、宿主桥接与发布流水线加固（`desktop-pet-sync.ts`、`desktop-pet-helpers.ts`、`pet-bond.ts`、`pet-mind.ts`、`hook-receiver.ts`、`oasis-db.ts`、`sidecar-server.ts`、`sidecar-routes.ts`、`launcher-updater.ts`、`scope-pause.ts`、`cdp-session.ts`、`bump-version.mjs`、`package-release.mjs`、`package-macos.mjs`、`release.yml`）：**
  - 修复 `Stop` Hook `isDoneStop` 判断倒置导致任务完成庆祝与亲密度升级漏触发的问题（`isDoneStopEnvelope`），开启亲密度升级仪式并消除原生 `dance` 反向双倍加分，修复伴侣崩溃重拉计数重置、打字心流桥接与删除自定义伴侣时清理亲密度记录；加固 `PetBondLedger` 防时钟回拨与 `SQLITE_BUSY` 自动重试，为 `HookReceiver.ingestBatchLines` 补齐数据库事务回滚时的内存快照恢复，修复 `OasisDb` 嵌套 `SAVEPOINT` 深度计数、CDP/ScopePause/macOS 重启清理链路，并修复 `release.yml` 中英双语 Release Notes 截取正则、macOS `--universal` 通用二进制打包校验、`package-lock.json` 嵌套依赖版本同步与发布包平台二进制校验。

---

## 2.6.0 (2026-12-25)

## English

### Sidecar Infinite-Spin Fix, Full-Stack Resilience Audit, 2026 Tahoe Aesthetic Upgrade & Silky Multi-Zone Companion Interactions
- **Sidecar Infinite-Spin Root-Cause Fix & Resilience Hardening (`studio-stream.ts`, `api-client.ts`, `sidecar-server.ts`, `sidecar-http.ts`, `studio-asset-server.ts`, `sidecar-routes.ts`, `sidecar-sdk-routes.ts`, `snapshot-sessions.ts`, `pet-assets.ts`, `sidecar.json`):**
  - **Root-cause fix for Sidecar spinning forever**: Antigravity's `plugin://` custom protocol iframe waits for `window.onload` before clearing the Sidecar loading spinner; opening an infinite `EventSource('/api/events')` during `DOMContentLoaded` kept the document loading indefinitely. `subscribeStudioStream` now treats `plugin:` alongside `blob:` as a finite conditional `ETag` (`If-None-Match` / `304 Not Modified`) polling origin, defers SSE attachment past `window.onload` on `http:`/`https:`, closes streams on `pagehide`, and falls back immediately on first SSE error.
  - **Protocol & Transport Hardening**: Added `[sidecar] listening on 127.0.0.1:<port>` readiness log, `Accept-Encoding: gzip` cached HTML shell compression (`782 KB → ~180 KB`), `ETag`/`304` on `/api/snapshot`, `?token=` query auth on GET/HEAD, live mtime-cached `/preload.js`, `TCP_NODELAY` + `X-Accel-Buffering: no` + 256 KB SSE backpressure cap, `__ANTIGRAVITY_SIDECAR_CONFIG__.baseUrl` resolution, per-endpoint `AbortSignal.timeout`, and a 5s Studio connection recovery banner with Retry.
  - **Memory & Snapshot Bounds**: Switched `sidecar.json` to `"restart_policy": "on-failure"` (preventing eviction ping-pong while keeping `--max-old-space-size=256`), made `pet-assets.ts` base64 URIs lazy with a `20 MiB` LRU eviction cap, capped `done` subagents per session payload to `16` with accurate `doneSubagentCount` + lazy `<details>` rendering, and replaced the slow `get-conversation-metadata` fallback with an O(1) live-session lookup.
- **2026 Tahoe Liquid Glass & Editorial Minimalism Aesthetic Upgrade (`styles*.ts`, `DesktopPetCard.tsx`, `PetRosterStrip.tsx`, `overview-panel-views.tsx`, `scene-popover-styles.ts`):**
  - Unified `--oasis-hi-edge` specular top highlights and `--oasis-glass` frosted surfaces across Light, Dark, and all 24 OKLCH themes; upgraded toggle switches to tactile `36×20px` Tahoe pills with press-stretch, disc slider thumbs, elevated active Full Oasis rail indicator with left accent pip, rounded Tahoe pill-segment tab bar for narrow Sidecar (`<= 749px`), structural boot shimmer skeleton, and AA-safe heatmap level-3 ink.
  - Flattened nested 4-layer borders in `MissionLanesCard` and `CacheAdvisorCard` into clean hairline rows; tuned `MarketPulseCard` with pinned left accent bars and CN red-up/green-down parity; upgraded Overview Panel disclosures with rotating SVG chevrons and recessed 4px quota tracks; split `DesktopPetCard` into a dedicated calm Tahoe **Action Dock** (reserving the prism glow strictly for `✦ Surprise`) with unified companion roster medallions and clear `Stage` badges.
- **Silky Multi-Zone Companion Interactions (`OasisDesktopPetZones.swift`, `OasisDesktopPet*.swift`, `pet-chime-foley.ts`, `pet-quip-micro.ts`, `pet-micro-play.ts`, `PetSpecimenVisual.tsx`):**
  - **2D Calibrated Anatomical Hit-Zones across all 6 Companions**: Distinct low-amplitude 120fps reactions, particles, chimes, and rotating EN/ZH micro-quips for `pup`/`golden` (`earL`, `earR`, `noseBoop`, `tail`), `whale` (`ahoge`, `plushie` squeeze, 2-layer `tail` swish), `rocky` (`claw` high-five, `carapace` acoustic chime), `joi` (`head` hair brush, `hem` breeze swish), and `tars` (`oled` ping, independent left/right outer titanium `slabL`/`slabR` gimbal deflection).
  - **Tactile Gestures & Haptics**: 380ms **Long-Press Cuddle** (`squeezeSpring` + warm smiling `texBlink` squint + elastic release pop), **Shake-to-Dizzy Elastic Recovery** (`dizzyRecover` head-shake + chime + particles), silent 18s-cooldown **Fresh Hover Greet**, directional **Scroll-Wheel Toys** (`scrollUp`/`scrollDown` + TARS 5-step humor dial), **Shy Edge Half-Peek (`0.42`)** on screen-bezel approach, escalating **Force Touch Haptics**, and **Streak Scale Pitch Ascent** in daemon chimes.
  - **Studio WebUI Tactile Parity**: Added natural non-periodic `blink.webp` blinking + warm smile squints (`PetSpecimenVisual.tsx`), 2D anatomical click zones, 380ms long-press cuddle, pointer-hold wiggle-to-dizzy + recovery, wheel toys + TARS humor wheel control, character-calibrated hover-rub bounds, and streak-5 auto-trick parity.

## 简体中文

### Sidecar 无限转圈根因修复、全链路鲁棒性加固、2026 Tahoe 审美全面升级与丝滑多区域伴侣互动
- **Sidecar 一直转圈根因修复与全栈容错加固（`studio-stream.ts`、`api-client.ts`、`sidecar-server.ts`、`sidecar-http.ts`、`studio-asset-server.ts`、`sidecar-routes.ts`、`snapshot-sessions.ts`、`pet-assets.ts`、`sidecar.json`）：**
  - **彻底根除 Sidecar 无限转圈**：Antigravity 的 `plugin://` 协议 iframe 会等待 `window.onload` 才隐藏加载动画，而此前在 `DOMContentLoaded` 提前建立永不结束的 `EventSource('/api/events')` 会永久阻塞 `load` 事件。现将 `plugin:` 与 `blob:` 统一纳入有限条件 `ETag`（`If-None-Match` / `304 Not Modified`）轮询通道，在 `http:`/`https:` 下延迟至 `window.onload` 后再挂载 SSE，并在 `pagehide` 主动释放连接、首次报错秒级降级。
  - **协议与传输加速**：新增 `[sidecar] listening on 127.0.0.1:<port>` 就绪信号、Studio HTML 壳体 `gzip` 内存缓存压缩（`782 KB → ~180 KB`）、`/api/snapshot` `ETag`/`304` 协商、`?token=` 查询参数鉴权、mtime 缓存 `/preload.js`、SSE `TCP_NODELAY` + 256 KB 背压护栏、`__ANTIGRAVITY_SIDECAR_CONFIG__.baseUrl` 自动对齐、全接口 `AbortSignal.timeout` 超时护栏，以及 5 秒连接停滞恢复条与一键重试。
  - **内存与快照瘦身**：将 `sidecar.json` 升级为 `"restart_policy": "on-failure"`（保持 `--max-old-space-size=256` 同时杜绝反复驱逐重启）、`pet-assets.ts` 改为懒计算 base64 + `20 MiB` LRU 上限、单会话 `done` 子代理快照封顶 `16` 条（附带准确 `doneSubagentCount` 与懒渲染折叠列表）、`get-conversation-metadata` 回退改为 O(1) 实时会话查询。
- **2026 Tahoe 液态玻璃与极简编辑美学全面升级（`styles*.ts`、`DesktopPetCard.tsx`、`PetRosterStrip.tsx`、`overview-panel-views.tsx`、`scene-popover-styles.ts`）：**
  - 全站统一 `--oasis-hi-edge` 顶部镜面高光与 `--oasis-glass` 磨砂玻璃层级（全面覆盖浅色、深色与 24 套 OKLCH 主题）；升级 `36×20px` 触感胶囊开关与圆盘滑块、全屏左侧栏悬浮选中态与强调色竖点、窄 Sidecar（`<= 749px`）圆角分段导航栏、结构化骨架屏与 WCAG AA 热力图文字对比度。
  - 去除 `MissionLanesCard` 与 `CacheAdvisorCard` 的四层嵌套边框改为细线分割，优化 `MarketPulseCard` 左色条与 A 股红涨绿跌一致配色，升级概览面板旋转 SVG 折叠箭头与 4px 凹槽进度轨；为 `DesktopPetCard` 拆分独立克制的 **互动操作坞（Action Dock）**（仅「✦ 随机盲盒」保留棱镜流光），统一六伴侣微光徽章底座与清晰的 `Stage` 标签。
- **丝滑多区域伴侣微互动（`OasisDesktopPetZones.swift`、`OasisDesktopPet*.swift`、`pet-chime-foley.ts`、`pet-quip-micro.ts`、`pet-micro-play.ts`、`PetSpecimenVisual.tsx`）：**
  - **全 6 位伴侣 2D 解剖学精细触碰区**：为小白/小金毛（左右耳轻抖、啵鼻头、摇尾巴）、蓝鲸娘（呆毛弹跳、捏怀中大肥鱼抱枕、双层鲸尾甩浪）、Rocky（五爪击掌、背甲和弦共鸣）、Joi（轻拂发梢、风衣下摆微风轻扬）与 TARS（胸口 OLED 自检闪灯、左右外侧钛金板独立液压偏转）分别打造低幅 120fps 动作、粒子、定制音效与多轮不重复中英双语微台词。
  - **细腻触觉手势与边缘探头**：新增 380ms **长按揉抱（Long-Press Cuddle）**（软体蓄力挤压 + 弯弯笑眼 + 松手弹性回弹）、**摇晕后甩头清醒回弹（`dizzyRecover`）**、静默无打扰 **18 秒冷却首次悬停微致意（`hoverGreet`）**、方向感知 **滚轮微互动（`scrollUp`/`scrollDown` + TARS 5 档幽默度拨轮）**、贴近屏幕边缘时的 **害羞半探头（`0.42`）**、连击阶梯 **Force Touch 触感震动** 与 **连击渐升音阶音效**。
  - **Studio 展台完整触感对齐**：在 Studio 展台同步引入 `blink.webp` 非周期自然眨眼与摸头/长按弯弯笑眼、2D 分区点击、长按揉抱、按住摇晃致晕与甩头恢复、滚轮互动与 TARS 滚轮调幽默度、按角色校准的抚摸区域及 5 连击自动招牌技。

---

## 2.5.0 (2026-12-25)

## English

### Articulated Living Skeleton Engine — Slow, Silky 120fps Multi-Bone Body Language & Rig Calibration
- **GPU 2D 8-Bone Hierarchical Skeletal Skinning (`OasisDesktopPetSkeleton.swift`, `OasisDesktopPetMetal.swift`):**
  - Upgraded the procedural Metal soft-body mesh from `16×24` to **`24×32` (`4,608` verts)** and bound a zero-ABI-break 400-byte **`PetSkeletonUniforms`** buffer at Vertex `[[buffer(1)]]` (`8` hierarchical 2D bones: `pelvis`, `spine`, `head/neck`, `earL/hairL`, `earR/hairR`, `armL`, `armR/clawR`, `tail/hem/legsDangle`) solved via per-bone analytical `Spring1D` chains and normalized Gaussian capsule Linear Blend Skinning (`∑W_i = 1.0`, zero tearing, 100% Retina 640px HD fidelity, Motion Ownership Mutex respected for external Confirmo/Codex atlases).
  - **Dynamic Scruff Drag Pivot (`scalePivot.w` `0.95 → 0.26`)**: Picking up and dragging any companion now smoothly shifts the suspension pivot from feet to top scruff/shoulders while releasing ground-pin constraints so limbs, feet, ears, hair, and tails genuinely dangle and swing with velocity pendulum lag—and eye blinking stays alive while dragged.
- **Slow, Low-Amplitude Articulated Body-Language Choreographer (`OasisDesktopPetRigChoreography.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetInteractions.swift`):**
  - Restored genuinely alive, graceful, peripheral-calm body language across **all 12 states and all 6 built-in companions** (`working` rhythmic focus cadence, `reading` gentle scan, `waiting` inquisitive head-tilt & beckon, `happy` buoyant double-nod, `error` restrained worried head-shake & ear droop, `talk` syllable-coupled head nod & gesture accent, plus slow `idleLook` / `idleStretch` / `idleWave` phrases).
  - **Distinct Zone-Specific Touch Responses (`headPat` / `bellyTickle` / `poke`)**: Head-pat clicks and hover rubs now keep the hero pose live so warm `^ ^` smiling eye squint (`texBlink`), folded ears, wagging tail, and lip-sync (`texTalk`) shine seamlessly instead of being cancelled by an abrupt pose swap; belly tickles curl the torso with kicking paws/ears; body pokes trigger a friendly attentive perk & nod.
  - **TARS 3D Articulator Calibration (`OasisDesktopPetMetalRig.swift`)**: Added exact per-pose `slabBoundsEndurance` (`0.383 / 0.520 / 0.648`) alongside `slabBoundsIdle`, plus suspended outer-slab drag dangle, beckoning `waiting` posture, alert `error` stance, and smoother hydraulic `working` calibration.
- **Pixel-Calibrated `rig.png` Maps (`scripts/rebuild-pet-rigs.mjs`, `plugin/assets/pet/*/rig.png`):**
  - Fixed all 5 pixel-level rig alignment defects: moved `joi/rig.png` breeze strictly to coat hem `v[.42,.60]` (eliminating knee/boot sway and collar bleed), isolated `rocky/rig.png` outer waving claw + added **3-point multi-depth ground pins** (`v=.49/.59/.92`), cleared `whale/rig.png` overlap off her raised waving hand, expanded `pup`/`golden` clipped right ears, and **activated Golden Retriever's protruding tail wag** (`u[.06,.19] v[.73,.87]`).
- **Active-Desk Presence & Premature Auto-Sleep Fix (`OasisDesktopPetLife.swift`, `styles-pet.ts`):**
  - Fixed `scheduleSleepWorkItem` to verify `CGEventSource.secondsSinceLastEventType` before auto-sleeping—companions no longer fall asleep after 4 minutes while you are actively working at your desk; while active (`awaySec < 45s`), calm punctuated `2.6–3.8s` articulated phrases fire every `8–14s` (`5–9s` playful) and settle cleanly back to **`0.0%` CPU/GPU** once `skeletonRig.isSettling()` completes.
  - Extended calm non-idle CSS life parity (`working`, `reading`, `waiting`, `complete`, `error`) to Studio preview (`styles-pet.ts`).

## 简体中文

### 灵动骨骼肢体互动引擎 — 低幅慢节奏 120fps 多骨骼肢体语言与全阵容权重精校
- **Metal 3.0 8 骨骼层级 2D 蒙皮引擎（`OasisDesktopPetSkeleton.swift`、`OasisDesktopPetMetal.swift`）：**
  - 将软体网格由 `16×24` 升级为 **`24×32`（`4,608` 顶点）**，在 Vertex `[[buffer(1)]]` 绑定零破坏 400 字节 **`PetSkeletonUniforms`**（`8` 根层级骨骼：骨盆、脊柱、颈部/头部、左耳/左发、右耳/右发、左肢、右肢/Rocky 挥手爪、尾巴/衣摆/悬空双腿），每根骨骼由解析闭式 `Spring1D` 驱动，采用归一化高斯胶囊线性混合蒙皮（`∑W_i = 1.0`），彻底杜绝画面撕裂并保持 100% 640px 满锐度（外部社区图集继续严格遵守运动所有权互斥）。
  - **拎起拖拽动态后颈支点（`scalePivot.w` `0.95 → 0.26`）**：抓起拖拽时支点从脚底平滑切至后颈/肩部并释放脚底锁定，四肢、双脚、耳朵与尾巴随水平速度自然下垂摆动，且拖拽期间保持自然眨眼不再僵直。
- **克制丝滑的全阵容肢体编排器（`OasisDesktopPetRigChoreography.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetInteractions.swift`）：**
  - 为 **全部 6 位伴侣 × 12 种状态** 补齐低幅慢节奏、丝滑不眼花的真实肢体语言（`working` 专注微律动、`reading` 缓缓扫视阅读、`waiting` 歪头招手、`happy` 轻快双点头与摆尾、`error` 克制担忧摇头垂耳、`talk` 随说话音节颔首与手势点缀，以及待机期间缓慢优雅的 `idleLook` 东张西望 / `idleStretch` 伸懒腰 / `idleWave` 轻挥打招呼）。
  - **分区域差异化触碰反馈（`headPat` / `bellyTickle` / `poke`）**：摸头点击与悬停抚摸不再粗暴切走 hero 姿态——头部轻贴掌心、双耳温柔后折、`^ ^` 暖心弯弯笑眼（`texBlink`）、摆尾与口型同步（`texTalk`）完整保留；挠肚皮触发蜷身轻笑与脚爪晃动；轻点身体则灵巧抬头轻点回应。
  - **TARS 3D 四板精校（`OasisDesktopPetMetalRig.swift`）**：为 `endurance.webp` 补齐精确缝隙 `slabBoundsEndurance`（`0.383 / 0.520 / 0.648`），新增拖拽外板下垂、`waiting` 探头招手、`error` 警示与更灵动的 `working` 液压校准。
- **像素级 `rig.png` 全量重校准（`scripts/rebuild-pet-rigs.mjs`、`plugin/assets/pet/*/rig.png`）：**
  - 一举修复 5 处实测像素偏差：`joi/rig.png` 微风严格锁回风衣下摆 `v[.42,.60]`（彻底消除膝盖/长靴晃动与衣领溢染）；`rocky/rig.png` 仅保留外侧挥手爪尖并补齐 **三点不同深度脚底接地钉**（`v=.49/.59/.92`）；`whale/rig.png` 避让举起的手掌与水手袖；补全 `pup`/`golden` 被截断的右耳下半段，并 **首次激活小金毛身后小尾巴 120fps 真实摆动**（`u[.06,.19] v[.73,.87]`）。
- **桌前活跃感知与防误休眠修复（`OasisDesktopPetLife.swift`、`styles-pet.ts`）：**
  - 修复 `scheduleSleepWorkItem` 未检测键鼠活跃度导致工作 4 分钟就误入睡的 Bug——仅当用户真正离开键鼠达到休眠阈值（`240s` / 低电量 `90s`）才自动入睡；桌前活跃期间（`awaySec < 45s`）每 `8–14s`（`playful` `5–9s`）播放一段 `2.6–3.8s` 的缓慢舒展肢体小动作，待 `skeletonRig.isSettling()` 平滑归位后立刻回归 **`0.0%` CPU/GPU**。
  - 同步补齐 Studio 展台在 `working`/`reading`/`waiting`/`complete`/`error` 下的柔和呼吸与微摆动效（`styles-pet.ts`）。

---

## 2.4.0 (2026-12-25)

## English

### Universal Companion Fidelity, Actionable Background Alerts, AI Productivity Moat & Studio IA Convergence
- **P0 — Desktop Companion Zero-Gap Polish & Actionable Task Bubbles (`OasisDesktopPet*.swift`, `packages/daemon/src/{pet-action-summary.ts,desktop-pet-sync.ts,pet-mind.ts}`):**
  - **Universal Non-Hero / Outfit Fallback Rig (`OasisDesktopPetMetal.swift`)**: Non-default outfits & working poses (Joi `sync`/`rain`/`noir`/`cyber`/`billboard`, Whale `working`/`waiting`/`happy`/`hoodie`/`r1`, Pup/Golden `royal`/`knight`/`holiday`/`duo`) now receive silhouette-safe foot-pinned 2.5D spatial depth parallax (`0.0px` shoe drift), face-protected Joi hair/coat-hem breeze, continuous calm Whale lower-right tail sway during active work, and gentle Pup/Golden outfit ear bounce — eliminating the drop-off when switching off default outfits.
  - **Working-State Mood Polish (`OasisDesktopPetCanvas.swift`)**: Added subtle cinema mood color temperature to Joi's Ambient Rim Light (`working`/`reading` cool slate-cyan, `happy` warm amber, `waiting` sunlit gold, `error` soft rose) and continuous tool-synced lower-rim pore molten-gold shimmer for Rocky during `working`/`reading`/`waiting`.
  - **Companion Temperament (`quiet` | `calm` | `playful`)**: New schema-validated `desktopPet.temperament` setting (`calm` default) across Studio (`PetOptionsPanel`), `Alt+Shift+O` Quick Controls, macOS native right-click menu, and `agy-oasis pet --temperament <mode>`. `quiet` halves peripheral motion amplitude and suppresses unsolicited idle beats/spontaneous chatter while keeping critical alerts and natural eye blinking alive.
  - **Actionable Background-Task Summary Bubbles (`pet-action-summary.ts`, `OasisDesktopPet.swift`)**: Upgraded urgent `waiting`, `error`, and long-running (`>= 12s`) `done` bubbles into structured bilingual (`en`/`zh-CN`/`zh-TW`, `<= 64` chars) one-line summaries (e.g. `⏳ Approval · git_push` / `✓ Done · Refactor Metal pipeline (42s)`) pinned to the triggering `conversationId`, so clicking the pill jumps straight to that exact background Antigravity session.
- **P1 — AI Engineering Productivity Moat (`packages/telemetry/src/{quota-burn.ts,official-quota.ts}`, `packages/studio-ui/src/components/{QuotaCard.tsx,CacheAdvisorCard.tsx,MissionLanesCard.tsx}`):**
  - **Live Quota Burn-Rate ETA**: Wired `QuotaBurnTracker` directly into `OfficialQuotaService` with pure cycle-aware `computeBurnRateEta` (`-X.X%/h · ETA ~2h 40m` / `Lasts to reset`), surfaced in Studio's `QuotaCard` and inline inside the `Alt+Shift+O` Quick Controls telemetry section with amber warnings when projected exhaustion precedes reset.
  - **Proactive Cache & Context Advisor + Top-3 Sessions (`CacheAdvisorCard.tsx`)**: Flags sessions with `>= 78%` context saturation (`>= 90%` critical) or repeated `cache-drop` / `compaction` / `model-switch` anomalies, recommends concrete recovery actions (`/compact` or `branch-session`) with one-click session inspection, surfaces a compact Overview banner when triggered, and ranks today's Top-3 sessions by cost/token impact.
  - **Unified Multi-Agent Mission Lanes (`MissionLanesCard.tsx`)**: Aggregates Antigravity App, `agy` CLI, ACP sessions, subagents, and External Workers (`Codex` / `Claude Code` / `API`) into a clean 3-lane board (`Needs Attention` · `Running` · `Recent Done`) on the Overview page whenever parallel work is active.
- **P2 — Studio Sidebar IA Convergence, High-Frequency Quick Strip & Swift Physics Split:**
  - **Collapsible Sidebar Groups (`StudioNavigation.tsx`)**: Collapsed low-frequency `Tools` (`File preview`, `Packs`, `Automation`) and `Connections` (`Accounts`, `Proxy`, `Sync`, `AI & agents`) into native `<details>` disclosures that auto-expand whenever navigated into — trimming default sidebar noise from 13 visible rows to 6 while keeping all 13 routes, `/` search, and narrow pickers intact.
  - **High-Frequency `Alt+Shift+O` Utility Strip (`scene-popover-quick.tsx`, `scene-popover-telemetry.tsx`)**: Added a single compact zero-scroll chip row for 1-click **Host Theme** toggling, **Companion Temperament** cycling, and **Proxy** status/jump alongside inline Quota Burn-Rate ETA.
  - **Engineering De-Risking**: Split `OasisDesktopPetPhysics.swift` (`1,078 → 696 LOC`) by extracting quips and panel interaction/quick-play orchestration into `native/audio-macos/OasisDesktopPetInteractions.swift` (`389 LOC`).

## 简体中文

### 全造型 2.5D 灵动一致性、可行动后台任务气泡、AI 工程效率护城河与 Studio 信息架构收敛
- **P0 — 桌面伴侣体验收口与可行动任务气泡（`OasisDesktopPet*.swift`、`pet-action-summary.ts`、`desktop-pet-sync.ts`）：**
  - **全造型与工作态通用 2.5D 回退骨骼（`OasisDesktopPetMetal.swift`）**：彻底解决切换 Joi `sync`/`rain`/`noir`、小白/小金毛 `royal`/`knight`、蓝鲸娘 `working`/`waiting`/`happy` 时丢失 2.5D 景深与微动的断层——非默认造型自动启用脚底 `0.0px` 接地保护的 2.5D 空间视差、Joi 避脸发丝与裙摆微风、蓝鲸娘工作态持续轻柔摆尾与双狗服饰微动耳。
  - **长驻工作态光影反馈（`OasisDesktopPetCanvas.swift`）**：Joi 边缘环境光新增克制电影色温（思考/查阅=冷青、完成=暖琥珀、等待=暖金、报错=柔红）；Rocky 在 `working`/`reading`/`waiting` 期间持续保持背甲下沿呼吸孔熔金微脉动。
  - **伴侣克制度预设（`quiet` 安静 / `calm` 温和默认 / `playful` 灵动）**：打通 Studio 伴侣设置、`Alt+Shift+O` 快捷面板、macOS 原生右键菜单与 `agy-oasis pet --temperament`；`quiet` 档减半外围微动并静默非必要闲聊，同时保留自然眨眼与重要任务提醒。
  - **后台多会话可行动任务摘要气泡（`pet-action-summary.ts`、`OasisDesktopPet.swift`）**：将 `waiting`（等待审批）、`error`（报错）与长任务（`>= 12s`）`done` 气泡升级为结构化双语单行摘要（`<= 64` 字符，如 `⏳ 等待确认 · git_push`、`✓ 完成 · 重构渲染管线 (42s)`），精确绑定触发会话 `conversationId`，点击气泡直达对应后台会话。
- **P1 — AI 工程效率护城河（`quota-burn.ts`、`official-quota.ts`、`QuotaCard.tsx`、`CacheAdvisorCard.tsx`、`MissionLanesCard.tsx`）：**
  - **配额燃烧速率与耗尽预测（Burn-Rate ETA）**：将 `QuotaBurnTracker` 正式接入 `OfficialQuotaService` 轮询与 SQLite 落盘，纯函数 `computeBurnRateEta` 按当前周期自动计算 `-X.X%/h` 消耗斜率与耗尽 ETA，同步展示在 Studio 双环配额卡与 `Alt+Shift+O` 快捷面板（预计先于重置耗尽时自动琥珀提示）。
  - **缓存与上下文主动诊断 + 今日 Top-3 会话归因（`CacheAdvisorCard.tsx`）**：自动识别上下文占比 `>= 78%`（`>= 90%` 严重）或频繁触发 `cache-drop`/`compaction`/`model-switch` 的会话，直接建议 `/compact` 或 `branch-session` 并支持一键定位，概览页同步显示精简提醒条。
  - **多 Agent 统一指挥泳道（`MissionLanesCard.tsx`）**：在概览页一屏汇聚 Antigravity App、`agy` CLI、ACP 会话、Subagent 与外部 Worker（Codex / Claude Code / API），按「待处理 / 执行中 / 近期完成」三泳道呈现并支持点击直达。
- **P2 — Studio 侧栏减法、高频快捷条与 Swift 核心拆解：**
  - **侧栏低频分组折叠（`StudioNavigation.tsx`）**：将「工具（文件预览/扩展包/自动化）」与「连接（账号/代理/同步/AI 助手）」收纳为可折叠 `<details>` 分组（进入任意子页自动展开），默认可视导航由 13 项收敛至 6 项，全路径与 `/` 搜索零破坏。
  - **`Alt+Shift+O` 单行高频工具条（`scene-popover-quick.tsx`）**：零滚动布局内新增一键 **宿主主题开关**、**伴侣克制度循环** 与 **代理状态/直达** 徽章，叠加行内配额燃烧速率提示。
  - **Swift 工程减负**：将 `OasisDesktopPetPhysics.swift`（`1,078 → 696 LOC`）中的互动台词与面板调度拆出为独立 `OasisDesktopPetInteractions.swift`（`389 LOC`），保持长期可维护性。

---

## 2.3.0 (2026-12-25)

## English

### Living Companion Engine v3.0 — Metal 3.0 4-Primitive Architecture, Calm Motion & HD Asset Repair
- **4 Composable Metal 3.0 Rendering Primitives (`OasisDesktopPetMetalRig.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetCanvas.swift`):**
  - **P1 — 640px Mipmapped HD Masters + Linear `.rgba8Unorm` 256×256 Rig & 2.5D Depth Maps (`plugin/assets/pet/*/rig.png`)**: Replaced all 6 low-res (`256×256` cell) built-in `atlas.webp` sheets (`~1.75 MiB` saved) with full Retina-crisp 640×640 mipmapped HD masters driven by raw-byte unpremultiplied linear RGBA8 rig/depth maps (`R`=Apple Spatial-style 2.5D cursor depth parallax, `G`=exact secondary sway weights including **independent animated Moonlab ears on both `pup` & `golden`**, Whale ahoge/hair curtain, Joi face-protected hair/coat hem, and Rocky waving claw, `B`=calm torso breath, `A`=strict `0.0px` foot/boot/paw ground pin).
  - **P2 — 4-Slot Pixel-Locked Fragment Composer (`texA`, `texB` pose morph, `texBlink`, `texTalk`)**: Decoupled lip-sync (`texTalk`), natural blinking/head-pet smiling squint (`texBlink`), and smooth 240–400ms mood morphs (`texB`) into independent texture slots so blinking, talking, and transitions never cancel each other out.
  - **P3 — Surgical Articulated / Multi-Layer Quads**:
    - **TARS 3D Articulated 4-Slab Thin-Box Renderer (`PetTarsArticulator`)**: Cuts orthographic `tars/idle.webp` along exact measured vertical grooves (`u=0.364/0.498/0.634`) into 4 extruded brushed-titanium 3D boxes (`144` verts, CPU back-to-front Z-sorted, procedural side bevels) with **local-space live Metal OLED + amber Cue Light** locked to inner core slabs 1 & 2 (never bisected!), executing silky 120fps *Interstellar* `2+2` crutch steps, calm hydraulic working calibration, and a restrained 1.8s 3D V-cheer/pinwheel flourish.
    - **Whale 2-Layer Fluid Back-Tail (`whale/body_main.webp` + `whale/tail_back.webp`)**: Separates ONLY the whale tail onto an independent hip-pivoted back layer tucked behind her pleated navy skirt (`±4.2°` calm idle, `±7.2°` happy) — zero skirt tearing, zero neck/arm seams.
  - **P4 — Preserved & Hardened Community Atlas Engine (`custom:*`)**: Keeps 100% of Confirmo (`8×7`) & Codex (`8×9`/`8×11`) drag-and-drop import, upgraded with **Motion Ownership Mutex** (`isAtlas` disables soft-body/character warps & `PetLifeState` gestures), **`160ms` inter-state transition blend**, smooth damped **`flipScale`** horizontal turn, and dedicated non-bleed atlas sampling.
- **Universal Calmness & Motion-Ownership Governor (`OasisDesktopPetLife.swift`, `OasisDesktopPet.swift`, `OasisDesktopPetFX.swift`, `styles-pet.ts`):**
  - **Smaller, Smoother Peripheral Amplitudes**: Removed duplicate rigid breathing from `PetLifeState.tick` (Metal rig owns organic breathing), trimmed gesture/curiosity/hop displacements for dignified peripheral calm, expanded `lifeSuppressed` across all locomotion/burst/atlas states, and dialed Moonlab keyboard paw tapping to a crisp `3.33 FPS` (`300ms`).
  - **30Hz Calm Working DisplayLink & Opt-In Roam**: Steady `working`/`reading`/`waiting` now runs at **30Hz** (50–70% lower GPU burn during long AI turns), ramping instantly to **120Hz ProMotion** on hover, drag, click, speech, morph, or burst while maintaining strict **`0.0%` idle CPU/GPU**. Set `autonomousRoam` default to **`false`** (opt-in) and unified auto-sleep cutoffs (`240s` / `90s` Low Power).
- **Primary-Evidence HD Asset Repairs + Automated CI Quality Gate (`tests/custom-pet-atlas.test.mjs`):**
  - **`pup/blink.webp`**: Rebuilt at `640×640` (`0.00px cx_diff`, `0px footY_diff`, `0.65%` diff) pixel-locked to `pup/idle.webp` with pure white fur and warm thick Moonlab `^ ^` smiling crescent arcs.
  - **`pup` & `golden` `working_b.webp`**: Eliminated the `76.5px` desk-teleport bug by re-aligning and feather-compositing ONLY the keyboard paw ROI (`cx_diff = 0.03–0.05px`, `footY_diff = 0px`, `~4.1%` paw-only diff).
  - **`whale/{idle,blink,talk,working,happy}.webp`**: Cleaned `>3,600` trapped solid-black/dark-navy background pockets between fingers and inside hair loops while preserving eyes and pleated skirt.
  - **`rocky/{working,happy}.webp`**: Regenerated to strict **5-limb Eridian lore continuity** (pentagonal basalt carapace, lower-rim circular pores with subtle amber harmonic glow, olive 5-sleeve tunic with hexagonal amber clasp, classic 5-limb Jazz Hands — zero 6-limb mutation, zero overalls, zero magenta fringe).

## 简体中文

### 灵动伴侣引擎 v3.0 — Metal 3.0 四原语统一架构、克制流畅动效与全阵容高清原画精修
- **Metal 3.0 四原语统一渲染管线（`OasisDesktopPetMetalRig.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetCanvas.swift`）：**
  - **P1 — 640px 满锐度 Mipmap 母版 + `256×256` 线性 `.rgba8Unorm` 骨骼权重/2.5D 深度图（`plugin/assets/pet/*/rig.png`）**：移除全部 6 张低清内置 `atlas.webp`（安装包瘦身 **`~1.75 MiB`**），内置六大伴侣全面回归 640×640 Retina 满锐度原画，由线性无损四通道权重图驱动（`R`=Apple Spatial 级 2.5D 鼠标景深视差、`G`=**小白与小金毛双耳独立灵动微摆** / 蓝鲸呆毛与长发 / Joi 避脸发梢与风衣下摆 / Rocky 挥手前爪、`B`=克制呼吸、`A`=鞋履与脚掌 `0.0px` 焊死地面影）。
  - **P2 — 4 槽位像素锁帧合成器（`texA`、`texB` 姿态过渡、`texBlink`、`texTalk`）**：眨眼/摸头笑眼、口型同步与 `240–400ms` 姿态柔滑溶图彻底解耦到独立纹理槽，三者并发永不互相打断。
  - **P3 — 仅在真实 3D 遮挡处使用极简多几何体**：
    - **TARS 4 块 3D 独立薄盒体渲染器（`PetTarsArticulator`）**：沿实测精确缝隙（`u=0.364/0.498/0.634`）切出 4 块带拉丝钛金倒角与 CPU Z 排序的 3D 刚体块（`144` 顶点），胸口实时青色 OLED 与琥珀提示灯绑定在内侧核心板局部空间永不被劈裂，实现丝滑 120fps **2+2 剪刀迈步**、克制工作液压微调与 1.8s 3D 展翼庆祝。
    - **蓝鲸娘 2 层独立摆尾（`whale/body_main.webp` + `whale/tail_back.webp`）**：仅将大鲸尾分离到裙后独立层并绕隐藏髋部锚点柔波摆动（待机 `±4.2°`、开心 `±7.2°`），彻底杜绝裙摆撕裂与接缝。
  - **P4 — 完整保留并加固社区图集引擎（`custom:*`）**：100% 保留 Confirmo（`8×7`）与 Codex（`8×9`/`8×11`）拖拽导入，新增 **运动所有权互斥**（自动关闭不匹配的软体变形与随机手势）、**`160ms` 跨态平滑过渡**与阻尼水平转身（`flipScale`）。
- **全局视觉平静与功耗仲裁器（`OasisDesktopPetLife.swift`、`OasisDesktopPet.swift`、`OasisDesktopPetFX.swift`、`styles-pet.ts`）：**
  - **更小幅度、更高流畅度**：移除 `PetLifeState.tick` 重复刚体呼吸（由 Metal 统一负责有机呼吸），全面收敛日常微动作、悬停倾斜与好奇幅度，将小白/小金毛敲键盘定格为克制干脆的 `3.33 FPS`（`300ms`）。
  - **长驻 `working` 降频至 30Hz + 自由漫步默认关闭**：AI 长轮次运行期降至 **30Hz**（GPU 功耗降低 50–70%），仅在悬停/拖拽/点击/发声/过渡瞬间拉起 **120Hz ProMotion**，静置仍严格 **`0.0%` CPU/GPU**；`autonomousRoam` 默认改为关闭（可按需开启），并统一自动休眠阈值（`240s` / 低电量 `90s`）。
- **高清素材彻底精修 + CI 自动化质检门禁（`tests/custom-pet-atlas.test.mjs`）：**
  - **小白 `pup/blink.webp`**：按 `pup/idle.webp` `640×640` 像素级重构（纯白毛底 + Moonlab 粗黑手绘 `^ ^` 开心弯弯笑眼，`cx_diff=0.00px`，`footY_diff=0px`，差异仅 `0.65%`）。
  - **小白 & 小金毛 `working_b.webp`**：彻底修复整张书桌左右瞬移 `76.5px` 的历史 Bug，精准配准并羽化合成仅爪部区域（`cx_diff=0.03–0.05px`，`footY_diff=0px`，仅 `~4.1%` 局部爪动差异）。
  - **蓝鲸娘 `whale/{idle,blink,talk,working,happy}.webp`**：清理手指缝与发圈内超 `3,600` 像素残留纯黑/深蓝背景块，双眼与百褶裙完好无损。
  - **石头 `rocky/{working,happy}.webp`**：严格还原原著 **5 肢厄里迪亚人连续性**（五边形玄武岩背甲 + 下沿圆形呼吸孔与熔金微光 + 橄榄绿五袖外衣与六角琥珀扣 + 经典五肢爵士手，彻底消除六肢变异、背带裤与品红溢色）。

---

## 2.2.1 (2026-12-25)

## English

### Engineering Hardening & Antigravity-Synced Bilingual Companion Parity
- **Antigravity-Synced Bilingual Companion Dialogue (`en` / `zh-CN` / `zh-TW`):**
  - Strictly aligned companion dialogue, status badges, mood labels, hover pills, and Studio previews to Antigravity App's live UI language (`hostAppearance.lang`), eliminating OS `LC_ALL`/`LANG` divergence from Studio UI.
  - Added full `zh-TW` conversion across daemon `PetMind` quips, status labels, and Studio companion controls; immediately clears stale-language speech bubbles in macOS native Swift on live locale switches.
  - Wired custom companion bilingual `quips` / `quips.zh` cleanly across Daemon, macOS Native Swift (`OasisDesktopPetAtlas.swift`), and Studio UI, with a dedicated neutral bilingual fallback pool so custom companions never leak built-in Maltese (`pup`) lines.
- **macOS Native Companion Engine & Zero-Idle Power Hardening (`native/audio-macos/OasisDesktopPet*.swift`):**
  - **Autonomous Roam Starvation Fix**: Preserved wall-clock `autoRoamNextFireAt` across transient 2s `IdleBeat` micro-gestures so autonomous strolling reliably triggers on cadence.
  - **Zero-Idle GPU/CPU Protection**: Fixed Low Power Mode 30Hz `reconcileTimers()` thrashing (`displayDriver.matches(highRate:)`), gated orbital satellite `CAAnimationGroup` pulsing on visibility/sleep/Low Power Mode, guarded `wantCalmBreathNow` on window occlusion, capped static `error`/`happy` calm breath to 18s, and prevented async Metal `onReady` from allocating hidden surfaces.
  - **Rendering & Spatial Robustness**: Eliminated frozen Metal ghost frames on bitmap fallback (`metalLayer.isHidden = !usedMetal`), smoothed crossfade Ambient Rim Light across adjacent atlas frames, fixed Edge Peek getting stuck popped-out after bubble dismissal, tightened Window-Edge Perch vertical clearance near Notch titlebars, fixed Smart Presence locomotion cancellation + display-clamped restoration, and honored custom `facing`/`stridePx`/per-state `flipX`.
- **Store, Codec, RPC, SQLite & Studio UI Hardening (`packages/{store,daemon,cli,studio-ui}`):**
  - **Security & Codec**: Split safe ZIP extraction into `packages/store/src/pet-zip.ts`, closed a ZIP Store-method bomb bypass (`compSize === uncompSize` + `inflateRawSync` remaining-budget cap), moved grid/frame validation before array allocation (preventing OOM on malformed `cols`/`rows`), added 1/2/4-bit indexed & grayscale PNG support + exact 16-bit `tRNS` handling, and cleaned stale opposite-extension `atlas.{png,webp}` / `preview.png` files on PNG ↔ WebP re-imports.
  - **Persistence & Studio Parity**: Retained `PetBondLedger` `dirty` flag on transient `SQLITE_BUSY` errors and blocked prototype-pollution keys; added 2s TTL cache + `/api/settings/reload` invalidation for pet art and CLI `pet import`/`remove`; fixed custom companion roster/hero thumbnails in Full Oasis CDP-RPC mode, bounded the Studio atlas LRU cache (`<= 16`), honored `startCol`/non-square frames/`oneshot`/`prefers-reduced-motion`/tab visibility, and guarded `window.location?.protocol` in offline sandbox previews.

## 简体中文

### 工程深度加固 & 跟随 Antigravity 宿主语言的中英双语伴侣同步
- **严格对齐 Antigravity App 语言的中英繁三语伴侣体验（`en` / `zh-CN` / `zh-TW`）：**
  - 桌面伴侣台词、状态标签、悬停提示（如 TARS 幽默度）与 Studio 预览全面对齐 Antigravity 宿主实时界面语言（`hostAppearance.lang`），消除与系统 `LC_ALL`/`LANG` 环境变量不一致导致的语种漂移。
  - 补齐 Daemon `PetMind` 台词、状态标签与 Studio 伴侣界面的繁体中文（`zh-TW`）转换；macOS 原生端在宿主语言切换时立即清除旧语种气泡并无缝切换新语种。
  - 全链路打通自定义伴侣双语台词（`quips` / `quips.zh`），并在未配置自定义台词时提供中性双语兜底句库，彻底杜绝自定义角色串台输出内置小白（`pup`）台词。
- **macOS 原生引擎与零功耗红线加固（`native/audio-macos/OasisDesktopPet*.swift`）：**
  - **修复自由漫步饿死问题**：以真实时钟 `autoRoamNextFireAt` 跨越短暂 `IdleBeat` 微动作，确保 `35–65s` 自由漫步稳定触发。
  - **严守 `0.0%` 空闲功耗**：修复低电量模式 30Hz 下 `reconcileTimers()` 反复重建计时器抖动、门控轨道卫星 `CAAnimationGroup` 脉冲（休眠/遮挡/低电量自动停振）、为呼吸态增加窗口可见性门控与 `error`/`happy` 18 秒上限，并防止隐藏态触发异步 Metal 表面分配。
  - **渲染与空间交互加固**：修复切回静态图时的 Metal 残影帧、消除跨帧溶图边缘光闪烁、修复气泡消失后 Edge Peek 卡在伸出态、优化刘海屏窗口顶边停靠高度余量、修复 Smart Presence 恢复时的多屏坐标钳制与移动冲突，并完整支持自定义 `facing`/`stridePx`/单态 `flipX`。
- **存储、编解码、RPC、SQLite 与 Studio UI 鲁棒性加固（`packages/{store,daemon,cli,studio-ui}`）：**
  - **安全与图像编解码**：拆分独立 `packages/store/src/pet-zip.ts`，堵住 ZIP Store 模式炸弹绕过（强校 `compSize === uncompSize` 与剩余字节预算）、前置网格/帧尺寸合法性校验以防恶意 `cols`/`rows` 引发 OOM、补齐 1/2/4-bit 调色板与灰度 PNG 及 16-bit `tRNS` 解码，并在 PNG ↔ WebP 重新导入时自动清理残留旧扩展名文件。
  - **持久化与 Studio 完整兼容**：`PetBondLedger` 遇瞬时 `SQLITE_BUSY` 时保留 `dirty` 标记重试并过滤原型链污染键；为伴侣素材引入 2s TTL 缓存并接入 CLI `pet import`/`remove` 热重载；修复 Full Oasis CDP-RPC 模式下自定义伴侣缩略图加载、限制 Studio 图集 LRU 缓存（`<= 16`）、完整支持 `startCol`/非正方形帧/`oneshot`/`prefers-reduced-motion`/页签隐藏暂停与离线预览沙箱安全访问。

---

## 2.2.0 (2026-12-25)

## English

### Hybrid Metal 3.0 GPU Sprite-Sheet Engine & Open Community Atlas Ecosystem (`6` Built-in `8×8` Atlases)
- **Metal 3.0 Hybrid GPU Sprite-Sheet + Spring Engine (`OasisDesktopPetAtlas.swift`, `OasisDesktopPetMetal.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetRoam.swift`):**
  - Upgraded the macOS desktop companion renderer from single-pose deformation to a full GPU sprite-sheet atlas engine (`frameRect`, `nextFrameRect`, `frameBlend`, `flipX`) residing in a single `MTLTexture`, supporting both **`crisp`** (`8–11 fps` cel-shaded/pixel playback for `pup`, `golden`, `whale`, and Confirmo/Codex community packs) and **`crossfade`** (smooth optical Live-Photo transitions for `joi`, `rocky`, and `tars`), while preserving 100% backward-compatible fallback to individual outfit skins + `blink.webp`/`talk.webp`, `0ms` tactile press, Force Touch Haptics, Ambient Rim Light, and lip-sync.
  - Added a unified **8-state `PetActionMachine`** (`idle`, `walk`, `working`, `waiting`, `happy`, `error`, `sleep`, `drag`) with **stride-locked walking** (`floor(traveledPx / stridePx)` — zero foot-skating) and a dedicated suspended **`drag`** animation loop whenever picked up.
  - Added **Autonomous Roam** (`autonomousRoam`, default on, restrained `35–65s` cadence, `80–220pt` steps along bottom/perch edge, auto-paused in Zen/sleep/occlusion), **Zero-Permission Window-Edge Perching** (`CGWindowListCopyWindowInfo` top-bar snapping with Force Touch `.alignment` haptic), and **Smart Presence** (`smartPresence`, opt-in auto Edge Peek tucking when Antigravity is focused and full emergence when you switch to browser/docs), while strictly preserving **`0.0%` idle/sleep/occluded CPU & GPU**.
- **All 6 Built-in Companions Upgraded to True Multi-Frame `2048×2048` (`8×8` POT) Transparent WebP Atlases (`~1.75 MiB` total):**
  - **Maltese (`pup`) & Golden (`golden`)**: Authentic Korean Moonlab GIF motion language across all 8 rows — bouncy 4-paw trot (`walk`), Bongo Cat rapid keyboard drumming (`working`), dangling kicked-paw lift (`drag`), joyful ear-flop jump (`happy`), curled breathing nap (`sleep`), plus upgraded joyful upward `^ ^` crescent smiling eyes (`pup/blink.webp`).
  - **Blue Whale Girl (`whale`)**: Live2D-grade flowing blue hair & whale-tail idle, floaty walk, `<think>` starry working, lifted dangle `drag`, and bouncing ahoge `happy`.
  - **Joi (`joi`)**: Grounded cinema `coat` with complete solid black knee-high boots and real contact shadow (zero hologram puck/cone/scanlines), rendered with smooth `crossfade` Live-Photo loops across all 8 moods.
  - **Rocky (`rocky`)**: 5-leg Eridian gait (`walk`), xenonite engineering (`working`), iconic **Jazz Hands** celebration (`happy`), and zero-G 5-claw flail (`drag`).
  - **TARS (`tars`)**: Authentic *Interstellar* **2+2 alternating scissor walk**, live cyan chest OLED `working`, **Interstellar pinwheel X/asterisk rotation (`happy`)**, and amber Cue Light `drag`.
- **Open Community Ecosystem — Native Confirmo (`8×7`) & ChatGPT/Codex (`8×9` / `8×11`) Importer (`packages/store/src/{pet-image-codec.ts,custom-pet-importer.ts}`):**
  - Drag-and-drop PNG/WebP/ZIP/folder import directly inside **Modes → Desktop Robot & Companions** (`PetCustomAtlasPanel.tsx`) or via CLI (`agy-oasis pet import <path> [--id <slug>] [--name ...]`, `agy-oasis pet list`, `agy-oasis pet remove <id>`).
  - Automatic Confirmo `#FF00FF` magenta chromakey + 2px edge de-spill (preserving pre-keyed alpha sheets and protecting interior pixels), automatic `8×7` / `8×9` / `8×11` grid detection, unified `oasis-pet.json` format under `~/.gemini/oasis/pet-art/<slug>/`, and full `PackManager`-grade security guards (no symlinks, path traversal, built-in ID collision, or oversized files).
- **Workflow Closures, Studio Live Atlas Playback & Bundle Slimming:**
  - **SQLite Bond & Humor Persistence (`packages/daemon/src/pet-bond.ts`)**: Debounced (`5s` + shutdown flush) persistence to `oasis.db` (`desktop_pet_bond_v1`) preserving `Lv.1..Lv.5`, active companion days, and TARS humor tier across restarts and upgrades.
  - **Multi-Agent Orbital Satellites (`OasisDesktopPetSatellites.swift` + `desktop-pet-sync.ts`)**: Renders `1–4` subtle orbiting GPU status dots (cyan running, pulsing amber approval, red error) beside the companion for concurrent sessions/subagents/external workers, with click-to-focus directly on the attention session.
  - **Zero-LLM Context-Interpolated Quips (`GitBranchCache` + `pet-quip-spontaneous.ts`)**: Naturally weaves live Git branch, focus minutes, TPS, 5h quota headroom, and market deltas into character-authentic dialogue with zero external LLM calls.
  - **Studio WebUI Live Sprite-Sheet Playback (`PetSpecimenVisual.tsx`)**: Renders smooth CSS sprite-sheet frame stepping for both built-in atlases and imported custom companions across Studio and Full Oasis (`/oasis`).
  - **Stage Bundle Slimming**: Trimmed **`stage-ui.js`** by **`~81 KB`** to **`~1183 KB`** (nearly `100 KB` below the `1280 KB` gate) while keeping `studio-ui.js <= 810 KB`, all TS files `<= 350 LOC`, and all Swift files `<= 1060 LOC`.

## 简体中文

### Metal 3.0 混合序列帧图集引擎 & Confirmo / Codex 开放伴侣生态（`6` 套内置 `8×8` 全动态图集）
- **Metal 3.0 混合 GPU 序列帧图集 + 物理弹簧引擎（`OasisDesktopPetAtlas.swift`、`OasisDesktopPetMetal.swift`、`OasisDesktopPetCanvas.swift`、`OasisDesktopPetRoam.swift`）：**
  - macOS 桌面伴侣正式从「单张静态图微幅形变」跃迁为「真正动起来的混合动画引擎」：单张 `MTLTexture` GPU 图集 UV 切片（`frameRect`、`nextFrameRect`、`frameBlend`、`flipX`），同时支持 **`crisp`** 干脆赛璐珞逐帧（`8–11 fps`，适用于小白/小金毛/蓝鲸娘及 Confirmo/Codex 社区包）与 **`crossfade`** 柔滑光学溶帧（适用于 Joi/Rocky/TARS）；无图集或切换单张服装皮肤时无缝回退单图 + `blink.webp`/`talk.webp` 链路，并完整保留 0ms 按压、Force Touch 震动、壁纸边缘光与口型同步。
  - 全新 **8 态统一动作状态机（`PetActionMachine`）** 完整覆盖 `idle` / `walk` / `working` / `waiting` / `happy` / `error` / `sleep` / **`drag`**，采用 **步幅锁帧（`floor(traveledPx / stridePx)`）** 彻底杜绝行走滑冰感，并补齐拎起拖拽专属悬空扑腾/惊呼循环。
  - 新增 **自由漫步（`autonomousRoam`）**（默认开启但克制低频，每 `35–65s` 沿底边或停靠窗口边轻步 `80–220pt`，Zen/休眠/遮挡自动暂停）、**零录屏权限窗口顶边停靠（Perch）**（拖至任意可见窗口顶栏附近伴随 `.alignment` 轻震吸附停靠）与 **Smart Presence 智能避让**（聚焦 Antigravity 时自动靠边探头、切去浏览器/文档时完整滑出盯 AI 进度），静置/休眠/遮挡仍严格归零 **`0.0%` CPU/GPU**。
- **全 6 位内置伴侣升级为真多帧 `2048×2048`（`8×8` POT）透明 WebP 序列图集（总计仅 `~1.75 MiB`）：**
  - **小白（`pup`）& 小金毛（`golden`）**：深度还原韩国 Moonlab 线条小狗 GIF 表情包丝滑律动——四爪蹦跳迈步（`walk`）、Bongo Cat 双爪狂敲键盘（`working`）、拎起四爪乱蹬（`drag`）、甩耳欢跳（`happy`）与蜷缩打呼（`sleep`），并将小白摸头眯眼全面升级为开心弯弯笑眼 `^ ^`（`pup/blink.webp`）。
  - **蓝鲸娘（`whale`）**：Live2D 级飘逸蓝发与大鲸尾摆动、`walk` 轻盈浮游、`<think>` 闪眼思考、`drag` 晃脚惊呼与呆毛立起欢呼。
  - **Joi（`joi`）**：严守去底座真实电影级定位（黑衣风衣 `coat` + 完整落地黑靴 + 真实接触影，零全息底座/扫描线），采用 `crossfade` 柔滑 Apple Live Photo 质感循环。
  - **石头 Rocky（`rocky`）**：五条石腿交替迈步（`walk`）、氙石板工程运算（`working`）、经典双爪「爵士手 Jazz Hands」（`happy`）与失重五爪乱挥（`drag`）。
  - **TARS（`tars`）**：复刻《星际穿越》四板 **2+2 交替迈步（`walk`）**、青色胸口实时 OLED（`working`）、**风车星形旋转庆祝（`happy`）** 与琥珀笑话提示灯（`drag`）。
- **开放社区生态：原生 100% 兼容 Confirmo（`8×7`）与 ChatGPT/Codex（`8×9` / `8×11`）精灵图集（`pet-image-codec.ts`、`custom-pet-importer.ts`）：**
  - 支持在 **模式 → 桌面机器人与伴侣** 一键拖拽导入 PNG/WebP/ZIP/文件夹，或执行 `agy-oasis pet import <path>` / `list` / `remove`。
  - 内置纯 Node 无外依赖品红自动抠图（`#FF00FF` Chromakey + 2px 边缘去紫边 De-spill，自带 Alpha 通道则完整保留并保护内部像素）、网格尺寸与行状态自动识别、统一 `oasis-pet.json` 格式（存于 `~/.gemini/oasis/pet-art/<slug>/`）以及严格路径防穿越/防符号链接/防内置角色覆盖安全校验。
- **体验断层全面收口、Studio 展台同步动起来 & 产物大幅瘦身：**
  - **亲密度与 TARS 幽默度 SQLite 持久化（`pet-bond.ts`）**：`5s` 防抖 + 退出冲刷落盘至 `oasis.db`（`desktop_pet_bond_v1`），重启升级不再清空 `Lv.1..Lv.5`、累计陪伴天数与幽默档位。
  - **多 Agent / Subagent 轨道卫星点（`OasisDesktopPetSatellites.swift`）**：并发会话/子代理/外部 Worker 运行时在伴侣旁渲染 `1–4` 枚轻盈轨道光点（青色运行、琥珀待审、红色报错），点击气泡直达对应会话。
  - **零 LLM 成本语境插值台词**：本地读取 Git 分支（`GitBranchCache`）、专注分钟数、实时 TPS、5h 配额与行情涨跌，自然融入角色专属人设台词。
  - **Studio WebUI 同步序列帧播放（`PetSpecimenVisual.tsx`）**：展台预览与 Full Oasis（`/oasis`）同步支持内置 6 图集与自定义导入伴侣的逐帧播放。
  - **`stage-ui.js` 主动瘦身 `~81 KB`**：打包体积降至 **`~1183 KB`**（距 `1280 KB` 上限留出近 `100 KB` 余量），全仓 TS `<= 350 LOC`、Swift `<= 1060 LOC`。

---

## 2.1.0 (2026-12-25)

## English

### Material-Honest Living Companions & Joi Grounded Cinema Realism (`69` 4K WebP Sprites)
- **Joi Grounded Cinematic Transformation (Native macOS Swift + Studio/Stage WebUI + 9 Regenerated Sprites):**
  - Removed the hologram Emanator puck, projection cone, scanlines, laser-wipe transition, periodic shimmer sweep, ghost sleep translucency, and hologram jargon across both macOS native (`OasisDesktopPetJoi.swift`, `OasisDesktopPetCanvas.swift`, `OasisDesktopPetSpeech.swift`, `OasisDesktopPetFX.swift`, `OasisDesktopPetTricks.swift`) and WebUI (`companion-joi.ts`, `PetSpecimenVisual.tsx`, `styles-pet.ts`, `vector-companions.ts`).
  - Restored 100% solid, grounded footwear across all 7 Joi outfits (`coat`, `rain` with translucent unmixed clear PVC vinyl, `noir`, `sync` with sheer pearl-lavender drape, `billboard`, live-action photorealistic `cyber`, and scanline-free concerned `error`), promoted **`coat`** as Joi's default pose, added pixel-locked `joi/talk.webp` and `joi/blink.webp` locked to `coat.webp`, and replaced laser wipe with cinematic soft-focus optical crossfade + real grounded floor shadow.
- **Natural Non-Periodic Blinking, Head-Pet Squint & 4 Pixel-Locked `blink.webp` Frames (`69` Total Sprites):**
  - Added pixel-locked `blink.webp` frames for all 4 organic companions (`joi`, `whale`, `pup`, `golden`) plus alpha de-fringing on `pup/idle.webp`, rendered through a dedicated 3rd Metal 3.0 texture slot (`texBlink [[texture(2)]]`) cleanly above lip-sync (`texB`) via `PetArtCache.image(..., allowFallback: false)`.
  - Added coprime-period natural blinking (`3.2–6.8s` asymmetric close/open with 18% double-blink) and progressive head-pet warmth squint (`warmth > 0.30`) in `OasisDesktopPetLife.swift`.
- **Metal 3.0 `16×24` Material-Honest Per-Character Physics & Ambient Rim Light (`OasisDesktopPetMetal.swift`):**
  - **Whale (`whale`)**: Dedicated UV-weighted tail-fin wave + bouncing top ahoge crown spring.
  - **TARS (`tars`)**: 4-slab vertical hydraulic mechanical offsets (`u = 0.233..0.766`), live chest OLED bar telemetry + amber Cue Light, red `ERR` alert mode, and 5-tier humor-modulated personality quip bank (`pet-quip-tars.ts`, `0 / 60 / 75 / 90 / 100%`).
  - **Rocky (`rocky`)**: Rigid basalt carapace micro-weight-shift + 5-leg pressure rock (zero rubber stretch) + automatic Fist-My-Bump invitation on 3-streak completions & error recovery.
  - **Golden (`golden`)**: 25% calmer, deeper breathing cadence (`w=1.80`) + 50-minute warm tea/hydration check-in.
  - **Ambient Rim Light**: Interior 4-neighbor alpha contour light (`5–9%`, premultiplied-alpha clamped) blending portraits naturally into light and dark macOS wallpapers.
- **0ms Tactile Press, macOS Force Touch Haptics, 64pt Proximity Gaze & Edge Peek 2.0:**
  - Immediate `mouseDown` press compression (`0ms` tactile feedback) paired with `NSHapticFeedbackManager` Force Touch haptics (`.alignment` press/edge snap/pill click, `.levelChange` TARS humor dial & guarded bond level-up, `.generic` Rocky fist-bump & warmth peak).
  - Click-through `64pt` Proximity Gaze (`PetPanel.constrainFrameRect` + visual-bounds clamping + C1 smoothstep falloff) that turns smoothly as the cursor passes near while still settling to strict **`0.0%` idle CPU/GPU**.
  - **Edge Peek 2.0**: Shy `±9°` peek tilt linked to `(1 - edgePeekSpring)`, automatic step-out on `waiting`, `error`, or long-task `done` (`>= 20s`), and one-click pill activation bringing Antigravity forward and focusing the exact `conversationId` (`host.focus` SSE + `focusHostConversation`).
- **Velocity-Scaled Micro-Foley, Flow Cadence & Zero-CPU Friend Cameos:**
  - Added restrained character acoustic signatures (`buildPetFoleyNotes`, velocity-attenuated `14..40` MIDI avoiding sticky `outputVolume` bleed, strictly honoring mute, screen-mirroring, and Zen silence), `FlowCadenceTracker` (`2s` sliding window + `PreInvocation` hop), and zero-CPU Friend Cameos (`duo` / `case` / `eva` / `r1` / `rain`) on daily focus milestones and 5-streaks.
  - Removing Joi hologram DOM/CSS reclaimed `~5 KB` from `stage-ui.js` (`1264.3 KB <= 1280 KB`) while keeping every TS file `<= 349 LOC` and every Swift file `<= 1014 LOC`.

## 简体中文

### 一物一物理灵动伴侣引擎 & Joi 真实电影级重塑（`69` 张 4K WebP 立绘）
- **Joi「去底座 + 去全息化 → 真实电影级伴侣」全面重塑（macOS Swift 原生 + Studio/Stage WebUI + 9 张全新立绘）：**
  - 双端彻底移除 Emanator 投影圆盘、光锥、扫描横线、激光切装、周期白光扫屏、休眠半透明虚化与全息机械台词，改用真实落地柔影、电影柔焦景深溶图与实体夜灯休眠态。
  - 全部 7 套 Joi 造型（`coat`、`rain` 透明雨衣物理去色溢、`noir` 旗袍、`sync` 轻纱礼服、`billboard`、真人电影写实 `cyber`、无条纹关切 `error`）补全 100% 完整接地鞋履；默认常驻装升级为 **`coat` 黑衣风衣**，并配套重制与 `coat` 像素零位移锁定的 `talk.webp` 与 `blink.webp`。
- **自然互质眨眼、摸头眯眼与 4 角色像素锁定 `blink.webp`（全阵容 `69` 张 4K WebP）：**
  - 为 4 位有机角色（`joi`、`whale`、`pup`、`golden`）新增像素零位移 `blink.webp` 闭眼帧，并精细清理 `pup/idle.webp` 轮廓边缘灰边；通过 Metal 3.0 独立第三纹理槽位（`texBlink [[texture(2)]]` + `allowFallback: false`）与口型同步互不冲突地自然叠加。
  - 新增与呼吸周期互质的自然眨眼时钟（`3.2–6.8s` 快闭柔睁 + `18%` 双连眨）与摸头渐进暖意微笑眯眼（`warmth > 0.30`）。
- **Metal 3.0 `16×24` 一角一物理分区着色器与壁纸环境边缘光（`OasisDesktopPetMetal.swift`）：**
  - **蓝鲸娘（`whale`）**：独立尾鳍柔和摆波与头顶呆毛弹簧（UV 精准分区）。
  - **TARS（`tars`）**：四柱独立垂直液压机械错位（`u = 0.233..0.766`）、胸口常驻微型实时 OLED 遥测条与琥珀提示灯、红光 `ERR` 告警，以及 5 档幽默度真正驱动全套台词人格（`pet-quip-tars.ts`，`0% / 60% / 75% / 90% / 100%`）。
  - **石头 Rocky（`rocky`）**：火山岩刚体壳体微倾 + 五足交替压重（零橡胶拉伸），并在三连全绿或报错修复后主动发起「碰个拳」挑战邀请。
  - **小金毛（`golden`）**：比小白舒缓 25% 的深沉呼吸节律（`w=1.80`）+ 每专注 50 分钟端茶补水温润提醒。
  - **Ambient Rim Light**：4 邻域内部 Alpha 轮廓环境光（`5–9%`，预乘 Alpha 钳位零外晕），消除贴纸抠图感，自然融入深浅 macOS 壁纸。
- **0ms 按压触感、Force Touch 触控板震动、64pt 近场无感视线与 Edge Peek 2.0：**
  - `mouseDown` 当帧 0ms 实体按压形变 + `NSHapticFeedbackManager` 原生触控板震动（按压/吸附 `.alignment`、TARS 棘轮拨档与升级 `.levelChange`、碰拳与满温摸头 `.generic`）。
  - `64pt` 全穿透近场视线追踪（`PetPanel.constrainFrameRect` + 视觉边界贴边钳位 + C1 smoothstep 距离衰减），光标路过即自然轻转回望，停驻或离开后自动回落 **`0.0%` CPU/GPU**。
  - **Edge Peek 2.0**：靠边隐藏时叠加 `±9°` 歪头偷看视角；`waiting` / `error` / 长任务 `done`（`>= 20s`）自动探出提醒；点击气泡一键置前 Antigravity 并直达对应 `conversationId` 会话。
- **速度衰减材质微音效（Micro-Foley）、打字心流共鸣与零功耗好友串门彩蛋：**
  - 基于现有 `OasisAudioCompanion` 通过 MIDI 力度（`14..40`）实现克制的角色声学签名（绝不污染打字钢琴主音量，严格遵守静音/投屏/Zen 静默），新增 2 秒滑动心流节律追踪（`FlowCadenceTracker` + `PreInvocation` 轻跃），以及专注达标/五连胜触发的零功耗好友串门彩蛋（`duo` / `case` / `eva` / `r1` / `rain`）。
  - 剥离 Joi 全息 DOM/CSS 后 `stage-ui.js` 反向瘦身约 `5 KB`（`1264.3 KB <= 1280 KB`），全仓 TS 最高 `349 LOC`、Swift 最高 `1014 LOC`。

---

## 2.0.3 (2026-12-25)

## English

### 60–120fps ProMotion GPU Soft-Body Companion Engine & Silky Tactile Interactions
- **120fps Display-Synced Metal 3.0 Soft-Body Mesh (`OasisDesktopPetDisplayLink.swift` + `OasisDesktopPetMetal.swift` + `OasisDesktopPetCanvas.swift`):** Replaced choppy `12–24fps` CoreGraphics redraws with an inline MSL 3.0 `16×20` grounded soft-body mesh shader compiled asynchronously off the main thread (`0ms` first-frame stall) on universal `arm64 + x86_64`, paired with `NSView.displayLink` (macOS 14+ ProMotion `60–120Hz`) and `CVDisplayLink` (macOS 13) + Apple WWDC23 closed-form analytical `Spring1D` physics that pauses cleanly to **`0.0%` idle CPU/GPU** once settled.
- **Dynamic-Island GPU Glass Pill (`PetPillLayer`):** Moved speech/telemetry/market pills onto a dedicated `CALayer` anchored at `(0.5, 0.0)` with cached CoreText rasterization (`0` layouts/sec during motion), `CASpringAnimation` bloom-in, liquid content morph, and calm fade-out — eliminating 1-frame pop-in and abrupt vanishing.
- **Grounded, Delightful Interactions Replacing Rigid Pinball & Upside-Down Spins (`OasisDesktopPetPhysics.swift` + `OasisDesktopPetLife.swift`):**
  - Removed unprompted autonomous desktop sliding (`autoMiniStroll`), violent wall-to-wall pinball flings, and flat 360° upside-down JPEG flips.
  - Added **Shy Edge Peek-a-Boo** (drag onto outer left/right screen bezel or choose *Peek at Screen Edge* in context menu; glides out smoothly on hover/speech), **WWDC18 silky momentum coast** (`>= 650 pt/s`, exponential drag), **progressive warmth head-petting** (`warmthSpring` `0→1` aura + subtle head lean), **grounded 2.5D flourish** (anticipation dip + elastic hop + cosine perspective turn), **Bongo rhythm impulses**, and **calmer in-place idle micro-beats** (`12–19s`).
- **Joi VisionOS Optical Aesthetic Upgrade & 1950s `domestic` Removal (`OasisDesktopPetJoi.swift` + `companion-joi.ts`):**
  - Replaced Joi's chunky Emanator rectangle and opaque floating horizontal bars with a sleek brushed obsidian-titanium optical aperture ring, razor-thin luminous caustic lens, and featherlight volumetric fan across both macOS native and Studio WebUI.
  - Removed the clashing 1950s `domestic` yellow-dress outfit (`plugin/assets/pet/joi/domestic.webp`, now `65` curated 4K WebP sprites across 6 companions; Joi's `happy` mood now showcases *Holo Sync* and legacy `style: "domestic"` configs auto-migrate seamlessly to `"sync"`).

### Root-Cause Bug Fixes & Full-Stack Engineering Hardening
- **Fixed Invisible/Empty Desktop Pet Bug (`NaN` Euler Divergence):** Eliminated the `v2.0.2` explicit Euler spring (`gazeVx += ax * dt`) that diverged to `NaN` on >117ms timer delays and permanently poisoned the CoreGraphics CTM, leaving only Joi's Emanator puck visible. Added unconditionally stable closed-form `Spring1D` + defensive `isFinite` guards across Swift physics, Metal uniforms, and CG renderers.
- **Zero-Sleep-Defeat Ambient Protocol & Daemon Hardening (`pet-mind.ts`, `pet-mind-helpers.ts`, `desktop-pet-sync.ts`):** Tagged spontaneous/market daemon ticks `passive: true` so Swift drops them when sleeping/occluded/away; prevented `bondUp` level-up dances from being stomped by trailing `onPoke` events; bounded `highCtxArmed <= 64`; raised respawn reset backoff (`15s → 5m`); split `pet-mind-helpers.ts` for clean `<350 LOC` headroom.
- **Studio WebUI & CI/Release Hardening:** Fixed `tests/desktop-pet.test.mjs:607` CI/Release Linux/Windows unmount flake (`ReferenceError: document is not defined`), added `requestAnimationFrame` hover throttling, stable `<img key="cur">` (zero morph flicker), smooth hover-leave & lip-sync CSS transitions, non-evicting particle capping, Swift `<= 1200 LOC` hygiene gate (`scripts/check-hygiene.mjs`), and `nearestScreen` multi-display + per-field local override guards.

## 简体中文

### 60–120fps ProMotion GPU 软体桌宠引擎与丝滑物理交互
- **120fps 屏幕同步 Metal 3.0 软体网格渲染（`OasisDesktopPetDisplayLink.swift` + `OasisDesktopPetMetal.swift` + `OasisDesktopPetCanvas.swift`）：** 彻底告别 `12–24fps` 卡顿重绘！采用异步离主线程编译（首帧 `0ms` 阻塞）的内联 MSL 3.0 `16×20` 接地软体网格着色器（通用 `arm64 + x86_64`），结合 `NSView.displayLink`（macOS 14+ `60–120Hz` ProMotion）/`CVDisplayLink`（macOS 13）与 Apple WWDC23 解析闭式 `Spring1D` 阻尼弹簧，实现自然胸腔呼吸、二级发丝/头耳摆动滞后、2.5D 鼠标微透视与 GPU 双纹理无痕融合（口型同步与全息扫描切装），静置后自动彻底停帧至 **`0.0%` CPU/GPU**。
- **灵动岛级 GPU 毛玻璃气泡（`PetPillLayer`）：** 将台词/遥测/行情胶囊迁入独立 `CALayer`（锚点锁在尖角 `(0.5, 0.0)`），文字光栅化结果按内容缓存（动画期间 `0` 次 CoreText 排版），配合 `CASpringAnimation` 弹性展开、内容丝滑过渡与柔和淡出，彻底消除「突然闪现/突然消失」的生硬割裂感。
- **全面重构桌面互动：更克制、更灵动、告别满屏乱飞与倒转翻转（`OasisDesktopPetPhysics.swift` + `OasisDesktopPetLife.swift`）：**
  - 移除未经触发的自动桌面漂移（`autoMiniStroll`）、暴力碰壁弹球投掷与生硬的平面 360° 倒头旋转。
  - 新增 **靠边探头（Shy Edge Peek-a-Boo）**（拖到屏幕左右边缘或右键开启，悬停/说话时丝滑探出）、**WWDC18 丝滑惯性轻滑**（指数衰减零弹墙）、**渐进暖意摸头（`warmthSpring` `0→1` 柔光与轻蹭）**、**接地 2.5D 元气轻跃**、**敲击同步脉冲**与更舒缓的原地微动作节拍（`12–19s`）。
- **Joi 2026 光学美学升级 & 移除 1950s 复古洋装（`OasisDesktopPetJoi.swift` + `companion-joi.ts`）：**
  - 全面重绘 Joi 底座：以纤薄阳极钛黑光学环 + 蓝宝石焦散微光透镜 + 柔和低位光幕取代厚重卡通底座与浮空横线（macOS 与 Studio WebUI 同步升级）。
  - 移除与赛博全息审美不协调的 1950s 黄色洋装（`domestic.webp`，全阵容精炼为 **65 张 4K WebP**；Joi 开心态默认切为「霓虹同频 `sync`」，旧配置 `style: "domestic"` 自动无感迁移至 `"sync"`）。

### 根因级 Bug 修复与全栈工程加固
- **彻底根治「只剩空底座、人物消失」严重 Bug（欧拉积分 `NaN` 发散）：** 精准定位 `v2.0.2` 显式欧拉弹簧在主线程定时器延迟 >117ms 时发散为 `NaN` 并永久污染 CoreGraphics 变换矩阵的根因；现已全线切换为数学无条件稳定的闭式解析 `Spring1D`，并在 Swift 物理、Metal Uniform 与 CG 渲染路径全部叠加 `isFinite` 熔断护栏。
- **零唤醒打扰协议与后台加固（`pet-mind.ts`、`pet-mind-helpers.ts`、`desktop-pet-sync.ts`）：** 随机闲聊与行情播报统一标记 `passive: true`，桌宠休眠/被遮挡/离席时静默忽略绝不打断 `0%` 休眠；修复升级庆祝舞被紧随的 `onPoke` 覆盖问题；限制 `highCtxArmed <= 64`、将异常重启退避拉长至 5 分钟并拆分 `pet-mind-helpers.ts`。
- **Studio UI 与 CI/Release 工程加固：** 修复 `tests/desktop-pet.test.mjs:607` 在 Linux/Windows CI 出现的卸载竞态报错（`ReferenceError: document is not defined`）；为 WebUI 补齐 `requestAnimationFrame` 悬停节流、稳定 `<img key="cur">` 零闪烁切装、丝滑离开过渡与口型缓动；卫生检查脚本新增 Swift 单文件 `<= 1200 LOC` 硬门禁，全面补齐多屏 `nearestScreen` 与按字段局部锁防抖。

---

## 2.0.2 (2026-12-25)

## English

### Full Oasis (`/oasis`) Companion Rendering Fix & Full-Stack Self-Audit
- **Fixed Broken Companion Images & Play Buttons in Full Oasis (`/oasis`) (`F1`):** Added `isRpcTransport` to `StudioTransport`, tagged `StageRpcTransport` with `isRpcTransport: true`, and updated `pet-card-helpers.ts`, `pet-tricks-studio.ts`, and `DesktopPetCard.tsx` to read `useStudioApi()` from `StudioTransportContext` instead of the module-level HTTP `studioApi`. Full Oasis inside Antigravity now resolves all 6 companion thumbnails, hero poses, and play events cleanly over `studio.getPetArt` / `pet.event` CDP-RPC with zero broken `/pet-art/` image requests.
- **Full-Stack Audit Hardening (`F2`–`F6`, `L1`):**
  - Guarded relative pack preview URLs on RPC transport (`AtelierPacksCard.tsx`).
  - Preserved `saveCustomCss` display names, prevented partial `updateAccountConfig` edits from clobbering `autoSwitchEnabled` while retaining `accounts.setAutoSwitch`, forwarded real PrismPet import counts, and rejected `:0` port preview URLs in `StageRpcTransport` & `preview.localHtmlRegister`.
  - Synced enabled rules packs consistently across `packs.reload`, `packs.create`, `packs.toggle`, and `packs.delete` so disabled rules packs stay disabled.
  - Extended lossless browser catalog compression (`scripts/browser-catalogs.mjs`) with bit-exact roundtrip verification, reclaiming `~18 KB` from `stage-ui.js` (`1269 KB <= 1280 KB`).

### Real Lip-Sync Speaking Animation Across All 6 Companions (`66` 4K WebP Sprites)
- **6 Pixel-Locked Speaking Frames (`plugin/assets/pet/{pup,golden,whale,rocky,joi,tars}/talk.webp`):** Added a dedicated speaking frame for every companion with `0.00px` body registration error (verified over 3 rounds of visual QA, `9.4–9.8/10`):
  - **Maltese (`pup`) & Golden (`golden`):** Open rosy Moonlab chibi mouth + tongue tucked naturally beneath the preserved `:3` upper lip.
  - **Blue Whale Girl (`whale`):** Seamless tapered closed-mouth anime smile (inverted lip-sync polarity against her open-smile `idle` sprite for crisp Live2D open/close speech).
  - **Joi (`joi`):** Natural softly parted lips with painterly lip catchlight and zero face distortion.
  - **Rocky (`rocky`):** Recessed molten-gold Eridian acoustic glow across all 3 carapace vent rows (`21` individual ports) + floating harmonic wave arcs.
  - **TARS (`tars`):** Sleek 11-bar micro-segmented Interstellar cyan OLED speech waveform behind authentic diagonal glass reflection + lit amber Cue Light.
- **Syllable-Cadenced Lip-Sync Engine (`pet-lip-sync.ts` + `OasisDesktopPetSpeech.swift`):** Synchronizes mouth articulation, rhythmic speaking head nods, and character-specific voice FX (TARS live 5-bar OLED EQ, Rocky acoustic arcs, Joi Emanator carrier rings, Whale voice bubbles, Pup/Golden comic accents) across macOS floating `NSPanel`, Studio WebUI, and Composer Stage — cleanly pausing on punctuation and respecting non-default costumes.

### Living Idle Body Language & Lively Spontaneous Dialogue (`chat` Trigger)
- **Adaptive Zero-Idle-CPU Living Engine (`OasisDesktopPetLife.swift`):** Eliminated the static-standing idle feel with a 3-tier adaptive life loop: calm `12fps` breathing & spring hover gaze (`45s`), then `0fps` event-driven idle micro-beats every `5.5–9.2s` spanning **16 character-unique body-language gestures** (ear perks, tail wags, whale fin/bubble breaths, Rocky carapace checks & antenna waves, Joi holo-shimmer breeze & poses, TARS Cue Light winks & OLED scans, plus rare safe out-and-back mini-strolls), dropping automatically to `0.0%` CPU sleep after `300s` idle (`90s` Low Power Mode, `180s` user away, occluded window, or screen mirroring).
- **Reliable Spontaneous Quips & Interactive `Chat` Action:** Decoupled hook speech cooldowns from spontaneous banter (`28–42s` initial idle beat, `55–95s` idle / `75–120s` active), enabled spontaneous thoughts during `reading` mood, extended readability to `4.8s`, and added a first-class **`chat` (`💬 聊一句` / `💬 Chat`)** action across Studio WebUI (clickable speech bubble + Chat chip), macOS Right-Click menu, `POST /api/pet/event`, `pet.event` RPC, and `agy-oasis pet chat`.

## 简体中文

### 修复 Full Oasis（`/oasis`）伴侣裂图 & 全栈深度自查加固
- **修复 Full Oasis（`/oasis`）伴侣缩略图与主预览裂图（`F1`）：** 在 `StudioTransport` 显式标记 `isRpcTransport`，让 `pet-card-helpers.ts`、`pet-tricks-studio.ts` 与 `DesktopPetCard.tsx` 统一从 `StudioTransportContext` 读取当前传输层；在 Antigravity 宿主内打开 Full Oasis 时，全部 6 位伴侣头像、多姿态展台与互动按钮均通过 `studio.getPetArt` / `pet.event` CDP-RPC 正常加载与触发，彻底告别 `/pet-art/` 相对路径裂图。
- **全栈审计修补（`F2`–`F6`、`L1`）：** 保护 RPC 模式下扩展包相对预览图路径；补齐 `saveCustomCss` 名称透传、修复 `updateAccountConfig` 局部保存覆盖开关、透传 PrismPet 真实导入计数、拦截 `:0` 端口本地 HTML 预览地址；统一 `packs.reload`/`create`/`toggle`/`delete` 规则包启用状态同步，防止已禁用规则复活；扩展无损词典压缩（`scripts/browser-catalogs.mjs`）并内建逐字节往返校验，为 `stage-ui.js` 释放约 `18 KB` 体积余量。

### 全 6 位桌面伴侣「说话嘴巴会动」真实口型同步（全套升级至 `66` 张 4K WebP）
- **6 张零位移口型/发声帧（`plugin/assets/pet/*/talk.webp`）：** 经 3 轮高清像素级视觉验收（`9.4–9.8/10`），零身体偏移、零拼接缝：
  - **小白（`pup`）与小金毛（`golden`）：** 完整保留原版韩国 Moonlab `:3` 上唇线条，下方自然张开粉嫩小嘴与小舌头，无闪烁腮红。
  - **DeepSeek 蓝鲸娘（`whale`）：** 精准贴合上唇平面的细尖闭合微笑帧（与自带微笑张嘴的 `idle` 帧采用反向极性切换，实现丝滑 Live2D 说话开合）。
  - **Joi（`joi`）：** 自然轻启红唇与柔光高光，保留全部瓷肌写实质感。
  - **石头 Rocky（`rocky`）：** 全身左/中/右三列共 `21` 枚火山岩深凹气孔透出熔金琥珀声波微光，并伴随厄里迪亚音符弧线。
  - **TARS（`tars`）：** 原生斜角玻璃反光下的 11 柱细格《星际穿越》军工青色 OLED 声波屏 + 暖琥珀提示灯实时点亮。
- **音节节奏口型同步引擎（`pet-lip-sync.ts` + `OasisDesktopPetSpeech.swift`）：** 按中英文字符与标点停顿自动驱动口型开合、说话微点头与各角色专属发声特效，横跨 macOS 悬浮桌宠、Studio 展台与输入框舞台全端一致，换装皮肤时智能保真不串帧。

### 告别站桩！自适应零耗电肢体语言引擎 & 灵动随机台词 + `Chat` 闲聊
- **三层自适应生命节律引擎（`OasisDesktopPetLife.swift`）：** 彻底解决待机“一动不动”的问题——活跃期 `12fps` 自然呼吸与鼠标悬停视线轻追（`45s`）；随后转入 `0fps` 定时微动作节拍（每 `5.5–9.2s` 唤醒一次），囊括 **16 种角色专属肢体语言**（抖耳摇尾、鲸鱼摆尾吐泡、Rocky 检视甲壳与挥爪、Joi 全息流光微风、TARS 眨提示灯与扫屏、以及偶尔原地往返小踱步），静置 `300s` / 低电量 `90s` / 离席 `180s` / 遮挡或投屏时自动沉睡回 `0.0%` CPU。
- **随机台词彻底复活 + 新增「聊一句（`chat`）」入口：** 解耦 Hook 播报与闲聊冷却（首个闲聊 `28–42s` 即可自然冒出，待机 `55–95s`、活跃 `75–120s` 稳定触发），开放 `reading` 态随口聊，气泡停留延长至 `4.8s`；Studio 展台新增可点击气泡与 **`💬 聊一句`** 按钮，macOS 右键菜单与 CLI 同步支持 **`agy-oasis pet chat`**。

---

## 2.0.1 (2026-12-25)

## English

### Interactive Playfulness, 6 Signature Toys & Full-Body Optical Sizing
- **6 Distinct Signature Toys (`OasisDesktopPetTricks.swift` + Studio WebUI Parity):**
  - **TARS (`tars`):** Tactile 5-step **Humor Dial** (`0% → 60% → 75% → 90% → 100%`) with glowing 4-bar micro-OLED gauge, pulsing amber Cue Light, and `100%` Endurance pinwheel flourish.
  - **Rocky (`rocky`):** Interactive **3.5s Fist-My-Bump (`👊`)** sonar challenge — tap the companion while the golden ring pulses to land a green shockwave burst, Xenonite cameo, and Eridian chord!
  - **Blue Whale Girl (`whale`):** Blowhole bubble fountain + steaming white rice feast (`🫧🍚`) with splashdown & plushie/R1 cameo.
  - **Joi (`joi`):** Face-safe rooftop neon rain curtain + non-mutating 2-step hologram runway showcase.
  - **Maltese (`pup`) & Golden (`golden`):** Ballistic dog-bone fetch with lateral zoomie dash (`pup`) and bouncing tennis ball catch + Besties Duo huddle (`golden`).
- **4-Beat Celebration Dance (`dance`), Multi-Zone Tactile Clicks, Scroll Gestures & Session Bond (`Lv.1..Lv.5`):**
  - Added character-unique 4-beat `dance` choreography (Studio `♪ Dance` chip, Right-Click menu, `agy-oasis pet dance`, and automatic celebration on 3× streaks, error recovery, focus milestones, and bond level-ups).
  - Added top-head pat (`headPat`), bottom-belly tickle (`bellyTickle`), fixed native macOS hover head-rubbing, added inertia-filtered macOS scroll-wheel gestures (zero focus stealing), and a non-punitive in-memory Session Bond (`♥ Lv.1..Lv.5`).
  - Upgraded the Composer Stage with solo double-click signature tricks, head/belly clicks, hover head-rubs, completion-streak dances, and error startles.
- **New `XL` Size Tier & Optical Scale Compensation for Full-Body Companions (`joi` & `whale`):**
  - Added `xl` (`176pt` base) across Protocol (`sm | md | lg | xl`), macOS `NSPanel`, Right-Click menu, Studio UI, CLI, and all 13 locales.
  - Applied **optical height compensation** for slender full-body humanoid silhouettes (**Joi `1.34×`** up to `234pt` with slimmed click-through side hit-rect; **Blue Whale Girl `1.22×`** up to `214pt`) so 4K facial expressions and outfits read crisply on Retina displays without enlarging compact chibis (`pup` / `golden` / `rocky` / `tars`), plus proportional Studio hero preview sizing (`162px` / `146px` / `124px`).

### Seamless Desktop Companion Market Ticker & Rich In-Character Random Quips
- **Unified Glass Market Ticker (Default OFF + Stealth Price-Only Mode):**
  - Opt-in `desktopPet.showMarketTicker` (default `false`) renders live stock/A-share/HK/crypto quotes directly inside the companion's existing floating glass micro-pill (`Speech > Hover Telemetry > Ambient Market`, zero extra boxes, `0.0%` idle CPU) with locale-aware CN red-up/green-down vs EN green-up/red-down tinting.
  - Optional `desktopPet.marketPriceOnly` (default `false`, accessible in Studio, Right-Click `Market Ticker`, and `agy-oasis pet --market --price-only`) hides symbol labels, currency signs, and percentage deltas — leaving only calm tabular prices + a single `5pt` directional dot.
  - Decoupled market polling so enabling the desktop pet ticker fetches quotes without turning on the composer footer ticker.
- **Rich In-Character Spontaneous & Market-Aware Dialogue (`pet-quip-spontaneous.ts`):**
  - Expanded all 6 companions to **20 unique bilingual spontaneous quips each** (`96` new EN+ZH pairs) with lively idle (`3–5 min`) and active (`4.5–7 min`) pacing, plus **90 market-regime lines** (`marketUp` / `marketDown` / `marketCalm` with big-move fast-track and strict Zen silence) housed daemon-side at `0 KB` browser cost.

### Comprehensive v2.0.0 Self-Audit & Reliability Fixes (21 Verified Fixes)
- **Windows CI Warm-Snapshot Regression (`CI-0`):** Raised `pet-assets.ts` `fileCache` cap `64 → 192`, added `2s` TTL `snapshotAssetCache`, cached `resolveAssetsDir`, and eliminated redundant `getConfig()` calls inside warm `buildStudioSnapshot()` (guaranteed `1` call/snapshot, `< 2ms` median).
- **Full Oasis CDP-RPC & Native Fixes:** Wired typed `pet.event` RPC so Studio play buttons work over CDP-RPC (`Full Oasis /oasis`) as well as HTTP; fixed double-click vs triple-click timer race; fixed `chimeOnly` double-speech; fixed explicit base style locking (`sailor` / `basalt` / `tars`); fixed multi-display `chase` teleport & top-edge clamping; fixed custom single-pose `pet-art/<char>/<pose>` preserving sibling bundled poses; centralized anchor `x/y` clearing & incompatible `style` reset in `SettingsStore`; fixed CLI `stroll`/`chase`/`trick`/`dance` human output & HTTP `400` validation; fixed `sensory.screenMirrored` & per-Hub `sentVectorPoseByTm` cache isolation; fixed `pawTimer` stale closure; and fixed `useResolvedPetPoses` flash on character switch.

## 简体中文

### 桌面伴侣趣味互动全面升级、六大招牌互动道具与全身形象光学尺寸适配
- **六大专属招牌互动道具（macOS 原生 `OasisDesktopPetTricks.swift` + Studio 展台全同步）：**
  - **TARS（`tars`）：** 5 档 **幽默度旋钮（Humor Dial）**（`0% → 60% → 75% → 90% → 100%`），顶部 4 格微距 OLED 能量条与暖琥珀提示灯实时联动，拨至 `100%` 触发永恒号风车起飞。
  - **石头 Rocky（`rocky`）：** **3.5 秒交互式「碰个拳！」挑战（`👊`）**——金色声呐环脉动期间轻点 Rocky 即可成功接拳，爆发翠绿声波震荡、氙石晶甲彩蛋与厄里迪亚和弦。
  - **DeepSeek 蓝鲸娘（`whale`）：** 鲸鱼气孔泡泡喷泉 + 热腾腾白米饭干饭盛宴（`🫧🍚`），伴随飞溅水花与大肥鱼本体 / R1 星光披风彩蛋。
  - **Joi（`joi`）：** 避脸霓虹雨幕 + 两段式无副作用全息走秀切装。
  - **小白（`pup`）与小金毛（`golden`）：** 抛物线小骨头冲刺叼回（`pup`）与弹跳网球稳稳接球 + 双狗贴贴彩蛋（`golden`）。
- **四拍欢庆舞（`dance`）、多区触感点击、滚轮手势与会话亲密度（`Lv.1..Lv.5`）：**
  - 新增 6 位角色专属四拍欢庆舞（支持 Studio `♪ 跳舞` 按钮、右键菜单、`agy-oasis pet dance`，以及三连胜、报错修复、专注达标与亲密度升级时自动欢庆）。
  - 区分摸头（`headPat`）与挠肚皮（`bellyTickle`），修复 macOS 原生悬停摸头揉搓，新增带惯性过滤的滚轮手势（绝不抢焦点）与非惩罚性内存会话亲密度（`♥ Lv.1..Lv.5`）。
  - 输入框舞台同步支持双击绝技、摸头/挠肚皮、悬停揉头、连胜欢庆舞与报错惊跳。
- **全新 `XL（特大）` 型号 + 全身形象光学放大补偿（`joi` 与 `whale`）：**
  - 全链路新增 **`xl`（特大）** 尺寸档位（覆盖协议、macOS 原生 `NSPanel`、右键菜单、Studio 设置面板、CLI `agy-oasis pet size xl` 与全部 13 国语言）。
  - 针对修长全身形象加入 **Retina 光学高度补偿**：**Joi 自动 `1.34×`**（`XL` 可达 `234pt`，同步收窄两侧透明点击区实现无感穿透）与 **蓝鲸娘自动 `1.22×`**（`XL` 可达 `214pt`），让 4K 面部表情与服饰细节一目了然，同时保持小白 / 小金毛 / Rocky / TARS 尺寸克制平衡；Studio 预览展台同步采用 `162px / 146px / 124px` 光学比例。

### 桌面伴侣无感融合实时行情与拟真随机台词库
- **浑然一体的毛玻璃桌面行情（默认关闭 + 极简「仅显示价格」隐私模式）：**
  - 勾选 **桌面行情**（`desktopPet.showMarketTicker`，默认 `false`）后，实时股票 / A 股 / 港股 / 加密货币行情将直接融入伴侣原有的悬浮毛玻璃微胶囊中（严格遵循 **台词 > 悬停遥测 > 桌面行情** 单一承载优先级，零多余边框、静置 `0.0%` CPU），自动适配中文红涨绿跌与英文绿涨红跌。
  - 可选开启 **仅显示价格**（`desktopPet.marketPriceOnly`，默认 `false`，支持 Studio、右键「桌面行情」子菜单与 `agy-oasis pet --market --price-only`），彻底隐藏标的名称、货币符号与涨跌幅，仅留静谧等宽数字与一枚 `5pt` 微点。
  - 行情拉取与底部状态栏彻底解耦，仅开桌宠行情不会擅自打开输入框底部行情条。
- **贴合人设的随机自言自语与行情随口聊（`pet-quip-spontaneous.ts`）：**
  - 为全部 6 位伴侣扩充至 **每人 20 条不重样中英双语随机台词**（新增 96 组），闲置 `3–5 分钟`、工作中 `4.5–7 分钟` 灵动低噪冒出；开启桌面行情后更解锁 **90 组行情状态台词**（涨 / 跌 / 横盘三态 + 大幅波动即时提醒，Zen 模式严格静默），全量置于后台进程，**浏览器包零字节增量**。

### 全栈深度自查与 21 项鲁棒性修复
- **修复 Windows CI 热快照耗时回归（`CI-0`）：** 将 `pet-assets.ts` 缓存上限提升至 `192`、增加 `2s` 快照资产清单缓存并缓存资产目录路径；消除 `buildStudioSnapshot()` 内部多余的 `getConfig()` 调用（严格保证每次热快照仅 `1` 次读取、中位耗时 `< 2ms`）。
- **全链路修补：** 打通 Full Oasis（`/oasis`）CDP-RPC `pet.event` 通道；修复双击与三击定时竞争、修复 `chimeOnly` 重复弹窗气泡、修复显式基础造型锁定（`sailor` / `basalt` / `tars`）、修复多屏 `chase` 瞬移与顶边越界、修复用户单姿态覆盖丢失内置同级姿态（`#19`）、在 `SettingsStore` 统一清理非 custom 锚点坐标并重置不兼容造型、补齐 CLI 动作人文输出与 HTTP `400` 校验、修复 `sensory.screenMirrored` 与多 Hub 姿态缓存隔离、修复 `pawTimer` 闭包与角色切换闪烁。

---

## 2.0.0 (2026-12-25)

## English

### Living Companions Major Release — 6 Multi-Pose Companions (`60` 4K-Mastered WebP Sprites)
- **New Companion — DeepSeek Blue Whale Girl (`whale` · 蓝鲸娘 / 蓝色大肥鱼):** Brings the Chinese AI community's beloved anthropomorphized DeepSeek blue whale girl (`#4D6BFE` sapphire blue, white sailor collar, whale dorsal-fin ahoge, expressive navy-and-white whale tail, chubby smiling whale plushie buddy, steaming white rice celebration bowl, `<think>` ripples, and iconic *"Server busy, try again!"* comedy sweatdrop) across **10 poses & switchable skins** (*DeepSeek Sailor*, *Cozy Whale Hoodie*, *R1 Starlight Sage*, and *Chubby Whale Mascot* `plush` form!), paired with an aquatic Lydian chime (`E4–B4–F#5` + `B5`) and glossy glass bubble particles.
- **New Companion — TARS (`tars` · *Interstellar*):** Precision-machined Braun / Teenage Engineering brushed-titanium 4-slab articulated tactical monolith robot with glowing micro-OLED telemetry, pulsing amber **Cue Light**, **9 poses & chassis skins** (*Brushed Titanium TARS*, *Matte Graphite CASE*, and *Endurance Ceramic White EVA*), and an *Interstellar*-inspired quartal organ chord (`A4–D5–A5` + `E6`).
- **Upgraded Existing 4 Companions & Symmetrical `3×2` Roster:**
  - **Rocky (*Project Hail Mary*):** Added a dedicated **`waiting` ("Fist my bump!")** pose plus 2 switchable suits (**`xenonite`** translucent amber-gold crystal armor and **`eva`** high-contrast Hail Mary radiation-weave EVA suit), unlocking style switches & **✦ Surprise** for Rocky (9 poses total).
  - **Maltese (`pup`) & Golden (`golden`):** 12 official Moonlab poses & costumes each with distinct 4-beat zoomie trot vs bounding lope gaits.
  - **Joi (*Blade Runner 2049*):** 8 full-body porcelain-lit holographic personas (*Billboard*, *Cyber Neon*, *PVC Raincoat*, *Noir Cheongsam*, *1950s Housewife*, *Spinner Coat*, *Holo Sync*, *Emanator Freeze*) with persona-tinted volumetric beams.
  - **Symmetrical Roster Grid:** Upgraded `.oasis-pet-roster` to an orphan-free `3×2` grid on wide viewports and `2×3` on narrow sidebars.

### Bounded Zero-Idle-CPU Playful Locomotion & Tactile Physics
- **Desktop Stroll (`stroll`, 3.8s bounded):** Character-authentic edge patrol across `NSScreen.visibleFrame` (Pup trot, Golden lope, Whale buoyant wave swim, Rocky 5-claw scuttle, Joi frictionless glide, TARS Endurance pinwheel rotary step) with trail particles, edge turnaround, and `persistDragOrigin` settle back to `0.0%` idle CPU.
- **Playful Cursor Chase (`chase`, 5.5s bounded):** Sets `panel.ignoresMouseEvents = true` for the duration (never blocks clicks), samples `NSEvent.mouseLocation` strictly inside the active 24fps tick (zero global monitors), chases with damped spring steering, bursts 7 prism particles on catch within `48pt`, and restores clickability cleanly.
- **Polymorphic Signature Tricks (`trick`), Multi-Zone Clicks & Bongo Sync:** Triple-click, 5-tap combo, Right-Click `✦ Quick Play`, Studio pills, or `agy-oasis pet stroll|chase|trick` unleash character-specific tricks (Whale tidal breach + white rice bowl catch, TARS Humor Dial `100%` + pinwheel, Joi 3-step Hologram Runway, Rocky Amaze! spin, Pup/Golden fetch). Added top-38% head-pat vs bottom-62% boop feedback and push-driven `0.28s` Bongo rhythm bounces on tool activity (`0.0%` idle CPU).
- **Sentient Coding-Flow Dialogue (`pet-mind.ts`):** Added 3x/5x/10x task-completion combo streaks, rapid tool-burst coding-flow cheers (`>=5` calls in 12s), and full 25-category bilingual quip banks for all 6 companions across 13 locales.

### Architecture, Packaging & Hygiene Hardening
- **Balanced-Brace CSS Minifier (`scripts/build.mjs`):** Reclaimed `~18 KB` from `stage-ui.js` while keeping full Zero-Zod browser purity (`stage-ui.js < 1280 KB`, `studio-ui.js < 960 KB`).
- **Swift Native Modularization:** Extracted `OasisDesktopPetLayout.swift` and added `OasisDesktopPetTarsWhale.swift` (`OasisDesktopPet.swift` reduced `1194 → 1069 LOC <= 1200`), compiled cleanly as universal `arm64 + x86_64` with `-warnings-as-errors`.
- **Authenticated Live Play Bridge:** Routed Studio WebUI `/api/pet/event` play triggers through `postApi()` (`X-Sidecar-Token` / `window.sidecar.fetch`) and expanded `package-macos.mjs` & `preview-studio.mjs` to bundle all 60 sprites cleanly.

## 简体中文

### v2.0.0 「灵动纪元」大版本发布 — 六大高清多姿态桌面伴侣（全套 `60` 张 4K 母版 WebP）
- **全新伴侣 · DeepSeek 蓝鲸娘 / 蓝色大肥鱼（`whale`）：** 还原中文 AI 社区人气拟人形象——标志性 DeepSeek `#4D6BFE` 电光蓝与白水手领、鲸鱼背鳍呆毛、灵动大鲸尾、怀抱「小肥鱼」公仔、干饭庆祝**白米饭**、`<think>` 深海星光涟漪与经典「服务器繁忙，请稍后再试」流汗喜剧态；共 **10 款姿态与皮肤**（深海蓝白水手服 / 软糯鲸鱼连帽衫 / R1 星光推理披风 / **蓝色大肥鱼本体** `plush`），配深海利底亚水琴和弦与晶莹玻璃泡泡粒子。
- **全新伴侣 · TARS（`tars` · 《星际穿越》）：** Braun / Teenage Engineering 精密工业风拉丝钛金四柱可动方块机甲，内置微距 OLED 遥测屏与暖琥珀色 **笑话提示灯（Cue Light）**，共 **9 款姿态与涂装**（拉丝钛金 TARS / 哑光石墨 CASE / 永恒号陶瓷白 EVA），配《星际穿越》四度管风琴和弦。
- **原有四款伴侣进阶 + 对称 `3×2` 阵容：**
  - **石头 Rocky（《挽救计划》）：** 新增专属 **`waiting` 碰拳态（Fist my bump!）** 及 **琥珀氙石晶甲（`xenonite`）**、**圣母号深空 EVA（`eva`）** 两款换装涂装（升级为 9 态，解锁换装胶囊与随机盲盒）。
  - **小白（`pup`）与小金毛（`golden`）：** 各自 12 款正版官方姿态与皮肤，区分轻快碎步小跑与弹性大步跃步。
  - **Joi（《银翼杀手 2049》）：** 8 款全身瓷肌全息形象 + 随造型动态变色的立体投影光锥。
  - **对称阵容网格：** 桌面端 `.oasis-pet-roster` 升级为 `3×2`、窄侧栏 `2×3` 无孤立卡片对称网格。

### 零空闲 CPU 桌面巡逻、趣味追光标与多区触感物理
- **桌面漫步巡逻（`stroll`，限时 `3.8s`）：** 各伴侣沿屏幕可见区域边界展现专属步态（小白碎步、小金毛跃步、蓝鲸娘浮游波浪吐泡泡、Rocky 五爪疾行、Joi 无摩擦悬浮滑行、TARS 永恒号风车滚转），触边自然折返，结束自动吸附落位并恢复 **`0.0%` 空闲 CPU**。
- **趣味追光标小游戏（`chase`，限时 `5.5s`）：** 追逐期间自动设置 `panel.ignoresMouseEvents = true` 绝不拦截开发者任何点击；仅在活跃 24fps 帧内采样光标位置（零全局事件监听），阻尼弹簧追击并在 `48pt` 内捕获爆发 7 枚棱镜庆贺粒子，结束后立即恢复可点击状态。
- **招牌绝技（`trick`）、多区域点击反馈与 Bongo 节拍律动：** 支持三连击、五连点自动绝技、右键 `✦ 快速互动`、Studio 展台按钮及 `agy-oasis pet stroll|chase|trick` 触发专属绝技（蓝鲸娘跃浪接白米饭、TARS 幽默度 100% 闪灯风车、Joi 三连全息走秀、Rocky 氙石旋转、小狗抛接零食）；新增顶部 38% 轻抚摸头与底部 62% 俏皮戳戳分区反馈，以及工具调用驱动的 `0.28s` 节拍微弹。
- **拟真编码心流大脑（`pet-mind.ts`）：** 新增 3/5/10 连续通关连胜欢呼、高频工具链心流喝彩与全部 6 位伴侣 25 类双语台词库及 13 国语言完整词条。

### 工程架构、打包与规范加固
- **括号平衡 CSS 压缩器（`scripts/build.mjs`）：** 为 `stage-ui.js` 回收约 `18 KB` 空间并坚守浏览器零 Zod 纯净门禁（`stage-ui.js < 1280 KB`、`studio-ui.js < 960 KB`）。
- **macOS Swift 模块化：** 拆分 `OasisDesktopPetLayout.swift` 与 `OasisDesktopPetTarsWhale.swift`（`OasisDesktopPet.swift` 降至 `1069 LOC <= 1200`），通过 `arm64 + x86_64` 通用架构 `-warnings-as-errors` 零告警编译与 UDS 冒烟测试。
- **鉴权互动与完整打包：** Studio 展台活体互动接入 `postApi()` 鉴权通道，`package-macos.mjs` 与 `preview-studio.mjs` 完整纳入全部 60 张精灵资源。

---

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
