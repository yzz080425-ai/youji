#!/usr/bin/env python3
"""按 widget.js 的坐标表渲染预览图，用来验证规格是否落实。

它不跑 Scriptable，而是把同一套坐标翻译成 SVG（绝对定位，和 DrawContext 一样），
所以看到的位置就是脚本会画出来的位置。

用法：
    python3 tools/widget_preview.py --base http://127.0.0.1:8899 --token <令牌>
    python3 tools/widget_preview.py --json /tmp/snap.json

输出：docs/widget-design/widget-live.html（用浏览器截图即可看效果）
"""
import argparse
import json
import os
import re
import sys
import urllib.request

# ---- 与 widget.js 完全一致的坐标表 ----
C = {
    "paper": "#f8f5ee", "slip": "#fbf8f1",
    "mint": "#e1ece3", "peach": "#f1ddd5", "marker": "#f8dc4c",
    "ink": "#2a2420", "ink2": "#4a423b", "ink4": "#8e887f",
    "orange": "#df6b3c",
    "d": ["#2a2420", "#6b6458", "#8e887f", "#a9a297"],
}


NARROW = ":.,  ·|"


def cw(ch, size):
    if ord(ch) < 128:
        return size * 0.28 if ch in NARROW else size * 0.56
    return size


WIDGET_JS = "web-app/public/widget.js"


def load_layout(src_path=WIDGET_JS):
    """直接读 widget.js 里的 const L —— 保证预览和脚本用同一套坐标。"""
    src = open(src_path, encoding="utf-8").read()
    m = re.search(r"const L = \{(.*?)\n\}", src, re.S)
    if not m:
        raise SystemExit("widget.js 里找不到 const L")
    body = m.group(1)
    out = {}
    head = body.split("\n  small")[0]
    for k, v in re.findall(r"(\w+):\s*([\d.]+)", head):
        out[k] = float(v)
    for name, block in re.findall(r"^\s{2}(\w+):\s*\{(.*?)^\s{2}\},", body, re.M | re.S):
        d = {}
        for k, v in re.findall(r"(\w+):\s*([\d.]+)", block):
            d[k] = float(v)
        out[name] = d
    return out


L = load_layout()


def tw(s, size):
    """估宽：汉字 1em、字母数字 0.56em、冒号点号 0.28em（和脚本一致）"""
    return sum(cw(ch, size) for ch in str(s))


def cut(s, maxw, size):
    s = str(s or "")
    if tw(s, size) <= maxw:
        return s
    out, w = "", 0
    for ch in s:
        step = cw(ch, size)
        if w + step > maxw - size:
            break
        out += ch
        w += step
    return out + "…"


class Svg:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.parts = []

    def rect(self, x, y, w, h, fill, r=0, alpha=1.0):
        o = f' opacity="{alpha}"' if alpha < 1 else ""
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{o}/>')

    def text(self, s, x, y, size, fill, bold=False, anchor="start", maxw=None):
        if maxw:
            s = cut(s, maxw, size)
        weight = ' font-weight="700"' if bold else ""
        self.parts.append(
            f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}"{weight} '
            f'text-anchor="{anchor}" dominant-baseline="text-before-edge">{escape(s)}</text>')

    def marker(self, x, y, size, s):
        self.rect(x - 1, y + size * 0.55, tw(s, size) + 2, 10, C["marker"])

    def dashed(self, x, y, h, alpha=0.28):
        cur = y
        while cur < y + h:
            n = min(4, y + h - cur)
            self.rect(x, cur, 1, n, C["ink"], alpha=alpha)
            cur += 8

    def svg(self):
        return (f'<svg width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" '
                f'xmlns="http://www.w3.org/2000/svg">'
                f'<rect width="{self.w}" height="{self.h}" rx="22" fill="{C["paper"]}"/>'
                + "".join(self.parts) + "</svg>")


