# 绿洲 · Oasis for Antigravity (`agy-oasis`)

<p align="center">
  <strong>专为 Antigravity 桌面端与 <code>agy</code> CLI 打造的高定感官工作区、遥测驾驶舱与全能效率套件。</strong>
</p>

<p align="center">
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><strong>v2.0.3 120fps 丝滑流体 · Living Companions</strong></a> ·
  <a href="./README.md">English</a> ·
  <a href="#一句话让-ai-自动安装">一句话安装</a> ·
  <a href="#核心亮点">核心亮点</a> ·
  <a href="#审美设计理念">审美理念</a> ·
  <a href="#工程架构与硬指标">工程架构</a> ·
  <a href="#应用内与-cli-一键热更新">一键更新</a> ·
  <a href="#agy-oasis-cli-命令参考">CLI 手册</a> ·
  <a href="./CHANGELOG.md">更新日志</a>
</p>

---

### 一句话让 AI 自动安装

直接复制下面这句话发给 **Antigravity**（或 `agy` / Claude Code / Codex），即可全自动克隆、构建、安装并完成健康自检：

```text
帮我为本地的 Antigravity App 和 agy CLI 安装 https://github.com/vimday/agy-oasis：克隆仓库，运行当前平台的安装脚本（macOS/Linux/WSL2 执行 ./scripts/install.sh，Windows 执行 .\scripts\install.ps1），并用 `agy-oasis doctor` 校验安装结果。
```

---

![Oasis v1.2 双极性 Braun / Teenage Engineering 精密仪器风 Zen、Studio 与 Stage 模式卡片](./docs/assets/oasis-modes-zh-CN.png)

Oasis 将 **Antigravity 桌面端**、**`agy` CLI**、ACP 代理（T3 / Orca）与 **SSH / WSL2** 远程会话汇聚进同一零侵入工作区——融合与 Antigravity 原生界面浑然一体的视觉语言，在严守 **空闲 `0%` CPU** 工程底线的前提下，提供双环配额洞察、四舱细线遥测台、实时行情、**24 套感知均匀 OKLCH 主题**、**20 款无边框实时交互舞台**、**宿主升级后自动恢复**与 **Antigravity 内置一键热更新**。

| 场景模式 | 适用场景 | 开箱默认体验 |
| :--- | :--- | :--- |
| **Zen · 安静专注** | 读代码、写设计方案 | 保留上下文与额度指示，隐藏动效与伙伴，保持静音。 |
| **Studio · 跟进任务** *(默认)* | 跟进 Agent 推进工作 | 开启**编程乐队（Vibe Band）**、进度球、生成速度、缓存命中与窗口光环，保持静音。 |
| **Stage · 打字演奏** | 边打字边弹奏世界名曲 | 升起 3D 毛毡三角钢琴与伙伴，**自动开启毛毡钢琴声**（完美兼容中文输入法）。 |

在任意对话中按下 `Alt+Shift+O`（macOS 为 `⌥⇧O`），无需离开当前会话即可秒切模式、查看双周期配额与直达各项设置。

---

## 实景预览

### 统一概览、双环配额与实时行情（支持 A 股 / 港股 / 美股 / 加密）
一屏聚合 App / CLI / ACP 活跃与待处理会话、5 小时 & 7 天额度匀速消耗对比、今日专注生态瓶，以及支持 **上证 / BTC / 贵州茅台（`600519.SH`）/ 港股 / 美股** 自由钉选的实时行情卡片。

![Oasis 完整工作区概览，展示双环配额、实时行情、今日专注与多端会话列表](./docs/assets/oasis-overview.png)

### 零滚动快捷面板（`Alt+Shift+O`）
一键切换 **Zen / Studio / Stage**，按当前模式动态呈现高频控件（动效切换 / 曲目选单 / 专注开关），顶栏清晰标注「已微调」状态徽章，底栏严格单行对齐「打开绿洲 / 用量 / 外观 / 场景 / 侧栏」。

