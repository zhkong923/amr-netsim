# AMRNetSim

工业仓库里的移动机器人既要发送状态，也可能遮挡其他机器人的无线链路。AMRNetSim 用二维分段轨迹和单跳离散事件仿真，解释一个包为什么丢失，以及如何减少重复的遮挡计算。

**v2.0 候选版** · 孔正浩 · 计算机网络课程设计 · 作者电脑性能已归档，[服务器 Chromium 验收通过](docs/workbench-rc/README.md)，作者电脑浏览器验收与彩排待完成。

[技术报告](docs/final-report.md) · [90 秒英文动画与分镜](presentation/README.md) · [演示与离线备用](docs/demo.md) · [实验数据索引](docs/final-evidence.md) · [本机验收](docs/final-local-acceptance.md)

## 本地运行

在 Ubuntu 24.04 的仓库根目录执行。核心使用 C++17、CMake 与 Python 标准库，Node.js 用于补充界面逻辑测试。无需 GPU、ROS、ns-3 或前端构建步骤。

```bash
sudo apt install build-essential cmake python3 nodejs
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build -j 2
ctest --test-dir build --output-on-failure --no-tests=error
python3 scripts/workbench.py
```

浏览器打开终端打印的实际地址，核对页眉 AMRNetSim 和候选版本。默认端口 8765 被占用时自动另选端口，下表链接也要替换端口。使用 VS Code 转发时核对本地端口，保留终端，按 Ctrl+C 停止。服务仅监听回环地址。输出在 `traces/workbench/`。

| 想看什么 | 从哪里开始 |
|---|---|
| 机器人横穿链路时发生什么 | [动态遮挡](http://127.0.0.1:8765/?preset=crossing)，对照[包 18–21 的实际记录](docs/server-regression-f661b95/crossing-deliveries.csv) |
| 货架是否改变近邻递交率 | [应用实验](http://127.0.0.1:8765/experiments)，12 台、种子 42，比较低信号裕量下有无货架 |
| 为什么可靠单播仍可能超时 | [可靠单播](http://127.0.0.1:8765/?preset=reliable_lab)，对照数据递交与反向 ACK |
| 和 ns-3.41 有何差异 | [首轮竞争归档](http://127.0.0.1:8765/contention)及[匹配重试上限的后续研究](docs/mac-sensitivity-v2.0.md) |

[![定位机器人穿越时的首个弱信号包](docs/workbench-rc/crossing.png)](docs/demo.md)

## 相同网络结果下的计算成本

基线 index 每次查 BVH。静态和移动遮挡各自持有基于速度界的证书，过期后优先重验上次阻挡物。累计材料模式重新计算当前路径交长。[算法推导](docs/cache-v0.6.md) · [组合验证](docs/consolidation-v2.0.md)

作者电脑 Ubuntu 24.04.3、i7-13650HX、Release，200 节点二值损耗、近邻可靠单播，模拟 5 s。种子 42–44 各重复两次。下表为核心耗时中位数，倍率为六对同种子、同重复号的基线耗时除以方法耗时后取中位数。

| 方法 | 核心耗时 | 相对 index |
|---|---:|---:|
| 纯 BVH 基线 | 8.783 s | 1.00× |
| 独立证书与见证重验 | 2.830 s | **3.09×** |
| 完整组合，另含包围盒、求和与功率缓存优化 | 1.435 s | **6.11×** |

[作者原始记录](docs/author-final-20261224_010211_LhYQIc/binary_200/capacity.csv)覆盖三种业务，54/54 完成。独立 [CI 规模实验](docs/final-study-v2.0.md)中，500 节点累计材料可靠单播在 30 s 预算内 0/3 完成。容量随业务和模型变化，不跨主机合并计时。

## 边界与代码入口

传播采用合成有效衰减，未做现场射频校准。默认保留简化的 legacy 接入，可选 ACK、有限重传及 DCF 式接入。外部对照只验证特定场景，没有完整 IEEE 802.11 协议栈或跨仿真器速度结论。

| 位置 | 用途 |
|---|---|
| [src](src)、[include/amr](include/amr) | 几何、事件队列、单跳网络、MAC 和场景解析 |
| [apps](apps)、[scenarios](scenarios) | 主入口 amr_scenario、性能入口 amr_benchmark、基础参考模型与可编辑场景 |
| [scripts](scripts)、[viewer](viewer) | 工作台、离线回放、应用实验与统计审计 |
| [tests](tests)、[validation](validation) | 回归测试与可选 ns-3.41 受控对照 |

[历代模型与命令](docs/development-guide.md) · [研究路线](docs/research-roadmap.md) · [交接记录](docs/final-handoff.md) · [作者数据复核](docs/author-review.md)
