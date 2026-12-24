# 实拍与三维开场样片

## Outline · 24 秒

[最新开场](../preview/Outline.mp4)使用 1080p、60 fps 无声画面。在[审阅室](https://zhkong923.github.io/amr-netsim/?cut=latest)点 Outline 或 Signal 可在相同影片时刻比较两版。两版模拟时间的映射不同。

- 0–5 s　前 36 帧（0.6 秒）保持黑场，再按实拍首帧的位置绘制灯带、横梁和车身，渐显同一画面，随后开始播放原片。
- 5–11 s　保留 Signal 的实拍末帧对位与升镜。
- 11–19 s　使用下方同一轨迹与逐包记录。编号 0–25 的点以 −50 dBm 接收门限为基准，分别落在 −40 和 −55 dBm。红点为弱信号包 18–21，包 22 恢复。影片在包 18 附近放慢并停留。首包发送前完成升镜，逐渐切换到正交俯视。编号锚定车顶中心。俯视镜头固定，00 和 01 分别位于 (5, 5) m、(15, 5) m，仅 02 号车移动。轨迹按模拟时间计算，链路光点仅表示方向，状态淡入期间的图形变化不代表中间功率样本。
- 19–24 s　片名下方署名 Created by Zhenghao Kong。实拍作者及来源见审阅页 Footage credits 和下方素材表。

复现使用下方命令，当前输出为 out/Outline.mp4。在 presentation/film 运行 `python3 check-opening.py` 可检查两版影片的黑场、渐入及车顶编号对齐。上一版的源码见提交 73f3c0c。

## Signal（Architectural）· 24 秒

[审阅室](https://zhkong923.github.io/amr-netsim/?cut=latest)选择 Signal 播放[上一版](../preview/Architectural.mp4)。1920 × 1080，60 fps，H.264，无声。22 秒版用 First 切换。

- 0–5 s　从信号节点过渡至下表 Pexels 实拍。原片 100 fps，前 201 帧按 60 fps 播放，缩放、调色并保持第 200 帧（从零计数）。
- 5–11 s　沿车身和横梁手工对位，用透视投影绘制示意厂房并升至俯视。镜头与车身外观仅作示意，未从视频反演实际场地或射频参数。
- 11–19 s　进入 [crossing](../../scenarios/crossing.amr) 的二维轨迹。下方显示[逐包记录](../../docs/server-regression-f661b95/crossing-deliveries.csv)的前 26 个包，按发送时间变速回放。包 18 停留，18–21 低于 −50 dBm，22 恢复。读数过渡及链路光点仅示意状态变化和方向。
- 19–24 s　链路延续到片名和实拍署名。

使用下方相同的制作依赖，在 presentation/film 执行以下命令。此版仅使用 Pexels 原片。服务器 ffprobe 已解码 1440 帧。

```bash
npm ci
npm run data
bash prepare-architectural.sh /path/to/pexels-32386624.mp4
npm run architectural
```

原 Signal 版的输出为 out/Architectural.mp4。归档 SHA-256 为 `4683ff104d691a46ee849173074f184f7448eefc5f9516c5bfaeed3c1061b8ce`。

## 上一版 · 22 秒

[22 秒独立样片](../preview/Opening.mp4)供确认美术与镜头节奏。原版 90 秒视频不变。点击审阅页的 First可逐帧审阅。两版都是英文无声画面。

| 时间 | 画面与依据 |
|---|---|
| 00–03 s | 多车环境，外部工业实拍。无线通信是本项目的研究问题，实拍不提供信号测量或设备协议证据。 |
| 03–06 s | 三个竖幅画面展示堆垛、载货、转向，分别取自下表中的原片。 |
| 06–10 s | 斜向擦除转入原创仓库，低机位跟随机器人 02。货架、纸箱、底盘和相机运动均为示意，未对实拍场地做几何重建。 |
| 10–18 s | 三维画面映射[二维场景](../../scenarios/crossing.amr)的轨迹和单排货架，图形模型外观不参与仿真。读数取自[原始逐包记录](../../docs/server-regression-f661b95/crossing-deliveries.csv)。时间变速，在 #18 发送时刻 1.800144 s 停留。条带按包编号保留 18–21 的四次弱信号。光点只指示传输方向。 |
| 18–22 s | 项目标题及外部素材署名。 |

## 素材及许可

| 来源 | 使用区间及修改 |
|---|---|
| [Automated Warehouse with Robotics in Action](https://www.pexels.com/video/automated-warehouse-with-robotics-in-action-32386624/)，Usman AbdulrasheedGambo，[Pexels 许可](https://www.pexels.com/license/) | 0 s 起截取全景，缩放、调色、转码并叠加字幕，下载文件命名为 pexels-32386624.mp4。 |
| [Jungheinrich EAE 212a autonomous mobile robot](https://commons.wikimedia.org/wiki/File:Jungheinrich_EAE_212a_autonomous_mobile_robot.webm)，Marc Auledas Noguera (Auledas)，Wikimedia Commons，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 35 s 和 60 s 起各取一段（正片只用第一段），修正显示比例，裁切、调色、合成。 |
| [Jungheinrich ERC 213a 217a Automated Guided Vehicle stacking pallet](https://commons.wikimedia.org/wiki/File:Jungheinrich_ERC_213a_217a_Automated_Guided_Vehicle_stacking_pallet.webm)，Marc Auledas Noguera (Auledas)，Wikimedia Commons，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 9 s 起取一段用于早期样片，去除黑边、调色、合成。 |

131 秒合片与 107 秒正片另需[检修库实拍及制作说明](../defense.md#复现合片与独立正片)，此文件由 --depot 参数单独校验。全部外部片段仅用画面。作者与厂商未为本项目背书。转用时保留署名、来源、许可和修改说明。外部原片和转码中间文件不纳入 Git。

## 复现

仅重制样片需要原片，播放不需要安装工具。以来源页的原始下载文件为准，两个 WebM 保留原始文件名。使用 Node 22、npm、Python 3 和带 libx264 的 FFmpeg。首次安装及渲染需要联网。渲染在独立入口进行，不重跑研究实验。

```bash
cd presentation/film
npm ci
npm run data
bash prepare-opening.sh /path/to/originals
npm run opening
```

输入核对见 [SHA-256 清单](opening.sha256)，在原片目录用 `sha256sum -c /path/to/opening.sha256` 校验。输出为 film/out/Opening.mp4，1920×1080、30 fps。代码见 [时间线](src/opening.jsx) 和 [仓库建模](src/warehouse.js)。

服务器已核验三份输入校验和及 660 帧完整解码。Chromium 离线验证了新旧两版的播放、切换、章节定位、逐帧前进和时间点显示。作者电脑与教室投影试播尚未执行。样片 SHA-256 为 `61e1c7be1d524ed59d6d5fb9e3b598c0af9ebf5678742df048008bace67c7989`。
