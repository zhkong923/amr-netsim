# v1.4 可靠单播与机器人状态消息时效性

## 项目目标

保留 v1.0–v1.3 仿真行为，并针对工业机器人单跳状态交换增加可选的链路确认、重传、二进制指数退避及应用观察指标。核心创新仍为动态遮挡计算加速；MAC 机制是提升网络模型研究能力的工程扩展，不声称协议学术创新。

## 链路模型

`set ack_enabled 0`（默认）保持原本一次尝试的单播与广播模式。开启可靠单播时：

1. 数据先经过既有 DIFS/退避及载波侦听，帧内接收功率仍在发送开始时冻结。每个逻辑数据包开始只记一次，后续计物理重传。
2. 按接收灵敏度、半双工与最小 SINR 决定数据是否解码。首次成功解码立即记入接收副本与有效负载；成功的重复数据不重复计数。
3. 接收成功的单播在 SIFS 后发送真实反向 ACK 帧，ACK 的功率、遮挡、干扰与半双工同数据帧一样计算，同样影响其他节点的 CCA 与 SINR。确认帧总长度为 ack_bytes，使用同一配置的固定速率。响应预留期间不启动该节点的新数据；一个节点不能预留多个 ACK，正在发送或等待自身确认的接收节点会抑制 ACK，这是一项明确简化。
4. 确认成功则释放发送端队首，开始下一消息；确认未收到则在 SIFS + ACK 时长 + 1 ns 后判为超时。若仍有重试预算，CW 更新为 min(cw_max, 2*(CW+1)-1)，重新随机退避，DIFS 重新计时。
5. 重试耗尽则释放队首。仅在从未成功解码时记一个失败接收副本，失败原因取最后一次数据帧。即使所有 ACK 均丢失，已交付消息不会被撤销。例如 ACK 丢失可能出现 PDR=100% 但发送端仍有重试耗尽。
6. 广播从不发送 ACK，从不重传。原有默认场景的调度、数据包指纹及 PDR 均保持兼容。

同一时隙的数据竞争使用统一的先前信道状态。ACK 正好在时隙边界启动时保存其启动前 CCA 状态，避免后来评估的竞争者错误侦听到尚未覆盖该时隙的信号。半开帧区间及 ACK 超时保护避免结束时间相等造成伪重叠。

本模型不是完整 IEEE 802.11 DCF/EDCA：无 NAV、RTS/CTS、前导码检测、速率适配、真实传播时延、PER 曲线、分片或完整 ACK 帧标准细节。ACK 使用简化 SIFS 优先级和固定物理速率，功率在帧开始冻结，接收灵敏度/SINR 是阈值模型。未和 ns-3 Wi-Fi 实现做协议精度对照。

参数示例：

```
set ack_enabled 1
set retry_limit 3
set cw 15
set cw_max 1023
set sifs_ns 16000
set ack_bytes 14
set neighbor_timeout_ns 45000000
set freshness_deadline_ns 40000000
```

retry_limit 是初次尝试之外允许的附加重传数（0–16），cw 为初始窗口最大值（含端点）。新数据包重置 CW。邻居超时与新鲜度阈值须同时启用（均为正整数 ns）或者同时禁用（0）。工作台可修改以上参数。

## 统计语义

| 统计 | 含义 |
|---|---|
| generated / started / completed | 逻辑数据包计数，completed 表示发送端流程最终结束（确认成功、耗尽、或无确认模式发送完成） |
| intended_copies / received_copies | 应用接收副本，重传去重，广播为每个接收者一份 |
| unfinished_packets | 尚未完成发送端流程的逻辑数据包，包括待发送、待确认等，和 pending_copies 区分 |
| data_attempts / retries | 物理数据尝试（含广播）/ 新增重传次数 |
| unicast_failed_attempts | 单播数据帧未成功解码的尝试（与 ACK 失败区分） |
| ack_attempts / ack_received / ack_failed | ACK 发送、对应发送端收到确认、反向帧因弱信号/SINR/半双工失败 |
| ack_suppressed | 接收节点无法预留/发送确认，未发送物理帧 |
| ack_timeouts / retry_exhausted | 发送端等待确认超时、超过重传预算的逻辑数据包 |
| duplicate_data | 重复但成功解码的数据帧 |

