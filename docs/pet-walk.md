# 步行和唤醒素材 · Walk and wake clips

小白和 Joi 朝镜头走近，Rocky 向左右行走，三套动作均随插件提供。Joi 七套造型共用黑风衣步行片段，停步后恢复当前造型。小金毛坐着挥爪或击掌，也可以拖动换位置。

在 Studio 选「休眠」后轻点角色。小白揉眼、掀被、起身，小金毛抬头揉眼后坐好。其余角色缓慢过渡到清醒姿态。唤醒过程中连点不会重新开始。启用系统的减少动态效果设置会跳过起床动画。

## 内置素材

每格 320 × 320 像素，从左到右、从上到下排列。动作图集只在播放时使用。

| 文件（相对 `plugin/assets/pet/`） | 列 × 行 | 帧数 | 帧率 | 每轮时长 |
| --- | --- | --- | --- | --- |
| `pup/walk.webp` | 8 × 6 | 48 | 24 fps | 2 秒 |
| `joi/walk.webp` | 10 × 8 | 80 | 24 fps | 约 3.33 秒 |
| `rocky/walk.webp` | 9 × 8 | 72 | 24 fps | 匀速时 3 秒 |
| `pup/wake.webp`、`golden/wake.webp` | 各 6 × 6 | 各 36 | 15 fps | 2.4 秒 |

内置步行片段均在剪片时核对起步与收步的身高、脚底位置、轮廓及循环接缝。两套唤醒动作可从[小白](../scripts/draw-pup-wake.mjs)和[小金毛](../scripts/draw-golden-wake.mjs)的绘制脚本重建，所需工具和命令见脚本开头。

**先看素材里的角色。** 播放时显示的是视频中抠出的完整主体，包含原片里的人脸、衣服和手势。导入器不会把别人的步态自动迁移到 Joi 身上。建议先制作与当前角色一致的全身片段，再导入。请使用自己有权使用的片段。视频、遮罩和本地步行图集都不需要提交到仓库。

## 本地导入

在仓库根目录运行，需要 Node、`ffmpeg` 和 `ffprobe`。使用 `--format webp` 还需 `cwebp`。下面的命令示范如何截取一个完整动作。请按实际落脚时间调整 `--start` 和 `--duration`，单位为秒。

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

- 刷新 Studio 并选择对应角色。小白和 Joi 在预览里可直接拖动，松开时走完当前一轮。也可以点地面或按空格播放一次。Rocky 用左右键移动。按 `Esc` 停步。
- macOS 桌面上按住 `⌥ Option` 点按小白或 Joi 可播放一轮，拖动可连续走。Rocky 由 `⌥ Option` 左右拖动带路。直接拖身体用于调整窗口位置。
- 在浅色和深色背景下核对起步、每次脚落地和收步。导入后的图集会作为本地 Studio 的角色资源提供。可移走自己导入的 `walk.png` 或 `walk.webp` 并刷新以还原。
- 角色与原画不一致、背景闪烁、鞋尖缺失、步幅横向跳变时，请重新选择时间段或遮罩。本地导入器会将所选片段重采样为 1.5 秒，过长片段会明显加快。

## Local overrides

From the repo root, run `node scripts/import-pet-walk.mjs --help`. Use a full-body take of the intended character. The clip replaces the complete walking silhouette, including the face and clothing. The importer does not transfer motion to a still portrait. When playback stops, the current outfit and hand interactions return. Images stay in the local pet art directory used by Studio and the macOS helper.

For Joi, use a frontal take with both feet visible and the camera locked. For Rocky, choose a complete right-facing cycle. A synchronized white-on-black matte works for either. The optional `--in-place` flag removes linear horizontal travel while retaining the body's natural sway. The examples above require Node, FFmpeg and ffprobe. Vision requires Swift on macOS. Use `--vision` for a person or `--foreground` for a single isolated subject on macOS 14 or newer. All detected foreground objects are included, so use a matte in a busy scene. Transparent input needs no matte flag. No source audio is used.

| Character | Art under `$AGY_OASIS_HOME/pet-art` | Grid | Playback |
| --- | --- | --- | --- |
| Maltese | `pup/walk.webp` or `pup/walk.png` | 4 × 3 | 12 fps, 1 s |
| Joi | `joi/walk.webp` or `joi/walk.png` | 6 × 6 | 24 fps, 1.5 s |
| Rocky | `rocky/walk.webp` or `rocky/walk.png` | 6 × 6 | 24 fps at cruising speed, reversed by horizontal mirroring |

The default home is `~/.gemini/oasis`. Use one static transparent PNG or WebP with square cells in row-major order, up to 512 px per cell and 16 MiB per file. The video importer writes the 6 × 6 format only. [The optional 12-frame dog animation](../scripts/draw-pup-walk.mjs) is an example of a local override. The drawing tools are only needed when rebuilding the artwork.
