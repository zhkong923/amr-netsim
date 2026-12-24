# AMRNetSim 课程答辩 Beamer

18 页、16:9，主文件 main.tex，使用 XeLaTeX 编译两次（Overleaf 选择 XeLaTeX）。

使用 [SJTUG/SJTUBeamer](https://github.com/sjtug/SJTUBeamer) v3.2.1 的 min/red/dark/miniframes/zh 主题，包含上游主题源码及 VI 资源；SJTUBeamer-LICENSE 为上游许可证。SJTU VI 标识用于本校课程学术汇报，不代表官方模板或校方背书。
- main.tex：答辩正文突出系统、算法和结果，取消重复运行次数及非必要脚注；采用顶部单色导航、统一网格与留白，仅核心解释使用红色标题栏式区块，数字在句内强调；包含可编辑 TikZ 算法图、网络机制图、PGFPlots 实验图及可视化平台场景图。
- vi/sjtu-vi-sjtuphoto.jpg：SJTUBeamer v3.2.1 原版校园照片（保留资源，当前居中封面不使用）。
- figures/、figure-src/：已有报告独立矢量图及源码，保留供参考。
- vi/、*.sty：主题资源，本地随项目携带，无须自行安装主题。
- 中文优先使用 Source Han Serif SC（思源宋体），回退至同源 Noto Serif CJK SC 或 FandolSong；西文字体优先 TeX Gyre Termes，回退至 Liberation Serif。正文统一起始线，使用对齐的小标记、标题分隔线和红色标题栏区块组织内容。

建议 10 分钟安排：1–3 页约 1分10秒；4–6 页约 1分30秒；7–10 页约 2分钟；11–14 页约 2分钟；15 页约 30秒；16 页可视化平台介绍约 30秒；17–18 页约 40秒，余下时间机动。不安排必须完成的现场演示。

数据依据冻结研究提交 81f14878a41151692724a4840f335b26eff3981b 及最终课程报告。加速比来自 AMRNetSim 内部同模型、同 BVH 对照，不是 ns-3 性能比较；真实金属环境未标定。CI 容量测试的主机与 200 节点主要性能实验不同。第 5 页逐包功率来自 delivery/workbench-rc 分支 docs/server-regression-f661b95/crossing-deliveries.csv，展示的是设定损耗下的模型结果。第 16 页 assets/warehouse.png 为该分支 docs/workbench-rc/warehouse.png 真实工作台截图（服务器验收），视频入口为 https://zhkong923.github.io/amr-netsim/?cut=presentation ，可选播放。
