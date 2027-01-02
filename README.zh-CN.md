<div align="center">

# 绿洲 · Oasis for Antigravity

**专为 Antigravity 桌面端与 `agy` CLI 打造的静谧高定感官工作区、遥测驾驶舱与效率套件。**

<p>
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><img src="https://img.shields.io/badge/版本-v3.0.8-1B5DAF?style=flat-square" alt="版本 v3.0.8" /></a>
  <img src="https://img.shields.io/badge/平台-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-1E2533?style=flat-square" alt="支持平台" />
  <img src="https://img.shields.io/badge/主题-42%20OKLCH%20%2B%2056%20原生-2B3648?style=flat-square" alt="42 套 OKLCH + 56 套原生主题" />
  <img src="https://img.shields.io/badge/桌面伴侣-10%20位内置%20%2B%20导入-10A37F?style=flat-square" alt="10 位桌面伴侣" />
  <img src="https://img.shields.io/badge/测试-849%20全绿-10A37F?style=flat-square" alt="849 项测试全绿" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/协议-MIT-334155?style=flat-square" alt="MIT 协议" /></a>
</p>

<p>
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="#快速安装">安装</a> ·
  <a href="#主题与排版">主题</a> ·
  <a href="#十大桌面伴侣">伴侣</a> ·
  <a href="#遥测与无边框舞台">遥测</a> ·
  <a href="#效率套件与工程底线">架构</a> ·
  <a href="#快捷键热更新与-cli">CLI</a> ·
  <a href="./CHANGELOG.md">日志</a>
</p>

</div>

![Oasis Zen、Studio 与 Stage 精密仪器风模式卡片](./docs/assets/oasis-modes-zh-CN.png)

> **永不篡改宿主 · 空闲 `0%` CPU · 100% 本地遥测 · 宿主换色按需开启。**  
> 将 **Antigravity 桌面端**、**`agy` CLI**、ACP 代理（T3 / Orca）与 **SSH / WSL2** 统一收束至一处克制通透的工程工作台。

---

## 快速安装

**一句话让 AI 自动安装** *（直接发给 Antigravity / `agy` / Claude Code / Codex）*：

```text
帮我为本地的 Antigravity App 和 agy CLI 安装 https://github.com/vimday/agy-oasis：克隆仓库，执行 ./scripts/install.sh（macOS/Linux/WSL2）或 .\scripts\install.ps1（Windows），并用 `agy-oasis doctor` 校验。
```

| 方式 | 命令 |
| :--- | :--- |
| **macOS · Linux · WSL2** | `git clone https://github.com/vimday/agy-oasis.git && cd agy-oasis && ./scripts/install.sh` |
| **Windows PowerShell 5.1+** | `git clone https://github.com/vimday/agy-oasis.git; cd agy-oasis; .\scripts\install.ps1` |
| **零安装离线预览** | `npm ci && npm run preview:studio` *（浏览器直开 `dist/studio-preview.html`）* |

安装后点击左侧栏 **绿洲（Oasis）** 或随时按 `Alt+Shift+O`（`⌥⇧O`）打开**快捷面板**（`Zen` 安静专注 · `Studio` 默认跟进 · `Stage` 开启毛毡钢琴声）。宿主换色与界面翻译默认关闭，按需开启。

---

## 主题与排版

- **42 套 OKLCH 主题 + 56 套零 CDP 原生主题**：由 **绿洲棱镜 Oasis Prism**、**天青汝窑 Celadon**、**徕卡光圈 Aperture**、**丝绒暮金 Velvet**、**浮世浪墨 Kanagawa**、**墨纸柔光 Flexoki**、**静域青石 Atelier** 等 14 套双极旗舰领衔，全家族覆盖 **56 套零 CDP 原生主题**（`agy-oasis-themes` 32 + Editions 24），支持 `agy-oasis theme native-export` 与 `cli-sync`。
- **像素级零边框一体化 & 空间液态毛玻璃**：三栏无痕一体平面（`扁平 Flat`）配 `2px` 语义审批/排队轨、零闪烁独立字体层、原生 CSS `mask-image` 滚动羽化与浮层 Tahoe 毛玻璃；无外层光环时默认启用多彩流光底线（与外环严格互斥）。
- **出版级双色光学 & 活动行连体艺术字**：三档正文微彩（`素雅`/`均衡`/`杂志`）、可选 `0 FPS` 哑光微颗粒与展示体标题、12 套本地字体（自带 `brew` 安装提示），统一 *FiraCode* / *Maple Mono NF CN* 连笔斜体于注释、活动行与 MCP 调用，正文与代码保持端正清晰。

![Oasis 六大旗舰主题宿主界面实景](./docs/assets/oasis-themes-showcase.png)

<details>
<summary><strong>展开外观工坊实景、全部 42 套 OKLCH 主题与 <code>oasis1:</code> 分享码</strong></summary>