<p align="center">
  <img src="./docs/assets/oasis-quick-controls-zh-CN.png" alt="Oasis 快捷面板实景：三张模式插画卡、顶栏已微调徽章、实时双周期额度与严格单行底栏" width="420" />
</p>

### 20 款无边框实时交互舞台（Canvas 2D 零硬边框）
悬浮生长于输入框边缘（**0 矩形底框、0 裁剪黑盒**），实时响应每次击键、点击互动与 AI 流式脉冲，静置后自动平滑归零至 `0 FPS`。

![v1.2 六款旗舰无边框实时舞台实景：Vibe Band 编程乐队、光学焦散织机、金缮流金裂纹、共振单摆、克拉尼沙图与折纸波纹](./docs/assets/oasis-stages-gallery.png)

> 全部 20 款动效引擎：`band`（编程乐队 + 黑客代码雨）· `caustic`（光学焦散织机 Caustic Loom）· `kintsugi`（金缮流金裂纹 Kintsugi Seam）· `murmur`（暮光椋鸟群舞 Starling Murmuration）· `pendulum`（共振单摆 Pendulum Wave）· `chladni`（克拉尼沙图 Chladni Sand）· `origami`（折纸波纹 Kinetic Origami）· `celestial`（开普勒星轨引力交响）· `koi`（水墨锦鲤池）· `ferro`（64 节点铁磁流体波 + 李萨如示波器）· `arcade`（可玩霓虹微街机）· `piano`（3D 双重擒纵毛毡钢琴）· `melodyhop` · `duel`（暗影对决）· `cyberrun`（矢量奔跑者）· `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`。

### 桌面机器人与六大灵动伴侣（小白 · 小金毛 · 蓝鲸娘 · 石头 Rocky · Joi · TARS + 120fps Metal 软体引擎/口型同步）
内置六款 **4K 级全动态多姿态桌面伴侣**（全套 **65 张 `640×640` 4K 母版高清透明 RGBA WebP 动作帧**，含全部 6 位角色的零位移发声口型帧）与 **60–120fps ProMotion Metal 3.0 软体网格引擎**（静置严格 **`0.0%` CPU/GPU**，桌面 `3×2` / 窄侧栏 `2×3` 对称阵容）：
- **线条小狗 · 小白（`pup`）与小金毛（`golden`）**：1:1 像素级复刻韩国 Moonlab 官方微信表情画风，各自拥有 **13 款正版官方姿态与皮肤**（含电脑桌双帧敲键盘、独立阅读/等待、`> o <` 急眼、枕头趴睡、保留原版 `:3` 曲线的开口说话帧 `talk` + **国王王座 / 勇敢骑士 / 圣诞围巾 / 双狗贴贴** 一键换装）。
- **DeepSeek 蓝鲸娘 · 蓝色大肥鱼（`whale`）**：还原社区人气 DeepSeek 拟人化蓝鲸少女（`#4D6BFE` 电光蓝、鲸鱼背鳍呆毛、怀抱「小肥鱼」公仔、庆祝干饭**白米饭**、`<think>` 深海星光涟漪与经典「服务器繁忙，请稍后再试」流汗喜剧态），共 **11 款姿态与 4 种造型**（深海蓝白水手服 / 软糯鲸鱼连帽衫 / R1 星光推理披风 / **蓝色大肥鱼本体 `plush`** + Live2D 级说话开合嘴 `talk`），配深海利底亚和弦与玻璃泡泡特效。
- **石头 · Rocky（`rocky` · 《挽救计划》）**：4K 电影写实盲眼火山岩厄里迪亚工程师，升级至 **10 态 + 3 套涂装**（含专属 **「碰个拳！」`waiting` 姿态**、21 枚深凹气孔熔金发声共振帧 `talk`、**琥珀氙石晶甲 `xenonite`** 与 **圣母号深空 EVA `eva`**），自带厄里迪亚双音共振和弦。
- **Joi（`joi` · 《银翼杀手 2049》）**：**8 款精选现代赛博全息形象与轻启说话帧**（巨幕全息、棱镜幻梦 Cyber Neon、雨夜透明雨衣、暗夜旗袍、飞车黑衣风衣、霓虹同频、天台信号定格 + `talk`），悬浮于纤薄阳极钛黑光学焦散环之上，搭载电影级 GPU DNEG 等离子扫描切装与面部洁净流光。
- **TARS（`tars` · 《星际穿越》）**：Braun / Teenage Engineering 工业美学拉丝钛金四柱方块机甲，内置微距 OLED 遥测屏与暖琥珀 **笑话提示灯（Cue Light）**，共 **10 态 + 3 款涂装**（拉丝钛金 TARS / 哑光石墨 CASE / 永恒号陶瓷白 EVA + 11 柱细格青色 OLED 声波发声帧 `talk`）与《星际穿越》四度管风琴和弦。

