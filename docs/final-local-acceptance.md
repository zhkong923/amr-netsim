# 作者电脑最终验收清单（Ubuntu 24.04）

目标：赶12月25日汇报。这里是操作方案，**不是已完成验收记录**。
服务器负责审查及必要修复，作者本机完成最终性能和浏览器验证。
先确认服务器的最终提交已合入、无未提交工作；不要运行中途更新代码。
以下示例命令在仓库根目录运行，路径不得覆盖旧结果。所有实验均为仿真，不是金属实物射频测量。

## A. 确认环境、编译和回归（必须）

```bash
cd ~/amr-netsim
git status --short
git pull --ff-only
set -o pipefail
OUT="benchmarks/final_local_$(date +%Y%m%d_%H%M%S)"
mkdir -p "$OUT"
{ date -Is; git rev-parse HEAD; git status --short; uname -a; lscpu; free -h; g++ --version; cmake --version; python3 --version; } | tee "$OUT/environment.txt"
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release 2>&1 | tee "$OUT/configure.log"
cmake --build build -j 2>&1 | tee "$OUT/build.log"
ctest --test-dir build --output-on-failure --no-tests=error 2>&1 | tee "$OUT/ctest.log"
```

每步成功后才执行下一步；有未提交文件先自行确认，不执行破坏性命令。
预期至少现有31项通过（以最终代码实际测试数为准），不允许把跳过/失败写成通过。
若缺依赖：`sudo apt install build-essential cmake python3`；Node若可用则运行JS相关辅助测试，
真实浏览器另行验收。确认 Release 构建，运行性能时不要同时启动大量任务。

## B. 代表性性能实验（必须，先跑第一项）

同一机器、同一版本、同一场景/业务/种子，所有计时串行。固定30 s进程超时、256 MiB RSS验收预算。
近邻需求为1–4 s生成窗口的6 m有向需求；300 ms及时阈值，5 s模拟含排空。
运行时应保持接电、稳定负载，记录实际环境；超时保留。不要将运行时间与CI的不同CPU混合。

```bash
# 200节点二值损耗：同一BVH index、witness、full，三种业务，3 seeds × 2 repeats，54次。
python3 scripts/final_study.py --block binary_200 --out "$OUT/binary_200" 2>&1 | tee "$OUT/binary_200.log"
```

时间不足时先改用下列较小核心验证（不要与上面当作同一批，独立目录；18次，
仅可靠单播，仍用3 seeds × 2 repeats）：

```bash
python3 scripts/application_capacity.py --nodes 200 --seeds 42 43 44 --conditions base --policies local_ack \
    --variants index witness_cache witness_swept10_fast_shared_power --repeats 2 --timeout 30 --rss-mib 256 \
    --out "$OUT/binary_200_focus" 2>&1 | tee "$OUT/binary_200_focus.log"
```

可选（仅有时间才执行，优先累计材料200，再考虑500；历史CI已提供完整矩阵）：
```bash
python3 scripts/final_study.py --block material_200 --out "$OUT/material_200" 2>&1 | tee "$OUT/material_200.log"
python3 scripts/final_study.py --block binary_500 --out "$OUT/binary_500" 2>&1 | tee "$OUT/binary_500.log"
```

保存每块的 environment.txt、runs/capacity.csv、场景及日志；capacity脚本路径为输出目录的 capacity.csv。
每个相同 seed、repeat、condition、policy 的完成 pair 才计算 index/witness、index/full
核心 wall_ms 之比并取中位数；检查 paired_status、完整副本守恒、pending/unfinished为0、
fingerprint一致。timeout/RSS失败不是0秒、不能算虚构比值，亦不可用未匹配样本推出精确加速。
512 MiB地址空间保护并非256 MiB RSS实时限额；勿混淆。500二值块的对照是full关闭power cache，
不是普通index。只汇报实测通过规模及相应负载，不推断最大物理机器人容量。

## C. 真实浏览器验收（必须）

另开终端：
```bash
cd ~/amr-netsim
python3 scripts/workbench.py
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
若源码改动涉及外部验证域，必须复跑相关实验。仅当本机ns-3.41可用且需要时：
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