![Oasis 外观工坊中文实景](./docs/assets/oasis-appearance-zh-CN.png)

- **双极高定旗舰（14 套）**：`prism` · `celadon` · `aperture` · `atelier` *（默认）* · `velvet` · `kanagawa` · `flexoki` · `monolith` · `kanso` · `rams` · `ocean` · `folio` · `inkslate` · `nocturne`
- **浅色书房（9 套）**：`mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **扁平与黑金暗色（4 套）**：`onyx` · `palenight` · `oceanic` · `darker`
- **经典暗色（15 套）**：`moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

支持四档界面材质（`层次`/`发丝线`/`精框`/`扁平`）、三档浮层玻璃（`实色`/`微透`/`液态`）、`⌘K` 方向键实时预览与一行 `oasis1:` 主题分享导入。

</details>

---

## 十大桌面伴侣

- **6 位经典伴侣 + 4 位原创 AI 拟人**：**小白**、**小金毛**、**蓝鲸娘**、**Rocky**、**Joi** *（7 套造型 + Metal 3.0 体积光全息）*、**TARS** *（2+2 步态 + 360° 风车翻滚）*，以及 **Claude 娘**、**Gemini 双子星**、**ChatGPT 白龙娘**、**Grok 暗夜双马尾**——每位均配齐 6 套接地姿态、72 帧 24 fps `walk.webp` / `greet.webp` 动画与双语 `companion.json` 台词。
- **原生 macOS Metal 3.0 & 开放社区导入**：`120 Hz` 骨骼引擎（遮挡/休眠严格 `0.0%` CPU）、Force Touch 震动、零录屏权限窗口顶边停靠、多 Agent 轨道光点、亲密度 `Lv.1..5`，支持拖入 **Confirmo（`8×7`）** 与 **Codex（`8×9` / `8×11` 16 扇区视线追踪）** 图集及自定义 `idle` + `walk` 覆盖。

![Oasis 全部 10 位内置桌面伴侣一览](./docs/assets/oasis-companions-gallery.png)

<details>
<summary><strong>展开伴侣工坊实景、互动手势、全息 Joi 与自定义素材说明</strong></summary>

![Oasis Studio 桌面伴侣中文实景](./docs/assets/oasis-desktop-pet-zh-CN.png)

- **常用手势**：轻点触发 24 fps 问候 · 点爪击掌 · 长按 `380 ms` 滑动揉抱 · 拖动平滑步行 · `⌥` 轻点或选「持续步行」循环散步 · 点状态胶囊直达活跃会话。
- **全息 Joi 与本地视频**：等待/待机自动浮现（`--style auto`），支持点击发声与 2.5D 悬停视差，也可在 **Studio → 选择本地视频** 挂载个人 MP4/MOV（仅存本机）。详见 [docs/pet-walk.md](./docs/pet-walk.md)。

</details>

---

## 遥测与无边框舞台

- **精确后端模型 ID & 30 天遥测驾驶舱**：解码精确返回模型 ID 与数值枚举（如 `↳ gemini-4-neon`、灰度臂 `gemini-4-neon-control` 琥珀色 **灰度变体** 高亮与 **后端灰度/路由切换** 自动告警），点击行严格联动 5 槽 KPI（含 **TTFT 首字延迟 P50/P90**）、三曲线趋势图、Token/延迟瀑布与 CSV/JSON 导出，自动 30 天滚动瘦身（`agy-oasis usage --days 15 --compare`）。
- **多代理指挥 & 20 款无边框舞台**：汇总 App/CLI/ACP/Subagent 泳道、5h/7d **配额燃烧速率 ETA**、本地专注卡、**10 首毛毡钢琴名曲**（兼容中文输入法）及 **20 款零边框实时舞台**（`编程乐队`、`焦散织机`、`金缮`、`单摆`、`克拉尼沙图`、`折纸`…），随 Token 速率实时变频并在静息后归零至 `0 FPS`。

![Oasis Usage 遥测分析中文实景](./docs/assets/oasis-usage-zh-CN.png)

![Oasis 六款旗舰无边框实时舞台实景](./docs/assets/oasis-stages-gallery.png)

<details>
<summary><strong>展开更多实景（工作区概览、快捷面板、专注卡）与全部 20 款舞台 / 10 首名曲</strong></summary>

![Oasis 完整工作区中文实景](./docs/assets/oasis-overview-zh-CN.png)
<p align="center">
  <img src="./docs/assets/oasis-quick-controls-zh-CN.png" alt="快捷面板" width="380" />
  <img src="./docs/assets/oasis-dusk-zh-CN.png" alt="夕照专注卡" width="460" />
</p>

