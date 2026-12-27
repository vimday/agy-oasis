# 步行、唤醒与问候 · Walk, wake and greet

macOS 上直接拖身体换位。小白、小金毛、Joi、蓝鲸娘和 TARS 朝向镜头，Rocky 跟随左右方向。持续移动时循环迈步，暂停或松手后收步。蓝鲸娘水手服与 Q 版各有专属步行动作，其他内置造型行走时使用水手服。

Joi 黑风衣、霓虹风衣（`cyber`）和霓虹夜幕（`billboard`）各有专属全身步行。透明雨衣（`rain`）、翡翠旗袍（`noir`）、同步纱裙（`sync`）和关切神态（`glitch`，对应 `error`）仅在走路时借用内置黑风衣。走路过程中系统状态变化不会从头重播。停步后，固定造型恢复原样，自动模式按当前状态选择造型。直接拖动[全息人像](#joi-本地视频)时保持原貌，主动选择步行可以临时切到全身。

待机时轻点头或身体可触发问候，Rocky 也可点背甲，蓝鲸娘可点玩偶。问候只在有配套图集的内置造型上播放。耳朵、爪子等保留单独的触碰反馈。

在 Studio 选「休眠」后轻点角色。小白揉眼、掀被、起身，小金毛抬头揉眼后坐好。其余角色缓慢过渡到清醒姿态。唤醒过程中连点不会重新开始。启用系统的减少动态效果设置会跳过起床动画。

## 内置素材

以下均为静态透明 WebP 图集，每格为正方形，从左到右、从上到下排列。时长按完整播放一次计算。

| 文件（相对 `plugin/assets/pet/`） | 列 × 行 | 单格边长 | 帧数 | 帧率 | 时长 |
| --- | --- | --- | --- | --- | --- |
| `pup/walk.webp`、`golden/walk.webp`、`whale/walk.webp`、`whale/walk_chibi.webp` | 9 × 8 | 320 px | 72 | 24 fps | 3 秒 |
| `rocky/walk.webp` | 9 × 8 | 320 px | 72 | 24 fps | 匀速时 3 秒 |
| `joi/walk.webp`、`joi/walk_cyber.webp`、`joi/walk_billboard.webp` | 9 × 8 | 352 px | 72 | 24 fps | 3 秒 |
| `pup/wake.webp`、`golden/wake.webp` | 6 × 6 | 320 px | 36 | 15 fps | 2.4 秒 |
| 全六位伴侣 `greet.webp`、`whale/greet_chibi.webp` 及 `joi/greet_{cyber,billboard}.webp` | 9 × 8 | 256 px | 72 | 24 fps | 3 秒 |

循环区间从 0 开始计数，以下帧号均含首尾。小白用 `14–37`，小金毛用 `22–43`，蓝鲸娘用 `19–58`（Q 版 `21–45`），Rocky 用 `18–53`。Joi 黑风衣用 `4–64`，霓虹风衣用 `5–67`，霓虹夜幕用 `4–68`。在 Joi 起步前的前十帧松手，会回到站姿。迈步后松手会播完这段动作。两套唤醒动作可从[小白](../scripts/draw-pup-wake.mjs)和[小金毛](../scripts/draw-golden-wake.mjs)的绘制脚本重建。

替换小白、小金毛、蓝鲸娘、Joi 或 Rocky 的默认原画时，请同时提供匹配的 `walk.png` 或 `walk.webp`。缺少配套动作仍可拖动换位。社区图集在 macOS 上可用 `walk` 行或成对的 `walkleft`、`walkright` 行启用拖动步行。

## 本地导入

导入器保留视频中的完整主体，包括脸、衣服和手势。请选择自己有权使用、与角色外观一致的全身片段。视频、遮罩和本地图集无需提交到仓库。

在仓库根目录运行，需要 Node、`ffmpeg` 和 `ffprobe`。使用 `--format webp` 还需 `cwebp`。请按实际落脚时间调整 `--start` 和 `--duration`，单位为秒。

**Joi** 选取正面、固定机位、头顶和鞋跟都在画内的全身镜头。最好只有一个人，起落姿势接近站姿。macOS 上可以通过 Swift 和 Vision 在本地提取人像。

```sh
art="${AGY_OASIS_HOME:-$HOME/.gemini/oasis}/pet-art"
node scripts/import-pet-walk.mjs ./front.mov --vision --start 0.6 --duration 1.5 --out "$art/joi"
```

**Rocky** 选取朝右的一个完整步态周期，首尾的支撑肢和背甲角度应当相近。用同步的黑白遮罩保留前景，白色区域代表角色。若原片本身在向右移动，使用 `--in-place` 扣除匀速横移，让窗口负责位移。已跟拍居中的镜头可去掉此参数。

```sh
node scripts/import-pet-walk.mjs ./side.mov --mask ./side-matte.mov --in-place --out "$art/rocky"
```

在 macOS 14 或更高版本上，若镜头中只有一个清晰主体，可将 `--mask ./side-matte.mov` 换成 `--foreground`，通过 [Apple Vision](https://developer.apple.com/documentation/vision/vngenerateforegroundinstancemaskrequest) 尝试提取非人形角色。它会一起选中画面里的其他前景物体。出现误选或肢体缺损时，请使用同步遮罩。

带透明通道的片段无需指定抠图方式。绿幕可以用 `--green`。人物分割只用于单人镜头。检查浅色背景、发丝、手指间隙和所有触地肢体，轮廓不稳时优先使用精修的同步遮罩。导入器保留统一画幅和宽高比例，丢弃音频，默认拒绝覆盖已有文件。

## 检查播放

- 刷新 Studio 并选择角色。拖动正面角色、点地面或按空格可走近。Rocky 用左右键移动，按 `Home` 回中，按 `Esc` 停步。
- macOS 桌面上按住 `⌥ Option` 轻点正面角色可原地走近，按住 `⌥ Option` 拖动可引导步行。试试持续拖动身体换位，观察循环与收步的衔接。
- 离线预览运行 `npm run preview:studio`，打开 `dist/studio-preview.html` 可试走、唤醒和普通触碰。运行 `npm run preview:studio -- --full-motion` 生成含内置问候图集的 `dist/studio-preview-full.html`。
- 在浅色和深色背景下核对起步、每次脚落地和收步。导入后的图集会作为本地 Studio 的角色资源提供。可移走自己导入的 `walk.png` 或 `walk.webp` 并刷新以还原。
- 角色与原画不一致、背景闪烁、鞋尖缺失、步幅横向跳变时，请重新选择时间段或遮罩。本地导入器会将所选片段重采样为 1.5 秒，过长片段会明显加快。

## Joi 本地视频

macOS 桌面伴侣默认使用随包的透明静帧和两段视频，无需另行准备素材。待机片段静音循环，轻点才播放一句话，连点不会从头重播。音量跟随宠物点击声音设置。

- **自动换装**　执行 `agy-oasis pet on joi --style auto`。「等待中」持续 2.5 秒后，全息人像出现约 24 秒（同一段连续等待只出现一次）。连续待机满 45 秒后，人像出现约 12 秒，同一段待机只出现一次。普通状态变化会让正在播放的台词说完，点击任意穿搭、快速互动、持续步行或连续轻点均可随时切出全息形态。Zen 模式、休眠、错误或开启「减少动态效果」时不会自动出现。
- **固定全息投影**　执行 `agy-oasis pet on joi --style hologram`，无需等待。开启「减少动态效果」时显示静帧。仅有旧版单个 MP4 时可用此模式播放。

### macOS 桌面

随包的两个 MOV 均为 640 × 640。待机循环长 3 秒，点击片段长 5.8 秒，含 AAC 原声。若要自定义，请将以下文件放在 `$AGY_OASIS_HOME` 下（默认 `~/.gemini/oasis`）。拖动人像只移动窗口，保持全息造型。更换文件后重新选择该造型。

| 本机文件 | 用途与规格 |
| --- | --- |
| `pet-art/joi/hologram.webp` | 与动画构图一致的透明静帧。载入时和静态模式下显示。 |
| `pet-local/joi-idle.mov` | 静音待机循环。带透明通道的 HEVC，最高 1280 × 720，每段 0.5–16 秒。 |
| `pet-local/joi-talk.mov` | 轻点后播放，视频规格同上，可带 AAC 原声。 |

播放器接受宽 320–1280 像素、高 320–720 像素、宽高比 0.8–2.0、帧率 1–120 fps 的透明视频，每个文件上限 64 MiB。

本机的 MOV 优先配对使用。只要 `pet-local/` 下存在上述任一 MOV 或旧版 `joi-projection.mp4`，即使不完整或损坏，也会停用随包视频。手动模式仍可使用旧版 MP4（1080 × 1080，最长 6 秒）。要恢复默认视频，请移走这三个本地视频文件。

右键「Joi 本地视频 → 选择视频…」可在独立窗口播放本机 MP4、MOV 或 M4V。此菜单只在 `pet-local/joi.path` 记录路径，不更换桌面动画。取消关联会保留原文件。

### Studio 预览

在「全息投影」下点「选择本地视频」，同时选中 `idle.mp4` 和 `talk.mp4`。配对视频须为 2:1 画幅，高 320–720 像素。下例使用 1280 × 640 的 H.264 视频，左半边是人物彩色画面，右半边是同步灰度蒙版（白色不透明，黑色透明）。Studio 会把两半合成一幅透明人像。只选一个普通视频时，轻点即可播放单片。

Studio 已载入 `hologram.webp` 时，可切回「自动多态」并选择「等待中」或「待机」试播。两种造型之间切换会保留本次选片。更换到其他穿搭、角色或关闭页面时释放选片。

`--full-motion` 离线预览包含全息静帧。桌面版的 MOV 和音轨由 macOS 插件单独提供。请使用有权使用的本地素材。自行选择的视频、音轨和路径只留在本机，不会被打包进插件或 `--full-motion` 离线预览。

### 从透明帧编码

准备已经去背的 `idle.rgba`、`talk.rgba`（640 × 640，30 fps，逐帧排列的 8 位 RGBA，颜色未预乘透明度），以及与说话片段等长的 AAC 音轨 `talk.m4a`。两段使用相同构图，让待机首尾和说话起止时的脸部与手势尽量接近。以下命令在仓库根目录运行，将 `media` 换成本机素材目录。

macOS 13 及以上可用 Xcode 命令行工具运行[透明视频编码器](../scripts/encode-pet-clip.swift)。编码脚本默认使用 640 × 640，支持用 `--size 1280x720` 指定宽屏输入。每段接受 15–450 帧（30 fps 下为 0.5–15 秒），音轨与画面时长相差不得超过一帧。脚本会检查成片的透明通道和时长，已有同名输出时会停止。

```sh
media="$HOME/Movies/joi"
target="$(uname -m)-apple-macosx13.0"
swift -target "$target" scripts/encode-pet-clip.swift "$media/idle.rgba" "$media/joi-idle.mov"
swift -target "$target" scripts/encode-pet-clip.swift "$media/talk.rgba" "$media/joi-talk.mov" "$media/talk.m4a"
```

把生成的两个 MOV 和配套的静帧放到上表对应位置。Studio 使用同一批透明帧和原声，可用带 `libx264` 的 FFmpeg 打包。

```sh
pack='[0:v]split[c][a];[c]format=rgb24[left];[a]alphaextract,format=rgb24[right];[left][right]hstack[v]'
ffmpeg -n -f rawvideo -pixel_format rgba -video_size 640x640 -framerate 30 -i "$media/idle.rgba" \
  -filter_complex "$pack" -map '[v]' -c:v libx264 -crf 15 -pix_fmt yuv420p "$media/idle.mp4"
ffmpeg -n -f rawvideo -pixel_format rgba -video_size 640x640 -framerate 30 -i "$media/talk.rgba" -i "$media/talk.m4a" \
  -filter_complex "$pack" -map '[v]' -map 1:a:0 -c:v libx264 -crf 15 -pix_fmt yuv420p -c:a copy "$media/talk.mp4"
```

### Transparent Joi

On macOS, run `agy-oasis pet on joi --style auto` to use the bundled portrait and clips. Hologram appears once for about 24 seconds after 2.5 seconds of continuous Waiting, and once for about 12 seconds after 45 seconds of continuous Idle. Tap to hear a reply; choosing another outfit, Quick Play, Walk, or rapid taps exits cleanly back to a standing look. A routine status change lets the line finish. Zen, Sleep, Error and Reduce Motion suppress automatic appearances.

The macOS plugin includes a transparent still and two 640 × 640 clips, a 3-second silent loop and a 5.8-second response with AAC audio. Run `agy-oasis pet on joi --style hologram`. Drag to reposition the portrait. Tap to play the voice clip once, then return to the silent idle loop. Reduce Motion keeps the portrait still. The legacy `pet-local/joi-projection.mp4` (1080 × 1080, up to 6 seconds) still works with the matching still when the MOV pair is absent.

To customize the portrait, put a matching transparent still at `pet-art/joi/hologram.webp` and two HEVC clips with alpha at `pet-local/joi-idle.mov` and `pet-local/joi-talk.mov` under `$AGY_OASIS_HOME` (default `~/.gemini/oasis`). Each MOV must be 0.5–16 seconds long, 320–1280 pixels wide and 320–720 pixels high, with an aspect ratio of 0.8–2.0, a frame rate of 1–120 fps and a file size of at most 64 MiB. The presence of either local MOV or the legacy MP4 disables fallback to the bundled clips, even if a file is invalid. Move all three local video files aside to restore the defaults.

The macOS encoder above accepts 15–450 frames at 30 fps (0.5–15 seconds). Its default frame size is 640 × 640. Use `--size 1280x720` for widescreen input.

In Studio, select Hologram and use **Choose local video** to select `idle.mp4` and `talk.mp4` together. Use 2:1 frames, 320–720 pixels high, with straight RGB on the left and a white-on-black alpha matte on the right. The FFmpeg example above encodes 640 × 640 straight RGBA at 30 fps as 1280 × 640 H.264 frames with a matching AAC voice track for `talk.mp4`. With the still loaded, switch back to Auto to try Waiting or Idle. Studio keeps the selection between Hologram and Auto and releases it when you choose another outfit, change companions or close the page. The `--full-motion` preview includes the hologram still. The desktop MOV pair and audio ship with the macOS plugin. Your own clips stay local.

## Local overrides

From the repo root, run `node scripts/import-pet-walk.mjs --help`. Use a full-body take of the intended character. The clip replaces the complete walking silhouette, including the face and clothing. The importer does not transfer motion to a still portrait. When playback stops, the current outfit and hand interactions return. Images stay in the local pet art directory used by Studio and the macOS helper.

For Joi, use a frontal take with both feet visible and the camera locked. For Rocky, choose a complete right-facing cycle. A synchronized white-on-black matte works for either. The optional `--in-place` flag removes linear horizontal travel while retaining the body's natural sway. The walk import examples require Node, FFmpeg and ffprobe. Vision requires Swift on macOS. Use `--vision` for a person or `--foreground` for a single isolated subject on macOS 14 or newer. All detected foreground objects are included, so use a matte in a busy scene. Transparent input needs no matte flag. The walk importer discards source audio.

| Character | Art under `$AGY_OASIS_HOME/pet-art` | Grid | Playback |
| --- | --- | --- | --- |
| Maltese | `pup/walk.webp` or `pup/walk.png` | 4 × 3 | 12 fps, 1 s |
| Joi | `joi/walk.webp` or `joi/walk.png` | 6 × 6 or legacy 10 × 8 (320 px cells) | 24 fps, 1.5 s or 3.33 s |
| Rocky | `rocky/walk.webp` or `rocky/walk.png` | 6 × 6 | 24 fps at cruising speed, reversed by horizontal mirroring |

The bundled Joi walks use 3168 × 2816 sheets (9 × 8, 72 frames at 24 fps). The zero-based loop windows are 4–64 for Coat, 5–67 for Cyber and 4–68 for Billboard, inclusive. Rain, Noir, Sync and Concerned borrow the bundled Coat recording for motion only. Replacing a portrait or the default walk disables borrowing for that combination. The legacy 117-frame layout retains its original timing.

The default home is `~/.gemini/oasis`. Use one static transparent PNG or WebP with square cells in row-major order, up to 512 px per cell and 16 MiB per file. The video importer writes the 6 × 6 format only. [The optional 12-frame dog animation](../scripts/draw-pup-walk.mjs) is an example of a local override. The drawing tools are only needed when rebuilding the artwork.
