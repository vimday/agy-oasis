<div align="center">

# 绿洲 · Oasis for Antigravity

**专为 Antigravity 桌面端与 `agy` CLI 打造的静谧高定感官工作区、遥测驾驶舱与效率套件。**

<p>
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><img src="https://img.shields.io/badge/版本-v2.36.0-1B5DAF?style=flat-square" alt="版本 v2.36.0" /></a>
  <img src="https://img.shields.io/badge/平台-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-1E2533?style=flat-square" alt="支持平台" />
  <img src="https://img.shields.io/badge/主题-42%20OKLCH%20%2B%2028%20原生-2B3648?style=flat-square" alt="42 套 OKLCH 主题" />
  <img src="https://img.shields.io/badge/桌面伴侣-10%20位内置%20%2B%20社区导入-10A37F?style=flat-square" alt="10 位桌面伴侣" />
  <img src="https://img.shields.io/badge/测试-808%20全绿-10A37F?style=flat-square" alt="808 项测试全绿" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/协议-MIT-334155?style=flat-square" alt="MIT 协议" /></a>
</p>

<p>
  <a href="./README.md"><strong>English</strong></a> ·
  <a href="#快速安装">安装</a> ·
  <a href="#1--主题空间毛玻璃与出版级排版">主题与排版</a> ·
  <a href="#2--十大灵动桌面伴侣与开放生态">桌面伴侣</a> ·
  <a href="#3--遥测驾驶舱与-20-款无边框舞台">遥测与舞台</a> ·
  <a href="#4--全能效率套件">效率套件</a> ·
  <a href="#工程架构与隐私底线">工程架构</a> ·
  <a href="#cli-命令参考">CLI</a> ·
  <a href="./CHANGELOG.md">更新日志</a>
</p>

</div>

---

![Oasis 双极性 Braun 与 Teenage Engineering 精密仪器风 Zen、Studio 与 Stage 模式卡片](./docs/assets/oasis-modes-zh-CN.png)

> **永不篡改宿主 · 空闲 `0%` CPU · 100% 本地遥测 · 宿主换色按需开启。**  
> Oasis 将 **Antigravity 桌面端**、**`agy` CLI**、ACP 代理（T3 / Orca）与 **SSH / WSL2** 远程会话统一收束至一处克制、通透、经得起全天凝视的工程工作台。

---

## 快速安装

### 方式一：一句话让 AI 自动安装 *（推荐）*

直接复制下面这句话发给 **Antigravity**（或 `agy` / Claude Code / Codex）：

```text
帮我为本地的 Antigravity App 和 agy CLI 安装 https://github.com/vimday/agy-oasis：克隆仓库，运行当前平台的安装脚本（macOS/Linux/WSL2 执行 ./scripts/install.sh，Windows 执行 .\scripts\install.ps1），并用 `agy-oasis doctor` 校验安装结果。
```

### 方式二：手动安装或零安装浏览器预览

| 方式 | 命令 |
| :--- | :--- |
| **macOS · Linux · WSL2** | `git clone https://github.com/vimday/agy-oasis.git && cd agy-oasis && ./scripts/install.sh` |
| **Windows PowerShell 5.1+** | `git clone https://github.com/vimday/agy-oasis.git; cd agy-oasis; .\scripts\install.ps1` |
| **零安装离线体验** | `npm ci && npm run preview:studio` *（用浏览器直接打开 `dist/studio-preview.html`）* |

安装完成后打开 Antigravity 并点击左侧边栏 **绿洲（Oasis）**（或随时按下 `Alt+Shift+O` / `⌥⇧O`）。**宿主主题换色**与**宿主界面翻译**默认关闭，完全尊重原生界面。

---

## 三大场景，零负担切换

| 场景模式 | 适用场景 | 开箱默认体验 |
| :--- | :--- | :--- |
| **Zen · 安静专注** | 深度阅读、架构设计与写作 | 保留上下文与配额指示，隐藏动效与伴侣，保持静音。 |
| **Studio · 跟进任务** *（默认）* | 跟进 Agent 并行推进 | 开启**编程乐队（Vibe Band）**、进度球、Token 速率、缓存命中与外圈光环，保持静音。 |
| **Stage · 打字演奏** | 边打字边弹奏世界名曲 | 升起 3D 毛毡三角钢琴与伴侣，**自动开启毛毡钢琴声**（完美兼容中文输入法）。 |

