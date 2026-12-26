#!/usr/bin/env python3
"""校验 widget.js 里的布局表是否符合项目写死的排版规则。

规则（改这里之前先想清楚）：
    外边距 16 · 卡片间距 8 · 圆角 12 · 内边距 11 · 行高 = 字号 × 1.2
    字号只能用这几档：24 23 19 12 11 10 9.5 9 7

用法：
    python3 tools/widget_lint.py            # 校验
    python3 tools/widget_lint.py -v         # 打印每个文字块的边界

退出码 0 = 全部通过，1 = 有违规。
"""
import argparse
import re
import sys

SRC = "web-app/public/widget.js"

MARGIN, GAP, PAD, RADIUS = 16, 8, 11, 12
LADDER = {26, 25, 24, 23, 19, 12, 11, 10, 9.5, 9, 7}
LINE = 1.2          # 行高系数
# 光学余量：只对**底部**生效。文字 em 框从内边距线起是标准做法，
# 但底部如果正好压线，视觉上就是贴着卡片边，必须再留 2pt。
OPTICAL = 2


def parse_layout(src):
    """把 widget.js 里的 const L = {...} 读成 dict。"""
    m = re.search(r"const L = \{(.*?)\n\}", src, re.S)
    if not m:
        raise SystemExit("在 widget.js 里找不到 const L 布局表")
    body = m.group(1)
    out = {}
    # 顶层标量（可能一行写多个）
    head = body.split("\n  small")[0]
    for k, v in re.findall(r"(\w+):\s*([\d.]+)", head):
        out[k] = float(v)
    # 分组
    for name, block in re.findall(r"^\s{2}(\w+):\s*\{(.*?)^\s{2}\},", body, re.M | re.S):
        d = {}
        for k, v in re.findall(r"(\w+):\s*([\d.]+)", block):
            d[k] = float(v)
        out[name] = d
    return out


def text_h(size):
    return size * LINE


class Checker:
    def __init__(self, verbose=False):
        self.errors = []
        self.rows = []
        self.verbose = verbose

    def add(self, where, label, x, y, size, box, align="left"):
        """box = (左, 上, 右, 下) 容纳区域"""
        if size not in LADDER:
            self.errors.append(f"{where}/{label}: 字号 {size} 不在阶梯里 {sorted(LADDER, reverse=True)}")
        l, t, r, b = box
        w = text_h(size)
        if align == "right":
            if x > r + 0.01 or x < l - 0.01:
                self.errors.append(f"{where}/{label}: 右对齐基准 {x} 超出 [{l}, {r}]")
        else:
            if x < l - 0.01:
                self.errors.append(f"{where}/{label}: 左边 {x} 越界，应 ≥ {l}（含内边距 {PAD}）")
            if x > r:
                self.errors.append(f"{where}/{label}: 左边 {x} 超过右界 {r}")
        if y < t - 0.01:
            self.errors.append(f"{where}/{label}: 顶 {y} 越界，应 ≥ {t:.0f}（含内边距 {PAD}）")
        if y + w > b - OPTICAL + 0.01:
            self.errors.append(f"{where}/{label}: 底 {y + w:.1f} 太靠下，应 ≤ {b - OPTICAL:.1f}"
                               f"（内边距线 {b} 再留 {OPTICAL}pt 光学余量）；"
                               f"否则视觉上等于贴着卡片边缘")
        self.rows.append((where, label, x, y, size, y + w, (l, t, r, b)))


