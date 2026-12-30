# 绿洲 · Oasis for Antigravity (`agy-oasis`)

<p align="center">
  <strong>专为 Antigravity 桌面端与 <code>agy</code> CLI 打造的高定感官工作区、遥测驾驶舱与全能效率套件。</strong>
</p>

<p align="center">
  <a href="https://github.com/vimday/agy-oasis/releases/latest"><strong>v2.33.0 出版级双色光学、0 FPS 哑光微颗粒、标题展示体混搭与本机字体就绪引导</strong></a> ·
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

![Oasis 双极性 Braun / Teenage Engineering 精密仪器风 Zen、Studio 与 Stage 模式卡片](./docs/assets/oasis-modes-zh-CN.png)

Oasis 将 **Antigravity 桌面端**、**`agy` CLI**、ACP 代理（T3 / Orca）与 **SSH / WSL2** 远程会话汇聚进同一零侵入工作区——融合与 Antigravity 原生界面浑然一体的视觉语言，在严守 **空闲 `0%` CPU** 工程底线的前提下，提供双环配额洞察、四舱细线遥测台、实时行情、**42 套 APCA-W3 + OKLCH 感知主题**（14 大双极旗舰，含全新 OASIS 原创 **绿洲棱镜 Oasis Prism** / **天青汝窑 Celadon** / **徕卡光圈 Aperture**，42/42 专属语法和声、16 色 ANSI 终端、像素级零边框融合、**应用内空间液态毛玻璃**与无外环默认多彩输入底线）、**出版级双色光学与中英微排版**（56 套变体全 APCA 求解的三档 **正文微彩** 宝石行内代码/冷暖思考态/双色渐变标尺、可选 **0 FPS 哑光微颗粒**、**标题展示体混搭** 与 12 套本地字体就绪检测及 Homebrew 一键复制）与 **Shiki/Monaco/Diff 全覆盖**、**外观工坊 2.0（含一行 `oasis1:` 分享码）**、**20 款无边框实时交互舞台**、**宿主升级后自动恢复**与 **Antigravity 内置一键热更新**。

| 场景模式 | 适用场景 | 开箱默认体验 |
| :--- | :--- | :--- |
| **Zen · 安静专注** | 读代码、写设计方案 | 保留上下文与额度指示，隐藏动效与伙伴，保持静音。 |
| **Studio · 跟进任务** *(默认)* | 跟进 Agent 推进工作 | 开启**编程乐队（Vibe Band）**、进度球、生成速度、缓存命中与窗口光环，保持静音。 |
| **Stage · 打字演奏** | 边打字边弹奏世界名曲 | 升起 3D 毛毡三角钢琴与伙伴，**自动开启毛毡钢琴声**（完美兼容中文输入法）。 |

在任意对话中按下 `Alt+Shift+O`（macOS 为 `⌥⇧O`），无需离开当前会话即可秒切模式、查看双周期配额与直达各项设置。

---

## 实景预览

### 统一概览、双环配额燃烧速率、多代理指挥泳道与实时行情
一屏汇聚 App / CLI / ACP 会话、Subagent 与外部 Worker（Codex / Claude Code）三泳道状态，监控 5 小时 & 7 天额度匀速消耗与 **实时燃烧速率 ETA**，通过 **缓存与上下文诊断 + 今日 Top-3 会话归因** 提前避免额度浪费，并支持 **上证 / BTC / 贵州茅台（`600519.SH`）/ 港股 / 美股** 实时行情自由钉选。

![Oasis 完整工作区中文实景：展示双环配额与实时燃烧速率 ETA、多代理指挥泳道、实时行情、今日专注与会话列表](./docs/assets/oasis-overview-zh-CN.png)

### 零滚动快捷面板（`Alt+Shift+O`）
一键切换 **Zen / Studio / Stage**，按当前模式动态呈现高频控件，新增单行 **宿主主题开关 / 伴侣克制度循环 / 代理直达** 工具条，并在双周期额度下行内展示 **实时燃烧速率与耗尽 ETA**，全面板严格零滚动。

<p align="center">
  <img src="./docs/assets/oasis-quick-controls-zh-CN.png" alt="Oasis 快捷面板中文实景：三张模式插画卡、宿主主题/明暗/材质/伴侣快捷芯片、带燃烧速率 ETA 的实时双周期额度与严格单行底栏" width="420" />
</p>

### 20 款无边框实时交互舞台（Canvas 2D 零硬边框）
悬浮生长于输入框边缘（**0 矩形底框、0 裁剪黑盒**），实时响应每次击键、点击互动与 AI 流式脉冲，静置后自动平滑归零至 `0 FPS`。

![Oasis 六款旗舰无边框实时舞台实景：Vibe Band 编程乐队、光学焦散织机、金缮流金裂纹、共振单摆、克拉尼沙图与折纸波纹](./docs/assets/oasis-stages-gallery.png)

