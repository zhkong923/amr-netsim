# 交付数据索引与复核

[技术报告](final-report.md)分别列出作者 Ubuntu 24.04 的 200 节点二值实验与历史 CI 结果。以下命令只读归档，输出写入新临时目录，不启动研究实验。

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

[候选版工作台验收](workbench-rc/README.md)单列服务器截图和六组快速对照，不并入作者电脑性能结果。

## 作者电脑归档复核

[作者原始记录](author-final-20261224_010211_LhYQIc/README.md)收录于 `ba13fded91472c65e1dc84b432b2bc565bdf9d33`。按报告第 6 节区分原构建和采集脚本版本。以下只复算已提交结果，包含两次提交的差异清单和跨主机逻辑字段核对。

```bash
set -eo pipefail
REC=docs/author-final-20261224_010211_LhYQIc
CHECK=$(mktemp -d)
git diff --name-only 54c5070 0986df5
bash scripts/check_ctest.sh "$REC/ctest.log"
python3 scripts/summarize_final_study.py --root "$REC" --blocks binary_200 --out "$CHECK/author.csv"
cmp "$REC/summary.csv" "$CHECK/author.csv"
PYTHONPATH=scripts python3 - "$REC" docs/final-study-50856279423 <<'PY'
import csv, sys
from pathlib import Path
from application_capacity import LOGICAL
def rows(root):
    with (Path(root)/"binary_200/capacity.csv").open() as f:
        data = list(csv.DictReader(f))
    keys = ("nodes", "condition", "policy", "seed", "repeat", "variant")
    groups = {tuple(r[k] for k in keys): tuple(r[k] for k in LOGICAL) for r in data}
    if len(data) != 54 or len(groups) != 54 or any(r["status"] != "pass" for r in data):
        raise SystemExit("unexpected matrix or status")
    return groups
if rows(sys.argv[1]) != rows(sys.argv[2]):
    raise SystemExit("logical outcomes differ")
print("54/54 matching logical records")
PY
```

本次逐行核对 binary_200.log、capacity.csv 和六对耗时比，重新生成的汇总表与归档逐字节一致。用场景生成器按种子 42、43、44 重新枚举近邻需求，分别为 12258、12257、12259，与所有记录一致。保留[浏览器清单](author-final-20261224_010211_LhYQIc/browser.md)的九项 NOT RUN。

## 表格数据与选取条件

| 内容 | 数据源 | 筛选和统计 |
|---|---|---|
| 穿越场景 | [服务器逐包记录](server-regression-f661b95/crossing-deliveries.csv) | 横轴 generated_ns，纵轴 power_dbm，按 mobile_blocked 与 outcome 核对。功率实际取 tx_start_ns 时刻 |
| 同基线配对 | [summary.csv](final-study-50856279423/summary.csv) | binary_200，comparison=index，分别取 witness_cache 和 witness_swept10_fast_shared_power 的 pairs、median_speedup。index 自身用空 comparison 行。median_ms 除以 1000 |
| 机制消融 | 同表 binary_ablation | local_ack，分别取 index 对 split_cache、split_cache 对 witness_cache 的中位耗时比 |
| 完成能力 | 同表 binary_200、material_200、binary_500、material_500 | 每块每策略只取一次 full，累计模式为 witness_swept10_candidates250_fast_shared。passes/attempts、timeouts、rss_failures、peak_rss_kib。重复的 comparison 行不能累加 |
| 传播与孤立链路 | [功率](ns3-run-50797956872/propagation/audit.csv)、[接收](ns3-run-50797956872/wifi/comparison.csv) | 共同域 distance_m > 1，另查 status 和两侧接收决定 |
| 旧竞争页 | [首轮汇总](contention-run-51295239744/summary.csv) | 按 case 与 unicast 分组，统计共同目的端。历史来源及两次提交见[清单](contention-run-51295239744/manifest.md) |
| 统一尝试上限 | [后续对照](mac-study-run-51301242873/comparison.csv) | dcf_matched7、unicast=1、hidden_sync 或 hidden_heavy。两侧 pdr、timely 乘 100，p95_delay_ms 为有成功样本种子的分位数均值 |
| 仓库错峰 | [warehouse.csv](mac-study-run-51301242873/warehouse.csv) | 按 frequency_hz、synchronous、dcf 分组，检查每组 seeds 42–51 与 same_schedule=1，分别平均 pdr 和 fresh_fraction。checks 仅为几何检查次数 |

## 作者数据追加规则

作者的 [Ubuntu 验收](final-local-acceptance.md) 使用独立结果目录。每行绑定环境、提交、工作负载、种子、重复号。标准块为 54 次，精简块为 18 次，不混算。某个方法超时可能使整组 paired_status 为 not_comparable，其中另外两个完成方法仍可在逻辑字段一致时形成一对。没有完成对时不填倍率。作者确认前保持候选状态。

## 完整实验入口

| 工作 | 原始表及说明 |
|---|---|
| 基础几何、缓存和规模 | [索引基线](spatial-v0.5.md)、[分组证书](cache-v0.6.md)、[早期规模](v1.0-scale.csv)、[长序列](v1.0-long.csv)、[压力](v1.0-stress.csv) |
| 传播、早期作者电脑与机制分析 | [传播和容量](validation-v1.1.md)、[近邻与缓存容量干预](research-v1.2.md)。作者控制台摘录保留其原有证据级别 |
| 材料、可靠性、仓库应用 | [材料审计](propagation-v1.3.md)、[ACK 与新鲜度](mac-v1.4.md)、[仓库研究](application-v1.5.md)、[工作台](workbench-v1.6.md) |
| 优化过程 | [组合测试](consolidation-v2.0.md)、[材料索引](material-index-v2.0.md)、[时间复用](temporal-index-v2.0.md)、[无线计算](radio-hotspots-v2.0.md) |
| 最终受控实验 | [算法和容量](final-study-v2.0.md)、[传播敏感性和孤立控制](external-evidence-v2.0.md)、[竞争](contention-validation-v2.0.md)、[匹配重试上限](mac-sensitivity-v2.0.md) |
| 交付验证 | [服务器回归实录](server-regression-f661b95/README.md)、[作者电脑收集及独立复核](author-review.md) |

## 采集标识与当前提交

提交署名更正后，以下各对提交的 Git 文件树逐一核对相同。原始环境记录、归档目录名与日志保留采集时的标识。复核命令使用右列提交。

| 采集时标识 | 当前等价提交 |
|---|---|
| `beabd8a` | `c7beef550aae974dae3adb6a0d56f34576dbcef7` |
| `f661b95` | `e6d82f7b588916b8c306641dfc99fc8cc894ab2d` |
| `6b2dabb` | `54c5070da3761022cc9a6b8f0f9b05b2305f3ede` |
| `a26a41e` | `0986df5eed2c1ecd46e8dd6b0016c98a0a70d9fa` |
| `640b1e6` | `ba13fded91472c65e1dc84b432b2bc565bdf9d33` |
| `81f1487` | `36eab9ac97082bf2554cee0cb6ca10cdce62d652` |
| `bae1102` | `e204429f013324a2b670f50d76714aabc93bb8e8` |
| `e99a7f0` | `61c14de5c24e110bf3897f5e0c63c07a450040a0` |
| `63881c5` | `373c893eaf4d44510e91d385dbefa1e275f1b6dd` |
| `96b7ab7` | `2afe7d6616da8dbc11f1843c27a444d465d45c1e` |
| `6a35fd9` | `4c133b0b38ba94002c3dd587e17bdcd91e8d62de` |