搭载 **60–120fps Metal 3.0 软体呼吸与 2.5D 视线微透视、灵动岛弹性毛玻璃气泡、靠边探头（Peek-a-Boo）、真实音节口型同步、16 种舒缓肢体语言、六大招牌互动道具、浑然一体桌面行情与全身形象光学缩放**（横跨 Sidecar / Full Oasis `/oasis` 展台、全平台输入框舞台与 macOS 原生 `NSPanel` 悬浮桌宠 `sm/md/lg/xl`，对 **Joi `1.34×`（最高 `234pt`）** 与 **蓝鲸娘 `1.22×`（最高 `214pt`）** 自动光学放大，静置自动沉睡 **`0.0%` CPU/GPU**）：支持 **靠边探头（拖至屏幕边缘自动半身躲藏、悬停丝滑探出）**、**渐进暖意摸头与 WWDC18 丝滑惯性轻滑**、**说话嘴巴/气孔/OLED 实时同步动效与 `💬 聊一句`（`agy-oasis pet chat`）**、**六大专属绝技**、**四拍欢庆舞（`dance`）**、**接地 2.5D 元气轻跃**、**桌面漫步巡逻与不挡点击追光标**、**会话亲密度（`Lv.1..Lv.5`）**、默认关闭且支持「**仅显示价格**」隐私模式的 **毛玻璃桌面行情**，以及 **每位伴侣 20 条拟真随机台词 + 15 条行情随口聊**。支持 `~/.gemini/oasis/pet-art/{char}/{pose}.{webp,png}` 自定义立绘替换。

![六款全动态多姿态桌面伴侣（线条小狗小白与小金毛、DeepSeek 蓝鲸娘/蓝色大肥鱼、挽救计划石头 Rocky、银翼杀手 2049 Joi、星际穿越 TARS）在深浅双极性下的实时状态全景图](./docs/assets/oasis-companions-gallery.png)

![Oasis Studio 桌面机器人与伴侣设置卡片中文实景：展示对称 3×2 六伴侣阵容、DeepSeek 蓝鲸娘白米饭庆祝态、造型切换、随机盲盒、巡逻与快速互动、输入框舞台同步与 macOS 悬浮参数](./docs/assets/oasis-desktop-pet-zh-CN.png)

### 24 套 OKLCH 感知主题与实时对比工坊
涵盖 9 套浅色（含朱印和纸 `washi`、暖灰洞石 `travertine`、青花冷瓷 `porcelain`、宇治茶笺 `matcha`、初樱和纸 `sakura`）与 15 套深色（含勃艮第绒 `bordeaux`、冷钛银幕 `titanium`、曜碳朱砂 `carbon`、黛青古铜 `verdigris`、Rose Pine、Dracula、Tokyo Night、Catppuccin、Nord、星际漫步与赛博朋克）高定配色，支持 OKLCH 四维精调、主题对比、自定义 CSS 与 `agy` 终端同步——默认**完全不侵入宿主原生外观**，开启即生效。

![Oasis 外观工坊实景：24 套建筑层级 OKLCH 色卡、曜碳朱砂预览、WCAG AAA 对比度标识与 OKLCH 滑块](./docs/assets/oasis-appearance.png)

### 本地专注打卡卡片（`1600 × 840` PNG）
点击 35 天热力图任意日期即可在本地生成「晨雾 / 夕照 / 星空」高清分享卡，仅保留日期、专注时长与对话轮次，零隐私泄露。