- **20 款舞台**：`band` · `caustic` · `kintsugi` · `murmur` · `pendulum` · `chladni` · `origami` · `celestial` · `koi` · `ferro` · `arcade` · `piano` · `melodyhop` · `duel` · `cyberrun` · `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`
- **10 首名曲**：《月光》·《降 E 大调夜曲》·《失重幻想曲》·《吉诺佩蒂》·《D 大调卡农》·《致爱丽丝》·《月光奏鸣曲》·《G 大调小步舞曲》·《C 大调前奏曲》·《格诺辛》

</details>

---

## 效率套件与工程底线

| 领域 | 核心亮点 |
| :--- | :--- |
| **输入框与工作区** | 原生 Git 分支/Worktree 切换胶囊、大文件与文件夹拖放、安全版 Turbo 自动放行守卫（仅 `once`/`session`）、零抖动裁剪双栏 Studio 布局、Fork、编辑重发、Markdown 导出、`/compact` 与 `/` 即时搜索。 |
| **多账号、代理与 Worker** | 系统钥匙串多账号与配额自动切号、非 TUN 代理智能探针（`CONNECT` / `socks5` / `socks5h` + HTTP/2 修复）、免费/LLM 思考翻译、Codex / Claude Code / 自定义 API 编排、零 CDP `ConversationService`、**15 大 MCP 工具**（含 **3 视图原生 `ui://` MCP Apps**：内嵌卡片、驾驶舱、视觉工坊）与 **97 个 RPC**。 |
| **预览、同步与热更新** | 工作区沙箱直览 `.xlsx`/`.csv`/`.docx`/HTML、WebDAV 原子同步、SemVer 2.0 SHA-256 + Ed25519 一键热更新（`Stable`/`Beta` + 回滚）、纯净跨平台市场包（`dist/marketplace-core/`）、宿主升级自动恢复、开放扩展包与 **13 国语言**。 |

| 工程红线 | 实测基线（`v3.0.8`） |
| :--- | :--- |
| **TypeScript 与原生探针** | **570** 个源码模块（`0 any`、**≤ 350 LOC**）· **36** 个 Swift 模块（`≤ 1,200 LOC`）· C11 Hook（`0` 堆分配、Windows 管道三层 SID 隔离、`1.3 ms` 启动） |
| **产物纯净度与全平台验收** | 零 `eval` / `innerHTML` · `stage-ui.js 978 / 1280 KB` · `studio-ui.js 828 / 960 KB` · **3 视图原生 MCP Apps**（单文件 `< 200 KiB`）· **849+ 项测试全绿**（4 组 CI 矩阵 + 4 插件严格零告警校验） |
| **隐私与零侵入安全** | 永不修补 `app.asar` 或 `~/.gemini/config/config.json` · 数据隔离于 `~/.gemini/oasis/`（`0o600`/`0o700`）· 远程同步/AI 默认关闭 · [SECURITY.md](./SECURITY.md) |

---

## 快捷键、热更新与 CLI

- **一键热更新**：在 Oasis 点击版本徽标（**系统健康 → 版本与更新**），或在终端执行 `agy-oasis update [--check | --rollback | --channel beta]`。
- **快捷键**：`Alt+Shift+O`（`⌥⇧O`）快捷面板 · `Alt+Shift+K` / `⌘K` 命令面板 · `Alt+Shift+M` 静音 · `Alt+Shift+E` 提示词润色 · `/` 全站搜索。

<details>
<summary><strong>展开 CLI 命令参考（20 条 · 支持 <code>--json</code>）与开发验收命令</strong></summary>

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status \| tui \| scene [zen\|studio\|stage]` | 单行配额状态、实时终端驾驶舱或切换工作区场景 |
| `agy-oasis piano [ambient\|mute\|unmute\|visualizer\|track]` | 选曲、专注声景、切换舞台动效与静音控制 |
| `agy-oasis pet [on [char]\|off\|import <路径>\|say\|stroll\|trick\|...]` | 召唤并互动全部 10 位伴侣或 `custom:<slug>` 社区包 |
| `agy-oasis theme [list\|<preset>\|host-on\|font\|prose\|grain\|headings\|native-export\|cli-sync]` | 切换主题、出版级光学、字体套件或导出原生 / CLI 主题 |
| `agy-oasis usage [--days N] [--compare] \| journal \| recap \| search <词>` | 30 天用量分析、双周期对比、专注复盘与对话检索 |
| `agy-oasis doctor \| validate \| update \| relaunch \| packs \| locale \| completion` | 健康诊断、严格校验、SHA-256 + Ed25519 热更新、自动恢复与补全脚本 |

```bash
npm run build:native && npm run build && npm run typecheck && npm run check:hygiene && npm test && npm run validate:dist
```

</details>

贡献指南详见 [CONTRIBUTING.md](./CONTRIBUTING.md)，安全模型详见 [SECURITY.md](./SECURITY.md)，项目遵循 [MIT 协议](./LICENSE)。
