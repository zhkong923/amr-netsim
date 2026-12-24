# AMRNetSim 课程答辩 Beamer 初稿

- `main.tex`：13 页 Beamer 源码，16:9，中文 Fandol 字体。
- `figures/`：六张独立矢量 PDF，直接供主文件引用。
- `figure-src/`：上述六张图的独立 TikZ/PGFPlots 源码，可修改后单独编译并替换对应 PDF。

## 编译
在交大 Overleaf 中新建项目并上传 ZIP，主文档选择 main.tex，编译器选择 XeLaTeX。
本地 TeX Live 安装 Beamer、CTeX、Fandol、TikZ/PGFPlots 后，执行两次：
```bash
xelatex -halt-on-error main.tex
xelatex -halt-on-error main.tex
```
PDF 可直接全屏放映，不需要 PowerPoint。修改独立绘图文件时，使用 XeLaTeX 单独编译 figure-src 中的文件，然后将所得同名 PDF 替换到 figures/。

## 答辩节奏
正文讲解预计 6 分 55 秒，现场演示预计 2 分钟，预留约 1 分 05 秒机动时间。
- 1–4 页：背景、系统架构和网络模型
- 5–6 页：保守证书与见证重验证
- 7–10 页：实验设计、运行性能、容量边界及 ns-3 对照
- 11 页：应用分析
- 12 页：切换到实际软件演示（非嵌入式 demo）
- 13 页：总结与答疑

数据以冻结提交 81f14878 及最终课程报告为依据。加速比是 AMRNetSim 内部同模型同 BVH 的对照，而非对 ns-3 的速度提升。实验模型不是现场 RF 测量。