![Oasis 夕照专注卡，展示专注时长、对话轮次与日期](./docs/assets/oasis-dusk-zh-CN.png)

---

## 核心亮点

- **桌面端 + CLI + 远程全打通**：基于共享 SQLite WAL（`~/.gemini/oasis/oasis.db`）统一汇总 Antigravity App、`agy` CLI、T3 / Orca 等 ACP 会话、SSH 远程工作机与 WSL2 CDP 中继。
- **声学工艺与 10 首名曲打字演奏**：内置《月光》《降 E 大调夜曲》《Antigravity 失重幻想曲》《吉诺佩蒂》《D 大调卡农》《致爱丽丝》《月光奏鸣曲》《G 大调小步舞曲》《C 大调前奏曲》《格诺辛》10 首精选曲目，逐字敲击（含中文输入法）流淌音符；Web Audio 物理合成毛毡/卡林巴/机械敲击/细雨音色，macOS 更支持可选原生 Swift CoreAudio 三角钢琴伴侣。
- **实时多市场行情**：内置上证、深成、恒指、纳指、标普、黄金、BTC/ETH/SOL、NVDA/AAPL，并原生支持 **A 股 6 位代码（沪/深/北交所与 ETF，如 `688262`、`600519.SH`）及港股代码（`0700.HK`）**，东财 / 币安 / 腾讯 / Yahoo 多源容灾与按标的失败退避。
- **全功能生产力套件**：
  - **会话增强**：原生对话分支（Fork）、编辑重发弹窗、完整 Markdown 导出、`/compact` 快捷触发，以及 `/` 全站即时搜索。
  - **本地文件预览**：工作区沙箱内直接预览 `.xlsx` / `.csv` / `.tsv` / `.docx` 与本地 HTML 页面。
  - **多账号、代理与外部 Agent 编排**：系统钥匙串加密多账号库与配额低谷自动切换；支持 HTTP `CONNECT` / `socks5` / `socks5h` 流式代理；WebDAV 与用量同步；思考/标题翻译、意图预测与提示词润色；原生调度 Codex、Claude Code 与自定义 API Worker。
  - **桌面机器人与六大灵动伴侣（Desktop Robot & Living Companions）**：内置六款 **4K 级全动态多姿态** 角色（**65 张 `640×640` 高清透明 RGBA WebP 动作帧**，含全员口型同步帧）并由 **60–120fps ProMotion Metal 3.0 软体网格 + 灵动岛弹性毛玻璃气泡** 驱动——1:1 官方画风 **线条小狗·小白（`pup`）** 与 **小金毛（`golden`）**（各 13 态）、**DeepSeek 蓝鲸娘 / 蓝色大肥鱼（`whale`）**（11 态 + 4 皮肤）、**石头 Rocky**（10 态含碰拳等待 + 氙石晶甲/EVA 涂装）、**Joi**（8 款精选现代《2049》全息形象与纤薄钛黑光学底座）与 **TARS**（《星际穿越》10 态 + 11 柱青色 OLED 声波屏），内置 **靠边探头（Peek-a-Boo）、渐进暖意摸头、WWDC18 丝滑惯性轻滑、六大招牌互动道具、四拍欢庆舞、会话亲密度（`Lv.1..Lv.5`）、`XL` 光学缩放与可选毛玻璃桌面行情**，静置严格 `0.0%` CPU/GPU。
  - **开放扩展包与自动化规则**：热重载 `entity` / `sound` / `theme` / `scene` / `rules` 扩展包，内置 Nyx、Moss、Kanso、Lantern、Bonsai 像素伙伴，支持冷却与静默时段规则。
  - **应用内与 CLI 热更新体系**：完整 SemVer 2.0 版本管理，支持 `Stable` / `Beta` 双通道、代理路由、归档与逐文件 SHA-256 校验、同卷原子替换失败自动回滚及 Sidecar 平滑重启，可在 **系统健康 → 版本与更新** 或终端 `agy-oasis update` 一键升级。
  - **Antigravity 升级无感恢复**：当 Antigravity 自升级重启丢失 CDP 或代理参数时，既可在 **系统健康** 一键重启恢复，也可在设置中开启持久化开关 **更新后自动重启恢复**（或执行 `agy-oasis relaunch auto-on`），即使从 Dock、Spotlight 或应用自动更新器拉起也能自动补齐 CDP 与代理。
  - **13 国语言完整一致**：全面覆盖 `en`、`zh-CN`、`zh-TW`、`fr`、`ja`、`ko`、`de`、`es`、`ru`、`vi`、`pt-BR`、`tr`、`th`（含繁中全量校准与英文模式零观察器还原）。

