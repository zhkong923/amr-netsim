# 服务器回归记录

受测提交 `f661b95c7413b30d7ad1478537342dede7b372e6`，服务器 Ubuntu 22.04.4 容器。
运行 `bash scripts/final_local.sh` 完成独立 Release 构建、31/31 CTest 及四个离线回放导出。
日志中的绝对仓库路径替换为 [repo]，环境文件节选版本、时间与 CPU。四个预设使用
`amr_scenario --indexed` 对照，均为 delivery_mismatches=0、same_schedule=1。
本目录的耗时只记录服务器回归过程，不进入作者电脑性能表。作者 Ubuntu 24.04 和真实浏览器另行验收。