<p align="center">
  <img src="./docs/assets/oasis-quick-controls-zh-CN.png" alt="Oasis 快捷面板中文实景：三张模式卡、宿主主题/明暗/材质/伴侣快捷芯片与带燃烧速率 ETA 的双周期配额" width="420" />
</p>

随时按下 `Alt+Shift+O`（`⌥⇧O`），无需离开当前对话即可秒切模式、轮换**伴侣克制度**（`安静` / `温和` / `灵动`）、开关宿主主题、查看**实时配额燃烧速率 ETA** 或一键直达代理与各项设置，全面板零滚动。

---

## 1 · 主题、空间毛玻璃与出版级排版

基于 **OKLCH 感知五层高程** 与 **APCA-W3 + WCAG 双轨对比度求解**，Oasis 把 Antigravity 打造成无割裂边界、久看不累的出版级工程桌面。

- **42 套精调主题 + 28 套原生 Antigravity 主题**：由 **绿洲棱镜 Oasis Prism**、**天青汝窑 Celadon**、**徕卡光圈 Aperture**、**丝绒暮金 Velvet**、**浮世浪墨 Kanagawa**、**墨纸柔光 Flexoki**、**静域青石 Atelier**、**极简冷岩 Monolith** 与 **枯山石庭 Kanso** 等 14 套双极旗舰领衔，另内置 28 套零 CDP 原生主题（可在 **设置 → 外观 → 预设** 直接切换），并支持 `agy-oasis theme cli-sync` 一键同步至 `agy` CLI。
- **出版级双色光学（`素雅 minimal` / `均衡 balanced` / `杂志 editorial`）**：让各主题光学色板克制融入日常 Markdown——通透宝石色行内 `<code>`、冷暖呼应的思考态斜体、用户气泡与引用块 `2px` 双色渐变标尺、可选 **0 FPS 哑光微颗粒** 与对比感 **标题展示体混搭**。
- **活动行连体艺术字 & 12 套本地字体套件**：在代码注释以及 `Worked for` / `Message from` / `Explored` / `Rebasing` 等实时活动标签上优雅统一 *FiraCode* / *Maple Mono NF CN* 连笔斜体，正文、文件名与命令保持清晰端正；自带本机字体就绪状态与一键复制 `brew install --cask` 提示。
- **像素级零边框一体化 & 空间液态毛玻璃**：三栏严丝合缝零残框（`扁平 Flat` 模式），原生 CSS `mask-image` 对话上下滚动羽化，仅在浮层启用 Tahoe 液态毛玻璃；无外层光环时默认启用多彩流光输入底线（与外环严格互斥）。

![Oasis 六大旗舰主题宿主界面实景：绿洲棱镜 Oasis Prism、天青汝窑 Celadon、徕卡光圈 Aperture、丝绒暮金 Velvet、墨纸柔光 Flexoki 与浮世浪墨 Kanagawa，含零边框一体化、出版级双色光学与统一连体活动行](./docs/assets/oasis-themes-showcase.png)

![Oasis 外观工坊中文实景：展示绿洲棱镜 Oasis Prism 暗色、APCA 对比度预览、展开的材质与氛围精调抽屉、正文微彩、哑光颗粒、标题展示体与全部 42 套 OKLCH 主题](./docs/assets/oasis-appearance-zh-CN.png)

<details>
<summary><strong>查看按四大美学流派策展的全部 42 套 OKLCH 主题与 <code>oasis1:</code> 分享码</strong></summary>

- **双极高定旗舰（14 套）** *（`mode: 'auto'` 下自动配对专属深浅母版）*：
  `prism` *（绿洲棱镜 · 冷瓷白 / 丝绒炭蓝）* · `celadon` *（天青汝窑 · 宋瓷天青 / 影青墨釉 × 金缮金）* · `aperture` *（徕卡光圈 · 冷银白 / 暗房镁黑 × 绯红）* · `atelier` *（默认 · 静域青石）* · `velvet` *（丝绒暮金 · 玫瑰羊绒金）* · `kanagawa` *（浮世浪墨 · 松烟丝绒黑）* · `flexoki` *（墨纸柔光）* · `monolith` *（极简冷岩 · Linear/Geist）* · `kanso` *（枯山石庭 · 宣纸 × 苔藓青玉）* · `rams` *（博朗极境 · 哑光石材 × 博朗橙）* · `ocean` *（深海平境 · Material 青绿）* · `folio` *（墨笺书房）* · `inkslate` *（幽蓝墨境 · Ghostty/Neovim）* · `nocturne` *（星夜琉璃）*
