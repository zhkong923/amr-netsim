# AMRNetSim 答辩矢量图

从最终课程报告 `paper` 分支提交 `1c1ad0ab8884968fffa7c5c0516b4f36243f89bd` 的 `main.tex` 中提取六张图的 TikZ / PGFPlots 内容。独立排版、放大标注、保留报告原始数值及方法含义，不修改报告或实验记录。字体与报告一致：Fandol 宋体（含粗体）、Latin Modern Roman 西文与 Computer Modern 数学字体，采用 CTeX 的 Fandol 字体配置。

| 文件名（不含扩展名） | 报告图号 / 内容 | 答辩时需要保留的解释 |
|---|---|---|
| 01-system-architecture | 图1：系统架构 | 物理信道、链路接入、应用业务与离散事件调度的关系；不是完整 TCP/IP 实现。 |
| 02-dynamic-blockage | 图2：移动遮挡 | 几何位置改变直达路径遮挡；为示意图，不代表真实仓库测量。 |
| 03-temporal-certificates | 图3：保守时间证书 | 清晰状态下的 m 为分离间隙保守下界；阻挡状态下为内部见证点至边界的保守内距。 |
| 04-witness-revalidation | 图4：见证重验 | 静态组与移动组分别执行；不满足证书或重验条件时回退至 BVH 查询。 |
| 05-runtime-comparison | 图5：200 节点核心耗时 | 同一业务内比较，每柱为 6 次运行中位数，单位秒。index 为同 BVH 基线、witness 为核心方法、full 为多项优化组合。不是与 ns-3 的运行时间比较。 |
| 06-update-phase-pdr | 图6：相位与接入机制 | 12 节点仓库、10 个种子均值。完美同步为设计的模型压力条件，不代表真实仓库失联预测。 |

- `pdf/`：独立、紧边界的矢量 PDF，可供 Beamer、LaTeX 和归档使用。
- `svg/`：由 PDF 导出的独立矢量 SVG，中文字符转为轮廓，不依赖观看设备安装同一中文字体。Windows PowerPoint 建议使用插入图片功能选择 SVG；SVG 不是原生可编辑图表。
- `src/`：六张可单独编译和修改的 LaTeX 源码，含绘图数值。
- `build.sh`：重新生成 PDF 与 SVG，构建产物不依赖整篇报告。

Ubuntu 24.04 上的常规构建依赖：
```bash
sudo apt install texlive-xetex texlive-latex-extra texlive-pictures texlive-lang-chinese poppler-utils
bash figures/build.sh
```

答辩图中的字号与留白已为投影展示调整，完整解释与实验设置仍以最终报告为准。
