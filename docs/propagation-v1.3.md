# v1.3 工业场景传播模型扩展

## 目标与边界

老师明确关注移动金属物体及环境对无线通信的影响。此前模型对所有静态障碍最多扣除一次 static_loss_db，对所有移动障碍最多扣除一次 mobile_loss_db，因此一个薄货架与多个厚货架可能产生完全相同的接收功率。v1.3 增加可选的按对象累加有效损耗模型，保留全部旧场景和旧实验的传播语义。

相关模型：[Sommer et al., WONS 2011, A Computationally Inexpensive Empirical Model of IEEE 802.11p Radio Shadowing in Urban Environments](https://www.tkn.tu-berlin.de/bib/sommer2010computationally/sommer2010computationally.pdf) 使用穿过墙体及建筑物内部距离表征城市环境阴影损耗。该方法支持用几何和经验系数构造轻量级模型的思路。本文模型为二维工业环境内独立对象配置有效损耗，固定项按对象而非墙面计数，不能直接继承城市环境实测系数。参考 [ITU-R P.1238](https://www.itu.int/rec/R-REC-P.1238/en) 的室内传播建模框架。当前值为合成实验参数，均不是实际钢材穿透系数；区域长度不是实体钢板厚度。未实现反射、衍射、多径、衰落或天线方向性，尚无真实仓库测量，不能用于工程级覆盖保证。

## 模型

旧模式 (`set obstruction_model 0`，默认) 保留二值静态/移动遮挡损耗。

新模式 (`set obstruction_model 1`)：

\[
P_r=P_t-L_{1m}-10n\log_{10}(\max(1,d))-
\sum_{i:\ell_i>0}(A_i+B_i\ell_i)
\]

- 距离 d 与交段长度 ell_i 均以米为单位，A_i 为固定有效额外损耗 (dB)，B_i 单位为 dB/m。
- 每个有正长度的遮挡内部交段单独累加。切点、沿多边形边界传播、零长度链路不增加对象损耗。原有保守二值标志仍可能在切点或极小间隙处为真；两者语义不同。
- 收发端自身不计入移动障碍。若区域重叠则各对象损耗独立相加，这是显式简化假设。
- 使用凸多边形半平面裁剪和圆盘交段计算，并将收发端按 ID 规范化方向以确保互易性。
- 仍在帧发送开始时冻结功率，所有接收端的功率同时参与 CCA 和 SINR 计算。
- 原有缓存只证明组内有没有障碍；只有明确为清晰的组才跳过交段扫描。遮挡组每次重新扫描，绝不使用旧见证物代替总损耗。此模型可能比旧模型慢，特别是密集移动遮挡；geometry_checks 仍仅描述布尔遮挡检测，不含新增交段扫描。不得把旧模型的 2000 节点容量或者加速比直接移植到新模型。新负载容量需要重新量化。

## 配置

默认组参数（也可以在工作台的参数列表编辑）：

```
set obstruction_model 1
set static_loss_db 3
set static_loss_db_per_m 2
set mobile_loss_db 8
set mobile_loss_db_per_m 20
```

在新模式中，原 static_loss_db/mobile_loss_db 变为每个被穿过对象的默认固定损耗。未指定单位长度系数则为 0。对象行可以追加两个非负数字覆盖对应组的固定与单位长度系数：

```
rect 4 4 4.5 6 3 2
disc 9 7 0.5 8 20
polygon 3 4 4 6 4 5 6 5 4
robot 2 0.5 9 3 8 20
```

旧模式忽略这些覆盖值，非负有限性在两种模式中均验证。原有 .amr 文件无需修改。工作台支持新增 `材料遮挡实验` 预设；对象系数可在右侧场景源码编辑。拖动及重编号机器人保留其系数。

## 独立验证

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/validate_material.py --out benchmarks/material_v13
```

运行预设并生成回放：

```bash
./build/amr_scenario scenarios/material_lab.amr traces/material_lab --indexed
python3 scripts/replay.py traces/material_lab traces/material_lab.html
python3 scripts/workbench.py
```

解析审核独立指定预期几何交段与功率，包含薄/厚、多个对象、默认/覆盖、圆盘偏心、切点、边界、三角形、多边形绕向、端点在静态障碍内、移动障碍、静态+移动、旧模式回归和动态穿越。每个场景通过未索引 exact/cached 及 indexed/witness_cache 两条运行路径，后者逐接收事件校验功率、SINR、结果及调度一致性。

开发环境结果（Debian 13，g++ 直接编译，环境无 CMake）：
- 18 种受控条件，116 次解析接收结果对照，最大绝对误差 6.89e-13 dB。原始数值见 [audit](v1.3-material-audit.csv)。
- v1.1 原解析审核 29 个场景、69 个副本仍完全一致。ns-3 未在本次环境重新运行；历史 v1.1 外部对照不受影响。
- material_lab 预设 41 个接收副本，32 成功，9 弱信号，PDR 78.05%，两种计算路径无差异。
- 现有 12 节点仓库 PDR 55.43%，原 3 节点 crossing PDR 90.24%，保持原结果。
- 直接编译并执行所有 21 个 CTest 对应测试命令，包含 Python HTTP、Node 编辑器和回放逻辑测试，均通过。目标 Ubuntu CMake / 浏览器实际操作仍待本机验证。

以上仅验证公式及实现的一致性，不证明模型对于真实工业无线传播的预测精度。下一阶段将深化无线 MAC、业务和邻居信息时效性，再整合面向研究问题的工作台。