- **浅色书房（9 套）**：`mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **扁平与黑金暗色（4 套）**：`onyx` *（施坦威玄墨黑金）* · `palenight` · `oceanic` · `darker`
- **经典暗色（15 套）**：`moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

支持 **四档界面材质**（`层次` / `发丝线` / `精框` / `扁平`）、**三档浮层玻璃**（`实色` / `微透` / `液态`）、**三档正文微彩**、**三档语法克制度**（`预设` / `静谧` / `极简`）、`⌘K` 命令面板方向键零写入实时预览，以及一行 **`oasis1:` 主题分享/导入码**。

</details>

---

## 2 · 十大灵动桌面伴侣与开放生态

由原生 **macOS Metal 3.0 灵动骨骼引擎**（互动 `120 Hz` ProMotion、遮挡或休眠严格 `0.0%` CPU）与 **Studio WebGL 2.5D 舞台** 驱动，内置 **6 位精修经典伴侣**、**4 位全新原创 AI 拟人伴侣**，并完整开放 **Confirmo / Codex** 社区生态导入。

- **6 位经典伴侣**：**小白（`pup`）** & **小金毛（`golden`）** *（Moonlab 原画 + 72 帧步行与唤醒动画）* · **蓝鲸娘 / 蓝色大肥鱼（`whale`）** *（DeepSeek 蓝鲸拟人 + 双脚落地编程站姿与独立双层摆尾）* · **Rocky（`rocky`）** *（《挽救计划》五足三指厄里迪亚工程师 + 爵士手）* · **Joi（`joi`）** *（7 套穿搭 + Metal 3.0 体积光全息投影）* · **TARS（`tars`）** *（《星际穿越》2+2 拐杖步态 + 360° 米勒星风车翻滚）*。
- **4 位原创 AI 拟人伴侣**：**Claude 娘（`claude`）** · **Gemini 双子星（`gemini`）** · **ChatGPT 白龙娘（`chatgpt`）** · **Grok 暗夜双马尾（`grok`）**——每位均配齐 **6 套全接地姿态**（`idle / working / waiting / happy / error / sleep`）、**72 帧 24 fps 实录 `walk.webp` 与 `greet.webp` 动画**、Metal `mode == 6` 专属 `rig.png` 呼吸发丝摆动，以及数据驱动的双语 `companion.json` 台词库。
- **开放社区导入**：将任意 **Confirmo（`8×7`）** 或 **ChatGPT/Codex（`8×9` / `8×11` 16 扇区视线追踪）** 的 PNG / WebP / ZIP / 文件夹直接拖入 Studio（或执行 `agy-oasis pet import <路径>`），自动完成 `#FF00FF` 品红抠图与 2px 去紫边，支持自定义 `idle` + `walk` 覆盖，即刻接入 Oasis 震动反馈、屏边探头与 Hook 遥测。
- **全感官微交互**：Force Touch 触感震动、零录屏权限 **窗口顶边停靠（Perch）**、**Smart Presence 智能避让**、**多 Agent 轨道卫星光点**（`1–4` 枚，点击直达对应会话）、SQLite 持久化 **亲密度 `Lv.1..5`** 与 TARS 幽默度、可选毛玻璃桌面行情，以及跟随宿主语言（`en`/`zh-CN`/`zh-TW`）的零 LLM 语境插值台词。

![Oasis 全部 10 位内置桌面伴侣一览：6 位经典伴侣与 4 位原创 AI 拟人伴侣（Claude 娘、Gemini 双子星、ChatGPT 白龙娘、Grok 暗夜双马尾）](./docs/assets/oasis-companions-gallery.png)

![Oasis Studio 桌面机器人与伴侣设置卡片中文实景：展示经典 6 位与 AI 拟人 4 位分组阵容、实时 2.5D 舞台、快速互动与 macOS 悬浮选项](./docs/assets/oasis-desktop-pet-zh-CN.png)