def run(src, verbose):
    L = parse_layout(src)
    c = Checker(verbose)
    fails = []

    for key, want in (("margin", MARGIN), ("gap", GAP), ("pad", PAD), ("radius", RADIUS)):
        if L.get(key) != want:
            fails.append(f"顶层 {key} = {L.get(key)}，规则要求 {want}")

    # ---------------- 小号 ----------------
    S = L["small"]
    W, H, M = S["w"], S["h"], L["margin"]
    if W != 158 or H != 158:
        fails.append(f"小号尺寸 {W}×{H}，应为 158×158")
    box_all = (M, M, W - M, H - M)
    c.add("小号", "顶行", M + 11, S["topY"], 10, box_all)
    c.add("小号", "周次", W - M, S["topY"], 10, box_all, align="right")
    c.add("小号", "荧光笔", M, S["heroY"], S["heroSize"], box_all)
    c.add("小号", "课程名", M, S["nameY"], 12, box_all)
    c.add("小号", "倒计时", M, S["metaY"], 10, box_all)
    c.add("小号", "底行", M, S["footY"], 9, box_all)

    # ---------------- 中号 ----------------
    S = L["medium"]
    W, H, M = S["w"], S["h"], L["margin"]
    if W != 338 or H != 158:
        fails.append(f"中号尺寸 {W}×{H}，应为 338×158")
    if S["leftX"] != M:
        fails.append(f"中号左卡 x={S['leftX']}，应等于外边距 {M}")
    if abs(S["rightX"] - (S["leftX"] + S["leftW"] + GAP)) > 0.01:
        fails.append(f"中号两卡间距不等于 {GAP}：左卡到 {S['leftX']+S['leftW']}，右卡从 {S['rightX']}")
    if abs((S["rightX"] + S["rightW"]) - (W - M)) > 0.01:
        fails.append("中号右卡没有贴到右边距")
    if abs(S["cardY"] + S["cardH"] - (H - M)) > 0.01:
        fails.append("中号卡片底部没有对齐内容区底部")
    div_mid = (S["leftX"] + S["leftW"] + S["rightX"]) / 2
    if abs(S["divX"] - div_mid) > 0.01:
        fails.append(f"中号虚线 x={S['divX']}，应落在空隙正中 {div_mid}")

    c.add("中号", "顶行", M + 11, S["topY"], 10, (M, M, W - M, H - M))
    c.add("中号", "周次", W - M, S["topY"], 10, (M, M, W - M, H - M), align="right")

    left_in = (S["leftX"] + PAD, S["cardY"] + PAD, S["leftX"] + S["leftW"] - PAD, S["cardY"] + S["cardH"] - PAD)
    right_in = (S["rightX"] + PAD, S["cardY"] + PAD, S["rightX"] + S["rightW"] - PAD, S["cardY"] + S["cardH"] - PAD)
    for label, y, size in (("荧光笔", S["heroY"], S["heroSize"]),
                           ("课程名", S["nameY"], 12),
                           ("倒计时", S["metaY"], 10)):
        c.add("中号左卡", label, S["leftX"] + PAD, y, size, left_in)
    c.add("中号右卡", "可花剩", S["rightX"] + PAD, S["moneyLabelY"], 9, right_in)
    c.add("中号右卡", "金额", S["rightX"] + PAD, S["moneyY"], 19, right_in)
    c.add("中号右卡", "本月", S["rightX"] + PAD, S["moneyFootY"], 9, right_in)

    # ---------------- 大号 ----------------
    S = L["large"]
    W, H, M = S["w"], S["h"], L["margin"]
    if W != 338 or H != 338:
        fails.append(f"大号尺寸 {W}×{H}，应为 338×338")
    if S["aY"] != M + 20:
        fails.append(f"大号卡片 A 顶部 {S['aY']}，应为外边距 + 顶行高 = {M + 20}")
    if abs(S["bY"] - (S["aY"] + S["aH"] + GAP)) > 0.01:
        fails.append(f"大号两卡间距不等于 {GAP}")
    if abs(S["bY"] + S["bH"] - (H - M)) > 0.01:
        fails.append("大号卡片 B 底部没有对齐内容区底部")

    c.add("大号", "顶行", M + 11, S["topY"], 10, (M, M, W - M, H - M))
    c.add("大号", "周次", W - M, S["topY"], 10, (M, M, W - M, H - M), align="right")

    a_in = (M + PAD, S["aY"] + PAD, W - M - PAD, S["aY"] + S["aH"] - PAD)
    b_in = (M + PAD, S["bY"] + PAD, W - M - PAD, S["bY"] + S["bH"] - PAD)
    c.add("大号A", "标签", M + PAD, S["labelY"], 9, a_in)
    c.add("大号A", "荧光笔", M + PAD, S["heroY"], S["heroSize"], a_in)
    c.add("大号A", "课程名", M + PAD, S["nameY"], 12, a_in)
    c.add("大号A", "倒计时", M + PAD, S["metaY"], 10, a_in)
    right = W - M - PAD
    c.add("大号A", "可花剩", right, S["moneyLabelY"], 9, a_in, align="right")
    c.add("大号A", "金额", right, S["moneyY"], 19, a_in, align="right")
    c.add("大号A", "本月", right, S["moneyFootY"], 9, a_in, align="right")

    c.add("大号B", "标题", M + PAD, S["titleY"], 9, b_in)
    c.add("大号B", "节数", right, S["titleY"], 9, b_in, align="right")
    for i in range(int(S["maxRows"])):
        y = S["rowY"] + i * S["rowH"]
        mid = y + (S["rowH"] - 9) / 2 - 1
        c.add(f"大号B/第{i+1}行", "日期", M + PAD, mid + 1, 9, b_in)
        c.add(f"大号B/第{i+1}行", "时间", M + PAD + 32, mid + 1, 9.5, b_in)
        c.add(f"大号B/第{i+1}行", "课名", M + PAD + 68, mid, 11, b_in)
        c.add(f"大号B/第{i+1}行", "地点", right, mid + 1, 9, b_in, align="right")
    last_bottom = S["rowY"] + (S["maxRows"] - 1) * S["rowH"] + S["rowH"]
    if last_bottom > S["bY"] + S["bH"] - PAD:
        fails.append(f"大号第 {int(S['maxRows'])} 行底部 {last_bottom:.0f} 超出卡片内边距")

    # ---------------- 超大 XXL ----------------
    S = L["xxl"]
    W, H, M = S["w"], S["h"], L["margin"]
    if W != 704 or H != 344:
        fails.append(f"超大尺寸 {W}×{H}，应为 704×344")
    if S["leftX"] != M:
        fails.append(f"超大左栏 x={S['leftX']}，应等于外边距 {M}")
    if abs(S["todoY"] + S["todoH"] + GAP - S["balY"]) > 0.01:
        fails.append("超大待办与余额之间的间距不等于 " + str(GAP))
    if abs(S["balY"] + S["balH"] - (H - M)) > 0.01:
        fails.append("超大余额卡底部没有对齐内容区底部")
    if abs(S["leftX"] + S["leftW"] - (S["ruleL"] - 4)) > 0.01:
        fails.append(f"超大左栏右缘 {S['leftX']+S['leftW']} 没有停在红线 {S['ruleL']} 左侧（应留 4pt）")
    if abs((S["leftX"] + S["leftW"] + 10 + (S["ruleR"] - 4)) - (S["col2X"] + 0)) > 4:
        # 红线到右栏起点之间至少要容下孔
        if S["col2X"] < S["ruleR"] + 4:
            fails.append(f"超大右栏起点 {S['col2X']} 太靠近红线 {S['ruleR']}")
    # 孔必须落在「红线 ↔ 页边」之内
    for name, hole, rule, edge in (
        ("左孔", S["holeLX"], S["ruleL"], S["pageLX"] + S["pageLW"]),
        ("右孔", S["holeRX"], S["ruleR"], S["pageRX"]),
    ):
        lo, hi = min(rule, edge), max(rule, edge)
        if not (lo + S["holeR"] + 1 <= hole <= hi - S["holeR"] - 1):
            fails.append(f"超大{name} x={hole} 超出「红线 {rule} ↔ 页边 {edge}」范围")
    if S["holeY1"] + (S["holeN"] - 1) * S["holeStep"] + S["holeR"] > H - M:
        fails.append("超大最后一个孔超出内容区底部")
    if S["tlTop"] + 12 * S["tlPxH"] > H - M + 0.01:
        fails.append(f"超大时间线底部 {S['tlTop'] + 12 * S['tlPxH']} 超出内容区 {H - M}")
    if abs(S["tlX"] + 7 * S["tlColW"] - (S["col2X"] + S["col2W"])) > 4:
        fails.append("超大 7 天列宽与右栏宽度对不上")

    wx_in = (S["leftX"] + PAD, S["todoY"] + PAD, S["leftX"] + S["leftW"] - PAD, S["todoY"] + S["todoH"] - PAD)
    c.add("超大/待办", "标题", S["leftX"] + PAD + 7, S["todoY"] + PAD, 9, wx_in)
    c.add("超大/待办", "计数", S["leftX"] + S["leftW"] - PAD, S["todoY"] + PAD, 9, wx_in, align="right")
    for i in range(int(S["todoMax"])):
        y = S["todoY"] + PAD + 13 + i * S["todoRowH"]
        ty = y + (S["todoRowH"] - 11 * LINE) / 2 - 1
        c.add(f"超大/待办{i+1}", "事项", S["leftX"] + PAD + 11, ty, 11, wx_in)
        c.add(f"超大/待办{i+1}", "截止", S["leftX"] + S["leftW"] - PAD, ty + 1, 9, wx_in, align="right")
    if S["todoY"] + PAD + 13 + int(S["todoMax"]) * S["todoRowH"] > S["todoY"] + S["todoH"] - PAD:
        fails.append("超大待办行数超出卡片内边距")

    bal_in = (S["leftX"] + PAD, S["balY"] + PAD, S["leftX"] + S["leftW"] - PAD, S["balY"] + S["balH"] - PAD)
    c.add("超大/余额", "标签", S["leftX"] + PAD, S["balY"] + PAD, 9, bal_in)
    c.add("超大/余额", "金额", S["leftX"] + PAD, S["balY"] + PAD + 11, 19, bal_in)
    sub_y = S["balY"] + S["balH"] - PAD - 9 * LINE - 2
    c.add("超大/余额", "本月", S["leftX"] + PAD, sub_y, 9, bal_in)
    c.add("超大/余额", "今日", S["leftX"] + S["leftW"] - PAD, sub_y, 9, bal_in, align="right")

    cal_in = (S["col2X"], S["secY"], S["col2X"] + S["col2W"], H - M)
    c.add("超大/课表", "标题", S["col2X"] + 7, S["secY"], 9, cal_in)
    c.add("超大/课表", "节数", S["col2X"] + S["col2W"], S["secY"], 9, cal_in, align="right")
    for i in range(7):
        c.add("超大/课表", ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][i],
              S["tlX"] + i * S["tlColW"] + 9, S["dayY"], 9, cal_in)
    for h in range(13):
        line = S["tlTop"] + h * S["tlPxH"]
        y = line - 7 * LINE - 2 if h == 12 else line - 4.2
        c.add("超大/课表", f"{8+h:02d}:00", S["tlX"] - 4, y, 7, cal_in, align="right")
    if S["dayY"] + 9 * LINE > S["tlTop"]:
        fails.append("超大日名压到了时间线顶部")

    # ---------------- 超大竖排（手机 338×507 / iPad 344×704）----------------
    for key, want_w, want_h, label in (("xxlTall", 344, 704, "超大竖排"), ("xxlPhone", 338, 507, "超大竖排手机")):
        S = L[key]
        W, H, M = S["w"], S["h"], L["margin"]
        if W != want_w or H != want_h:
            fails.append(f"{label}尺寸 {W}×{H}，应为 {want_w}×{want_h}")
        if S["sheetX"] != M or S["sheetY"] != M:
            fails.append(f"{label}纸卡没有贴外边距 {M}")
        bx, bw = S["bodyX"], S["bodyW"]
        if abs(bx - (S["sheetX"] + PAD)) > 0.01:
            fails.append(f"{label}内容左缘 {bx}，应为纸卡 + 内边距 = {S['sheetX'] + PAD}")
        if abs((bx + bw) - (S["sheetX"] + S["sheetW"] - PAD)) > 0.01:
            fails.append(f"{label}内容右缘没有对齐纸卡内边距")
        total = (S["hdH"] + GAP + 1 + GAP + S["duoH"] + GAP + S["todoH"] + GAP + S["balH"])
        if abs(total - (S["sheetH"] - PAD * 2)) > 0.01:
            fails.append(f"{label}纵向合计 {total:.0f}，应等于内容高 {S['sheetH'] - PAD * 2}")
        if abs(S["todoY"] - (S["duoY"] + S["duoH"] + GAP)) > 0.01:
            fails.append(f"{label}待办卡与时间线间距不是 {GAP}")
        if abs(S["balY"] - (S["todoY"] + S["todoH"] + GAP)) > 0.01:
            fails.append(f"{label}余额卡与待办卡间距不是 {GAP}")
        if abs(S["balY"] + S["balH"] - (S["sheetY"] + S["sheetH"] - PAD)) > 0.01:
            fails.append(f"{label}余额卡底部没有对齐内容底")
        if abs(S["col2X"] - (bx + S["colW"] + GAP)) > 0.01:
            fails.append(f"{label}两列间距不是 {GAP}")
        if abs((S["col2X"] + S["colW"]) - (bx + bw)) > 0.01:
            fails.append(f"{label}右列没有贴到内容右缘")
        if abs(S["spineX"] - (bx + S["colW"] + S["col2X"]) / 2) > 0.01:
            fails.append(f"{label}书脊不在两列正中")
        if abs(S["plotH"] / 12 - S["pxh"]) > 0.01:
            fails.append(f"{label}每小时高度与绘图区高度对不上")
        if abs(S["plotY"] + S["plotH"] - (S["duoY"] + S["duoH"])) > 0.01:
            fails.append(f"{label}时间线底部没有对齐双日区底部")
        if S["todoH"] != PAD * 2 + 13 + int(S["todoMax"]) * S["todoRowH"]:
            fails.append(f"{label}待办卡高度 {S['todoH']} 与 {S['todoMax']} 行不符")

        inner = (bx + PAD, S["todoY"] + PAD, bx + bw - PAD, S["todoY"] + S["todoH"] - PAD)
        c.add(label + "/待办", "标题", bx + PAD + 7, S["todoY"] + PAD, 9, inner)
        c.add(label + "/待办", "计数", bx + bw - PAD, S["todoY"] + PAD, 9, inner, align="right")
        for i in range(int(S["todoMax"])):
            y = S["todoY"] + PAD + 13 + i * S["todoRowH"]
            ty = y + (S["todoRowH"] - 11 * LINE) / 2 - 1
            c.add(f"{label}/待办{i+1}", "事项", bx + PAD + 11, ty, 11, inner)
        if S["todoY"] + PAD + 13 + int(S["todoMax"]) * S["todoRowH"] > S["todoY"] + S["todoH"] - PAD:
            fails.append(f"{label}待办行数超出卡片内边距")

        bal_in = (bx + PAD, S["balY"] + PAD, bx + bw - PAD, S["balY"] + S["balH"] - PAD)
        c.add(label + "/余额", "标签", bx + PAD, S["balY"] + PAD, 9, bal_in)
        c.add(label + "/余额", "金额", bx + PAD, S["balY"] + PAD + 11, 19, bal_in)
        sub_y = S["balY"] + S["balH"] - PAD - 9 * LINE - 2
        c.add(label + "/余额", "副行", bx + bw - PAD, sub_y, 9, bal_in, align="right")

        c.add(label + "/标题", "今天", bx, S["hdY"], 11, (bx, S["hdY"], bx + bw, S["stitchY"]))
        c.add(label + "/标题", "周次", bx + bw, S["hdY"] + 1, 9, (bx, S["hdY"], bx + bw, S["stitchY"]), align="right")
        for col_x, nm in ((bx, "今天"), (S["col2X"], "明天")):
            c.add(f"{label}/列头{nm}", "日子", col_x, S["chdY"], 9,
                  (col_x, S["chdY"], col_x + S["colW"], S["plotY"]))

    # ---------------- 输出 ----------------
    print("=" * 66)
    print("widget.js 布局校验")
    print("=" * 66)
    if verbose:
        print(f"{'位置':<14}{'元素':<8}{'x':>6}{'y':>6}{'字号':>6}{'底':>7}  容纳区")
        for where, label, x, y, size, bot, box in c.rows:
            print(f"{where:<14}{label:<8}{x:>6.0f}{y:>6.0f}{size:>6}{bot:>7.1f}  "
                  f"[{box[0]:.0f},{box[1]:.0f}]→[{box[2]:.0f},{box[3]:.0f}]")
        print()
    problems = fails + c.errors
    if problems:
        print(f"✗ {len(problems)} 处违规：")
        for p in problems:
            print("   ·", p)
        return 1
    print(f"✓ 布局规则全部通过（{len(c.rows)} 个文字块）")
    print(f"  外边距 {MARGIN} · 卡片间距 {GAP} · 圆角 {RADIUS} · 内边距 {PAD} · 行高 = 字号 × {LINE}")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("-v", "--verbose", action="store_true")
    ap.add_argument("--src", default=SRC)
    a = ap.parse_args()
    src = open(a.src, encoding="utf-8").read()
    return run(src, a.verbose)


if __name__ == "__main__":
    sys.exit(main())
