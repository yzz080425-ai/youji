#!/usr/bin/env python3
"""画组件骨架蓝图：每个文字块的框、卡片的内边距线、对齐基准，全部标出来。

直接读 widget.js 的 const L，所以蓝图 = 脚本实际会画的东西。

    python3 tools/widget_blueprint.py
    # 输出 docs/widget-design/blueprint.html
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from widget_preview import L, WIDGET_JS  # 复用同一份布局表解析

OUT = "docs/widget-design/blueprint.html"

INK = "#2a2420"
INK4 = "#8e887f"
ORANGE = "#df6b3c"
MINT = "#e1ece3"
PEACH = "#f1ddd5"
SLIP = "#fbf8f1"

BLUE = "#1f7ae0"
RED = "#e0453a"
GREEN = "#1f9d55"


def box(g, x, y, w, h, color, dash="5 4", width=1, label=None, lx=0, ly=0, anchor="start"):
    g.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{color}" '
             f'stroke-width="{width}" stroke-dasharray="{dash}"/>')
    if label:
        g.append(f'<text x="{x + 3 + lx}" y="{y - 3 + ly}" font-size="6" fill="{color}" '
                 f'text-anchor="{anchor}">{label}</text>')


def text_box(g, x, y, size, text, color, block=1.2, anchor="start"):
    """文字块占位：宽度按估算，高度 = 字号 × 1.2"""
    from widget_preview import tw
    w = tw(text, size)
    if anchor == "end":
        x = x - w
    box(g, x, y, max(w, 6), size * block, BLUE, dash="3 3")
    g.append(f'<text x="{x}" y="{y + size * 0.95}" font-size="{size}" fill="{INK}">{text}</text>')


def build():
    g = []
    M, PAD = L["margin"], L["pad"]

    # ---------- 中号 ----------
    S = L["medium"]
    W, H = S["w"], S["h"]
    parts = [f'<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
             f'<rect width="{W}" height="{H}" rx="20" fill="#f8f5ee"/>']
    box(parts, M, M, W - M * 2, H - M * 2, RED, dash="6 3", width=1,
        label="内容区 306×126（外边距 16）", ly=-4)

    for card in ((S["leftX"], S["cardY"], S["leftW"], S["cardH"], MINT, "左卡 176×106"),
                 (S["rightX"], S["cardY"], S["rightW"], S["cardH"], PEACH, "右卡 122×106")):
        x, y, w, h, fill, lab = card
        parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{L["radius"]}" fill="{fill}"/>')
        box(parts, x + PAD, y + PAD, w - PAD * 2, h - PAD * 2, GREEN, dash="2 2",
            label=f"内边距 11 → {w - PAD*2:.0f}×{h - PAD*2:.0f}", ly=-1)

    text_box(parts, M, S["topY"], 10, "● 接下来", INK4)
    text_box(parts, W - M, S["topY"], 10, "第 15 周", INK4, anchor="end")
    text_box(parts, S["leftX"] + PAD, S["heroY"], S["heroSize"], "15:25", INK)
    text_box(parts, S["leftX"] + PAD, S["nameY"], 12, "国家安全教育", INK)
    text_box(parts, S["leftX"] + PAD, S["metaY"], 10, "还有 55 分钟", ORANGE)
    text_box(parts, S["rightX"] + PAD, S["moneyLabelY"], 9, "可花剩", INK4)
    text_box(parts, S["rightX"] + PAD, S["moneyY"], 19, "¥1,300", ORANGE)
    text_box(parts, S["rightX"] + PAD, S["moneyFootY"], 9, "本月 ¥0", INK4)

    x = S["divX"]
    parts.append(f'<line x1="{x}" y1="{S["cardY"]+6}" x2="{x}" y2="{S["cardY"]+S["cardH"]-6}" '
                 f'stroke="{INK4}" stroke-width="1" stroke-dasharray="4 4"/>')
    parts.append("</svg>")
    medium = "".join(parts)

    # ---------- 大号 ----------
    S = L["large"]
    W, H = S["w"], S["h"]
    parts = [f'<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
             f'<rect width="{W}" height="{H}" rx="20" fill="#f8f5ee"/>']
    box(parts, M, M, W - M * 2, H - M * 2, RED, dash="6 3",
        label="内容区 306×306", ly=-4)

    parts.append(f'<rect x="{M}" y="{S["aY"]}" width="{W-M*2}" height="{S["aH"]}" rx="12" fill="{MINT}"/>')
    box(parts, M + PAD, S["aY"] + PAD, W - M * 2 - PAD * 2, S["aH"] - PAD * 2, GREEN, dash="2 2",
        label="卡片 A 内边距 11", ly=-1)
    parts.append(f'<rect x="{M}" y="{S["bY"]}" width="{W-M*2}" height="{S["bH"]}" rx="12" fill="{SLIP}"/>')
    box(parts, M + PAD, S["bY"] + PAD, W - M * 2 - PAD * 2, S["bH"] - PAD * 2, GREEN, dash="2 2",
        label="卡片 B 内边距 11", ly=-1)

    text_box(parts, M, S["topY"], 10, "● 接下来", INK4)
    text_box(parts, W - M, S["topY"], 10, "第 15 周", INK4, anchor="end")
    text_box(parts, M + PAD, S["labelY"], 9, "下一件事", INK4)
    text_box(parts, M + PAD, S["heroY"], S["heroSize"], "15:25", INK)
    text_box(parts, M + PAD, S["nameY"], 12, "国家安全教育", INK)
    text_box(parts, M + PAD, S["metaY"], 10, "还有 55 分钟", ORANGE)
    right = W - M - PAD
    text_box(parts, right, S["moneyLabelY"], 9, "可花剩", INK4, anchor="end")
    text_box(parts, right, S["moneyY"], 19, "¥1,300", ORANGE, anchor="end")
    text_box(parts, right, S["moneyFootY"], 9, "本月 ¥0", INK4, anchor="end")

    text_box(parts, M + PAD + 7, S["titleY"], 9, "▎ 本周课程", INK4)
    text_box(parts, right, S["titleY"], 9, "4 节", INK4, anchor="end")
    for i in range(int(S["maxRows"])):
        y = S["rowY"] + i * S["rowH"]
        mid = y + (S["rowH"] - 9) / 2 - 1
        text_box(parts, M + PAD, mid + 1, 9, "今天" if i == 0 else "明天", INK4)
        text_box(parts, M + PAD + 32, mid + 1, 9.5, "15:25", INK4)
        text_box(parts, M + PAD + 68, mid, 11, "国家安全教育", INK)
        text_box(parts, right, mid + 1, 9, "崇学3-202", INK4, anchor="end")
        parts.append(f'<line x1="{M+PAD}" y1="{y}" x2="{right}" y2="{y}" stroke="#c9c0b2" '
                     f'stroke-width="0.5" stroke-dasharray="2 3"/>')
        parts.append(f'<line x1="{M+PAD}" y1="{y+S["rowH"]}" x2="{right}" y2="{y+S["rowH"]}" '
                     f'stroke="#c9c0b2" stroke-width="0.5" stroke-dasharray="2 3"/>')
    parts.append("</svg>")
    large = "".join(parts)

    html = f"""<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>