<details>
<summary><strong>十位伴侣详情、互动手势、全息 Joi 与本地视频指南</strong></summary>

| 分组 | ID | 伴侣 | 标志特性 |
| :--- | :--- | :--- | :--- |
| 经典 | `pup` | **线条小狗 · 小白** | Moonlab 断线笔触、全程直立耳 72 帧步行、15 fps 唤醒与击掌 |
| 经典 | `golden` | **线条小狗 · 小金毛** | 全身落地欢庆与皇冠造型、72 帧步行、接网球与双狗彩蛋 |
| 经典 | `whale` | **蓝鲸娘 · 大肥鱼** | DeepSeek `#4D6BFE`、双层独立摆尾、水手服与 Q 版实录步行 |
| 经典 | `rocky` | **石头 · Rocky** | 五足三指原著解剖结构、氙石/EVA 造型、24 fps 五足横行与碰拳 |
| 经典 | `joi` | **Joi · 光影伴侣** | 7 套造型、Metal 3.0 体积光全息投影（零拷贝 HEVC 透明视频）、手势引导 |
| 经典 | `tars` | **TARS · 柱形机甲** | 四块拉丝钛金机身、2+2 拐杖步态、360° 风车翻滚、五档幽默度 |
| AI 拟人 | `claude` | **Claude 娘 · 小C** | 橙发书房优等生 + 像素小蟹 Clawd · 6 套姿态 + 72 帧步行/问候 · `companion.json` |
| AI 拟人 | `gemini` | **Gemini 双子星** | 紫蓝异瞳星空猫耳 · 6 套姿态 + 72 帧步行/问候 · `companion.json` |
| AI 拟人 | `chatgpt` | **ChatGPT 白龙娘** | 银发白龙前辈 + 翡翠回纹光球 · 6 套姿态 + 72 帧步行/问候 · `companion.json` |
| AI 拟人 | `grok` | **Grok 暗夜双马尾** | 暗夜双马尾 + 小红熊猫 · 6 套姿态 + 72 帧步行/问候 · `companion.json` |

- **高频手势**：轻点头部/身体触发 24 fps 问候 · 轻点小狗爪子击掌 · 长按 `380 ms` 后滑动揉抱 · 直接拖动换位并平滑迈步 · 按住 `⌥ Option` 轻点或选「快速互动 → 持续步行」循环散步 · 点状态胶囊查看并行任务（待确认置顶）。
- **全息 Joi（`--style auto` / `--style hologram`）**：等待持续 2.5 秒后出现约 24 秒，或连续待机 45 秒后出现约 12 秒（Zen / 休眠 / 错误 / 减少动态效果下自动静默）；轻点发声互动、悬停 2.5D 透视、滚轮触发相位校准，也可通过 **Studio → 选择本地视频** 或 macOS **Joi 本地视频** 挂载个人 MP4/MOV（仅保存在本机 `$AGY_OASIS_HOME/pet-local/joi.path`，绝不打包上传）。
- 更多动作图集与自定义规范详见 [步行动作与自定义素材](./docs/pet-walk.md)。

</details>

---

## 3 · 遥测驾驶舱与 20 款无边框舞台

### 多代理指挥泳道、精确后端模型 ID、配额燃烧速率与本地专注卡
在工作区查看 Antigravity App、`agy` CLI、ACP、Subagent 与外部 Worker 的待处理、执行中和近期完成会话。配额视图按 5 小时与 7 天分别估算剩余时间。你还可以检查缓存与上下文、固定行情，或在本机导出 `1600 × 840` 专注卡。

用量页按**返回的模型 ID 和数值枚举**区分请求。点击 `gemini-4-neon` 只统计该行对应的记录，趋势、明细和导出同步联动（再次点击取消筛选），手动输入仍支持模糊查询；命中 `gemini-4-neon-control` 等灰度/实验变体时以琥珀色 **灰度变体** 徽标高亮提示，缺少响应 ID 时显示“未确认”，同一展示名被路由到多个后端 ID 或枚举时自动展开 **后端灰度/路由切换** 提示并列出冲突 ID。

请求明细滚动保留 30 天。CLI 的 `agy-oasis usage --days 15 --compare` 可比较相邻两个 15 天窗口。更长的环比需要超出保留期的数据，命令会说明原因并保留本期结果。