> 全部 20 款动效引擎：`band`（编程乐队 + 黑客代码雨：默认 4 人，多窗口并发自动扩编至最多 10 人并随实时 Token 速率变频）· `caustic`（光学焦散织机 Caustic Loom）· `kintsugi`（金缮流金裂纹 Kintsugi Seam）· `murmur`（暮光椋鸟群舞 Starling Murmuration）· `pendulum`（共振单摆 Pendulum Wave）· `chladni`（克拉尼沙图 Chladni Sand）· `origami`（折纸波纹 Kinetic Origami）· `celestial`（开普勒星轨引力交响）· `koi`（水墨锦鲤池）· `ferro`（64 节点铁磁流体波 + 李萨如示波器）· `arcade`（可玩霓虹微街机）· `piano`（3D 双重擒纵毛毡钢琴）· `melodyhop` · `duel`（暗影对决）· `cyberrun`（矢量奔跑者）· `spacewalk` · `cyberpunk` · `spectrum` · `pulse` · `off`。

### 桌面机器人与十大灵动伴侣（6 大经典 + 4 位原创 AI 拟人 + 开放 Confirmo / Codex 生态）
Oasis 内置 **10 位桌面伴侣**——**6 位经典伴侣**（小白、小金毛、蓝鲸娘、Rocky、Joi、TARS）与 **4 位原创 AI 拟人**（Claude 娘、Gemini 双子星、ChatGPT 白龙娘、Grok 暗夜双马尾），保留原画质感并由 Metal 3.0 与 Studio WebGL 驱动局部关节。macOS 会根据显示器和电源状态调节刷新频率，开启「减少动态效果」后使用静态姿势。

**试试这些手势（macOS 桌面伴侣 & Studio 预览）**

- **轻点问候**　六位内置伴侣（小白、小金毛、蓝鲸娘含 Q 版、Rocky、Joi 黑风衣/霓虹风衣/霓虹夜幕及 TARS）处于待机时，轻点头部或身体即可触发 24fps 实录问候。也可以点 Rocky 的背甲或蓝鲸娘的玩偶。自定义原画沿用普通触碰反馈。
- **击掌与揉动**　两只小狗使用默认待机造型时，点哪只爪就抬哪只。macOS 上还可拖着爪子挥手。六位伴侣都可以按住约 0.4 秒后滑动轻揉。
- **拖动换位**　在 macOS 上直接拖身体，窗口移动时角色自动迈步，持续拖动会连续走，暂停或松手后收步。小白、小金毛、Joi、蓝鲸娘和 TARS 朝向镜头，Rocky 跟随左右方向。社区角色需要 `walk` 或成对的 `walkleft`、`walkright` 动作行才能跟着走。
- **持续循环步行**　按住 `⌥ Option` 轻点正面角色，或选择「快速互动 → 开始/停止持续步行」（Studio 点「🐾 持续步行 / ⏹ 停止步行」），角色将保持平滑连续循环迈步直至你手动停步、松手或切态。按住 `⌥ Option` 拖动可持续引导。查看并行任务时，点状态胶囊展开列表，待确认任务置顶。
- **Metal 3.0 体积光全息 Joi v8.6（macOS）**　插件在 `plugin/assets/pet/joi/` 中内置透明静帧 `hologram.webp`、静音待机循环 `joi-idle.mov` 和轻点时播放的带原声片段 `joi-talk.mov`。通过零拷贝 `AVPlayerItemVideoOutput` → `CVMetalTextureCache`（每帧纹理池清理 + 后半段 C² 连续平滑运镜 + 音节锁定口型）直接在 `metalLayer` 渲染《银翼杀手 2049》粉紫/霓虹青双色空气辉光、边缘有机雾化消散、零闪黑 GPU `idle ↔ talk` 溶图、RGB 切片错位相位闪烁与指尖光场折射涟漪，支持切换桌面空间自动恢复与遮挡/休眠严守 `0.0%` CPU/GPU；悬停触发 2.5D 透视凝视、轻点指尖/蓝发/侧颜触发带原声的回应、长按 `380 ms` 温柔贴近、滚轮相位校准、双击直达 Antigravity。
- **试试不同的手势**　Joi 全部七套造型均保留独立手部互动：轻点雨衣造型的手心，或试试霓虹夜幕指向前方的手。切换到「Q 版蓝鲸娘」，点挥动的小手或抱玩偶的手。macOS 上还可以拖动手掌。
- **在 Studio 试走**　拖动角色、点地面或按空格，让正面角色走近。Rocky 用左右键行走，按 `Home` 回中，按 `Esc` 停步。详见[动作图集与本地导入](./docs/pet-walk.md)。
- **试试唤醒**　在 Studio 选「休眠」，再点角色。小白揉眼、掀被起身，小金毛抬头揉眼后坐好。连点不会打断动作，醒来后至少 15 秒才会再次自动入睡。
- **跟随系统**　Studio 默认手动预览。开启「跟随系统」后，普通状态稳定约 650 毫秒才切换造型，每个造型至少保留 1.8 秒。待确认和错误优先显示，任务信息实时更新。

