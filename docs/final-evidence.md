# 交付数据索引与复核

[技术报告](final-report.md)中的计时均来自历史 CI。以下命令只读归档，输出写入新临时目录，不启动研究实验。

```bash
set -eo pipefail
CHECK=$(mktemp -d)
PERF=docs/final-study-50856279423
python3 scripts/summarize_final_study.py --root "$PERF" --out "$CHECK/summary.csv"
cmp "$CHECK/summary.csv" "$PERF/summary.csv"
python3 scripts/audit_external.py docs/ns3-run-50797956872
python3 scripts/audit_contention.py docs/contention-run-51295239744 --out "$CHECK/contention.csv"
cmp "$CHECK/contention.csv" docs/contention-run-51295239744/summary.csv
```

## 表格数据与选取条件

| 内容 | 数据源 | 筛选和统计 |
|---|---|---|
| 穿越场景 | 本次验收目录 crossing/deliveries.csv | 横轴 generated_ns，纵轴 power_dbm，按 mobile_blocked 与 outcome 核对。功率实际取 tx_start_ns 时刻 |
| 同基线配对 | [summary.csv](final-study-50856279423/summary.csv) | binary_200，comparison=index，分别取 witness_cache 和 witness_swept10_fast_shared_power 的 pairs、median_speedup。index 自身用空 comparison 行。median_ms 除以 1000 |
| 机制消融 | 同表 binary_ablation | local_ack，分别取 index 对 split_cache、split_cache 对 witness_cache 的中位耗时比 |
| 完成能力 | 同表 binary_200、material_200、binary_500、material_500 | 每块每策略只取一次 full，累计模式为 witness_swept10_candidates250_fast_shared。passes/attempts、timeouts、rss_failures、peak_rss_kib。重复的 comparison 行不能累加 |
| 传播与孤立链路 | [功率](ns3-run-50797956872/propagation/audit.csv)、[接收](ns3-run-50797956872/wifi/comparison.csv) | 共同域 distance_m > 1，另查 status 和两侧接收决定 |
| 旧竞争页 | [首轮汇总](contention-run-51295239744/summary.csv) | 按 case 与 unicast 分组，统计共同目的端。历史来源及两次提交见[清单](contention-run-51295239744/manifest.md) |
| 统一尝试上限 | [后续对照](mac-study-run-51301242873/comparison.csv) | dcf_matched7、unicast=1、hidden_sync 或 hidden_heavy。两侧 pdr、timely 乘 100，p95_delay_ms 为有成功样本种子的分位数均值 |
| 仓库错峰 | [warehouse.csv](mac-study-run-51301242873/warehouse.csv) | 按 frequency_hz、synchronous、dcf 分组，检查每组 seeds 42–51 与 same_schedule=1，分别平均 pdr 和 fresh_fraction。checks 仅为几何检查次数 |

## 作者数据追加规则

作者的 [Ubuntu 验收](final-local-acceptance.md) 使用独立结果目录。每行绑定环境、提交、工作负载、种子、重复号。标准块为 54 次，精简块为 18 次，不混算。某个方法超时可能使整组 paired_status 为 not_comparable，其中另外两个完成方法仍可在逻辑字段一致时形成一对。没有完成对时不填倍率。作者确认前保持候选状态。
