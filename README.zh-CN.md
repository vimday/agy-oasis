# Oasis (`agy-oasis`)

<p align="center"><img src="./plugin/assets/logo.svg" width="92" height="92" alt="Oasis 标志" /></p>

**[English](./README.md)** · **[简体中文](./README.zh-CN.md)** · **[更新日志](./CHANGELOG.md)**

> **Oasis System for Antigravity** — 面向 **Antigravity Desktop App** 与 **`agy` CLI** 的原生零空转一体化插件系统：融合严格只读的双端遥测、无侵入原生亮暗主题与 14 套 OKLCH 预设、支持中文输入法的 10 首逐键名曲钢琴与互动舞台、全局 `/oasis` 指挥中心与全套工程效率工具。

[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](./LICENSE)
[![Node >= 22.14.0](https://img.shields.io/badge/Node-%3E%3D22.14.0-339933.svg)](https://nodejs.org/)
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

### 2. 14 套 OKLCH 主题与 6 种舞台可视化器

- **14 套经 WCAG AAA 校验的参数化 OKLCH 主题**（同时绑定 Host/shadcn、Tailwind v4、Onyx/SDK、VSCode/Monaco 全部 4 套 Token 体系，并强制保留 `:not([data-has-browser-hole="true"])` 透明护栏）：
  - **4 套浅色**：`mist`（宣纸晨雾）、`alabaster`（暖白陶瓷）、`latte`（拿铁柔光 · Catppuccin Latte）、`solarized`（暖沙日光 · Solarized Light）
  - **10 套深色**：`moss`（松针暗绿）、`obsidian`（曜石暗夜）、`vesper`（暮蓝夜曲）、`spacewalk`（太空漫步 · 轨道靛夜）、`cyberpunk`（赛博朋克 · 霓虹黑紫）、`dracula`（吸血鬼暗紫）、`tokyonight`（东京暗夜）、`nord`（北欧极光）、`catppuccin`（猫布奇诺）、`gruvbox`（复古暖棕）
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

### 4. Oasis 工作室与快捷键

在 Antigravity 左侧边栏点击「绿洲」打开 `/oasis`。完整窗口和侧栏共用四个主页面和一组设置。窗口较窄时，点「设置」后用下拉菜单切换分类。

| 页面 | 可以做什么 |
| :--- | :--- |
| **概览** | 查看剩余额度、上下文用量、子代理和 App、CLI、ACP 的活跃会话。专注风景卡片随当前 OKLCH 主题的明暗极性与强调色自适应融合，专注等级越高，岛上的松树越多。 |
| **用量** | 查看各模型今天的 Token 占比，支持按模型、来源或异常标记筛选近期请求，按 **最新 / 费用 / Token / 首字延迟（TTFT）/ 速率（TPS）** 排序，并将筛选结果导出为 **CSV** 或 **JSON**。联动缓存与解码速率曲线带 50%/100% 虚线参考与十字定位线；聚焦曲线后按 `Enter` 查看详情。 |
| **外观** | 浏览 **14 套精选 OKLCH 主题**（4 套浅色含拿铁柔光 `latte`、暖沙日光 `solarized`；10 套深色含 Dracula、Tokyo Night、Nord、Catppuccin 与 Gruvbox），支持「全部 / 浅色 / 深色」筛选胶囊、悬停/聚焦零写入实时预览、微缩工作台色卡、动态渐变滑块与撤销。开启「将主题应用到 Antigravity」后，宿主界面也会换色。在同一窗口内切换页面或 CSS 文件时，各文件的草稿分别保留。关闭窗口前记得保存。 |
| **舞台** | 选择场景、试奏钢琴、调整音效与动效、选择伙伴。 |
| **设置** | 在「通用」里调整语言、币种和底部工具栏。其他分类可管理账号、代理、同步、AI 助手、文件预览、扩展包、自动化和诊断。WebDAV 与用量同步分别保存，密码留空会保留原密码。 |

**追踪会话。** 在顶部搜索会话标题、模型或会话 ID。在「概览」展开有近期记录的会话，点「查看请求」，可按来源、模型或异常标记筛选最近 150 条请求。点「返回会话」回到原处。

**查看每日记录。** 在 35 天热力图上点选日期，查看当天的专注时长和对话轮次。今日用量和 Markdown 每日总结覆盖本地时间零点以来记录的全部请求，不受筛选影响。也可运行 `agy-oasis recap` 或调用 MCP 工具 `oasis_focus_recap` 获取总结。

- 搜索框也支持 `WebDAV`、`CSS` 或「日报」等功能关键词。用 `↑` / `↓` 选择结果，按 `Enter` 打开，按 `Esc` 清空。
- 点击底部额度指示器或按 `Alt+Shift+O` 打开「用量、静谧、工作台、舞台」四个快捷标签。用 `←` / `→` 浏览不会切换场景。点击「使用」应用场景，或从底部链接进入对应的工作室页面。
- 打开命令面板（macOS 为 `⌥⇧K`，其他平台为 `Alt+Shift+K`），空输入即可快速直达最近会话，也可切换 App 会话、执行 `/compact` 或导出 Markdown。按 `Alt+Shift+M` 切换静音，按 `Alt+Shift+E` 润色提示词。

**离线体验。** 在仓库目录依次执行 `npm install` 和 `npm run preview:studio`，用浏览器打开 `dist/studio-preview.html`。可对比全宽、360 px 和 280 px 侧栏下的深浅色效果。预览使用模拟数据，无需安装插件。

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

Oasis 需要 **Node.js >= 22.14.0**。安装脚本也会检测 Antigravity 内置的 `agy-node`。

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

安装后运行 `agy-oasis --help` 查看命令分组（全局支持 `--no-color` 或 `NO_COLOR=1` 关闭 ANSI 着色）。使用 `agy-oasis <command> --help` 或 `agy-oasis help <command>` 查看具体选项，例如 `agy-oasis piano --help`。

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出一行终端状态，JSON 包含 5 小时和 7 天的剩余额度。 |
| `agy-oasis tui [--once] [--no-color]` | 查看上下文、额度和近期活动，支持终端窗口缩放自适应重绘。按 `1` / `2` / `3` 切换静谧、工作台或舞台，`m` 切换静音，`r` 立即刷新，`q` 退出。`--once` 输出一次快照，管道默认只输出一帧纯文本。 |
| `agy-oasis scene [zen\|studio\|stage]` | 查看或切换三档渐进场景预设 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置 13 语言界面偏好 |
| `agy-oasis piano [option] [--json]` | 选曲、切换打字演奏模式、循环方式或动效。使用 `mute` 或 `unmute` 控制声音。 |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | 查看/切换 14 套 OKLCH 主题或开关宿主主题注入 |
| `agy-oasis recap [--json]` | 输出今日可直接粘贴的 Markdown 每日专注总结（或 JSON） |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--json]` | 汇总 Token 用量、缓存命中率和估算费用。`--today` 从本地零点开始统计，`--days N` 覆盖过去 N × 24 小时，默认 7 天。 |
| `agy-oasis journal [--days N] [--json]` | 查看含今天在内的 N 个本地自然日的专注与活动记录，默认 7 天。 |
| `agy-oasis packs [--json]` | 列出并校验已安装的扩展包。使用 `agy-oasis packs import-prismpet [dir]` 导入精灵图。 |
| `agy-oasis completion <zsh\|bash\|fish>` | 生成 zsh / bash / fish 命令行自动补全脚本 |
| `agy-oasis install` | 调用跨平台安装脚本 |
| `agy-oasis uninstall [--purge]` | 卸载插件（加 `--purge` 一并清除 `~/.gemini/oasis/`） |
| `agy-oasis doctor [--verbose] [--json]` | 检查 Node、数据库、Hook 和侧边服务。加 `-v` 查看实时诊断。 |
| `agy-oasis validate [dir] [--json]` | 校验插件清单与构建产物完整性 |

想看今天 CLI 的费用主要花在哪些模型上，运行 `agy-oasis usage --today --source cli --by model`。要按来源导出近 30 天用量，运行 `agy-oasis usage --days 30 --by source --json`。分组按估算费用从高到低排列，费用相同时按 Token 数排序。`--source` 可选 `app`、`cli`、`t3`、`orca`、`acp` 或 `ssh`。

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
npm run check:hygiene           # 检查代码行数上限、产物体积预算与 AGENTS.md 大小
npm test                        # 运行全部自动化测试套件
npm run validate:dist           # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio          # 生成离线体验页 dist/studio-preview.html
```

## 许可证

[MIT](./LICENSE)