**角色与造型**

- **线条小狗 · 小白（`pup`）与小金毛（`golden`）** 保留 Moonlab 原画的断线笔触、纯净配色与笑眼。两位均配备 72 帧（`9×8`，320 px，24 fps）实录步行（小白全程 72 帧双耳直立零下垂）与 15 fps 唤醒动画；工作时双爪交替敲键，书桌和显示器保持固定。
- **DeepSeek 蓝鲸娘 · 蓝色大肥鱼（`whale`）**：水手服与 Q 版双造型均配备 72 帧（`9×8`，320 px，24 fps）实录持续步行与玩偶防瞬移问候（卫衣 / R1 / 玩偶等非 Q 版造型统一复用高质量水手服步行循环，杜绝躯干裙摆网格畸变），保留 **2 层独立摆尾架构（`tail_back.webp` + `body_main.webp`）** 与 Q 版专属 2.5D 权重图及眨眼/口型差分。
- **Rocky（`rocky` · 《挽救计划》）**：严格对齐原著的厄里迪亚工程师——五边形火山岩背甲与五孔散热缝（零眼睛/零 LED）、五条辐射状三指关节足、素色无袖庆祝礼服、半透明测地线氙石水晶球与加压 EVA 舱，配备 24 fps 爵士手问候、24 fps 五足持续横行步态（`9×8`，320 px，循环 `18..54`）与中英双语原著彩蛋（*碰个拳！*、*绝妙！*、*爵士手！*、六进制 `ℓ I V λ + ∀`）。
- **Joi（`joi`）** 待机、休眠和手部互动保留所选造型。黑风衣、霓虹风衣和霓虹夜幕各有一套 72 帧全身步行。透明雨衣、翡翠旗袍、同步纱裙和关切神态在行走时暂用黑风衣，收步后恢复所选造型。固定全息投影时，直接拖动只改变位置，选择「持续步行」才会临时切到全身。详见[步行动作与自定义素材](./docs/pet-walk.md)。
- **TARS（`tars` · 《星际穿越》）**：四块拉丝钛金机身实现原片 **2+2 拐杖支撑步态**（外侧双板支撑、内侧 OLED 核心共面无撕裂前跃）与 **360° 八角米勒星风车翻滚** 欢庆舞，可选三款机身、五档幽默度与全套原片中英彩蛋。
- **原创 AI 拟人四重奏（`claude`、`gemini`、`chatgpt`、`grok`）**：全新收录 **Claude 娘（琥珀书房）**、**Gemini 双子星（双星棱镜）**、**ChatGPT 白龙娘（翡翠白龙）** 与 **Grok 暗夜双马尾（暗夜毒舌）**，每位均配齐 **6 套全接地姿态**（`idle / working / waiting / happy / error / sleep`）、Metal `mode == 6` 专属 `rig.png` 骨骼呼吸与正面迈步、Studio WebGL 2.5D 视线跟随，以及数据驱动的中英双语 `companion.json` 台词库；在 Studio **经典伴侣 · 6 / AI 拟人 · 4** 分组卡一键切换，或通过 `agy-oasis pet on claude|gemini|chatgpt|grok` 召唤。
- **开放社区伴侣生态（原生兼容 Confirmo `8×7` & ChatGPT/Codex `8×9` / `8×11`）**：在 **模式 → 桌面机器人与伴侣** 直接拖拽导入 PNG / WebP / ZIP / 文件夹（或执行 `agy-oasis pet import <路径>`），自动完成 Confirmo `#FF00FF` 品红抠图与 2px 去紫边、自动解析 Codex `pet.json`，内置运动所有权互斥、`160ms` 跨态平滑混合、阻尼水平转身与自定义双语 `quips.zh`，落盘至 `~/.gemini/oasis/pet-art/<slug>/` 即刻享有全套 Oasis 能力。

搭载 **`0.38 s` 跨伴侣 GPU 丝滑变形与 `0.30 s` 全息退出溶出过渡**、**零录屏权限窗口顶边停靠（Perch）**、可选 **自由漫步（`autonomousRoam`，默认关闭防打扰）**、**Smart Presence 智能避让**、**多 Agent / Subagent 轨道卫星光点（`1–4` 枚，点击气泡直达会话）**、**亲密度 `Lv.1..Lv.5` 与 TARS 幽默度 SQLite 持久化**、**跟随 Antigravity 宿主语言（`en`/`zh-CN`/`zh-TW`）的零 LLM 语境插值台词**、**Edge Peek 2.0**、**0ms 按压 + Force Touch 震动**、**64pt 无感视线**、**壁纸边缘光**、**心流共鸣**、**材质微音效**、**好友串门彩蛋**、可选毛玻璃行情与 **全息人像隐藏时自动暂停**。

