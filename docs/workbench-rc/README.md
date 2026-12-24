# 工作台候选版 · 服务器验收

受测代码 `61c14de5c24e110bf3897f5e0c63c07a450040a0`，版本 `2.0.0-rc.1`。2026-12-23 UTC，Ubuntu 22.04.4、Xeon Platinum 8358、GCC 11.4、Release。浏览器为 Chromium Headless Shell 151.0.7922.34，Node 22.17、playwright-core 1.48.2。均在回环地址调用本次构建的 C++ 程序。服务器计时只用于诊断，作者电脑性能见[技术报告](../final-report.md)。

相对研究复核提交 `36eab9a`，保留核心源码、预设、默认接入、旧示例、研究脚本入口和原始记录。将历史使用说明移至[开发指南](../development-guide.md)，移除未使用的导入，展开原先压成单行的页面逻辑。版本来源为根目录 VERSION，修改版本或归档展示后运行 `python3 scripts/render_contention.py` 重新生成对照页。

## 结果

- **PASS** 全部 31 项 CTest、CTest 输出解析测试、Python 未定义名和无用导入等静态检查。四个[离线示例](../demo.md)均生成成功，逐事件差异为零，调度相同。穿越 deliveries.csv 与[此前服务器原件](../server-regression-f661b95/crossing-deliveries.csv)逐字节一致。
- **PASS** [工作台](warehouse.png)在 1366×768 下运行按钮底边约 543 px。仓库预设收到 4390/7920，几何检查 6670 → 1781 次。拖动穿越机器人后可重新运行。修改损耗会隐藏上次结果。非法 dcf_idle_access=2 得到预期 HTTP 422 和行号，恢复预设后可继续运行。
- **PASS** [穿越回放](crossing.png)支持播放、暂停、复位、时间轴跳至末尾、成功和失败定位。截图停在第 19 个已处理副本，最终收到 37/41。移动损耗置零后收到 41/41。断网打开本地 crossing HTML 仍可定位包 18。
- **PASS** 可靠单播有重传，最终收到 10/10。材料实验只改变机器人 2 的单位长度损耗，20、10、0 dB/m 对应弱信号 9、9、0 个。功率改变后仍可能低于门限。
- **PASS** [应用实验](experiments.png)默认 12 台、种子 42、接收门限 −50 dBm、低裕量有无货架、三种业务共六行。诊断切换、CSV 下载、刷新恢复通过。[同一任务结果](results.csv)仅统一换行。按每种业务计算 100 × (无货架 local_pdr − 有货架 local_pdr)，广播、近邻单播、可靠近邻单播分别为 +58.38、+58.00、+58.38 个百分点。只代表这一组条件。
- **PASS** [对照页](contention.png)三份下载与[首轮归档](../contention-run-51295239744/)和[后续归档](../mac-study-run-51301242873/comparison.csv)逐字节一致，预设链接可运行。种子 42，可互听同步广播在默认和 DCF 式接入下分别收到 740/800 和 0/800，错峰均为 800/800。这里计入所有广播接收端，外部表仅计公共接收端，且按十个种子平均。
- **PASS** 人工查看四张桌面截图。390×844 检查四个页面无整页横向溢出，宽表可在容器内滚动。正常路径无脚本或控制台错误。
- **NOT RUN** 作者 Ubuntu 24.04 的候选界面、教室投影及现场彩排。服务器无法操作这些设备。按[现场步骤](../demo.md)和[清单 C](../final-local-acceptance.md)完成。此次未重跑 ns-3、性能或规模矩阵。

## 可选复现

在仓库根目录按[首页](../../README.md)构建、按[演示说明](../demo.md)生成回放。保留 DEMO 变量，在另一终端以独立目录启动服务。

```bash
python3 scripts/workbench.py --runs "$(mktemp -d)"
```

回到生成回放的终端。仅此自动化脚本需要 npm、Node.js 和可执行的 Chromium。端口有冲突时用服务打印的地址替换 AMR_URL。输出放在临时目录。

```bash
PW=$(mktemp -d)
npm install --prefix "$PW" playwright-core@1.48.2
CHROME=$(command -v chromium || command -v google-chrome)
test -x "$CHROME" && NODE_PATH="$PW/node_modules" CHROME="$CHROME" \
  OFFLINE="$DEMO/crossing.html" SHOTS="$PW" AMR_URL=http://127.0.0.1:8765/ \
  node tests/browser_acceptance.cjs
```

## 12 月 24 日交付复审

作者回传的 Ubuntu 24.04 日志显示 `373c893` 使用 GCC 13.3，31/31 通过，6.48 s。启动时遇到 EADDRINUSE，无法据此判断浏览器打开了哪项服务。现已支持默认端口冲突时改用空闲端口，并输出实际地址。显式请求的端口被占用时保留失败并提示 --port 0。仅监听 127.0.0.1，不停止已有服务。请核对页面标题、版本和本地转发映射。

同一服务器以 Release 干净构建，31/31 通过（14.73 s），含真实占用端口的回退和显式端口测试。另跑 Chromium 自动化及 Ruff F 类检查通过。按[复核命令](../final-evidence.md)复算，作者及性能 CI 汇总、竞争汇总与归档一致，54 条配对逻辑字段一致，外部审计通过。复审未采集新性能数据。

对本轮开始时的 75 个源文件（含测试及外部探针）检查相同文件，未发现整文件重复。36 个 Python 文件的同名函数语法树比较发现两个容量脚本共享短小的进程资源上限和超时输出处理。保留两套独立入口，避免改变历史实验程序依赖。人工重点核查几何证书、事件时间、MAC 重传、逐包比较、工作台请求及诊断状态。此范围不保证每条分支均可达或所有重复逻辑均已消除。