@font-face{{font-family:"ZCOOL";src:url("http://127.0.0.1:8787/fonts/ZCOOLKuaiLe-Regular.woff2") format("woff2");font-display:block}}
body{{background:#a8c8bb;margin:0;padding:26px 30px;font-family:-apple-system,"PingFang SC"}}
h1{{font-family:"ZCOOL","PingFang SC";font-size:18px;font-weight:400;color:#22302a;margin:0 0 3px}}
p{{font-size:11px;color:#3f5149;margin:0 0 16px}}
.row{{display:flex;gap:30px;align-items:flex-start}}
.cell{{display:flex;flex-direction:column;gap:7px}}
.cap{{font-size:11px;color:#2c3a33}}
.legend{{display:flex;gap:16px;font-size:10.5px;color:#2c3a33;margin-bottom:12px}}
.legend i{{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}}
svg{{filter:drop-shadow(0 5px 12px rgba(30,25,18,.16))}}
text{{font-family:"ZCOOL","PingFang SC"}}
</style></head><body>
<h1>组件骨架蓝图（直接读 widget.js 的 const L）</h1>
<p>蓝虚框 = 每个文字块的占位框（高 = 字号 × 1.2）｜绿虚框 = 卡片减去 11pt 内边距后的可用区｜红虚框 = 内容区</p>
<div class="legend">
  <span><i style="background:#e0453a"></i>内容区（外边距 16）</span>
  <span><i style="background:#1f9d55"></i>卡片内边距 11</span>
  <span><i style="background:#1f7ae0"></i>文字块占位</span>
</div>
<div class="row">
  <div class="cell"><div class="cap">中号 338×158</div>{medium}</div>
  <div class="cell"><div class="cap">大号 338×338</div>{large}</div>
</div>
</body></html>"""
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, "w", encoding="utf-8").write(html)
    print("已生成", OUT)


if __name__ == "__main__":
    build()