**全息 Joi 与可选的本地视频**

在 macOS 上用 `agy-oasis pet on joi --style auto` 启用自动换装，默认使用随包素材。「等待中」持续 2.5 秒后，全息人像会出现约 24 秒（同一段连续等待只出现一次）；待机满 45 秒后，人像会停留约 12 秒，同一段待机只出现一次。Joi 只在轻点后说话；点击任意穿搭、快速互动、持续步行或连续轻点均可随时切回站姿。Zen 模式、休眠、错误或开启「减少动态效果」时不会自动出现。

想固定「全息投影」，可用 `agy-oasis pet on joi --style hologram`。如需自定义，可用本机的两段透明 HEVC 视频替换随包片段。手动模式仍兼容旧版单个 MP4。详见[素材位置与编码示例](./docs/pet-walk.md#joi-本地视频)。

在 Studio 先选「全息投影」，点「选择本地视频」，可选单个视频或同时选中 `idle.mp4` 和 `talk.mp4`。切回「自动多态」会保留本次选片。macOS 右键菜单「Joi 本地视频 → 选择视频…」可单独播放本机 MP4、MOV、M4V。菜单只在 `$AGY_OASIS_HOME/pet-local/joi.path` 记录路径，取消关联保留原文件。自己选取的视频和音轨只留在本机，不会被打包进插件或 `--full-motion` 离线预览。

![六位桌面伴侣在浅色和深色背景下的不同姿态](./docs/assets/oasis-companions-gallery.png)

![Oasis Studio 桌面机器人与伴侣设置卡片中文实景：展示对称 3×2 六伴侣阵容、DeepSeek 蓝鲸娘白米饭庆祝态、造型切换、随机盲盒、巡逻与快速互动、输入框舞台同步与 macOS 悬浮参数](./docs/assets/oasis-desktop-pet-zh-CN.png)

### 42 套 APCA-W3 + OKLCH 感知主题、应用内空间液态毛玻璃、像素级零边框融合与外观工坊 2.0
按 **双极高定旗舰 / 浅色书房 / 扁平与黑金暗色 / 经典暗色** 四大美学流派策展，由 **14 大双极自适应旗舰** 领衔——**静域青石**、**墨笺书房**、**幽蓝墨境**、**星夜琉璃**、**极简冷岩 Monolith**、**枯山石庭 Kanso**、**深海平境 Ocean**、**墨纸柔光 Flexoki**（无缝温润纸墨 `#FFFCF0` / `#100F0E`）、**浮世浪墨 Kanagawa**（无缝松烟丝绒黑 `#13141B` × 暖富士宣纸白 / 莲纸浅色）、**博朗极境 Rams**（博朗哑光灰 × 手术刀式博朗橙）、**丝绒暮金 Velvet**（无缝哑光丝绒炭黑 `#121317` × 拉丝玫瑰羊绒金 `#D4B49C` / 羊绒宣丝白 `#F8F6F3` × 烟熏红木古铜），以及三套 OASIS 原创标志性旗舰：**绿洲棱镜 Oasis Prism**（通透冷瓷白 `#F5F7FA` × 光学钴蓝 / 丝绒炭蓝 `#121519` × 克制冰铂蓝 `#86C2E4`）、**天青汝窑 Celadon**（宋代天青瓷白 `#F0F5F5` × 玛瑙青瓷 / 影青墨釉 `#10171A` × 克制金缮暖金）与 **徕卡光圈 Aperture**（阳极氧化冷银白 `#F4F4F2` / 暗房哑光镁黑 `#111214` × 手术刀式徕卡绯红），实现 **42/42 全套专属语法和声**、**像素级三栏零边框一体化平面**（含扁平侧栏 `Running` 行零灰框 2px 呼吸轨）、**原生 CSS `mask-image` 对话上下滚动羽化**（适配 Flex 布局且零脏影）+ 浮层真实 Tahoe 液态毛玻璃 + 暗色实色哑光抬升与浅色白瓷悬浮输入底座 + 明暗双焦点柔光底景、**无外层光环时默认启用的多彩流光输入底线**（与外层光环 100% 严格互斥）、暗色零边框丝滑代码胶囊 / 浅色白瓷代码胶囊与深钢笔墨色编程乐队，以及 **浅色双向高程（彻底告别 `#FFFFFF` 塌缩）**。底层升级 **APCA-W3 + WCAG 双轨求解**、**测地线光学色相漂移**、**16 色对比度求解 ANSI 终端**、**Shiki 语义着色协调器**、**Monaco / CodeMirror / Diff / Dialog 覆盖**、**中英混排微排版**（`font-synthesis: none`、`text-wrap: balance/pretty`、`text-autospace`），并在外观工坊 2.0 开放 **四档界面材质（层次/发丝线/精框/扁平）**、**三档浮层玻璃（实色/微透/液态）**、**三档氛围极光**、**三档语法克制度（预设/静谧/极简）**、一行 **`oasis1:` 主题分享/导入码** 以及 `⌘K` 命令面板方向键零写入实时预览。宿主配色与宿主字体均**默认关闭、完全零侵入**，按需一键开启。

![Oasis v2.27.2 六大旗舰主题宿主界面实景：丝绒暮金 Velvet、墨纸柔光 Flexoki、浮世浪墨 Kanagawa、博朗极境 Rams、极简冷岩 Monolith 与深海平境 Ocean，含全域零边框一体化、出版级排版、Shiki 语法、语义红绿 Diff、16 色 ANSI 与浮层液态毛玻璃](./docs/assets/oasis-themes-showcase.png)

![Oasis 外观工坊 2.0 中文实景：展示丝绒暮金 Velvet 实时 APCA Lc 与语法预览、展开的材质与氛围精调抽屉、四档界面材质/三档浮层玻璃/一行主题码及按四大流派分组的全部 42 套 OKLCH 主题](./docs/assets/oasis-appearance-zh-CN.png)

### 本地专注打卡卡片（`1600 × 840` PNG）
点击 35 天热力图任意日期即可在本地生成「晨雾 / 夕照 / 星空」高清分享卡，仅保留日期、专注时长与对话轮次，零隐私泄露。

![Oasis 夕照专注卡，展示专注时长、对话轮次与日期](./docs/assets/oasis-dusk-zh-CN.png)

---

## 核心亮点

- **桌面端 + CLI + 远程全打通**：基于共享 SQLite WAL（`~/.gemini/oasis/oasis.db`）统一汇总 Antigravity App、`agy` CLI、T3 / Orca 等 ACP 会话、SSH 远程工作机与 WSL2 CDP 中继。
- **声学工艺与 10 首名曲打字演奏**：内置《月光》《降 E 大调夜曲》《Antigravity 失重幻想曲》《吉诺佩蒂》《D 大调卡农》《致爱丽丝》《月光奏鸣曲》《G 大调小步舞曲》《C 大调前奏曲》《格诺辛》10 首精选曲目，逐字敲击（含中文输入法）流淌音符；Web Audio 物理合成毛毡/卡林巴/机械敲击/细雨音色，macOS 更支持可选原生 Swift CoreAudio 三角钢琴伴侣。
- **实时多市场行情**：内置上证、深成、恒指、纳指、标普、黄金、BTC/ETH/SOL、NVDA/AAPL，并原生支持 **A 股 6 位代码（沪/深/北交所与 ETF，如 `688262`、`600519.SH`）及港股代码（`0700.HK`）**，东财 / 币安 / 腾讯 / Yahoo 多源容灾与按标的失败退避。
- **全功能生产力套件**：
  - **输入框与侧栏深度增强**：输入框内原生 **Git 分支与 Worktree 快速切换胶囊**、**大文件拖入（自动转 `@path`）与侧栏文件夹拖放**、可选 **安全版 Turbo 自动放行守卫**（仅限 `once`/`session` 作用域，严拦截高危/永久授权卡片）、**侧栏实时活动光束与会话创建日期**、**可钉住常开的概览浮窗与 3D 倾角进度球**、原生对话分支（Fork）、编辑重发弹窗、完整 Markdown 导出、`/compact` 快捷触发，以及 `/` 全站即时搜索。
  - **本地文件预览**：工作区沙箱内直接预览 `.xlsx` / `.xls` / `.csv` / `.tsv` / `.docx` 与带能力令牌隔离的本地 HTML 页面。
  - **多账号、智能代理、跨机同步与外部 Agent 编排**：系统钥匙串加密多账号库与配额低谷自动切换；**非 TUN 代理智能探针、系统代理自动发现与一键 HTTP/2 兼容修复（`GODEBUG=http2client=0`）**（完整支持 HTTP `CONNECT` / `socks5` / `socks5h` 与重定向防泄露）；**WebDAV 跨设备恢复**（自动发布 `latest.json` 指针、预览差异并原子回滚）与共享目录跨设备用量同步；**AI 助手**（支持 Google GTX / Microsoft Edge 免费翻译与 LLM 思考翻译、标题翻译、意图预测与工作区感知提示词润色）；**外部 Agent 编排**（Codex、Claude Code、自定义 API 与社区 Companion Mod，支持 `backend::model` 路由、`maxConcurrentWorkers` 并发限流与 `agentapi` 完成唤醒），并内置 **9 大 MCP 工具** 与 **96 个强类型 JSON-RPC 接口**。
  - **桌面微胶囊中继与投屏护航**：macOS 可选刘海/角落悬浮微状态胶囊（`NSPanel`）与投屏自动感知（`CGDisplayIsInMirrorSet`），演示投屏时自动静音/切入 Zen/隐藏伴侣。
  - **系统诊断与配置便携**：内置有界 **诊断事件环形日志（一键复制 JSON）** 与完整 **配置 JSON 备份/还原**。
  - **桌面机器人与六大灵动伴侣**：搭载 **Metal 3.0 灵动骨骼肢体互动引擎**（`24×32` GPU 8 骨骼归一化蒙皮 + 闭式解析 `Spring1D` + 像素精校线性 `.rgba8Unorm` `rig.png` + 长驻工作 **30Hz** / 互动 **120Hz ProMotion** / 全息人像隐藏时暂停播放），支持 **互动电影级全息 Joi**（2.5D 光标透视视差、指尖/蓝发/侧颜分区共振互动、380 ms 长按贴近、滚轮全息相位校准闪烁、实时任务状态光效与 `2.5 s` 热重载）、**拖动换位持续迈步** 与 **24fps 问候/唤醒片段**，为全阵容 12 种状态提供低幅慢节奏丝滑肢体互动、**全 6 位伴侣 2D 解剖学精细触碰区**（左右耳轻抖 / 啵鼻头 / 呆毛弹跳 / 捏大肥鱼抱枕 / 双层鲸尾甩浪 / 五爪击掌 / 背甲和弦 / 风衣下摆微风 / TARS 胸口 OLED 与左右外侧钛板独立偏转）、**380ms 长按揉抱**、**摇晕甩头回弹**、**方向感知滚轮微互动**、**屏边害羞半探头（`0.42`）**、**连击渐升音阶音效**、Studio 展台自然眨眼与触感对齐、**伴侣克制度三档（安静 / 温和 / 灵动）**、**后台任务可行动单行摘要气泡（点击直达对应会话）**，并 100% 兼容 **Confirmo（`8×7`）与 ChatGPT/Codex（`8×9`/`8×11`）** 社区图集导入、零权限窗口顶边停靠、Smart Presence 智能避让、多 Agent 轨道卫星点、SQLite 亲密度持久化、Edge Peek 2.0 与 Force Touch 震动。
  - **AI 工程效率护城河**：**配额燃烧速率与耗尽预测（Burn-Rate ETA）**（Studio 双环卡 + `Alt+Shift+O` 行内提示）、**缓存与上下文主动诊断 + 今日 Top-3 会话归因**（`/compact` 与 `branch-session` 建议），以及 **多代理统一指挥泳道**（待处理 / 执行中 / 近期完成）。
  - **开放扩展包与自动化规则**：热重载 `entity` / `sound` / `theme` / `scene` / `rules` 扩展包，内置 Nyx、Moss、Kanso、Lantern、Bonsai 像素伙伴，支持冷却与静默时段规则。
  - **应用内与 CLI 热更新体系**：完整 SemVer 2.0 版本管理，支持 `Stable` / `Beta` 双通道、代理路由、归档与逐文件 SHA-256 校验、同卷原子替换失败自动回滚及 Sidecar 平滑重启，可在 **系统健康 → 版本与更新** 或终端 `agy-oasis update` 一键升级。
  - **Antigravity 升级无感恢复**：当 Antigravity 自升级重启丢失 CDP 或代理参数时，既可在 **系统健康** 一键重启恢复，也可在设置中开启持久化开关 **更新后自动重启恢复**（或执行 `agy-oasis relaunch auto-on`），即使从 Dock、Spotlight 或应用自动更新器拉起也能自动补齐 CDP 与代理。
  - **13 国语言完整一致**：全面覆盖 `en`、`zh-CN`、`zh-TW`、`fr`、`ja`、`ko`、`de`、`es`、`ru`、`vi`、`pt-BR`、`tr`、`th`（含繁中全量校准与英文模式零观察器还原）。

---

## 审美设计理念

1. **由外而内贴合 Antigravity 原生美学**：吸收 Braun / Teenage Engineering 工业仪器审美——Zen / Studio / Stage 三张双极性矢量仪器卡（浅色哑光陶瓷、深色阳极氧化石墨）、克制的单色侧栏状态图标、全浮层统一 Shadow DOM 材质与 5 标签自适应窄侧栏；默认严格跟随宿主语言与深浅色（`applyToHost: false`、`translateHostUi: false`、`locale: 'auto'`），不擅自篡改宿主配色、不突兀出声。
2. **OKLCH 五层感知高程体系**：每套主题按视觉感知均匀生成 5 级表面层级（`S0` 侧边框架 → `S1` 主阅读面 → `S2` 内嵌卡片 → `S3` 输入焦点 → `S4` 悬浮浮层），叠加轻微物理光学色相漂移与全部 39 套预设数学断言保障的正文 **WCAG AAA (≥ 7.0:1)** 与强调色 **AA (≥ 4.5:1)** 对比度（深色墨阶经 APCA 零光晕校准），开启宿主换色时同步覆盖主窗口与 Swarm 窗口并在关闭时彻底清理。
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
  - 全仓 **496** 个 TypeScript/TSX 模块 **0 个 `any`**（`tsc --noEmit` 严格检查）。
  - 自动化 `check:hygiene` 强制每个 TS/TSX 文件 **≤ 350 LOC**、macOS Swift 与 C 源文件 **≤ 1200 LOC**（共 **34** 个 Swift 模块 + 4 个零堆分配 C11 模块），零 `eval` / `new Function` / `innerHTML`；浏览器产物实现 **零 Zod 引入**（通过懒加载全页 Studio，将 `stage-ui.js` 降至 `~885 KB < 1280 KB`，`studio-ui.js < 960 KB`）并由构建期元文件纯净门禁永久守护。
  - **690+ 项自动化测试**（含实机 AppKit 指针捕获探针、`PetLocalClipProbe` 全息人像互动校验与 Metal 3.0 全量着色器同步编译自检）覆盖安全沙箱、并发互斥、流式代理、零空闲停帧、跨机 WebDAV 恢复、混合序列帧图集与 Confirmo/Codex 导入、双语宿主语言同步、SQLite 亲密度持久化、自更新校验与 UI 交互，每次推送经 **4 平台 GitHub Actions CI**（`ubuntu-latest` Node 22 & 22.14.0、`windows-latest`、`macos-26` 通用架构构建）全绿验证，并支持三平台自动化 GitHub Release 发版。

---

## 离线试用

无需安装插件，即可在浏览器中直接体验完整工作区、42 套主题、实时行情与快捷面板（需 Node.js ≥ 22.14.0）：

```bash
git clone https://github.com/vimday/agy-oasis.git
cd agy-oasis
npm ci
npm run preview:studio
# 用浏览器直接打开 dist/studio-preview.html
# 加入内置问候动画，生成 dist/studio-preview-full.html
npm run preview:studio -- --full-motion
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
| `Alt+Shift+K`（`⌥⇧K`）/ `⌘K`（`Ctrl+K`） | 打开**命令面板**（切会话、`/compact`、导出 Markdown、最近访问） |
| `Alt+Shift+M`（`⌥⇧M`） | 一键静音 / 取消静音 |
| `Alt+Shift+E`（`⌥⇧E`） | 润色当前输入框提示词 |
| `/`（在 Oasis 页面内） | 全站即时搜索设置、会话、模型与主题 |

- **双极高定旗舰（14 套）**：`atelier`（静域青石）· `folio`（墨笺书房）· `inkslate`（幽蓝墨境）· `nocturne`（星夜琉璃）· `monolith`（极简冷岩 · Linear/Geist 建筑冷灰 `#0D0E0F`/`#F9FAFB`）· `kanso`（枯山石庭 · 暖石宣纸/炭烧杉木 `#F7F4EF`/`#171412` × 苔藓青玉）· `ocean`（深海平境 · 一体化扁平 `#0F111A`/`#FAFAFA` × `#80CBC4`）· `flexoki`（墨纸柔光 · 无缝模拟纸墨 `#FFFCF0`/`#100F0E`）· `kanagawa`（浮世浪墨 · 无缝松烟丝绒黑 `#13141B` × 富士宣纸白 / 莲纸浅色）· `rams`（博朗极境 · 哑光石材 × 博朗橙）· `velvet`（丝绒暮金 · 无缝哑光丝绒炭黑 `#121317` × 玫瑰羊绒金 `#D4B49C` / 羊绒宣丝白 `#F8F6F3` × 烟熏红木古铜）· `prism`（绿洲棱镜 · 冷瓷白 `#F5F7FA` × 光学钴蓝 / 丝绒炭蓝 `#121519` × 冰铂蓝）· `celadon`（天青汝窑 · 宋瓷天青 `#F0F5F5` × 玛瑙青瓷 / 影青墨釉 `#10171A` × 金缮暖金）· `aperture`（徕卡光圈 · 阳极氧化银白 `#F4F4F2` / 暗房镁黑 `#111214` × 徕卡绯红）
- **浅色书房（9 套）**：`mist` · `alabaster` · `latte` · `solarized` · `sakura` · `porcelain` · `matcha` · `washi` · `travertine`
- **扁平与黑金暗色（4 套）**：`onyx`（玄墨黑金）· `palenight`（薄暮紫岚 · `#292D3E` × `#C792EA`）· `oceanic`（沧澜青灰 · `#263238` × `#80CBC4`）· `darker`（哑光炭墨 · `#212121` × `#80CBC4`）
- **经典暗色（15 套）**：`moss` · `obsidian` · `vesper` · `spacewalk` · `cyberpunk` · `dracula` · `tokyonight` · `nord` · `catppuccin` · `gruvbox` · `rosepine` · `carbon` · `verdigris` · `bordeaux` · `titanium`

运行 `agy-oasis theme cli-sync` 可将全部 42 套预设、14 套双极旗舰暗色变体与动态 **Oasis Current**（共 57 份主题）导出至 `agy` CLI，随后在 `agy` 中执行 `/theme` 选用（运行 `agy-oasis theme cli-stop` 可暂停同步）。

---

## `agy-oasis` CLI 命令参考

运行 `agy-oasis --help` 或 `agy-oasis <命令> --help` 查看详细参数（支持 `--no-color` 与 `NO_COLOR=1`）。

| 命令 | 说明 |
| :--- | :--- |
| `agy-oasis status [--json]` | 输出单行终端状态与 5h / 7d 额度余量 |
| `agy-oasis tui [--once] [--no-color]` | 交互式终端驾驶舱（`1`/`2`/`3` 切场景、`m` 静音、`r` 刷新、`q` 退出） |
| `agy-oasis scene [zen\|studio\|stage] [--json]` | 查看或切换场景（应用 `stage` 自动开声） |
| `agy-oasis piano [mute\|unmute\|typing-mode\|loop-mode\|visualizer\|track] [--json]` | 选曲（`clair-de-lune`、`nocturne`、`antigravity` 等）、打字/循环模式、切动效或静音控制 |
| `agy-oasis pet [status\|on [char]\|off\|character\|style\|size\|anchor\|import <路径>\|list\|remove <id>\|say <文本>\|chat [文本]\|poke\|stroll\|chase\|trick\|dance\|spin\|treat] [--style ...] [--size sm\|md\|lg\|xl] [--temperament quiet\|calm\|playful] [--anchor ...] [--roam\|--no-roam] [--smart-presence\|--no-smart-presence] [--market\|--no-market] [--price-only] [--in-app] [--id/--name/--physics/--blend] [--json]` | 召唤伴侣、配置克制度/自由漫步/Smart Presence/桌面行情、导入 Confirmo/Codex 图集或实时互动内置及 `custom:<slug>` 伴侣 |
| `agy-oasis theme [list\|<preset>\|host-on\|host-off\|cli-sync\|cli-stop]` | 切主题、控制宿主换色或同步 `agy` CLI 主题 |
| `agy-oasis usage [--today \| --days N] [--source ID] [--by model\|source] [--compare] [--json]` | 查看 Token、缓存命中、估算费用及跨时段对比 |
| `agy-oasis journal [--days N] [--json]` | 查看近 N 天本地专注时长、对话轮次与连续天数 |
| `agy-oasis recap [--json]` | 输出今日 Markdown / JSON 专注总结 |
| `agy-oasis search <query> [--scope all\|transcript\|artifact\|code\|command] [--limit N] [--json]` | 本地极速检索 App 与 CLI 对话记录、Artifact、代码块与命令日志 |
| `agy-oasis locale [auto\|en\|zh-CN\|...]` | 查看或设置界面语言 |
| `agy-oasis packs [import-prismpet [dir]] [--json]` | 列出、校验或导入扩展包（`import-prismpet`） |
| `agy-oasis completion <zsh\|bash\|fish>` | 生成对应 Shell 自动补全脚本 |
| `agy-oasis doctor [-v\|--verbose] [--json]` | 诊断 Node、SQLite、Hook、Sidecar、额度、更新状态与原生组件 |
| `agy-oasis validate [dir] [--json]` | 严格校验指定目录的 Oasis 插件产物 |
| `agy-oasis version` / `--version` | 打印当前已安装的 Oasis 协议与发版版本号 |
| `agy-oasis relaunch [auto-on\|auto-off] [--dry-run] [--json]` | 携带 CDP 与代理平滑重启 Antigravity，或切换升级后自动恢复开关 |
| `agy-oasis update [--check] [--channel stable\|beta] [--json]` | 检查 GitHub Releases 或执行 SHA-256 校验原子热更新 |
| `agy-oasis install` / `uninstall [--purge]` | 安装或卸载插件与启动器（加 `--purge` 一并清理 `~/.gemini/oasis/`） |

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
npm test                        # 运行全部 690+ 项自动化测试
npm run validate:dist           # agy plugin validate ./dist/plugin --strict --json
npm run preview:studio          # 生成离线交互预览 dist/studio-preview.html
```

## 许可证

[MIT](./LICENSE)