![Oasis 完整工作区中文实景：展示双环配额与燃烧速率 ETA、多代理指挥泳道、实时行情、今日专注与会话列表](./docs/assets/oasis-overview-zh-CN.png)

![Oasis Usage 遥测分析中文实景：展示 5 槽 KPI 与 TTFT P50/P90 分位数、精确后端模型 ID 与返回 ID 数量、三曲线联动图及 Token/延迟瀑布抽屉](./docs/assets/oasis-usage-zh-CN.png)

### 20 款无边框交互舞台 + 10 首名曲毛毡钢琴
自然生长于输入框边缘（**0 矩形底框、0 裁剪黑盒**），实时响应每次击键与 Token 速率脉冲，静置后平滑归零至 `0 FPS`。

![Oasis 六款旗舰无边框实时舞台实景：Vibe Band 编程乐队、光学焦散织机、金缮流金裂纹、共振单摆、克拉尼沙图与折纸波纹](./docs/assets/oasis-stages-gallery.png)

![Oasis 夕照专注卡，100% 本地生成，仅含日期、专注时长与对话轮次](./docs/assets/oasis-dusk-zh-CN.png)

<details>
<summary><strong>查看全部 20 款交互动效引擎与 10 首内置钢琴名曲</strong></summary>

- **20 款舞台引擎**：`band` *（编程乐队 + 黑客代码雨：默认 4 人，多窗口并行自动扩编至最多 10 人并随 Token 速率实时变频）* · `caustic` *（光学焦散织机）* · `kintsugi` *（金缮流金裂纹）* · `murmur` *（暮光椋鸟群舞）* · `pendulum` *（共振单摆）* · `chladni` *（克拉尼沙图）* · `origami` *（折纸波纹）* · `celestial` *（开普勒星轨）* · `koi` *（水墨锦鲤池）* · `ferro` *（铁磁流体波 + 李萨如示波器）* · `arcade` *（可玩霓虹微街机）* · `piano` *（3D 双重擒纵毛毡钢琴）* · `melodyhop` · `duel` · `cyberrun` · `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`。
- **10 首内置钢琴名曲** *（随逐字敲击推进，兼容中文输入法，支持 Web Audio 与可选 macOS 原生 CoreAudio 三角钢琴）*：《月光》·《降 E 大调夜曲》·《Antigravity 失重幻想曲》·《吉诺佩蒂》·《D 大调卡农》·《致爱丽丝》·《月光奏鸣曲》·《G 大调小步舞曲》·《C 大调前奏曲》·《格诺辛》。

</details>

---

## 4 · 全能效率套件

| 领域 | 核心能力 |
| :--- | :--- |
| **输入框与侧栏增强** | 原生 **Git 分支与 Worktree 切换胶囊**、大文件拖入（`@path`）与侧栏文件夹拖放、可选 **安全版 Turbo 自动放行守卫**（仅限 `once`/`session`，严拦截高危/永久授权）、侧栏活动光束与创建日期、可钉住常开的概览浮窗、原生 **Fork**、**编辑重发**、Markdown 导出、`/compact` 与 `/` 全站即时搜索。 |
| **多账号与非 TUN 代理** | 系统钥匙串加密多账号切换与配额低谷自动切号；**非 TUN 代理智能探针**、系统代理自动发现与一键 HTTP/2 兼容修复（`GODEBUG=http2client=0`），原生支持 HTTP `CONNECT` / `socks5` / `socks5h`。 |
| **AI 助手与外部 Agent** | 免费 Google GTX / Edge / LLM **思考与标题翻译**、意图预测与工作区感知提示词润色；**Codex / Claude Code / 自定义 API / Companion Mod** 外部 Worker 编排（`backend::model` 路由、并发限流与 `agentapi` 唤醒）；内置 **10 大 MCP 工具** 与 **97 个强类型 JSON-RPC 接口**。 |
| **本地沙箱预览与同步** | 工作区沙箱直览 `.xlsx` / `.xls` / `.csv` / `.tsv` / `.docx` 与能力令牌隔离的本地 HTML；**跨机 WebDAV 同步与原子回滚恢复** + 共享目录用量同步；JSON 配置备份与诊断环形日志。 |
| **热更新与无感恢复** | **应用内与 CLI SemVer 2.0 一键热更新**（`Stable`/`Beta`、走代理、归档+逐文件 SHA-256 校验、原子回滚）；可选 **宿主升级自动恢复**（`agy-oasis relaunch auto-on`）；macOS 刘海微胶囊中继与 `CGDisplayIsInMirrorSet` 投屏自动静音/Auto-Zen 护航。 |
| **开放扩展与 13 语言** | 热重载 `entity` / `sound` / `theme` / `scene` / `rules` 扩展包（内置 Nyx / Moss / Kanso / Lantern / Bonsai）；完整覆盖 `en`、`zh-CN`、`zh-TW`、`fr`、`ja`、`ko`、`de`、`es`、`ru`、`vi`、`pt-BR`、`tr`、`th` 十三语种。 |

