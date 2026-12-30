# 桌面伴侣动作、骨骼与自定义素材 · Companion Motion, Rigs & Custom Overrides

> Applies to **`agy-oasis v2.35+`** — covering all **10 built-in companions** (6 Classics + 4 AI Personas), **Metal 3.0 `rig.png` articulated rigs**, **Hologram Joi**, and **Confirmo / Codex / `oasis-pet.json`** community packs.

---

## 一、十位内置伴侣动作体系（中文）

### 1. 步行、唤醒与问候
- **6 位经典伴侣**：小白（`pup`）、小金毛（`golden`）、蓝鲸娘（`whale`）、Rocky（`rocky`）、Joi（`joi`）与 TARS（`tars`）。
  - macOS 上直接拖动身体换位，持续移动时循环迈步，暂停或松手后平滑收步。小白、小金毛、蓝鲸娘、Joi 与 TARS 朝向镜头正面步行，Rocky 沿水平方向五足横行。
  - **蓝鲸娘** 水手服与 Q 版各有专属 72 帧实录步行（`whale/walk.webp`、`whale/walk_chibi.webp`），并配备双层独立髋部摆尾（`tail.png`）与全接地编程站姿；**TARS** 支持 2+2 拐杖步态与 360° 米勒星风车翻滚；**Rocky** 对齐《挽救计划》五足三指解剖结构。
  - **Joi** 黑风衣（`coat`）、霓虹风衣（`cyber`）与霓虹夜幕（`billboard`）各有专属 72 帧步行；透明雨衣（`rain`）、旗袍（`noir`）、纱裙（`sync`）与关切神态（`glitch`）在行走时借用内置黑风衣步行，停步后恢复原造型。拖动[全息人像](#三joi-透明全息视频)时保持全息形态，主动选择步行可临时切换全身。
  - 待机时轻点头/身体触发 24 fps 问候（支持套组均配独立 `greet.webp`）；在 Studio 选「休眠」后轻点，小白与小金毛播放 36 帧 15 fps 唤醒动画，其余角色柔和过渡到清醒姿态。系统开启「减少动态效果」时跳过起床与循环步行动画。
- **4 位原创 AI 拟人伴侣**：Claude 娘（`claude`）、Gemini 双子星（`gemini`）、ChatGPT 白龙娘（`chatgpt`）与 Grok 暗夜双马尾（`grok`）。
  - 每位内置 **6 套全接地姿态**（`idle`、`working`、`waiting`、`happy`、`error`、`sleep`）、独立 Metal 3.0 `mode == 6` 深度骨骼遮罩 `rig.png`（人形舒缓呼吸 `1.40`、发丝/披风二次摆动、优雅说话微动与对称正面迈步）、专属招牌交互特效（`✳ Audit` / `✦ Prism` / `❖ Plan` / `⚡ Roast`），以及数据驱动的双语 `companion.json`（含 `zh-TW` 自动转换）。

### 2. 内置素材规格

静态透明 WebP/PNG 图集按正方形分格、从左到右再从上到下排列；骨骼深度遮罩 `rig*.png` 使用与对应立绘完全一致的画布比例标注头/发/袖/肢体分区。

| 文件（相对 `plugin/assets/pet/`） | 规格 | 帧率 / 说明 |
| --- | --- | --- |
| `pup/walk.webp`、`golden/walk.webp`、`whale/walk.webp`、`whale/walk_chibi.webp`、`rocky/walk.webp` | `9 × 8` · `320 px` · 72 帧 | 24 fps（循环区间：小白 `14–37`、小金毛 `22–43`、蓝鲸 `19–58` / Q 版 `21–45`、Rocky `18–53`） |
| `joi/walk.webp`、`joi/walk_cyber.webp`、`joi/walk_billboard.webp` | `9 × 8` · `352 px` · 72 帧 | 24 fps（循环区间：黑风衣 `4–64`、霓虹风衣 `5–67`、霓虹夜幕 `4–68`） |
| `pup/wake.webp`、`golden/wake.webp` | `6 × 6` · `320 px` · 36 帧 | 15 fps（2.4 秒，可由 `scripts/draw-{pup,golden}-wake.mjs` 重建） |
| 6 位经典 `greet.webp`、`whale/greet_chibi.webp`、`joi/greet_{cyber,billboard}.webp` | `9 × 8` · `256 px` · 72 帧 | 24 fps（3 秒） |
| `{claude,gemini,chatgpt,grok}/{idle,working,waiting,happy,error,sleep}.webp` + `rig.png` + `companion.json` | 6 姿态透明立绘 + 深度骨骼图 + 双语配置 | Metal 3.0 `mode == 6` 人形呼吸、摆动与对称正面迈步 |

---

## 二、社区导入（`companion.json` / `oasis-pet.json` / Confirmo / Codex）

可通过 Studio **Modes → Desktop Companions** 拖入，或执行 CLI：

```sh
agy-oasis pet import ./my-pet.png --id my-pet --name "My Pet" --physics playful --blend crossfade
agy-oasis pet list
agy-oasis pet on custom:my-pet
```

- 支持 **Confirmo（`8×7`）**、**ChatGPT/Codex（`8×9` / `8×11` + `pet.json`）** 及自定义 **`oasis-pet.json`** 包（PNG / WebP / ZIP / 文件夹），自动执行 `#FF00FF` 品红抠图与 2 px 去紫边；带 `walk` 行或成对 `walkleft`/`walkright` 行即可在 macOS 拖动时自动循环步行。
- 导入文件存储在 `$AGY_OASIS_HOME/pet-art/<slug>/`（默认 `~/.gemini/oasis/pet-art/`），与仓库完全隔离。

---

## 三、Joi 透明全息视频（macOS & Studio）

macOS 随包附带透明静帧与两段 640 × 640 HEVC Alpha 视频（待机 3 秒静音循环 + 点击 5.8 秒带 AAC 原声）。
- **自动换装（`agy-oasis pet on joi --style auto`）**：「等待中」持续 2.5 秒后出现约 24 秒，或连续待机 45 秒后出现约 12 秒（每段仅触发一次）；Zen、休眠、错误或开启「减少动态效果」时自动静默。
- **固定全息（`agy-oasis pet on joi --style hologram`）**：常驻全息形态，拖动保持原貌，轻点播放一次台词后恢复静音循环。

| 本机自定义路径（相对 `$AGY_OASIS_HOME`） | 用途与硬性校验规格 |
| --- | --- |
| `pet-art/joi/hologram.webp` | 与视频构图一致的透明静帧（载入及减少动态效果时显示） |
| `pet-local/joi-idle.mov` | 带透明通道的 HEVC 静音循环：宽 `320–1280 px`、高 `320–720 px`、宽高比 `0.8–2.0`、`1–120 fps`、`0.5–16 s`、`≤ 64 MiB` |
| `pet-local/joi-talk.mov` | 轻点台词片段：视频规格同上，可含同步 AAC 音轨 |

> 若 `pet-local/` 下存在任一本地 MOV 或旧版 `joi-projection.mp4`（1080 × 1080、≤ 6 s），将优先使用本地文件并停用随包片段；移走这三个文件即可恢复默认。Studio 中可在「全息投影」点击 **选择本地视频** 选择 2:1 侧并排 `idle.mp4` + `talk.mp4`（左 RGB / 右灰度 Alpha，高 `320–720 px`），仅留本机，绝不打包进发布产物或 `--full-motion` 预览。

### 本地编码与视频步态导入命令

```sh
# 1) 透明帧编码为 macOS HEVC Alpha MOV（macOS 13+，默认 640×640，支持 --size 1280x720）
media="$HOME/Movies/joi"
target="$(uname -m)-apple-macosx13.0"
swift -target "$target" scripts/encode-pet-clip.swift "$media/idle.rgba" "$media/joi-idle.mov"
swift -target "$target" scripts/encode-pet-clip.swift "$media/talk.rgba" "$media/joi-talk.mov" "$media/talk.m4a"

# 2) 导入全身实拍步行图集到本地 $AGY_OASIS_HOME/pet-art/<id>/
art="${AGY_OASIS_HOME:-$HOME/.gemini/oasis}/pet-art"
node scripts/import-pet-walk.mjs ./front.mov --vision --start 0.6 --duration 1.5 --out "$art/joi"
node scripts/import-pet-walk.mjs ./side.mov --mask ./side-matte.mov --in-place --out "$art/rocky"
```

---

## English Reference · Motion, Local Overrides & Transparent Joi

### Built-In Companion Roster (`v2.35+`)
- **6 Classics**: `pup` (Maltese), `golden` (Golden Retriever), `whale` (Blue Whale — Sailor & Chibi 72-frame walks + 2-layer hip tail), `rocky` (5-leg tridactyl Eridian — horizontal 24 fps walk), `joi` (7 outfits; dedicated 72-frame walks for Coat, Cyber & Billboard; Coat-borrowed walks for Rain, Noir, Sync & Concerned), and `tars` (2+2 crutch stride & 360° Pinwheel Roll).
- **4 Original AI Personas**: `claude`, `gemini`, `chatgpt`, and `grok` — each ships 6 grounded poses (`idle`, `working`, `waiting`, `happy`, `error`, `sleep`), Metal 3.0 `mode == 6` `rig.png` breathing (`1.40` cadence) & symmetric biped walking, bespoke signature trick VFX, and data-driven bilingual `companion.json` quips (auto-converted to `zh-TW` on Traditional Chinese locales).

### Local Walk Sheet Overrides (`$AGY_OASIS_HOME/pet-art`)

Use a single static transparent PNG or WebP with square cells in row-major order (≤ 512 px/cell, ≤ 16 MiB). Pairing a custom portrait with a matching `walk.webp`/`walk.png` preserves full drag-walking.

| Character | Local Override Path | Accepted Grid | Playback |
| --- | --- | --- | --- |
| Maltese / Golden | `pup/walk.webp`, `golden/walk.webp` (or `.png`) | `9 × 8` or `4 × 3` | 24 fps (72f) / 12 fps (12f) |
| Blue Whale | `whale/walk.webp`, `whale/walk_chibi.webp` (or `.png`) | `9 × 8` | 24 fps (72f) |
| Joi | `joi/walk.webp` (or `.png`) | `9 × 8`, `6 × 6`, or legacy `10 × 8` | 24 fps |
| Rocky | `rocky/walk.webp` (or `.png`) | `9 × 8` or `6 × 6` | 24 fps horizontal (mirrored on reverse) |
| Community Packs | `pet-art/<slug>/` via `agy-oasis pet import` | `8×7` (Confirmo), `8×9`/`8×11` (Codex), or `oasis-pet.json` | Requires `walk` or `walkleft` + `walkright` row for drag-walk |

### Transparent Hologram Joi Specs
- **macOS (`$AGY_OASIS_HOME/pet-local/`)**: `joi-idle.mov` and `joi-talk.mov` — HEVC with alpha, `320–1280 × 320–720 px`, aspect `0.8–2.0`, `1–120 fps`, `0.5–16 s`, `≤ 64 MiB` each, paired with `pet-art/joi/hologram.webp`. Legacy `joi-projection.mp4` (`1080 × 1080`, ≤ 6 s) remains supported when MOV clips are absent.
- **Studio Preview**: Choose **Hologram → Choose local video** with 2:1 side-by-side H.264 `idle.mp4` + `talk.mp4` (RGB left, alpha matte right, `320–720 px` tall). All local videos and `pet-local/joi.path` remain strictly local and are excluded from releases and `npm run preview:studio -- --full-motion`.