ACK-enabled 场景导出 attempts.csv，每条记录为单播数据或 ACK 的物理发送结果，包括包 ID、尝试号、方向、CW、发送时间和结束时间、结果、功率、SINR 和遮挡标志。比较 CLI 逐条比对该文件对应的记录以及 MAC 统计，要求接收副本和发送端流程都已结束才允许正常导出。deliveries.csv 每个逻辑接收副本只一行，最终失败的完成时间是重试流程结束时间，实际末次数据帧结束时间可从 attempts.csv 获取。

## 邻居状态与信息年龄

应用观察端假设每条逻辑数据消息承载本机状态及生成时刻，成功接收才被动发现有向邻居。接收者在最后一次成功收到该源状态消息后的 timeout 时间内将它视为活跃。过期后可再次发现；仅依据接收记录，不以仿真器全局坐标直接宣告在线。ACK 与重复数据不产生新的状态样本。该分析在离散事件运行后从实际接收记录计算，不反馈给 MAC 或机器人控制器，不模拟主动探测协议。

参考 [Yates et al., Age of Information: An Introduction and Survey, 2021](https://arxiv.org/abs/2007.08564)：对已获得的最近生成样本，信息年龄为当前时刻减去样本生成时刻。按照分段线性函数精确积分，报告已知时间上的平均 AoI；首次接收前的信息未知，不赋予虚假零年龄。新鲜度为全部预期有向通信对及全仿真时间内 AoI 不超过 deadline 的时间比例，未知时间计入分母但不计新鲜时间。活跃邻居时间比例依据 timeout，和 AoI 新鲜度分开统计。全部指标仅描述配置业务预期的通信对，不代表真实全仓库覆盖。当前 CLI 不包含动态兴趣范围的 AoI 加权，留在应用实验阶段处理。

```bash
./build/amr_scenario scenarios/reliable_lab.amr traces/reliable_lab --indexed
python3 scripts/analyze_neighbors.py traces/reliable_lab --out benchmarks/neighbor_v14
python3 scripts/replay.py traces/reliable_lab traces/reliable_lab.html
```

工作台的“可靠单播实验”预设启用该分析。回放新增最终统计面板，显示 ACK、重传、邻居发现/过期、新鲜度和时间加权 AoI。物理尝试细节仍在本地 attempts.csv，逐尝试动画及批量分析 UI 属于 v1.6。

## 验证与受控对照

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/validate_reliability.py --out benchmarks/reliability_v14
```

开发环境 (Debian 13, g++ 直接编译，无 CMake) 所有 23 个 CTest 对应命令通过。新增测试覆盖 SIFS 时序、ACK 成功、无 ACK 超时、CW 扩大/重置、重试耗尽、因动态遮挡导致 ACK 丢失后的数据去重、收到了数据但未确认、ACK 与数据在同一时隙开始、广播不产生 ACK、解析 AoI 积分和邻居超时。HTTP 工作台真实仿真及 Node UI 逻辑均通过；尚未在作者 Ubuntu 上运行 CMake 或浏览器实际交互。

[原始配对实验结果](v1.4-reliability.csv) 为同一三节点受控拓扑的 24 个实验条件：隐藏/互相可侦听的发射端，CW 0/15，种子 42/43/44，开/关可靠单播。全部 indexed 与 witness_cache 的逐传输及逐交付结果一致。

| CCA / 初始 CW | 一次发送 PDR | 可靠单播 PDR | 可靠单播平均数据尝试次数（10 条逻辑消息） |
|---|---:|---:|---:|
| -57 dBm / 0 | 0% | 100% | 86.33 |
| -57 dBm / 15 | 0% | 100% | 49.33 |
| -65 dBm / 0 | 0% | 100% | 28.67 |
| -65 dBm / 15 | 86.67% | 100% | 11.33 |

CW=0 是人为强制初始同时发送的机制测试。隐藏发送者间无法侦听，CW=15 窗口也短于单帧占用时长。不能从这个小型合成场景推断真实 Wi-Fi 可靠性或保证所有情况下达到100%。重试预算为9，较高的额外尝试成本是实验的重要结果。可靠预设种子42，PDR从0提高至100%，包含87次数据尝试（77次重传）、11次 ACK（10次成功，1次失败），去重1次。新鲜时间占比77.03%，平均 AoI 29.13 ms。仿真末端停止产生消息，邻居过期属于预设真实观察结果，后续持续流量的评估需要区分预热、业务运行与排空阶段。

v1.3 及此前测试继续通过，12节点旧仓库4390/7920不变。未重复旧规模实验，且可靠模式增加物理尝试数量，不能引用旧容量结论。
