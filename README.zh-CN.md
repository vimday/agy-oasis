# Oasis (`agy-oasis`)

<p align="center"><img src="./plugin/assets/logo.svg" width="92" height="92" alt="Oasis 标志" /></p>

**[English](./README.md)** · **[简体中文](./README.zh-CN.md)** · **[更新日志](./CHANGELOG.md)**

> **Oasis System for Antigravity** — 面向 **Antigravity Desktop App** 与 **`agy` CLI** 的原生零空转一体化插件系统：融合严格只读的双端遥测、无侵入原生亮暗主题与 7 套 OKLCH 预设、支持中文输入法的 10 首逐键名曲钢琴与互动舞台、全局 `/oasis` 指挥中心与全套工程效率工具。

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](./LICENSE)
[![Node >= 22.13](https://img.shields.io/badge/Node-%3E%3D22.13-339933.svg)](https://nodejs.org/)
[![Antigravity Plugin](https://img.shields.io/badge/Antigravity-Native%20Plugin-4FD1B8.svg)](./plugin/plugin.json)

---

## 设计哲学与零空转架构

**Refined Living Desk Instrument（静谧桌面精密仪器）** — 默认克制不打扰，按需展开精密遥测、逐键钢琴演奏与工程套件：

- **默认无侵入原生体验**：出厂默认 `applyToHost: false`、`translateHostUi: false`、`locale: 'auto'`，自动跟随 Antigravity 当前渲染的深浅色极性与界面语言，不强行覆盖宿主样式与文案。
- **严格零空转预算（Zero-Idle）**：所有 Canvas / WebGL1 / SVG 动效在静止、失焦或隐藏后自动停帧至 **`0 fps`**；侧边栏光束采用纯 CSS GPU 合成（`0` JS `rAF` 循环）；WebAudio 静音 `3.0s` 自动 `suspend()`，可选 macOS CoreAudio 原生大钢琴采样器静音 `3.2s` 自动 `pause()`（空闲 `0.0%` CPU）。
- **100% 官方原生插件面**：基于 Antigravity 6 大生命周期 Hooks、Sidecar Aux 面板与 Thin Stdio MCP Bridge（含 `ui://oasis/card.html` 内联 MCP App 卡片），绝不修改 `app.asar` 或读写 `~/.gemini/config/config.json`。

---

## 核心特性

### 1. 三档渐进场景预设（`Zen` / `Studio` / `Stage`）

| 预设 | 定位 | 舞台与视觉 | 声学与交互 | 遥测与工作流 |
| :--- | :--- | :--- | :--- | :--- |
| **`zen`** *(默认)* | 极简专注桌面 | 继承原生深浅极性 + 细微上下文弧 + 静谧仪器核心 | 静音（零声学打扰） | 上下文 `ctx%` 胶囊、`5h/7d` 双环配额与 7 日均匀消耗刻度、一键 `/compact` |
| **`studio`** | 精密工作台 | 3D 粒子进度球、60 柱波纹频谱、纯 CSS 侧边栏扫光、每日生态盆景 | 毛毡钢琴 / 卡林巴 / 机械清脆 / 细雨 + 逐键名曲演奏 | 实时解码 TPS / 缓存命中曲线 + Composer Git 分支/Worktree 栏 |
| **`stage`** | 全表现力互动舞台 | 35 键雕刻 3D 大钢琴、太空漫步星轨或赛博朋克霓虹网格、WebGL1 SDF 边框流光、5 位内置灵动伙伴（`Nyx`/`Moss`/`Kanso`/`Lantern`/`Bonsai`）与自定义 Open Packs | 完整 WebAudio + 可选 macOS 原生 `gs_instruments.dls` 三角钢琴 | 完整全局 `/oasis` 指挥中心与右侧概览面板 |

### 2. 7 套 OKLCH 主题与 6 种舞台可视化器

- **7 套经 WCAG AAA 校验的参数化 OKLCH 主题**（同时绑定 Host/shadcn、Tailwind v4、Onyx/SDK、VSCode/Monaco 全部 4 套 Token 体系，并强制保留 `:not([data-has-browser-hole="true"])` 透明护栏）：
  - 浅色：`mist`（宣纸晨雾）、`alabaster`（暖白陶瓷）
  - 深色：`moss`（松针暗绿）、`obsidian`（曜石暗夜）、`vesper`（暮蓝夜曲）、**`spacewalk`**（太空漫步 · 轨道靛夜）、**`cyberpunk`**（赛博朋克 · 霓虹黑紫）
  - 内置磁盘持久化自定义 CSS 主题管理器（单主题 `<= 256 KiB`，最多 `50` 个，支持热重载）。
- **6 种舞台可视化器**：**35 键雕刻大钢琴**（`piano`）、**太空漫步星轨**（`spacewalk`）、**赛博朋克霓虹网格**（`cyberpunk`）、**60 柱波纹频谱**（`spectrum`）、**2px 地平线脉冲**（`pulse`）、**关闭**（`off`）。

### 3. 10 首逐键名曲演奏模式与名曲连播（Concert Queue）

在默认的 **逐键名曲模式（`melody`）** 下，任意敲击键盘即可依次推进真实钢琴乐句与和弦，完整支持 **中文 / CJK 输入法（IME）打字触发且绝不误触发发送**；也可切换至 **按键映射（`keymap`）** 自由弹奏。支持 **单曲循环（`repeat`）**、**名曲连播（`queue`）** 与 1 小节即时试听：

| 曲目 ID | 曲目名称 |
| :--- | :--- |
| `nocturne` *(默认)* | 肖邦 · 降E大调夜曲 Op. 9 No. 2 |
| `antigravity` | Antigravity · 失重幻想曲（Zero-G Drift） |
| `clair-de-lune` | 德彪西 · 月光（Clair de Lune） |
| `gymnopedie` | 萨蒂 · 吉诺佩蒂第一号 |
| `canon` | 帕赫贝尔 · D大调卡农 |
| `fur-elise` | 贝多芬 · 致爱丽丝 |
| `moonlight` | 贝多芬 · 月光奏鸣曲 |
| `minuet` | 巴赫 · G大调小步舞曲 |
| `prelude-c` | 巴赫 · C大调前奏曲 |
| `gnossienne` | 萨蒂 · 格诺辛第一号 |

### 4. 全局 `/oasis` 指挥中心、快捷命令面板与每日专注总结

- **全局 `/oasis` 指挥中心**：原生侧边栏入口与全屏路由，统一汇聚桌面端 + `agy` CLI + 外部 ACP 会话、实时活跃子代理、活动热力图、可搜索请求浏览器、OKLCH 主题工坊、钢琴试弹工坊与全套工程能力。
- **快捷命令面板（`Alt+Shift+K`）**：纯键盘秒切场景、主题、可视化器、曲目、语言、执行 `/compact`、导出 Markdown 或复制每日总结。
- **每日专注总结（Daily Focus Recap）**：在 `/oasis`、Companion、MCP `oasis_focus_recap` 或 `agy-oasis recap` 一键生成可直接粘贴分享的 Markdown 专注日报。
- **快捷键**：`Alt+Shift+K` 快捷命令面板 · `Alt+Shift+O` 快捷浮层 · `Alt+Shift+M` 静音切换 · `Alt+Shift+E` 提示词增强。

### 5. Antigravity App + `agy` CLI 双端无缝融合

| 运行环境 | 数据采集（严格只读） | Hook 传输路径 | MCP 执行模式 | 共享状态目录 |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity Desktop App** | `~/.gemini/antigravity/`（SQLite/WAL + Protobuf + `conversation_summaries.db`） | 原生 `<1ms` C Hook（`AF_UNIX SOCK_STREAM` `hooks.sock` / Named Pipe，兼容 `EPROTOTYPE` dgram 与 `udp.port`）-> Sidecar | Thin MCP 自动透传至存活 Sidecar | `~/.gemini/oasis/`（`$AGY_OASIS_HOME`） |
| **`agy` CLI（桌面未启动）** | `~/.gemini/antigravity-cli/` + ACP（`T3`/`Orca`/自定义） | 无锁 `O_APPEND` -> `spool.jsonl`（`0600`） | Thin MCP 无头直读 `oasis.db` 并自动排空 `spool.jsonl` | `~/.gemini/oasis/oasis.db`（WAL） |

### 6. 5 大开放扩展包与全套工程能力

- **5 类沙箱热重载 Open Pack**（`~/.gemini/oasis/packs/`）：`entity`（扩展 `Nyx`、`Moss`、`Kanso`、`Lantern`、`Bonsai` 5 位原创程序化伙伴的自定义角色包）、`sound`、`theme`、`scene`、`rules`（面向 6 大 Hook 的声明式自动化规则引擎，支持冷却与夜间静默）。
- **13 语言模块化国际化**：`en`、`zh-CN`、`zh-TW`、`fr`、`ja`、`ko`、`de`、`es`、`ru`、`vi`、`pt-BR`、`tr`、`th`，支持可逆 `TreeWalker` 翻译（关闭或英文状态下 `0` 监听器开销）。
- **Power Systems**：统一多账号与 OS 密钥链（macOS Keychain / Windows CredMan / Linux Secret Service / SSH 远端）、非 TUN HTTP `CONNECT` + `socks5/socks5h` 代理、SSH 远端遥测 Worker 与 WSL2 CDP 中继、WebDAV 两阶段校验同步、4 协议 AI 助手、外部 Subagent 编排器（Codex / Claude Code / Custom API / Companion Mod + `agentapi` 唤醒）、离线 Office（`.xlsx`/`.csv`/`.docx`）与沙箱 HTML 预览、原生会话分支 / 编辑重发 / Markdown 导出。

---

## 安装与构建

前置要求：**Node.js >= 22.13**（安装脚本同时会自动探测 Antigravity 内置的 `agy-node`）。

> **重要提示**：请始终通过 `scripts/install.sh` 或 `scripts/install.ps1` 从构建产物 **`dist/plugin/`** 安装（切勿直接复制未构建的 `plugin/` 源码目录）。

### macOS / Linux / WSL2

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
# 自动编译原生 C Hook（macOS 同时编译 CoreAudio 伴侣）、执行 --strict 严格构建、
# 在 plugins/ 目录外安全暂存并原子切换，自动升级 hooks.json，生成 ~/.local/bin/agy-oasis 包装脚本：
./scripts/install.sh
```

### Windows（PowerShell 5.1+）

```powershell
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
# 自动编译原生 C Hook（若存在 cl/clang/gcc）、执行 --strict 严格构建、
# 安装至 $HOME\.gemini\config\plugins\agy-oasis 并生成 UTF-8（无 BOM）agy-oasis.cmd：
.\scripts\install.ps1
```

安装完成后运行严格校验：

```bash
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

---

## `agy-oasis` CLI 命令参考

安装后即可直接运行 `agy-oasis <command>`（包装脚本自动绑定检测到的 Node 22.13+ 或 `agy-node`）：

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出简洁状态栏信息，适用于 `tmux` / `zsh` / Ghostty |
| `agy-oasis tui [--once]` | 启动实时 ANSI 终端仪表盘（状态球、活跃会话、上下文与配额） |
| `agy-oasis scene [zen\|studio\|stage]` | 查看或切换三档渐进场景预设 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置 13 语言界面偏好 |
| `agy-oasis piano [melody\|keymap\|<track>\|repeat\|queue\|spacewalk\|cyberpunk\|mute\|unmute]` | 配置演奏模式、10 首名曲、单曲循环/连播、舞台可视化器或静音 |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | 查看/切换 7 套 OKLCH 主题或开关宿主主题注入 |
| `agy-oasis recap [--json]` | 输出今日可直接粘贴的 Markdown 每日专注总结（或 JSON） |
| `agy-oasis usage [--days N] [--json]` | 查看跨 App + CLI + ACP 用量、缓存命中率与 16 币种成本参考 |
| `agy-oasis journal [--days N] [--json]` | 查看专注计时器记录与每日生态盆景里程碑 |
| `agy-oasis packs` | 列出与校验 `~/.gemini/oasis/packs/` 下的 Oasis 开放扩展包 |
| `agy-oasis install` | 调用跨平台安装脚本 |
| `agy-oasis uninstall [--purge]` | 卸载插件（加 `--purge` 一并清除 `~/.gemini/oasis/`） |
| `agy-oasis doctor [--json]` | 检查 Node 运行时、`oasis.db`、`hooks.sock` / `spool.jsonl`、CDP 与原生探针 |
| `agy-oasis validate [dir] [--json]` | 校验插件清单与构建产物完整性 |

---

## 安全与隐私护栏

1. **只读宿主数据**：Antigravity 会话库严格只读打开（无 WAL 时 `?mode=ro&immutable=1`；有 WAL 时在临时目录执行 `<= 64 MiB` 原子只读快照）。
2. **零宿主篡改**：绝不修改 `app.asar`，绝不读写 `~/.gemini/config/config.json`，绝不调用受限 Language Server 写入 RPC。
3. **本机最小权限**：Sidecar 仅绑定 `127.0.0.1`，敏感接口通过 `crypto.timingSafeEqual` 校验 `X-Sidecar-Token`；`server_info.json`、`hooks.sock`、`udp.port`、`spool.jsonl`、`oasis.db` 均采用 `0600` 权限（目录 `0700`）。
4. **严格输入与路径沙箱**：全量 Zod 校验、`realpath` 禁闭 + `O_NOFOLLOW` 防 TOCTOU、零 `eval` / `new Function` / 非受信任 `innerHTML`；凭据仅存 OS 密钥链。

---

## 卸载与开发

```bash
./scripts/uninstall.sh          # 保留 ~/.gemini/oasis 用户数据与 Packs
./scripts/uninstall.sh --purge  # 彻底清除插件与本地数据
```

```bash
npm run typecheck               # 全仓 TypeScript strict 类型检查
npm run build:native            # 编译原生 C Hook 与 macOS CoreAudio 伴侣
npm run build                   # 严格零外部依赖 esbuild 构建 -> dist/plugin/
npm test                        # 运行全部自动化测试套件
npm run validate:dist           # agy plugin validate ./dist/plugin --strict --json
```

## 许可证

[MIT](./LICENSE)