def escape(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def money(n):
    v = float(n or 0)
    s = f"{v:.0f}" if abs(v - round(v)) < 0.005 else f"{v:.2f}"
    i, _, d = s.partition(".")
    i = "{:,}".format(int(i))
    return i + ("." + d if d else "")


def small(d):
    P, M = L["small"], L["margin"]
    W, H = P["w"], P["h"]
    g = Svg(W, H)
    hero = d.get("hero") or {}
    inner = W - M * 2
    g.text("●", M, P["topY"] + 2, 7, C["orange"])
    g.text("今天" if hero.get("empty") else "接下来", M + 11, P["topY"], 10, C["ink4"])
    if d.get("week"):
        g.text("第 %s 周" % d["week"], W - M, P["topY"], 10, C["ink4"], anchor="end")
    size = P["emptySize"] if hero.get("empty") else P["heroSize"]
    label = cut(hero.get("label"), inner, size)
    g.marker(M, P["heroY"], size, label)
    g.text(label, M, P["heroY"], size, C["ink"], bold=True)
    g.text(hero.get("name"), M, P["nameY"], 12, C["ink2"], maxw=inner)
    if hero.get("meta"):
        g.text(hero["meta"], M, P["metaY"], 10, C["orange"], maxw=inner)
    foot = ("还剩 %d 节课" % d["todayLeftCount"]) if d.get("todayLeftCount") else "今天课都上完了"
    if not hero.get("empty"):
        foot = "今天还剩 %d 节" % (d.get("todayLeftCount") or 0)
    g.text(foot, M, P["footY"], 9, C["ink4"])
    return g


def medium(d):
    P, M = L["medium"], L["margin"]
    g = Svg(P["w"], P["h"])
    hero = d.get("hero") or {}
    g.text("●", M, P["topY"] + 2, 7, C["orange"])
    g.text("今天" if hero.get("empty") else "接下来", M + 11, P["topY"], 10, C["ink4"])
    if d.get("week"):
        g.text("第 %s 周" % d["week"], P["w"] - M, P["topY"], 10, C["ink4"], anchor="end")

    pad, r = L["pad"], L["radius"]
    g.rect(P["leftX"], P["cardY"], P["leftW"], P["cardH"], C["mint"], r=r)
    lx, lw = P["leftX"] + pad, P["leftW"] - pad * 2
    size = P["emptySize"] if hero.get("empty") else P["heroSize"]
    label = cut(hero.get("label"), lw, size)
    g.marker(lx, P["heroY"], size, label)
    g.text(label, lx, P["heroY"], size, C["ink"], bold=True)
    g.text(hero.get("name"), lx, P["nameY"], 12, C["ink2"], maxw=lw)
    if hero.get("meta"):
        g.text(hero["meta"], lx, P["metaY"], 10, C["orange"], maxw=lw)

    g.dashed(P["divX"], P["cardY"] + 6, P["cardH"] - 12)

    g.rect(P["rightX"], P["cardY"], P["rightW"], P["cardH"], C["peach"], r=r)
    rx, rw = P["rightX"] + pad, P["rightW"] - pad * 2
    m = d.get("money") or {}
    g.text("可花剩", rx, P["moneyLabelY"], 9, C["ink4"])
    g.text("¥" + money(m.get("left")), rx, P["moneyY"], 19, C["orange"], bold=True, maxw=rw)
    g.text("本月 ¥" + money(m.get("monthSpent")), rx, P["moneyFootY"], 9, C["ink4"], maxw=rw)
    return g


def large(d):
    P, M = L["large"], L["margin"]
    W, H = P["w"], P["h"]
    g = Svg(W, H)
    hero = d.get("hero") or {}
    content_w = W - M * 2
    right = W - M - L["pad"]
    g.text("●", M, P["topY"] + 2, 7, C["orange"])
    g.text("今天" if hero.get("empty") else "接下来", M + 11, P["topY"], 10, C["ink4"])
    if d.get("week"):
        g.text("第 %s 周" % d["week"], W - M, P["topY"], 10, C["ink4"], anchor="end")

    pad, r = L["pad"], L["radius"]
    lx = M + pad
    g.rect(M, P["aY"], content_w, P["aH"], C["mint"], r=r)
    g.text("今天" if hero.get("empty") else "下一件事", lx, P["labelY"], 9, C["ink4"])
    size = P["emptySize"] if hero.get("empty") else P["heroSize"]
    label = cut(hero.get("label"), 160, size)
    g.marker(lx, P["heroY"], size, label)
    g.text(label, lx, P["heroY"], size, C["ink"], bold=True)
    g.text(hero.get("name"), lx, P["nameY"], 12, C["ink2"], maxw=160)
    if hero.get("meta"):
        g.text(hero["meta"], lx, P["metaY"], 10, C["orange"], maxw=160)

    g.dashed(P["divX"], P["aY"] + 6, P["aH"] - 12)

    m = d.get("money") or {}
    g.text("可花剩", right, P["moneyLabelY"], 9, C["ink4"], anchor="end")
    g.text("¥" + money(m.get("left")), right, P["moneyY"], 19, C["orange"], anchor="end")
    g.text("本月 ¥" + money(m.get("monthSpent")), right, P["moneyFootY"], 9, C["ink4"], anchor="end")

    g.rect(M, P["bY"], content_w, P["bH"], C["slip"], r=r)
    g.rect(lx, P["titleY"] + 1, 3, 10, C["orange"])
    g.text("本周课程", lx + 7, P["titleY"], 9, C["ink4"])
    total = d.get("weekTotal") or 0
    rows = (d.get("courses") or [])[:int(P["maxRows"])]
    shown = len(rows)
    cnt = f"{shown} 节 · 还有 {total - shown}" if total > shown else f"{total} 节"
    g.text(cnt, right, P["titleY"], 9, C["ink4"], anchor="end")

    for i, row in enumerate(rows):
        y = P["rowY"] + i * P["rowH"]
        mid = y + (P["rowH"] - 9) / 2 - 1
        g.text(row["day"], lx, mid + 1, 9, C["d"][max(0, min(3, row.get("depth", 0)))])
        g.text(row["time"], lx + 32, mid + 1, 9.5, C["d"][3] if row.get("past") else C["ink4"])
        color = C["ink4"] if row.get("past") else (C["orange"] if row.get("now") else C["ink"])
        g.text(row["name"], lx + 68, mid, 11, color, maxw=150)
        if row.get("location"):
            g.text(row["location"], right, mid + 1, 9, C["ink4"], anchor="end", maxw=66)
    if not rows:
        g.text("这周没有课了", lx, P["rowY"], 11, C["ink4"])
    return g


PAGE = """<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>
@font-face{{font-family:"ZCOOL";src:url("http://127.0.0.1:8787/fonts/ZCOOLKuaiLe-Regular.woff2") format("woff2");font-display:block}}
body{{background:#a8c8bb;margin:0;padding:30px 32px;font-family:-apple-system,"PingFang SC"}}
h1{{font-family:"ZCOOL","PingFang SC";font-size:19px;color:#22302a;font-weight:400;margin:0 0 4px}}
p{{font-size:11.5px;color:#3f5149;margin:0 0 20px}}
.row{{display:flex;gap:26px;align-items:flex-start;flex-wrap:wrap}}
.cell{{display:flex;flex-direction:column;gap:8px;align-items:flex-start}}
.cap{{font-size:11px;color:#33443c}}
svg{{filter:drop-shadow(0 6px 14px rgba(30,25,18,.18))}}
text{{font-family:"ZCOOL","PingFang SC"}}
</style></head><body>
<h1>脚本实际会画成什么样</h1>
<p>坐标与 widget.js 完全一致 ｜ 数据来自真实接口 ｜ 日期 {date} · 第 {week} 周 · {weekday}</p>
<div class="row">
  <div class="cell"><div class="cap">小号 158×158</div>{small}</div>
  <div class="cell"><div class="cap">中号 338×158</div>{medium}</div>
  <div class="cell"><div class="cap">大号 338×338</div>{large}</div>
</div>
</body></html>"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8899")
    ap.add_argument("--token", default="")
    ap.add_argument("--json", default="")
    ap.add_argument("--out", default="docs/widget-design/widget-live.html")
    args = ap.parse_args()

    if args.json:
        data = json.load(open(args.json, encoding="utf-8"))
    else:
        if not args.token:
            raise SystemExit("需要 --token 或 --json")
        url = "%s/api/widget?token=%s" % (args.base.rstrip("/"), args.token)
        with urllib.request.urlopen(url, timeout=20) as r:
            data = json.loads(r.read().decode())

    html = PAGE.format(
        date=data.get("date"), week=data.get("week"), weekday=data.get("weekday"),
        small=small(data).svg(), medium=medium(data).svg(), large=large(data).svg(),
    )
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    open(args.out, "w", encoding="utf-8").write(html)
    print("已生成", args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
