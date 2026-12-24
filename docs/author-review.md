# 作者电脑执行与原项目 GPT 复核

## 本轮复核入口

[本机数据](author-final-20261224_010211_LhYQIc/README.md)已归档，**无需重复执行采集**。请在 `review/author-dec25` 查看更新后的[报告](final-report.md)和[独立复算命令](final-evidence.md)，以 `acceptance/author-dec25` 的结果提交 `ba13fded91472c65e1dc84b432b2bc565bdf9d33` 为原始证据。构建与采集提交差异见报告第 6 节。作者已反馈研究提交 `36eab9ac97082bf2554cee0cb6ca10cdce62d652` 独立复核通过。后续候选界面见[服务器验收](workbench-rc/README.md)，作者电脑浏览器与彩排仍需单独记录。

## 在 Ubuntu 24.04 执行（留作复现）

接电、关闭其他重负载任务。在候选提交的独立干净工作区执行下方命令。
它一次完成[本机清单](final-local-acceptance.md)的 A 和 B 标准块。请勿再按 A、B 重复执行。
需要 Git、CMake、g++、Python 3，建议安装 Node.js。完整原始记录在 benchmarks，供提交的小文件在 docs。

```bash
OUT=$(bash scripts/collect_author.sh) &&
REC="docs/author-final-${OUT#benchmarks/final_local_}" &&
cat "$REC/README.md" &&
python3 scripts/workbench.py --exe "$OUT/build/amr_scenario" --runs "$OUT/workbench"
```

运行中若有错误，保留终端输出及本次目录，不要用另一次的文件补齐。成功后按清单 C
在真实浏览器操作，Ctrl+C 结束服务。用编辑器逐项更新 `$REC/browser.md` 中的
PASS / FAIL / NOT RUN、实际环境、截图和复现步骤。把六组实验的 results.csv 及少量已去隐私截图放进
`$REC`，不要放整个 workbench。分享前检查文件及日志中的路径、账号与个人信息。
标准块已完成后如有额外本机实验，用单独目录及独立汇总，不混入标准块。

```bash
git add -- "$REC"
git diff --cached --stat
git diff --cached -- "$REC/browser.md" "$REC/README.md"
```

确认暂存内容仅含本次可公开记录，提交到独立结果分支。保留原始受测提交。

```bash
git commit -m "Archive author Ubuntu acceptance evidence" -- "$REC" &&
git push -u origin HEAD:refs/heads/acceptance/author-dec25
```

## 交给原项目 GPT 的复核指令

请先检查工作区和 GitHub 的 `acceptance/author-dec25`，核对结果提交与受测提交。
读 AGENTS.md、交接、验收清单、[数据索引](final-evidence.md)、[报告](final-report.md) 和本次
`docs/author-final-*/`。只复核已采集的记录，不重跑历史研究矩阵。将 REC 设置为本次具体目录，执行

```bash
CHECK=$(mktemp -d)
python3 scripts/summarize_final_study.py --root "$REC" --blocks binary_200 --out "$CHECK/summary.csv" &&
cmp "$REC/summary.csv" "$CHECK/summary.csv"
```

1. 核对两份 environment.txt 中的 SHA、Ubuntu 版本、CPU、编译器、时间、Release 日志和 31 项 CTest，Node 缺失时分列。区分服务器和作者电脑。
2. 核对全部 54 次、每条状态、RSS、超时、接收副本守恒、ACK 未完成量、同负载计数及指纹。只统计同条件完成对，列出每个倍率的分母、有效对数和主机。
3. 核对四个预设、浏览器逐项记录、六组实验 CSV、页面预设和下载、失败截图及彩排。缺项标明 NOT RUN。HTTP 测试不能替代真实浏览器。
4. 用数据索引复查 CI 和外部对照。对报告中本机待填部分给出可追溯的更新内容，不混算跨主机耗时，不把仿真作为实物验证。
5. 输出中文结论、受测 SHA、结果 SHA、证据路径、未通过项及是否满足交接标准。未经作者确认不合入 main 或发布版本。