---

## 工程架构与隐私底线

```text
Antigravity App / agy CLI
  ├── 6 大生命周期 Hook ──▶ 原生 C11 Hook 探针（零堆分配 · UDS / 命名管道 / UDP + spool.jsonl）
  │                                  │
  │                                  ▼
  ├── CDP Hub & Swarm ◀──▶ 单主循环本地 Sidecar（127.0.0.1 + timingSafeEqual + Host 白名单）
  │      │                    ├── SQLite WAL + 预处理语句缓存（~/.gemini/oasis/oasis.db）
  │      │                    ├── 严格只读快照读取器（App / CLI / ACP / SSH / WSL2）
  │      │                    ├── 系统凭据库、流式 SOCKS5/HTTP 代理与路径沙箱预览
  │      │                    └── MCP Stdio / HTTP 桥接（内联 ui://oasis/card.html）
  │      ▼
  └── Shadow-DOM 舞台层（OasisMotionClock · 懒加载 Studio SPA & WebGL · 空闲 0% CPU · 音频自动挂起）
```

| 工程红线 | 实测基线（`v2.36.0`） |
| :--- | :--- |
| **TypeScript 严格规范** | **545** 个 TS/TSX 模块 · **0 个 `any`** · `tsc --noEmit` 零错误 · 单文件严格 **≤ 350 LOC** |
| **原生 macOS 与 C11 探针** | **35** 个 Swift 模块（最大 `1,112 / 1,200 LOC`）· C Hook **0 堆分配符号**（中位耗时 `1.5 ms`） |
| **浏览器产物纯净度** | 零 Zod · 零 `eval` / `innerHTML` · `stage-ui.js 925 / 1280 KB` · `studio-ui.js 957 / 960 KB` |
| **全平台自动化验收** | **808 项测试全绿**（含原生 Swift 探针与生产产物 VM 冒烟），覆盖 4 组 CI 矩阵（`macOS` / `Windows` / `Ubuntu Node 22 & 22.14`）及双插件严格校验（`agy-oasis` 与 `agy-oasis-themes` 均为 `0` 告警） |
| **隐私与零侵入安全** | 永不修补 `app.asar` 或 `~/.gemini/config/config.json` · 数据隔离在 `~/.gemini/oasis/`（`0o600`/`0o700`）· WebDAV / AI 助手 / 远程代理默认关闭 · 详见 [SECURITY.md](./SECURITY.md) |

---

## 更新、快捷键与 CLI

### 一键热更新

- **Antigravity 内部**：点击 Oasis 版本徽标（或进入 **系统健康 → 版本与更新**），选择 `Stable` 或 `Beta` 并点击 **立即更新**（SHA-256 校验，失败自动回滚）。
- **终端 CLI**：`agy-oasis update --check` · `agy-oasis update` · `agy-oasis update --channel beta`

### 快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt+Shift+O`（`⌥⇧O`） | 打开**快捷面板** |
| `Alt+Shift+K`（`⌥⇧K`）/ `⌘K`（`Ctrl+K`） | 打开**命令面板**（切会话、方向键实时预览主题、`/compact`、导出 Markdown） |
| `Alt+Shift+M`（`⌥⇧M`） | 一键静音 / 取消静音 |
| `Alt+Shift+E`（`⌥⇧E`） | 润色当前输入框提示词 |
| `/` *（在 Oasis 页面内）* | 全站即时搜索设置、会话、模型与主题 |

### CLI 命令参考