---

## 审美设计理念

1. **由外而内贴合 Antigravity 原生美学**：吸收 Braun / Teenage Engineering 工业仪器审美——Zen / Studio / Stage 三张双极性矢量仪器卡（浅色哑光陶瓷、深色阳极氧化石墨）、克制的单色侧栏状态图标、全浮层统一 Shadow DOM 材质与 5 标签自适应窄侧栏；默认严格跟随宿主语言与深浅色（`applyToHost: false`、`translateHostUi: false`、`locale: 'auto'`），不擅自篡改宿主配色、不突兀出声。
2. **OKLCH 五层感知高程体系**：每套主题按视觉感知均匀生成 5 级表面层级（`S0` 侧边框架 → `S1` 主阅读面 → `S2` 内嵌卡片 → `S3` 输入焦点 → `S4` 悬浮浮层），全部 24 套预设经数学断言保障正文 **WCAG AAA (≥ 7.0:1)** 与强调色 **AA (≥ 4.5:1)** 对比度，开启宿主换色时同步覆盖主窗口与 Swarm 窗口并在关闭时彻底清理。
3. **无边框悬浮舞台**：所有输入框上方视觉动效采用柔边遮罩直接融入界面，摒弃厚重外框与冗余装饰渐变。
4. **单一职责与零重复入口**：高频操作收口于 `Alt+Shift+O` 快捷面板与 `Alt+Shift+K` 命令面板，精细设置各归其位，拒绝同类开关满屏重复堆砌。

---

## 工程架构与硬指标

```text
Antigravity App / agy CLI
  ├── 6 大生命周期 Hook ──▶ 原生 C Hook 探针（UDS / Windows 命名管道 / UDP + spool.jsonl）
  │                                  │
  │                                  ▼
  ├── CDP Hub & Swarm ◀──▶ 单主循环本地 Sidecar（仅 127.0.0.1 + timingSafeEqual 鉴权）
  │      │                    ├── SQLite WAL + 预处理语句缓存（oasis.db）
  │      │                    ├── 严格只读快照读取器（App / CLI / ACP / SSH）
  │      │                    ├── 系统凭据库、流式 SOCKS5/HTTP 代理与路径沙箱预览
  │      │                    └── MCP Stdio / HTTP 桥接（内联 ui://oasis/card.html 卡片）
  │      ▼
  └── Shadow-DOM 舞台层（OasisMotionClock · 懒挂载 WebGL · 空闲 0% CPU · 音频自动挂起）
```

