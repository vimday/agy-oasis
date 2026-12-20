# 绿洲 · Oasis for Antigravity

[English](./README.md) · [离线试用](#离线试用) · [安装](#安装与构建) · [工作区](#oasis-工作区) · [场景](#场景与声音) · [命令行](#agy-oasis-cli-命令参考) · [隐私](#数据与隐私) · [更新日志](./CHANGELOG.md)

Oasis 把 Antigravity 桌面端和 `agy` CLI 的会话放在同一个工作区。你可以看到哪些会话在等你回复、额度何时重置，以及各个模型用了多少 Token。

![Oasis 的 Zen、Studio 和 Stage 三种模式插画](./docs/assets/oasis-modes-zh-CN.png)

| 工作模式 | 适合什么时候用 | 默认表现 |
| :--- | :--- | :--- |
| **Zen** · 安静专注 | 读代码、写方案 | 保留上下文和额度信息，静音，隐藏进度动效和伙伴。 |
| **Studio** · 跟进任务（默认） | 等待 Agent 执行任务 | 默认启用**霓虹线框跑酷（`cyberrun`）**、进度球、窗口光环与生成速度，空闲 `0%` CPU，保持静音。 |
| **Stage** · 打字演奏 | 想在打字时弹一段曲子 | 显示琴键、伙伴和边框动效，**开启毛毡钢琴声音**。 |

按 `Alt+Shift+O` 打开免滚动 Bento 快捷面板，一屏内切换模式、点击内联 2×2 快捷设置并查看额度，无需离开当前对话。会话、用量记录和主题保持不变。

## 离线试用

准备 Node.js 22.14.0 或更高版本和 npm，首次使用时下载源码并安装依赖。

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm install
```

运行 `npm run preview:studio`，用浏览器打开 `dist/studio-preview.html`。页面使用示例数据，可离线运行，无需安装插件。打开顶部「快捷面板」，先选 Zen，再试试另两种模式。刷新页面即可重置演示设置。

预览会按浏览器语言选择简体中文、繁体中文或英文。顶部工具栏可切换 13 种界面语言、深浅色、示例数据、空状态和关闭遥测的状态，也可试用全宽、800 px、360 px 和 280 px 四种布局。

## 安装与构建

完成[源码和依赖准备](#离线试用)后，在仓库目录运行对应的安装脚本。预览步骤可以跳过。脚本会构建 `dist/plugin/` 并将其安装到 `~/.gemini/config/plugins/agy-oasis/`。

| 平台 | 命令 |
| :--- | :--- |
| macOS、Linux、WSL2 | `./scripts/install.sh` |
| Windows PowerShell 5.1+ | `.\scripts\install.ps1` |

安装脚本会检测 Node.js `>= 22.14.0`（或 Antigravity 内置的 `agy-node`），自动将 `mcp_config.json`、`sidecar.json` 与 `hooks.json` JS 回退绑定到检测到的运行时，在 `~/.local/bin` 创建 `agy-oasis` 启动脚本；原生 C Hook 通过检测后会自动启用，若终端存在 `agy` 还会执行严格插件校验。macOS 还可构建 CoreAudio 音频组件。

如果终端能找到 `agy`，可运行下列命令校验安装结果。

```bash
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

## Oasis 工作区

点击 Antigravity 侧边栏的「绿洲」打开 `/oasis`。点击底部额度指示器或按 `Alt+Shift+O` 打开免滚动 Bento 快捷面板：顶部含声音开关，中部采用 3 列全景卡片切换 **Zen / Studio / Stage**，下方内联随当前模式变化的 2×2 快捷设置（动效、宿主主题、窗口光环、投屏自动静音、专注计时、进度与伙伴、音色、演奏方式与曲目均可一键切换，无需打开侧栏或全屏控制台），并紧凑呈现 5 小时与 7 天额度 KPI 及单行导航底栏（「打开绿洲」「用量」「外观」「场景」和侧栏入口）。

单击模式即可切换。用键盘时，按方向键只移动焦点，按 `Enter` 才切换模式。

| 分组 | 功能 |
| :--- | :--- |
| **工作区** | 在「概览」查额度、专注、会话和子代理，在「用量」看请求和每日汇总。在「外观」里调色，在「场景」里设置声音、动效和伙伴。 |
| **工具** | 预览文件、管理扩展包、编辑自动化规则。 |
| **连接** | 管理账号、代理、同步和 AI 助手。WebDAV 与用量同步分别保存，密码留空会保留原密码。 |
| **设置** | 在「通用」里调整语言、币种和底部工具栏，也可打开「诊断」查看运行状态。 |

在窄侧栏里，点「设置」可从下拉菜单进入工具、连接和设置。下次点「设置」时，会回到上次打开的分类。

### 查看会话和额度

会话等待回复、子代理等待操作或报错时，「概览」会显示「待处理」按钮。点一下即可筛选这些会话。

5 小时和 7 天额度的重置时间按本地时区显示。7 天额度还会对比匀速消耗下的预期余额。例如，预期剩余 57%，实际剩余 48%，就比匀速少剩 9 个百分点。

### 保存专注卡

![Oasis 夕照专注卡，用示例数据展示专注时长、对话轮次与日期](./docs/assets/oasis-dusk-zh-CN.png)

在「用量」的 35 天热力图上点击日期，或用方向键选择。打开「专注卡」，选「晨雾」「夕照」或「星空」，再点「保存 PNG」。图片在本机生成，尺寸为 1600 × 840，只使用所选日期、当天的专注时长和对话轮次，不含会话标题、提示词、模型名称或费用。

切换日期会更新专注卡。今日用量和 Markdown 每日总结仍统计本地零点以来的记录，不受请求列表筛选影响。打字、Hook 和请求活动重叠的时间只计一次，延迟入账的请求归入实际发生的日期。也可运行 `agy-oasis recap` 或调用 MCP 工具 `oasis_focus_recap` 获取总结。

### 追踪会话的近期请求

在「概览」展开有近期记录的会话，点「查看请求」。「用量」支持在最近 150 条请求中按模型、来源或异常筛选，再按时间、费用、Token 数、首字延迟或速度排序。缓存与速度曲线始终按时间展示最近匹配的 32 条请求。聚焦曲线后，用方向键选点，按 `Enter` 定位请求。点「导出」可按当前排序下载全部匹配记录，包含所有分页，格式可选 CSV 或 JSON。点「清除筛选」可回到热力图。

### 对比主题

在 Oasis 工作区的输入框外按 `/`，输入功能关键词、会话标题、模型、会话 ID 或主题名搜索。用 `↑` / `↓` 选择结果，按 `Enter` 打开，按 `Esc` 清空。搜「待处理」「专注卡」或「主题对比」可以直达对应功能。搜 `latte` 等主题名会打开预览。

在「外观」里点「对比」固定当前配色，再选择或微调另一套配色。点「应用」保存，点「取消」放弃。未开启对比时，点选色卡会直接保存。开启「将主题应用到 Antigravity」后，宿主界面也会换色。每个 CSS 文件都有独立草稿，保留到 Oasis 窗口关闭。

### 快捷键

- `Alt+Shift+K`（macOS 上为 `⌥⇧K`）打开命令面板，可回到会话、执行 `/compact` 或导出 Markdown。「最近访问」仅在内存里保留从面板打开的最近三个 Oasis 页面，不记录搜索词或会话标题。
- `Alt+Shift+M` 切换静音，`Alt+Shift+E` 润色提示词。

## 场景与声音

打开「场景」调整声音、动效和伙伴。初次使用时，Studio 默认静音，启用**霓虹线框跑酷**（`cyberrun`）、进度球、窗口光环和生成速度。初始曲目是肖邦的《夜曲》作品 9 第 2 首。

Zen 将专注时间放在概览首位，并停用额度环的粒子动画。Zen 和 Studio 默认收起「钢琴试奏」，Stage 则优先显示琴键。按 `/` 搜索「钢琴」再回车，可以直接展开试奏区，当前模式和静音设置保持不变。

看到「已微调」时，点「恢复当前模式的默认设置」即可重新应用预设。切换模式和恢复默认都会保留音量与曲目，静音状态则跟随预设。切换到 Stage 或恢复 Stage 默认设置时会开启声音。只想静音时，按 `Alt+Shift+M` 即可。若已启用投屏自动静音，检测到屏幕镜像时会保持静音。

动效共有 7 种零空闲开销选项：**霓虹线框跑酷**（`cyberrun`，Studio 默认 —— 交互式线框赛博朋克跑酷小游戏，由打字脉冲、AI 进度与工具 Hook 以及直接点击跳跃/冲刺驱动，空闲时严格保持 `0%` CPU 占用）、35 键钢琴（`piano`）、星轨（`spacewalk`）、霓虹网格（`cyberpunk`）、60 柱频谱（`spectrum`）、地平线脉冲（`pulse`）或关闭（`off`）。声音可选毛毡钢琴、卡林巴、机械敲击、细雨，macOS 还可选原生三角钢琴。

在窄侧栏里，钢琴显示为两排琴键，共两个八度。按住并滑过琴键可以连奏。用 `←` / `→` 逐个音移动焦点，用 `↑` / `↓` 切换八度。

### 钢琴曲目

在 `melody` 模式下，打字会依次奏出音符或和弦，支持中日韩输入法。切换到 `keymap` 可用 QWERTY 键盘自由弹奏。每首可试听一小节，支持单曲循环（`repeat`）或十首连播（`queue`）。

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

## 主题预设

- **14 套 OKLCH 主题**在 Host/shadcn、Tailwind v4、Onyx/SDK 和 VSCode/Monaco 中共用五级背景色。测试逐套检查预设配色，正文和侧栏文字的对比度至少为 7:1，辅助文字和主按钮文字至少为 4.5:1。
  - **4 套浅色** · `mist`（宣纸晨雾）、`alabaster`（暖白陶瓷）、`latte`（拿铁柔光 · Catppuccin Latte）、`solarized`（暖沙日光 · Solarized Light）
  - **10 套深色** · `moss`（松针暗绿）、`obsidian`（曜石暗夜）、`vesper`（暮蓝夜曲）、`spacewalk`（太空漫步 · 轨道靛夜）、`cyberpunk`（赛博朋克 · 霓虹黑紫）、`dracula`（吸血鬼暗紫）、`tokyonight`（东京暗夜）、`nord`（北欧极光）、`catppuccin`（猫布奇诺）、`gruvbox`（复古暖棕）
  - 最多可在本地保存 50 个自定义 CSS 主题，每个不超过 256 KiB，支持热重载。

## `agy-oasis` CLI 命令参考

安装后运行 `agy-oasis --help` 查看命令分组。使用 `--no-color` 或设置 `NO_COLOR=1` 可关闭 ANSI 着色。运行 `agy-oasis <command> --help` 或 `agy-oasis help <command>` 查看具体选项。

在交互终端运行 `agy-oasis scene`，可以看到当前模式、声音状态和三种预设说明。运行 `agy-oasis scene zen` 进入安静专注模式，运行 `agy-oasis scene studio` 恢复进度显示。将 `agy-oasis scene` 的输出传给管道时，只返回模式 ID。TUI 在切换模式、开关声音或刷新数据时会显示当前操作。

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出一行终端状态，JSON 包含 5 小时和 7 天的剩余额度。 |
| `agy-oasis tui [--once] [--no-color]` | 查看上下文、额度和近期活动，支持终端窗口缩放自适应重绘。按 `1` / `2` / `3` 切换 Zen、Studio 或 Stage，`m` 切换静音，`r` 立即刷新，`q` 退出。`--once` 输出一次快照，管道默认只输出一帧纯文本。 |
| `agy-oasis scene [zen\|studio\|stage]` | 查看当前模式或应用预设。应用 `stage` 时会开启声音。 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置界面语言。 |
| `agy-oasis piano [option] [--json]` | 选曲、切换打字演奏模式、循环方式或动效。使用 `mute` 或 `unmute` 控制声音。 |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off]` | 按明暗分组列出 14 套主题，当前预设带勾选标记。支持真彩色且宽度足够的终端还会显示色条。用 `host-on` 或 `host-off` 控制是否应用到宿主。 |
| `agy-oasis recap [--json]` | 以 Markdown 或 JSON 输出今日专注总结。 |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | 汇总 Token 用量、缓存命中率和估算费用。加 `--compare` [对比两个时段](#用量对比)。 |
| `agy-oasis journal [--days N] [--json]` | 查看含今天在内的 N 个本地自然日的专注与活动记录，默认 7 天。 |
| `agy-oasis packs [--json]` | 列出并校验已安装的扩展包。使用 `agy-oasis packs import-prismpet [dir]` 导入精灵图。 |
| `agy-oasis completion <zsh\|bash\|fish>` | 生成对应 Shell 的补全脚本，支持命令、选项以及 `--source`、`--by`、`--days` 的参数值。 |
| `agy-oasis install` | 在仓库根目录运行安装脚本。 |
| `agy-oasis uninstall [--purge]` | 在仓库根目录卸载插件。加 `--purge` 一并清除 `~/.gemini/oasis/`。 |
| `agy-oasis doctor [--verbose] [--json]` | 检查 Node、数据库、Hook 和侧边服务。加 `-v` 查看实时诊断。 |
| `agy-oasis validate [dir] [--json]` | 校验插件清单与构建产物完整性。 |

## 用量对比

| 命令 | 统计时段 | 对比时段 |
| :--- | :--- | :--- |
| `agy-oasis usage --today --compare` | 本地今日零点至今 | 昨日零点至昨日同一时刻 |
| `agy-oasis usage --days 7 --compare` | 最近 7 × 24 小时 | 再往前的 7 × 24 小时 |

`usage` 默认统计最近 7 × 24 小时，`--today` 和 `--days N` 二选一。对比项包括请求数、Token 数、估算费用和缓存命中率。任一时段有未定价的请求时，费用变化显示为「—」。

想看今天 CLI 的费用主要花在哪些模型上，运行 `agy-oasis usage --today --source cli --by model`。要按来源导出近 30 天用量，运行 `agy-oasis usage --days 30 --by source --json`。分组按估算费用从高到低排列，费用相同时按 Token 数排序。`--source` 可选 `app`、`cli`、`t3`、`orca`、`acp` 或 `ssh`。

## 数据与隐私

- **遥测和专注计时**默认开启。Oasis 以只读方式打开 Antigravity 会话库，有活跃 WAL 文件时使用临时快照，默认上限为 64 MiB。Oasis 自身的数据写入 `~/.gemini/oasis/`，可用 `AGY_OASIS_HOME` 更改路径。
- **专注卡**只展示日期、专注时长和对话轮次。CSV 和 JSON 请求导出可能包含会话 ID、请求 ID、模型名称、时间戳和估算费用，分享前请先检查。
- **WebDAV 配置同步和用量同步**默认关闭。启用后，数据可能复制到指定的文件夹或服务器。调用 AI 服务或远程代理时，文本可能发送给已配置的服务提供方。
- Oasis 默认跟随**宿主语言与深浅色模式**。宿主主题和翻译需主动开启（`applyToHost: false`、`translateHostUi: false`、`locale: 'auto'`）。安装使用插件目录，保留原有的 `app.asar`。

## 运行机制与扩展

桌面端与 CLI 共享 `oasis.db`。本地 Sidecar 监听 `127.0.0.1`，接收六个生命周期 Hook 的事件。stdio MCP 桥接支持内联 `ui://oasis/card.html` 卡片。

