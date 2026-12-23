# 作者电脑最终验收清单（Ubuntu 24.04）

> 当前候选版已完成作者电脑性能归档。只需按[首页](../README.md)构建和启动，执行下方 C 与[现场彩排](demo.md)。A、B 保留供复现，跳过 D。另见[服务器浏览器记录](workbench-rc/README.md)。

以下为原验收方案。
服务器负责审查及必要修复，作者本机完成最终性能和浏览器验证。
使用已核对 SHA 的候选提交，或经作者确认合入后使用相同内容的干净版本。实验过程中不更新代码。
以下命令在仓库根目录按顺序运行，使用同一 Bash 终端。所有实验均为仿真。

需要一次完成 A 和 B 并生成小体积结果目录时，直接按[作者执行与复核](author-review.md)操作。以下是分步备选流程。

## A. 确认环境、编译和回归（必须）

需要 Git、build-essential、cmake、python3，建议安装 nodejs 以覆盖 JS 辅助测试。
脚本创建独立目录，记录环境、干净构建、回归并生成四个离线 HTML。若失败先查日志，保留原目录。

```bash
git status --short
git rev-parse HEAD
OUT=$(bash scripts/final_local.sh) && echo "$OUT"
```

**仅当输出“回归和导出完成”时**，在当前终端继续。重新开终端时按实际路径设置 OUT。
核对 31 项全部通过，无跳过，缺 Node 时记录 JS 辅助测试 NOT RUN。真实浏览器仍须独立验收。

## B. 代表性性能实验（必须，先跑第一项）

同一机器、同一版本、同一场景/业务/种子，所有计时串行。固定30 s进程超时、256 MiB RSS验收预算。
近邻需求为1–4 s生成窗口的6 m有向需求；300 ms及时阈值，5 s模拟含排空。
运行时应保持接电、稳定负载，记录实际环境；超时保留。不要将运行时间与CI的不同CPU混合。

```bash
set -o pipefail
: "${OUT:?先设置 A 步生成的目录}"
BENCH="$OUT/build/amr_benchmark"
# 200节点二值损耗：同一BVH index、witness、full，三种业务，3 seeds × 2 repeats，54次。
python3 scripts/final_study.py --exe "$BENCH" --block binary_200 --out "$OUT/binary_200" 2>&1 | tee "$OUT/binary_200.log" &&
python3 scripts/summarize_final_study.py --root "$OUT" --blocks binary_200 --out "$OUT/summary.csv" &&
cat "$OUT/summary.csv"
```

汇总成功只表示数据可解释。核对原始 status、总次数和通过数，报告每项 pairs，不能把超时算通过。
时间不足时保留上方 OUT、BENCH 和 pipefail 设置，跳过 54 次命令，改用下列较小核心验证（不要与上面当作同一批，独立目录；18次，
仅可靠单播，仍用3 seeds × 2 repeats，单独核对 CSV，不能套用 54 次汇总器）：

```bash
python3 scripts/application_capacity.py --exe "$BENCH" --nodes 200 --seeds 42 43 44 --conditions base --policies local_ack \
    --variants index witness_cache witness_swept10_fast_shared_power --repeats 2 --timeout 30 --rss-mib 256 \
    --out "$OUT/binary_200_focus" 2>&1 | tee "$OUT/binary_200_focus.log"
```

可选（仅有时间才执行，优先累计材料200，再考虑500；历史CI已提供完整矩阵）：
```bash
python3 scripts/final_study.py --exe "$BENCH" --block material_200 --out "$OUT/material_200" 2>&1 | tee "$OUT/material_200.log"
python3 scripts/final_study.py --exe "$BENCH" --block binary_500 --out "$OUT/binary_500" 2>&1 | tee "$OUT/binary_500.log"
```

保存每块的 environment.txt、runs/capacity.csv、场景及日志；capacity脚本路径为输出目录的 capacity.csv。
每个相同 seed、repeat、condition、policy 的完成 pair 才计算 index/witness、index/full
核心 wall_ms 之比并取中位数；检查 paired_status、完整副本守恒、pending/unfinished为0、
fingerprint一致。timeout/RSS失败不是0秒、不能算虚构比值，亦不可用未匹配样本推出精确加速。
512 MiB地址空间保护并非256 MiB RSS实时限额；勿混淆。500二值块的对照是full关闭power cache，
不是普通index。只汇报实测通过规模及相应负载，不推断最大物理机器人容量。

## C. 真实浏览器验收（必须）

