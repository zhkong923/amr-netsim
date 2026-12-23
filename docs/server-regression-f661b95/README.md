# 服务器回归记录

受测提交 `f661b95c7413b30d7ad1478537342dede7b372e6`，服务器 Ubuntu 22.04.4 容器。
运行 `bash scripts/final_local.sh` 完成独立 Release 构建、31/31 CTest 及四个离线回放导出。
日志中的绝对仓库路径替换为 [repo]，环境文件节选版本、时间与 CPU。四个预设使用
`amr_scenario --indexed` 对照，均为 delivery_mismatches=0、same_schedule=1。
本目录的耗时只记录服务器回归过程，不进入作者电脑性能表。作者 Ubuntu 24.04 和真实浏览器另行验收。

[穿越场景逐包记录](crossing-deliveries.csv)从上述提交的服务器原始输出
`benchmarks/final_local_20261223_141703_KGPXO4/crossing/deliveries.csv` 原样补档。
对应 [crossing.log](crossing.log) 与该目录原日志逐字节一致。场景为
[动态遮挡](../../scenarios/crossing.amr)，seed 42，41 个副本，包 18–21 弱信号。
作者电脑的 54 次容量实验使用流式统计，不导出这类逐包表。
