# AMRNetSim 课程答辩 Beamer

12 页、16:9，主文件 main.tex，使用 XeLaTeX 编译两次（Overleaf 选择 XeLaTeX）。

使用 [SJTUG/SJTUBeamer](https://github.com/sjtug/SJTUBeamer) v3.2.1 的 min/red/dark/miniframes/zh 主题，包含上游主题源码及 VI 资源；SJTUBeamer-LICENSE 为上游许可证。SJTU VI 标识用于本校课程学术汇报，不代表官方模板或校方背书。
- main.tex：可编辑的讲解内容、功率示意与实验柱状图。
- figures/：报告中独立编译的矢量图；figure-src/ 保留对应独立源码。
- vi/、*.sty：主题资源，本地随项目携带，无须自行安装主题。

建议 10 分钟安排：1–3 页约 1.5 分钟；4–5 页约 1.5 分钟；6–7 页约 1.5 分钟；8–9 页约 2 分钟；第 10 页约 2 分钟（含现场演示）；11–12 页约 0.5 分钟，留约 1 分钟机动。演示操作应事先启动本地工作台。

数据依据冻结研究提交 81f14878a41151692724a4840f335b26eff3981b 及最终课程报告。加速比来自 AMRNetSim 内部同模型、同 BVH 对照，不是 ns-3 性能比较；真实金属环境未标定。CI 容量测试的主机与 200 节点主要性能实验不同。第 10 页不是软件截图，而是由实验统计得到的可编辑图及真实演示流程。