若已按首页启动工作台，直接打开网页。仅在使用上述性能采集目录时执行以下命令。验收完按 Ctrl+C 退出。
```bash
python3 scripts/workbench.py --exe "$OUT/build/amr_scenario" --runs "$OUT/workbench"
```
浏览器打开 http://127.0.0.1:8765/ 。无需公开服务器或绑定外网。
- [ ] 载入 crossing、warehouse；运行成功且逐包一致、回放/暂停/拖动时间，能看出遮挡、成功与失败。
- [ ] 场景编辑：拖动机器人，设置一个参数/业务，执行有效场景；测试错误输入提供明确反馈。
- [ ] 材料遮挡实验，调整系数并理解结果；可靠单播实验，查看ACK/重传相关结果。
- [ ] 确认无线参数中 `dcf_idle_access` 可以设置为1且有效；保留不设置或0的旧模式。
  在同步/错峰竞争场景实测；设置1不是默认，不能把两种模式的输出混为一谈。
- [ ] http://127.0.0.1:8765/experiments ：先做12节点低信号裕量有/无货架的6组对照，
  检查近邻PDR、及时率、新鲜度、几何检查次数、诊断与CSV下载。
- [ ] http://127.0.0.1:8765/contention ：新旧模型比较的历史 ns-3 对照表、
  CSV下载、点场景预设、可复现 AMR 结果。注意页面为第一轮160组归档对照；
  后续匹配重传试验的结果另外见 mac-sensitivity-v2.0，不能误认为页面动态运行ns-3。
- [ ] 浏览器开发者工具无影响正常操作的异常；页面无明显遮挡/溢出；准备现场截图、短回放及本地备用。
- [ ] 记录浏览器版本、系统、提交、逐项PASS/FAIL/NOT RUN，失败截图与复现步骤。
- [ ] 现场彩排只用3/12节点快速实验；200节点结果用已生成CSV/图表展示。

## D. 外部参考（已有CI，不是本地必跑）

曾在ns-3.41完成实际传播、孤立、竞争、匹配尝试上限实验，均有归档。
注意下方脚本会重跑竞争及 MAC 研究矩阵，本次仅改导出和汇总，跳过 D。若源码改动涉及外部验证域，必须复跑相关实验。仅当本机ns-3.41可用且需要时：
```bash
pkg-config --modversion ns3-wifi
# 需要libns3-dev libgsl-dev pkg-config；仅3.41
bash scripts/check_ns3.sh "$OUT/ns3"
```
其他版本不可冒充3.41。若无条件，保留CI证据，标注本地未跑。

## E. 最终交付记录

将实际小体积 CSV、环境记录、测试日志、关键截图、明确的结果摘要发给服务器账号，
或在仓库专门的 docs/author-final-YYYYMMDD/ 归档（不要提交 build、整个 traces、密钥、
其他个人信息或大文件）。明确提交 hash、实验时间、测试状态、失败/超时。
全部关键验收通过后再宣布候选版本可交付，用户确认后发布版本。

### 回传清单与复现

记录实际日期、主机、SHA、浏览器版本。逐项标注 PASS / FAIL / NOT RUN，附失败步骤和截图。可复制下表。

| 项目 | 状态 | 数据或附件 |
|---|---|---|
| Release、CTest、Node | NOT RUN | environment.txt、configure.log、build.log、ctest.log |
| 200 节点二值 | NOT RUN | 原始 capacity.csv、summary.csv、日志、各方法完成/超时/RSS 失败及有效配对数 |
| 穿越、仓库、暂停、拖动、编辑及错误反馈 | NOT RUN | 场景源码、截图 |
| 材料、ACK、DCF 同步与错峰 | NOT RUN | 参数、结果截图 |
| 12 节点六组、诊断、CSV | NOT RUN | results.csv、截图 |
| 竞争归档、预设、CSV、控制台及布局 | NOT RUN | 浏览器版本、截图 |
| 彩排及离线备用 | NOT RUN | 本次目录的 crossing.html、warehouse.html 可直接打开 |

彩排先在 crossing.amr 定位 1.8–2.1 s 的弱信号包，接着在应用实验中以 seed 42 对照
tight_margin 与 tight_margin_open。最后展示已生成的 200 节点表，不现场跑性能。
可用下列命令打包标准 54 次流程的小文件，另附筛选过的截图和下载 CSV。
原始目录完整保留，分享前检查环境信息与日志隐私。

```bash
tar -czf "$OUT/records.tar.gz" -C "$OUT" environment.txt configure.log build.log ctest.log \
    binary_200.log binary_200/environment.txt binary_200/runs/capacity.csv summary.csv
```