<details>
<summary><strong>展开全部 <code>agy-oasis</code> CLI 命令（20 条 · 全面支持 <code>--json</code> 与 <code>--no-color</code>）</strong></summary>

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出单行终端状态与 5h / 7d 配额余量 |
| `agy-oasis tui [--once] [--no-color]` | 交互式终端驾驶舱（`1`/`2`/`3` 切模式、`m` 静音、`r` 刷新、`q` 退出） |
| `agy-oasis scene [zen\|studio\|stage] [--json]` | 查看或切换工作区模式（`stage` 自动开启钢琴声） |
| `agy-oasis piano [ambient <off\|brown-noise\|rain-window\|lofi-warmth>\|mute\|unmute\|typing-mode\|loop-mode\|visualizer\|track] [--json]` | 选曲、零素材程序化专注声景、打字/循环模式、切换动效或静音控制 |
| `agy-oasis pet [status\|on [char]\|off\|character\|style\|size\|anchor\|import <路径>\|list\|remove <id>\|say <文本>\|chat [文本]\|poke\|stroll\|chase\|trick\|dance\|spin\|treat] [参数]` | 召唤并互动全部 10 位内置伴侣（`pup` / `golden` / `whale` / `rocky` / `joi` / `tars` / `claude` / `gemini` / `chatgpt` / `grok`）或 `custom:<slug>` 社区包（`--style`、`--size`、`--temperament`、`--roam`、`--smart-presence`、`--market`、`--price-only`、`--id`、`--name`、`--physics`、`--blend`） |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off\|font\|fonts\|prose\|grain\|headings\|cli-sync\|cli-stop]` | 切主题、配置 12 套字体与出版级双色光学（`minimal`/`balanced`/`editorial`、颗粒、展示标题），或同步 57 份主题至 `agy` CLI |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | 分析 Token、缓存命中、估算费用及跨周期对比 |
| `agy-oasis journal [--days N] [--json]` | 查看近 N 天本地专注时长、轮次与连续记录 |
| `agy-oasis recap [--json]` | 输出今日 Markdown 或 JSON 专注复盘 |
| `agy-oasis search <query> [--scope all\|transcript\|artifact\|code\|command] [--limit N] [--json]` | 极速检索本地 App 与 CLI 对话、Artifact、代码块与命令日志 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置 13 国语言界面 |
| `agy-oasis packs [import-prismpet [dir]] [--json]` | 列出、校验或导入扩展包 |
| `agy-oasis completion <zsh\|bash\|fish>` | 生成对应 Shell 自动补全脚本 |
| `agy-oasis doctor [-v\|--verbose] [--json]` | 诊断 Node、SQLite、Hook、Sidecar、配额、更新与原生二进制状态 |
| `agy-oasis validate [dir] [--json]` | 严格校验指定目录的 Oasis 插件产物 |
| `agy-oasis version` / `--version` | 打印当前已安装的 Oasis 版本号 |
| `agy-oasis relaunch [auto-on\|auto-off] [--dry-run] [--json]` | 携带 CDP 与代理平滑重启 Antigravity，或切换升级后自动恢复 |
| `agy-oasis update [--check] [--rollback] [--channel stable\|beta] [--json]` | 检查 GitHub Releases、执行 SHA-256 校验原子热更新或一键回滚 |
| `agy-oasis install` / `uninstall [--purge]` | 安装或卸载插件与启动器（`--purge` 一并清理 `~/.gemini/oasis/`） |

</details>

---

## 开发与验证

```bash
npm run typecheck          # 全仓 TypeScript strict 类型检查（0 any）
npm run build:native       # 编译通用原生 C11 Hook 与 macOS Swift 伴侣
npm run build              # 严格模式构建 dist/plugin/ 与 dist/marketplace-themes/
npm run check:hygiene      # 校验 <=350 TS LOC、<=1200 Swift LOC 与产物体积上限
npm test                   # 运行全部 808 项自动化测试（含 Swift 探针与生产产物 VM 冒烟）
npm run validate:dist      # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio     # 生成离线交互预览 dist/studio-preview.html（可加 --full-motion）
```

## 贡献、安全与许可证

架构规范与工程红线详见 [CONTRIBUTING.md](./CONTRIBUTING.md)，本地安全模型与漏洞报告通道详见 [SECURITY.md](./SECURITY.md)。

## 许可证

[MIT](./LICENSE)
