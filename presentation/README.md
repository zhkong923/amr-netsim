# AMRNetSim 研究短片

[在线观看完整影片](https://zhkong923.github.io/amr-netsim/?cut=presentation) · [离线合片](preview/Presentation.mp4) · 131 秒，含开场和正片。见[十分钟现场讲稿与证据](defense.md)。[本地正片](preview/Demo.mp4)为 1080p60 无声视频，含仓库实拍、等距视图、广播副本分析和英文图解，工作台演示回放展示同一广播的两种接收结果。原 74 秒版本保留在 Data，供单独展示[规模](https://zhkong923.github.io/amr-netsim/?cut=research&t=63.5)与 [ns-3](https://zhkong923.github.io/amr-netsim/?cut=research&t=72.5)。

[搬运作业与广播](https://zhkong923.github.io/amr-netsim/?cut=presentation&t=52) · [工作台回放](https://zhkong923.github.io/amr-netsim/?cut=presentation&t=67.1) · [性能动画](https://zhkong923.github.io/amr-netsim/?cut=presentation&t=118.3) · [片尾](https://zhkong923.github.io/amr-netsim/?cut=presentation&t=124)

[在线审阅页](https://zhkong923.github.io/amr-netsim/) · [新版 Outline · 24 秒](preview/Outline.mp4) · [Signal · 24 秒](preview/Architectural.mp4) · [上一版开场 · 22 秒](preview/Opening.mp4) · [实拍来源与三维镜头](film/opening.md)

[历史 90 秒版 MP4](preview/AMRNetSim.mp4) · [离线分镜页](preview/index.html) · [Remotion 源码](film/src/index.jsx) · [数据提取](film/evidence.py)

90 秒英文无声版，适合现场讲解。1920 × 1080，24 fps，H.264，yuv420p。审阅网页可切换两版 24 秒开场、22 秒开场和 90 秒全片，支持章节定位与逐帧检查。网页发布后，无需下载仓库或安装播放器；也可将整个 preview 目录放到 Ubuntu 或 Windows 本机，双击 index.html 离线播放。

## 预览和反馈

- 在线入口为 [zhkong923.github.io/amr-netsim](https://zhkong923.github.io/amr-netsim/)。首次发布需要在仓库 Settings → Pages 将 Source 设为 **GitHub Actions**；后续推送预览页改动会自动发布。
- Ubuntu 在仓库根目录运行 `xdg-open presentation/preview/index.html`。Windows 使用浏览器打开同一文件，或在 PowerShell 运行 `Start-Process .\presentation\preview\index.html`。
- VS Code Remote SSH 可在文件树下载 preview 文件夹。也可在本机终端执行 `scp -r 你的SSH别名:/远端仓库路径/presentation/preview .`。不需要开放服务器端口。
- 点击章节会暂停在该章起点。点击视频外的页面区域后，用空格播放或暂停，左右键逐帧移动。
- 反馈示例为「00:14.00 穿越停留再长一秒」或「00:64.00 性能图保留到讲完」。现场直接使用本地 MP4 全屏播放，保留静帧作为备用。

## 分镜和证据

| 时间 | 画面与讲解重点 | 原始依据 |
|---|---|---|
| [00:00](preview/frames/5.png) | 工业仓库里机器人既发包也会挡住链路。三维外观和波纹为示意，仿真几何为二维 | [仓库场景](../scenarios/warehouse.amr) |
| [00:08](preview/frames/14.png) | 三台机器人，按发送时刻取位置，播放速度经调整。15 dB 移动损耗令 18–21 号包功率低于 −50 dBm。链路光点仅表示方向 | [场景](../scenarios/crossing.amr)及[服务器逐包记录](../docs/server-regression-f661b95/crossing-deliveries.csv) |
| [00:22](preview/frames/30.png) | 固定端点，静态与移动证书分开。0.4 m 间隙、2 m/s 速度界得约 100 ms，忽略数值余量 | [推导示例](../docs/final-report.md) |
| [00:33](preview/frames/42.png) | 二值判定示意。旧见证移开，回查 BVH 找到新见证。累计损耗仍要重算交长 | [query_split](../src/geometry.cpp) |
| [00:44](preview/frames/52.png) | 41 个接收副本，零差异，发送调度相同。两行共用通过一致性检查后导出的逐包序列 | [对照日志](../docs/server-regression-f661b95/crossing.log) |
| [00:54](preview/frames/64.png) | 作者 i7-13650HX，Release，200 台，二值损耗，可靠近邻单播，仿真 5 s。耗时取中位数。种子 42–44 各重复两次，分别算六对 index/方法的中位数。证书及见证 3.09×，完整组合 6.11× | [作者原始表](../docs/author-final-20261224_010211_LhYQIc/binary_200/capacity.csv) |
| [01:07](preview/frames/76.png) | CI 500 台。空心橙框表示超时。二值完整组合近邻 PDR 和 300 ms 及时率为六次中位数。材料组每种业务三次。不同主机不比较耗时 | [CI 汇总](../docs/final-study-50856279423/summary.csv)及[实验条件](../docs/final-study-v2.0.md) |
| [01:18](preview/frames/87.png) | 隐藏终端同步单播，双方最多尝试 7 次。种子 42–51 均值。最终递交接近，5 ms 内递交仍有差异。无跨仿真器速度结论 | [后续匹配实验](../docs/mac-study-run-51301242873/comparison.csv) |

## 复现制作

仅修改动画时安装制作依赖。使用 Node 22、npm 和 Python 3，首次安装和渲染需联网获取软件包及渲染浏览器。字体随 npm 包提供。流程读取仓库归档，不启动研究实验。

```bash
cd presentation/film
npm ci
npm run data
npm run stills
npm run render
```

输出在 film/out。发布目录中的预览图以 `SCALE=.5 npm run stills` 生成，默认命令可输出全分辨率静帧。使用 `npm run studio` 调整八段时间线，图表和轨迹由代码与数据生成，文字及样式在 src/index.jsx 中修改。视频与仿真工作台相互独立。

## 已验证的范围

2026-12-24，Ubuntu 22.04.4 服务器，Node 22.17、Remotion 4.0.551。ffprobe 读取 2160 帧、90 秒，FFmpeg 全片解码通过。Chromium 151 离线打开本地页面，验证播放、八个章节跳转、逐帧前进及手动复制回退。作者电脑和教室投影播放 **NOT RUN**。建议现场提前把 MP4 复制到演示电脑并试播。

MP4 SHA-256 为 `5b3bffd09db31f19c868063c5ee7dfc604212d9802159bfa79da196134bb4622`。
