# 作者电脑仿真记录

构建与回归提交 `6b2dabb975eb50188b7690db004606d6310eaa73`，采集提交 `a26a41e06404aca2c6b9130146b9336bc6cfbc69`，开始时间 2026-12-24T01:02:11+08:00。
环境和日志副本隐去主机名及本地路径。原始文件保留在本机。
200 节点二值，种子 42–44，各重复 2 次。30 秒进程超时，256 MiB RSS 预算。
54 次中通过 54，超时 0，RSS 超预算或未知 0。

| 策略 | 方法 | 通过/尝试 | 核心中位 ms | index 有效对数 | index / 方法中位比 |
|---|---|---:|---:|---:|---:|
| broadcast | index | 6/6 | 883.737 | — | — |
| broadcast | witness_cache | 6/6 | 532.828 | 6 | 1.666 |
| broadcast | witness_swept10_fast_shared_power | 6/6 | 317.853 | 6 | 2.786 |
| local | index | 6/6 | 4201.539 | — | — |
| local | witness_cache | 6/6 | 1314.174 | 6 | 3.207 |
| local | witness_swept10_fast_shared_power | 6/6 | 695.504 | 6 | 6.036 |
| local_ack | index | 6/6 | 8782.918 | — | — |
| local_ack | witness_cache | 6/6 | 2830.282 | 6 | 3.089 |
| local_ack | witness_swept10_fast_shared_power | 6/6 | 1435.459 | 6 | 6.106 |

真实浏览器及彩排记录见 [browser.md](browser.md)。最终复核待完成。