- **绝不篡改宿主与回环安全加固**：永不修补 `app.asar`，永不读写 `~/.gemini/config/config.json`；所有插件数据隔离在 `~/.gemini/oasis/`（POSIX 下 `0o600`/`0o700` 权限）；Sidecar 严守 `Host` 白名单防 DNS 重绑定（仅放行本地回环与 `sidecar://agy-oasis`），文件预览采用 `O_NONBLOCK` 与 inode 一致性防符号链接逃逸校验，WebDAV 同步校验十六进制快照指纹。
- **严格 `0%` 空闲 CPU**：全局单一按需唤醒 `OasisMotionClock` 统筹全部动画，联动 `IntersectionObserver`、`visibilitychange`、窗口失焦门控与 `prefers-reduced-motion`；WebGL 边框光束按需懒创建并在关闭/重开或 Auto-Zen 切换后自动重建健康画布；Web Audio 空闲 3 秒挂起，macOS CoreAudio 空闲 3.2 秒暂停。
- **严苛代码规范**：
  - 全仓 **454** 个 TypeScript/TSX 模块 **0 个 `any`**（`tsc --noEmit` 严格检查）。
  - 自动化 `check:hygiene` 强制每个 TS/TSX 文件 **≤ 350 LOC**（当前最高 **349 LOC**），零 `eval` / `new Function` / `innerHTML`；浏览器产物实现 **零 Zod 引入**（`stage-ui.js` `< 1280 KB`、`studio-ui.js` `< 960 KB`）并由构建期元文件纯净门禁永久守护。
  - **517 项自动化测试**（`517/517` 全过）覆盖安全沙箱、并发互斥、流式代理、零空闲停帧、桌面伴侣联动、自更新校验与 UI 交互，每次推送经 **4 平台 GitHub Actions CI**（`ubuntu-latest` Node 22 & 22.14.0、`windows-latest`、`macos-15-intel` 通用架构构建）全绿验证，并支持三平台自动化 GitHub Release 发版。

---

## 离线试用

无需安装插件，即可在浏览器中直接体验完整工作区、24 套主题、实时行情与快捷面板（需 Node.js ≥ 22.14.0）：

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm ci
npm run preview:studio
# 用浏览器直接打开 dist/studio-preview.html
```

---

## 手动安装与升级

在仓库根目录执行对应平台安装脚本：

| 平台 | 命令 |
| :--- | :--- |
| **macOS、Linux、WSL2** | `./scripts/install.sh` |
| **Windows PowerShell 5.1+** | `.\scripts\install.ps1` |

安装脚本会自动编译原生 C Hook 与 macOS AudioCompanion、严格构建 `dist/plugin/`、原子安装到 `~/.gemini/config/plugins/agy-oasis/`、注册 `~/.local/bin/agy-oasis` 命令并执行严格插件校验：

```bash
agy-oasis doctor --json
agy plugin validate ~/.gemini/config/plugins/agy-oasis --strict --json
```

**首次启动**：打开 Antigravity 并在左侧边栏点击 **绿洲（Oasis）**（如安装时客户端已开启，保存工作后重启一次即可）。Oasis 默认不会自动重启宿主；如需在 Antigravity 自升级后自动补齐 CDP 与代理，可在 **系统健康** 中开启持久化开关或运行 `agy-oasis relaunch auto-on`（设置 `AGY_OASIS_NO_AUTO_RELAUNCH=1` 可随时强制关闭）。

### 应用内与 CLI 一键热更新

安装完成后，后续发布新版本无需再手动拉取源码编译：

- **Antigravity 内部更新**：点击 Oasis 侧栏版本徽标（或进入 **系统健康 → 版本与更新**），选择 **`Stable`** 或 **`Beta`** 通道、查看双语更新日志并点击 **立即更新**。Oasis 将通过已配置的代理下载当前平台热更新包，校验归档与逐文件 SHA-256，原子替换并自动平滑重启 Sidecar（失败自动回滚）。
- **终端 CLI 更新**：
  ```bash
  agy-oasis update --check               # 仅检查 GitHub Releases 新版本
  agy-oasis update                       # 下载、SHA-256 校验并原子热更新
  agy-oasis update --channel beta        # 切换至预发布 Beta 通道
  ```
- **源码升级**：也可拉取最新 `main` 代码后执行 `npm ci` 并重新运行 `./scripts/install.sh`（或 `.\scripts\install.ps1`）；`~/.gemini/oasis/` 中的所有设置、历史与扩展包均完整保留。

---

## 快捷键与主题预设

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt+Shift+O`（`⌥⇧O`） | 打开**快捷面板**（切模式、切动效/曲目、查双周期配额、跳转工作区） |
| `Alt+Shift+K`（`⌥⇧K`） | 打开**命令面板**（切会话、`/compact`、导出 Markdown、最近访问） |
| `Alt+Shift+M`（`⌥⇧M`） | 一键静音 / 取消静音 |
| `Alt+Shift+E`（`⌥⇧E`） | 润色当前输入框提示词 |
| `/`（在 Oasis 页面内） | 全站即时搜索设置、会话、模型与主题 |