- **桌面端**读取 `~/.gemini/antigravity/` 下的 SQLite、Protobuf 和 `conversation_summaries.db`。原生 Hook 使用 `hooks.sock` 或 Windows 命名管道传输，也支持数据报与本机 UDP 回退。
- **命令行**读取 `~/.gemini/antigravity-cli/` 和 T3、Orca 等 ACP 来源。桌面端关闭时，Hook 追加写入 `spool.jsonl`，MCP 进程可直接读取并处理。
- **音频**在静音 3 秒后挂起 Web Audio。选用 macOS CoreAudio 时，音频引擎在静音 3.2 秒后暂停。
- **扩展包**位于 `~/.gemini/oasis/packs/`，支持 `entity`、`sound`、`theme`、`scene` 和 `rules` 热重载。规则可设冷却时间和静默时段。内置伙伴包括 Nyx、Moss、Kanso、Lantern 和 Bonsai。
- **工具**支持本地预览 `.xlsx`、`.csv`、`.docx` 与沙箱内的 HTML，以及会话分支、编辑重发和 Markdown 导出。
- **连接**支持账号切换和系统凭据存储、HTTP `CONNECT`、`socks5` 和 `socks5h` 代理、SSH 远程任务、WSL2 CDP 中继、AI 服务（`openai`、`openai-responses`、`anthropic`、`gemini`）、Codex 和 Claude Code。
- **界面语言**包括 `en`、`zh-CN`、`zh-TW`、`fr`、`ja`、`ko`、`de`、`es`、`ru`、`vi`、`pt-BR`、`tr` 和 `th`。

## 卸载与开发

```bash
./scripts/uninstall.sh          # 保留 ~/.gemini/oasis 用户数据与 Packs
./scripts/uninstall.sh --purge  # 彻底清除插件与本地数据
```

```powershell
.\scripts\uninstall.ps1         # 默认保留用户数据
.\scripts\uninstall.ps1 -Purge  # 一并清除本地数据
```

```bash
npm run typecheck               # 全仓 TypeScript strict 类型检查
npm run build:native            # 编译原生 C Hook 与 macOS CoreAudio 伴侣
npm run build                   # 以严格模式构建 dist/plugin/
npm run check:hygiene           # 检查代码行数上限、产物体积预算与 AGENTS.md 大小
npm test                        # 运行全部自动化测试套件
npm run validate:dist           # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio          # 生成离线体验页 dist/studio-preview.html
```

## 许可证

[MIT](./LICENSE)
