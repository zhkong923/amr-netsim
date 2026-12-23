# 课堂演示与离线备用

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
