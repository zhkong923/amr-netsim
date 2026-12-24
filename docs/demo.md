# 课堂演示与离线备用

## 两分钟现场路线

按[首页](../README.md)编译并启动服务。按终端实际地址打开工作台（下方链接按默认端口举例，端口变化时从工作台导航进入），提前把[应用实验](http://127.0.0.1:8765/experiments)和[对照页](http://127.0.0.1:8765/contention)放在另外两个标签页。服务忙时等当前任务结束再点运行。

1. **0:00–0:25** 在仓库图指出货架、机器人和轨迹，运行仿真。用一致性提示和几何检查数解释如何验证缓存。小场景的检查数可能增加，耗时倍率取自[作者电脑配对实验](final-report.md)。
2. **0:25–1:10** 点「三台穿越」再运行，打开「独立回放」。点「首个成功」和「首个失败」。0 向 1 发包，2 横穿直达线，接收功率从 −40 降至 −55 dBm，低于 −50 dBm 门限。包 18–21 失败。回工作台只把移动遮挡改为 0 dB 再运行，比较 37/41 与 41/41。
3. **1:10–1:45** 应用实验保持默认 12 台、种子 42，点「运行对照实验」。选有货架的广播行查看诊断。比较无货架与有货架的近邻 PDR，说明分母是近邻需求副本。演示单一种子的现象，规模结论看归档。
4. **1:45–2:00** 对照页指出同步广播的模型分歧。解释首轮尝试上限不同，后续统一上限后仍有及时率差距。页面展示历史 ns-3.41 数据。

## 作者电脑最后检查

在演示设备上按[浏览器清单 C](final-local-acceptance.md)核对。材料场景可将机器人 2 从 20 改到 0 dB/m，保留固定损耗。竞争预设分别试默认和 DCF 式接入。记录提交、系统、浏览器版本、逐项状态和异常。用投影确认字号、缩放及滚动，试一次断网切换。无需重新采集 54 次性能数据。

## 离线备用

服务启动失败时打开下方生成的 crossing.html。无法运行浏览器时依次展示[场景](workbench-rc/warehouse.png)、[失败包](workbench-rc/crossing.png)、[应用对照](workbench-rc/experiments.png)与[模型差异](workbench-rc/contention.png)。这些截图来自[服务器验收](workbench-rc/README.md)。

按[首页](../README.md)构建。在仓库根目录生成本次独立回放，保留终端显示的目录。

```bash
mkdir -p traces
DEMO=$(mktemp -d traces/demo.XXXXXX)
for scene in crossing warehouse material_lab reliable_lab; do
  ./build/amr_scenario "scenarios/$scene.amr" "$DEMO/$scene" --indexed &&
  python3 scripts/replay.py "$DEMO/$scene" "$DEMO/$scene.html" || break
done
echo "$DEMO"
```

每个场景需出现 `delivery_mismatches=0,same_schedule=1` 并成功生成 HTML。把四个 HTML 复制到演示电脑，断网直接打开 crossing.html 试放。现场服务启动失败时切换至该文件。
