#!/usr/bin/env python3
"""Render the archived external comparison as a self-contained workbench page."""
import csv
from html import escape
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"docs/contention-run-51295239744/summary.csv"
LABELS={"visible_sync":"可互听·同步","hidden_sync":"隐藏终端·同步",
        "hidden_stagger":"隐藏终端·2.5ms错峰","visible_heavy":"可互听·高负载",
        "hidden_heavy":"隐藏终端·高负载","visible_offset50":"可互听·50µs错峰",
        "hidden_offset50":"隐藏终端·50µs错峰","visible_stagger":"可互听·2.5ms错峰"}

def bar(value,model):
    v=float(value)*100
    return f'<div class="bar {model}"><i style="width:{v:.3f}%"></i><span>{v:.2f}%</span></div>'

def delay(value):return f"{float(value):.2f}" if value else "—"

def render():
    with DATA.open() as f: rows=list(csv.DictReader(f))
    if len(rows)!=16 or any(int(r["seeds"])!=10 or int(r["offered_copies"])!=4000 for r in rows):
        raise ValueError("unexpected evidence matrix")
    with (ROOT / "docs/mac-study-run-51301242873/comparison.csv").open() as f:
        matched, = (r for r in csv.DictReader(f) if r["model"] == "dcf_matched7"
                    and r["case"] == "hidden_sync" and r["unicast"] == "1")
    if matched["attempt_cap"] != "7" or matched["seeds"] != "10":
        raise ValueError("unexpected matched comparison")
    body=[]
    for r in rows:
        name=r["case"]; policy="可靠单播" if int(r["unicast"]) else "广播"
        link=f'<a href="/?preset=contention_{escape(name)}">回放预设 ↗</a>' if policy=="广播" else "可在预设中启用 ACK 并改为单播"
        body.append('<tr><th>'+escape(LABELS[name])+'</th><td>'+policy+'</td>'+
            ''.join('<td>'+bar(r[m+"_pdr"],m)+'</td>' for m in ("amr","ns3"))+
            ''.join('<td>'+bar(r[m+"_timely"],m)+'</td>' for m in ("amr","ns3"))+
            ''.join('<td class="num">'+delay(r[m+"_p95_delay_ms"])+'</td>' for m in ("amr","ns3"))+
            '<td>'+link+'</td></tr>')
    return '''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AMRNetSim · 多节点外部对照</title><style>
:root{color-scheme:light;--bg:#f4f5f0;--panel:#ffffff;--line:#d8e0e4;--muted:#526276;--amr:#2454c6;--ns:#697c92}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#152337;font:14px/1.55 system-ui,sans-serif}
header,main{max-width:1440px;margin:auto;padding:20px 24px}header{display:flex;gap:16px;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line)}h1,h2,p{margin:0}h1{font-size:24px}h2{font-size:17px}.muted{color:var(--muted);font-size:13px}a{color:var(--amr);text-decoration:none}a:hover{text-decoration:underline}.panel{margin:16px 0;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.card{border:1px solid var(--line);border-radius:7px;padding:12px;background:#f7f9f8}.card strong{display:block;font-size:23px;margin:6px 0}.tablewrap{overflow:auto}table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}th,td{border-bottom:1px solid var(--line);text-align:left;padding:10px 8px}thead th{color:var(--muted);font-weight:500}.bar{width:98px;height:25px;background:#edf0f3;border-radius:4px;position:relative;overflow:hidden}.bar i{display:block;height:100%;background:#a9bff0}.bar.ns3 i{background:#b5c0cb}.bar span{position:absolute;inset:0;text-align:right;padding:3px 5px;font-variant-numeric:tabular-nums}.num{text-align:right;font-variant-numeric:tabular-nums}.note{color:var(--muted);margin-top:12px}.warning{border-left:3px solid #b46a0d;padding:8px 12px;background:#fff3e4;margin-top:12px}.links{display:flex;flex-wrap:wrap;gap:12px}@media(max-width:800px){.cards{grid-template-columns:1fr}header,main{padding:12px}header{align-items:start;flex-direction:column}}
header{border-top:4px solid #2454c6;background:#ffffff}body{font-family:system-ui,"Noto Sans CJK SC",sans-serif}.bar span{color:#152337;font-weight:600}.panel{border-radius:8px}
</style></head><body><header><div><h1>AMR<span style="color:#2454c6">Net</span>Sim / 多节点外部对照</h1><p class="muted">v'''+escape((ROOT/"VERSION").read_text().strip())+''' · ns-3.41 · 历史对照</p></div><nav class="links"><a href="/">场景工作台</a><a href="/experiments">应用实验</a><a href="/contention/metrics.csv">下载逐种子 CSV</a><a href="/contention/summary.csv">下载汇总 CSV</a></nav></header>
<main><section class="panel"><h2>三节点受控通信 · 首轮 160 组</h2><p>左侧为 AMR 默认接入，右侧为 ns-3.41。点击预设只运行本机 AMR。可靠单播的尝试上限分别为 4 和 7 次，不能把差距全部归因于接入算法。</p><p class="muted">两个发送者、一个公共接收者（节点1），每组10个种子，每个种子400个预期接收副本。64,000 个记录为最终诊断矩阵。两个仿真器采用相同发送计划和预设衰减。</p><div class="cards" style="margin-top:12px">
<div class="card"><span class="muted">可互听同步广播 PDR</span><strong>94.15% / 0%</strong><p>ns-3 首次物理起发在10个种子中均同时发生，AMR 首次起发均错开。</p></div>
<div class="card"><span class="muted">隐藏终端2.5ms错峰</span><strong>100% / 100%</strong><p>两种模型的广播与可靠单播均恢复全部接收。</p></div>
<div class="card"><span class="muted">可互听高负载可靠单播</span><strong>3.75% / 3.18%</strong><p>在5ms期限内到达的比例，即使最终交付率接近100%。</p></div></div><div class="warning">模型边界：AMR 的简化 CSMA/CA 与 ns-3 的 802.11a MAC 模型 存在起发、退避、重传和接收模型差异，尤其隐藏终端同步单播 PDR 差异较大。本页不宣称两者等价，也不预测真实金属环境。</div></section>
<section class="panel"><h2>后续研究 · 统一为最多 7 次尝试</h2><p>隐藏终端同步可靠单播，AMR 可选 DCF 与 ns-3.41 的最终递交率分别为 '''+f"{float(matched['amr_pdr']):.2%}"+''' 和 '''+f"{float(matched['ns3_pdr']):.2%}"+'''，但 5 ms 内递交的比例仅为 '''+f"{float(matched['amr_timely']):.2%}"+''' 和 '''+f"{float(matched['ns3_timely']):.2%}"+'''。重传能挽回部分丢包，也可能错过期限。</p><p class="muted">种子 42–51 的均值，独立归档 51301242873 · <a href="/contention/matched.csv">下载后续对照 CSV</a></p></section>
<section class="panel"><h2>首轮数据 · 交付率、及时性与时延</h2><p class="muted">蓝色 AMRNetSim，灰色 ns-3。表中 PDR 与及时率按种子平均，P95 为有接收种子的条件 P95 均值。没有收到任何包时不计算时延。</p><div class="tablewrap"><table><thead><tr><th>场景</th><th>策略</th><th>AMR PDR</th><th>ns-3 PDR</th><th>AMR ≤5ms</th><th>ns-3 ≤5ms</th><th>AMR P95 (ms)</th><th>ns-3 P95 (ms)</th><th>本地实验</th></tr></thead><tbody>'''+''.join(body)+'''</tbody></table></div><p class="note">回放预设使用 seed 42 的 AMR 广播场景，页面显示的是10个种子的摘要。广播接收副本统计可能包含另一发送者；对照只统计节点1。</p></section><p class="muted">实验来源：<a href="https://github.com/zhkong923/amr-netsim/actions/runs/51295239744">GitHub Actions 原始运行记录</a>。本页不会启动或伪造 ns-3 新实验。</p></main></body></html>'''

if __name__=="__main__":
    (ROOT/"viewer/contention.html").write_text(render(),encoding="utf8")