- **浅色主题（9 套）**：`mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **深色主题（15 套）**：`moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

运行 `agy-oasis theme cli-sync` 可将全部 24 套主题与动态 **Oasis Current** 导出至 `agy` CLI，随后在 `agy` 中执行 `/theme` 选用（运行 `agy-oasis theme cli-stop` 可暂停同步）。

---

## `agy-oasis` CLI 命令参考

运行 `agy-oasis --help` 或 `agy-oasis <命令> --help` 查看详细参数（支持 `--no-color` 与 `NO_COLOR=1`）。

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出单行终端状态与 5h / 7d 额度余量 |
| `agy-oasis tui [--once] [--no-color]` | 交互式终端驾驶舱（`1`/`2`/`3` 切场景、`m` 静音、`r` 刷新、`q` 退出） |
| `agy-oasis scene [zen\|studio\|stage] [--json]` | 查看或切换场景（应用 `stage` 自动开声） |
| `agy-oasis piano [option] [--json]` | 选曲（`clair-de-lune`、`nocturne`、`antigravity` 等）、切动效或静音控制 |
| `agy-oasis pet [status\|on [char]\|off\|character\|style\|size\|anchor\|stroll\|chase\|trick\|dance\|say\|poke] [--size sm\|md\|lg\|xl] [--market\|--no-market] [--price-only] [--json]` | 召唤、调尺寸、开关桌面行情或实时互动六款桌宠（`pup` / `golden` / `whale` / `rocky` / `joi` / `tars`） |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off\|cli-sync\|cli-stop]` | 切主题、控制宿主换色或同步 `agy` CLI 主题 |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | 查看 Token、缓存命中、估算费用及跨时段对比 |
| `agy-oasis journal [--days N] [--json]` | 查看近 N 天本地专注时长、对话轮次与连续天数 |
| `agy-oasis recap [--json]` | 输出今日 Markdown / JSON 专注总结 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置界面语言 |
| `agy-oasis packs [--json]` | 列出、校验或导入扩展包（`import-prismpet`） |
| `agy-oasis completion <zsh\|bash\|fish>` | 生成对应 Shell 自动补全脚本 |
| `agy-oasis doctor [-v] [--json]` | 诊断 Node、SQLite、Hook、Sidecar、额度、更新状态与原生组件 |
| `agy-oasis relaunch [auto-on\|auto-off] [--dry-run] [--json]` | 携带 CDP 与代理平滑重启 Antigravity，或切换升级后自动恢复开关 |
| `agy-oasis update [--check] [--channel stable\|beta] [--json]` | 检查 GitHub Releases 或执行 SHA-256 校验原子热更新 |
| `agy-oasis uninstall [--purge]` | 卸载插件与启动器（加 `--purge` 一并清理 `~/.gemini/oasis/`） |

---

## 数据与隐私

- 全部遥测统计、专注日志与专注卡 PNG 均在 `~/.gemini/oasis/` **100% 本地计算与存储**（可通过 `AGY_OASIS_HOME` 自定义路径），Antigravity 原有数据库严格以只读方式访问。
- **WebDAV 同步**、**用量同步**、**AI 服务**与**远程代理**默认关闭，仅在主动配置启用后发起连接。
- 宿主主题换色（`applyToHost`）与宿主界面翻译（`translateHostUi`）默认关闭，完全尊重原生界面。

## 开发与验证

```bash
npm run typecheck               # 全仓 TypeScript strict 类型检查
npm run build:native            # 编译原生 C Hook 与 macOS CoreAudio 伴侣
npm run build                   # 以严格模式构建 dist/plugin/
npm run check:hygiene           # 检查 <=350 LOC 上限、产物体积预算与 AGENTS.md 大小
npm test                        # 运行全部 514 项自动化测试
npm run validate:dist           # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio          # 生成离线交互预览 dist/studio-preview.html
```

## 许可证

[MIT](./LICENSE)
