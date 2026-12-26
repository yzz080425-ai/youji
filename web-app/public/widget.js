// 友记 · 桌面小组件（iPhone / Scriptable）
//
// 四版：小号 V5 荧光笔 / 中号 M1 双栏 / 大号 L1 上下两段 / 超大 XXL 活页本。
// 规格见项目 docs/widget-design/SPEC.md，所有坐标按 pt 写死，再整体 ×2 绘制，
// 最后用 backgroundImage 铺满——Scriptable 会按组件真实尺寸拉伸，不依赖设备。
//
// 用法：
//   1. App Store 装 Scriptable（免费）
//   2. 友记 → 设置 → 桌面小组件 → 复制脚本
//   3. Scriptable 新建脚本 → 粘贴 → Done
//   4. 回桌面长按 → 「+」→ Scriptable → 选尺寸 → 长按编辑，Script 选它
//
// 参数（长按 → 编辑小组件 → Parameter）：
//   留空   正常
//   dark   深色纸（预留，当前未启用）

const BASE = "__BASE__"
const TOKEN = "__TOKEN__"
const BUILD_TAG = "__BUILD__"

// 1 倍绘制：画出来的图本身就是 338×158 pt，直接用；高清由 respectScreenScale 负责。
// 之前设成 2 会把图画成 676×316，塞进 338 宽的组件里会被放大裁切，排版整个跑掉。
const K = 1
const C = {
  paper: "#f8f5ee", paper2: "#ece6da", slip: "#fbf8f1",
  mint: "#e1ece3", peach: "#f1ddd5", marker: "#f8dc4c", butter: "#f5eccb",
  ink: "#2a2420", ink2: "#4a423b", ink4: "#8e887f",
  orange: "#df6b3c",
  d0: "#2a2420", d1: "#6b6458", d2: "#8e887f", d3: "#a9a297",
  divider: "#2a2420",
}

/**
 * 布局表：所有坐标只在这里定义一次，下面的绘制函数只引用它。
 * 规则（写死，不许改）：外边距 16 · 卡片间距 8 · 圆角 12 · 内边距 11。
 * tools/widget_lint.py 会读这张表做校验，改了要一起改。
 */
const L = {
  margin: 16, gap: 8, pad: 11, radius: 12,
  small: {
    w: 158, h: 158,
    topY: 16, heroY: 39, nameY: 73, metaY: 92, footY: 129,
    heroSize: 25, emptySize: 23,
  },
  medium: {
    w: 338, h: 158,
    topY: 16,
    cardY: 36, cardH: 106,
    leftX: 16, leftW: 176,        // 左卡 16..192
    rightX: 200, rightW: 122,     // 8pt 空隙后 200..322
    divX: 196,
    labelY: 47, heroY: 47, nameY: 82, metaY: 100,
    moneyLabelY: 47, moneyY: 63, moneyFootY: 118,
    heroSize: 26, emptySize: 23,
  },
  large: {
    w: 338, h: 338,
    topY: 16,
    aY: 36, aH: 108,
    bY: 152, bH: 170,
    divX: 200,
    labelY: 47, heroY: 60, nameY: 96, metaY: 114,
    moneyLabelY: 47, moneyY: 63, moneyFootY: 120,
    titleY: 163, rowY: 181, rowH: 30, maxRows: 4,
    heroSize: 24, emptySize: 23,
  },
  // 超大：活页本双栏 + 周时间线（iPad / Mac 的 4×2）
  xxl: {
    w: 704, h: 344,
    pageY: 12, pageH: 320,
    pageLX: 12, pageLW: 228,      // 左页 12..240
    pageRX: 252, pageRW: 440,     // 右页 252..692
    ruleL: 218, ruleR: 272,       // 两页的红线
    holeLX: 229, holeRX: 262, holeR: 4.6,
    holeY1: 84, holeStep: 70, holeN: 4,
    ringArc: 26,
    leftX: 16, leftW: 198,        // 左页内容 16..214
    todoY: 16, todoH: 195,
    balY: 219, balH: 109,
    col2X: 276, col2W: 412,       // 右页内容 276..688
    secY: 16,
    dayY: 36,
    tlX: 306, tlTop: 52, tlColW: 54, tlPxH: 23,
    evMinH: 32, todoRowH: 40, todoMax: 4,
  },
  // 超大竖排 · 手机 4:6（338×507）
  xxlPhone: {
    w: 338, h: 507,
    sheetX: 16, sheetY: 16, sheetW: 306, sheetH: 475,
    bodyX: 27, bodyW: 284,
    hdY: 27, hdH: 20,
    stitchY: 55,
    duoY: 64, duoH: 222,
    colW: 138, col2X: 173,
    spineX: 169, spineTop: 86, spineH: 200,
    chdY: 64, chdH: 16,
    plotY: 86, plotH: 200,
    gutter: 20, evInset: 22,
    pxh: 16.6666667,
    todoY: 294, todoH: 107,
    balY: 409, balH: 71,
    todoRowH: 36, todoMax: 2,
    tapeH: 20, tapeW: 88, tapeRW: 70,
  },
  // 超大竖排：iPad 竖屏的 extraLarge（344×704）
  xxlTall: {
    w: 344, h: 704,
    sheetX: 16, sheetY: 16, sheetW: 312, sheetH: 672,
    bodyX: 27, bodyW: 290,                          // 内容 27..317
    hdY: 27, hdH: 20,
    stitchY: 55,
    duoY: 64, duoH: 363,                            // 双日时间线 64..427
    colW: 141, col2X: 176,                          // 左 27..168 / 右 176..317
    spineX: 172, spineTop: 86, spineH: 341,         // 中间虚线书脊
    chdY: 64, chdH: 16,                             // 列头
    plotY: 86, plotH: 341,                          // 绘图区 86..427
    gutter: 20, evInset: 22,                        // 刻度带 20 + 事件左移 22
    pxh: 28.4166667,                                // 341 / 12 小时
    todoY: 435, todoH: 155,
    balY: 598, balH: 79,
    todoRowH: 40, todoMax: 3,
    tapeH: 22, tapeW: 96, tapeRW: 78,
  },
}

const col = (hex, alpha) => new Color(hex, alpha == null ? 1 : alpha)

function fnt(size, bold) {
  try {
    return bold ? Font.boldRoundedSystemFont(size * K) : Font.roundedSystemFont(size * K)
  } catch (e) {
    return bold ? Font.boldSystemFont(size * K) : Font.systemFont(size * K)
  }
}

/** 粗略估宽：汉字 1em、字母数字 0.56em、冒号点号空格 0.28em。
 *  DrawContext 没法量文字，只能估；荧光笔条靠它算长度。 */
const NARROW = ":.,  ·|"
function charWidth(ch, size) {
  if (/[\x00-\x7F]/.test(ch)) return NARROW.indexOf(ch) >= 0 ? size * 0.28 : size * 0.56
  return size
}
function textWidth(str, size) {
  let w = 0
  for (const ch of String(str)) w += charWidth(ch, size)
  return w
}

/** 拆成最多两行：第一行按宽度硬切，第二行带省略号 */
function wrap2(str, maxW, size) {
  const s = String(str == null ? "" : str)
  if (textWidth(s, size) <= maxW) return [s]
  let head = ""
  let w = 0
  for (const ch of s) {
    const cw = charWidth(ch, size)
    if (w + cw > maxW) break
    head += ch
    w += cw
  }
  return [head, ellipsis(s.slice(head.length), maxW, size)]
}

function ellipsis(str, maxW, size) {
  const s = String(str == null ? "" : str)
  if (textWidth(s, size) <= maxW) return s
  let out = ""
  let w = 0
  for (const ch of s) {
    const cw = charWidth(ch, size)
    if (w + cw > maxW - size) break
    out += ch
    w += cw
  }
  return out + "…"
}

function fillRound(ctx, x, y, w, h, r, color, alpha) {
  if (alpha == null) alpha = IS_MAC ? 0.88 : 1
  const p = new Path()
  p.addRoundedRect(new Rect(x * K, y * K, w * K, h * K), r * K, r * K)
  ctx.addPath(p)
  ctx.setFillColor(col(color, alpha))
  ctx.fillPath()
}

function fillRect(ctx, x, y, w, h, color, alpha) {
  ctx.setFillColor(col(color, alpha))
  ctx.fillRect(new Rect(x * K, y * K, w * K, h * K))
}

function drawText(ctx, str, x, y, size, color, bold) {
  ctx.setFont(fnt(size, !!bold))
  ctx.setTextColor(col(color))
  ctx.setTextAlignedLeft()
  ctx.drawTextInRect(String(str), new Rect(x * K, y * K, 300 * K, size * 1.5 * K))
}

function drawTextRight(ctx, str, rightX, y, size, color) {
  ctx.setFont(fnt(size, false))
  ctx.setTextColor(col(color))
  ctx.setTextAlignedRight()
  ctx.drawTextInRect(String(str), new Rect((rightX - 200) * K, y * K, 200 * K, size * 1.5 * K))
}

/** 点状虚线：一段实一段空，和 App 里的缝线一个语言 */
function dashedV(ctx, x, y, h, alpha) {
  const seg = 4
  const gap = 4
  let cursor = y
  while (cursor < y + h) {
    const len = Math.min(seg, y + h - cursor)
    fillRect(ctx, x, cursor, 1, len, C.divider, alpha)
    cursor += seg + gap
  }
}

/** 荧光笔条：压在文字下半部 */
function marker(ctx, x, y, size, text) {
  // 估宽 + 2pt 余量：不同字体宽度有出入，宁可轻微超出，也不要露出半截没划到
  const bandY = y + size * 0.55
  const w = textWidth(text, size) + 2
  fillRect(ctx, x - 1, bandY, w, 10, C.marker, 1)
}

/**
 * 平台判断。
 * macOS 的桌面小组件由系统画一层「液态玻璃」容器背景，如果我们也铺满一块不透明的纸，
 * 那层玻璃就被整个盖住了 —— 桌面上一块死板的卡片，和系统格格不入（2026-12-22 反馈）。
 * 所以 Mac 上画布留透明：纸底交给系统，只画卡片和文字。
 */
const IS_MAC = (() => {
  try { return String(Device.systemName()).toLowerCase().indexOf("mac") >= 0 } catch (e) { return false }
})()

// Mac 上纸底留 72% 不透明：系统那层玻璃能透上来，看着像块真的纸贴在玻璃上；
// iOS 上仍然 100% 不透明，保持手账纸的实感。
const PAPER_ALPHA = IS_MAC ? 0.72 : 1

function newCanvas(w, h) {
  const ctx = new DrawContext()
  ctx.size = new Size(w * K, h * K)
  ctx.opaque = !IS_MAC                   // Mac 上要透明，玻璃才能透上来
  ctx.respectScreenScale = true
  ctx.setFillColor(col(C.paper, PAPER_ALPHA))
  ctx.fillRect(new Rect(0, 0, w * K, h * K))
  return ctx
}

/**
 * 把画好的图铺满组件。
 *
 * 只用 backgroundImage：Scriptable 会把它按组件真实尺寸拉满（每台设备 378/364/338 都不同）。
 * 千万不要用 addImage + resizable —— 实测那条路不会拉伸，图按 338pt 原尺寸摆在左上角，
 * 右边空出一截、上下还居中，排版看上去全乱（2026-12-22 真机踩过）。
 * 也不要设 backgroundColor / backgroundGradient，它们会盖住图片，组件变一片空白。
 */
function attach(widget, ctx) {
  const img = ctx.getImage()
  try {
    widget.backgroundImage = img
  } catch (e) {
    const fallback = widget.addImage(img)
    try { fallback.resizable = true } catch (_) { /* 忽略 */ }
  }
  return widget
}

function money(n) {
  const v = Number(n || 0)
  const s = v.toFixed(Math.abs(v % 1) < 0.005 ? 0 : 2)
  const parts = s.split(".")
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return parts.join(".")
}

/* 上次成功的数据缓存到本地文件：
 * 一次网络抖动不该让组件变成一张报错图（WidgetKit 会把这张图缓存 15~30 分钟）。
 * 拉不到就用上次的数据画，最多只是数字旧一点，不会变红。 */
const FM = FileManager.local()
const CACHE = FM.joinPath(FM.libraryDirectory(), "youji-widget-cache.json")

function readCache() {
  try {
    if (FM.fileExists(CACHE)) return JSON.parse(FM.readString(CACHE))
  } catch (e) { /* 忽略 */ }
  return null
}

function writeCache(raw) {
  try { FM.writeString(CACHE, raw) } catch (e) { /* 忽略 */ }
}

/* 访问地址：
 * macOS 上必须优先走 127.0.0.1 —— 这台 Mac 自己就在 tailnet 里，
 * mac-mini.xxx.ts.net 会被解析成 100.x 内网 IP，而 macOS 的「本地网络」权限
 * 会挡住没被授权的 App（Scriptable 就是这样连不上的）。回环地址不受这个限制。
 * iPhone 上 127.0.0.1 是手机自己，连不上，直接走公网。 */
async function fetchData() {
  /* 访问地址：
   * macOS 上必须优先走 127.0.0.1 —— 这台 Mac 自己就在 tailnet 里，
   * mac-mini.xxx.ts.net 会被解析成 100.x 内网 IP，而 macOS 的「本地网络」权限
   * 会挡住没被授权的 App（Scriptable 就是这样连不上的）。回环地址不受这个限制。
   * iPhone 上 127.0.0.1 是手机自己，连不上，所以直接走公网。 */
  const bases = IS_MAC ? ["http://127.0.0.1:8787", BASE] : [BASE]

  let raw = null
  let status = 0

  for (let i = 0; i < bases.length; i++) {
    const req = new Request(`${bases[i]}/api/widget?token=${encodeURIComponent(TOKEN)}`)
    req.timeoutInterval = 15
    req.headers = { "Accept": "application/json" }
    try {
      const text = await req.loadString()
      const code = (req.response && req.response.statusCode) || 0
      if (code === 200) {
        raw = text
        status = 200
        break
      }
      status = code
    } catch (e) {
      /* 这个地址不通，试下一个 */
    }
  }

  if (raw === null) {
    const cached = readCache()
    if (cached) return cached
    const err = new Error("NET")
    err.kind = status === 401 ? "TOKEN" : "NET"
    throw err
  }

  try {
    const data = JSON.parse(raw)
    if (data && data.ok) writeCache(raw)
    return data
  } catch (e) {
    const cached = readCache()
    if (cached) return cached
    const err = new Error("BAD")
    err.kind = "BAD"
    throw err
  }
}

/* ================================================================ 小号 V5 */

function buildSmall(d) {
  const P = L.small
  const W = P.w
  const ctx = newCanvas(W, P.h)
  const hero = d.hero || {}

  const M = L.margin
  const inner = W - M * 2
  drawText(ctx, "●", M, P.topY + 2, 7, C.orange, true)
  drawText(ctx, hero.empty ? "今天" : "接下来", M + 11, P.topY, 10, C.ink4)
  if (d.week) drawTextRight(ctx, "第 " + d.week + " 周", W - M, P.topY, 10, C.ink4)

  const heroSize = hero.empty ? P.emptySize : P.heroSize
  const heroText = ellipsis(hero.label || "", inner, heroSize)
  marker(ctx, M, P.heroY, heroSize, heroText)
  drawText(ctx, heroText, M, P.heroY, heroSize, C.ink, true)

  drawText(ctx, ellipsis(hero.name || "", inner, 12), M, P.nameY, 12, C.ink2)
  if (hero.meta) drawText(ctx, ellipsis(hero.meta, inner, 10), M, P.metaY, 10, C.orange)

  const foot = hero.empty
    ? (d.todayLeftCount ? "还剩 " + d.todayLeftCount + " 节课" : "今天课都上完了")
    : "今天还剩 " + (d.todayLeftCount || 0) + " 节"
  drawText(ctx, foot, M, P.footY, 9, C.ink4)

  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}

/* ================================================================ 中号 M1 */

function buildMedium(d) {
  const P = L.medium
  const M = L.margin
  const W = P.w
  const H = P.h
  const ctx = newCanvas(W, H)
  const hero = d.hero || {}

  drawText(ctx, "●", M, P.topY + 2, 7, C.orange, true)
  drawText(ctx, hero.empty ? "今天" : "接下来", M + 11, P.topY, 10, C.ink4)
  if (d.week) drawTextRight(ctx, "第 " + d.week + " 周", W - M, P.topY, 10, C.ink4)

  // 左卡：16..192，右边留 8pt 给虚线，再接蜜桃卡 200..322
  fillRound(ctx, P.leftX, P.cardY, P.leftW, P.cardH, L.radius, C.mint)
  const lx = P.leftX + L.pad                       // 27
  const lw = P.leftW - L.pad * 2                   // 154

  const heroSize = hero.empty ? P.emptySize : P.heroSize
  const heroText = ellipsis(hero.label || "", lw, heroSize)
  marker(ctx, lx, P.heroY, heroSize, heroText)
  drawText(ctx, heroText, lx, P.heroY, heroSize, C.ink, true)
  drawText(ctx, ellipsis(hero.name || "", lw, 12), lx, P.nameY, 12, C.ink2)
  if (hero.meta) drawText(ctx, ellipsis(hero.meta, lw, 10), lx, P.metaY, 10, C.orange)

  // 虚线：落在 8pt 空隙正中
  dashedV(ctx, P.divX, P.cardY + 6, P.cardH - 12, 0.28)

  // 右卡：钱
  fillRound(ctx, P.rightX, P.cardY, P.rightW, P.cardH, L.radius, C.peach)
  const rx = P.rightX + L.pad                      // 211
  const rw = P.rightW - L.pad * 2                  // 100
  drawText(ctx, "可花剩", rx, P.moneyLabelY, 9, C.ink4)
  drawText(ctx, ellipsis("¥" + money(d.money && d.money.left), rw, 19), rx, P.moneyY, 19, C.orange, true)
  drawText(ctx, ellipsis("本月 ¥" + money(d.money && d.money.monthSpent), rw, 9), rx, P.moneyFootY, 9, C.ink4)

  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}

/* ================================================================ 大号 L1 */

function buildLarge(d) {
  const P = L.large
  const M = L.margin
  const W = P.w
  const H = P.h
  const ctx = newCanvas(W, H)
  const hero = d.hero || {}
  const contentW = W - M * 2                       // 306
  const right = W - M - L.pad                      // 311，右对齐基准

  drawText(ctx, "●", M, P.topY + 2, 7, C.orange, true)
  drawText(ctx, hero.empty ? "今天" : "接下来", M + 11, P.topY, 10, C.ink4)
  if (d.week) drawTextRight(ctx, "第 " + d.week + " 周", W - M, P.topY, 10, C.ink4)

  // ---- 卡片 A：下一件事 + 可花剩 ----
  fillRound(ctx, M, P.aY, contentW, P.aH, L.radius, C.mint)
  const lx = M + L.pad
  drawText(ctx, hero.empty ? "今天" : "下一件事", lx, P.labelY, 9, C.ink4)

  const heroSize = hero.empty ? P.emptySize : P.heroSize
  const heroText = ellipsis(hero.label || "", 160, heroSize)
  marker(ctx, lx, P.heroY, heroSize, heroText)
  drawText(ctx, heroText, lx, P.heroY, heroSize, C.ink, true)
  drawText(ctx, ellipsis(hero.name || "", 160, 12), lx, P.nameY, 12, C.ink2)
  if (hero.meta) drawText(ctx, ellipsis(hero.meta, 160, 10), lx, P.metaY, 10, C.orange)

  dashedV(ctx, P.divX, P.aY + 6, P.aH - 12, 0.28)

  drawTextRight(ctx, "可花剩", right, P.moneyLabelY, 9, C.ink4)
  drawTextRight(ctx, "¥" + money(d.money && d.money.left), right, P.moneyY, 19, C.orange)
  drawTextRight(ctx, "本月 ¥" + money(d.money && d.money.monthSpent), right, P.moneyFootY, 9, C.ink4)

  // ---- 卡片 B：本周课程 ----
  fillRound(ctx, M, P.bY, contentW, P.bH, L.radius, C.slip)
  fillRect(ctx, lx, P.titleY + 1, 3, 10, C.orange)
  drawText(ctx, "本周课程", lx + 7, P.titleY, 9, C.ink4)

  const total = d.weekTotal || 0
  const shown = (d.courses || []).length
  const countText = total > shown ? shown + " 节 · 还有 " + (total - shown) : total + " 节"
  drawTextRight(ctx, countText, right, P.titleY, 9, C.ink4)

  const rows = (d.courses || []).slice(0, P.maxRows)
  const depthColor = [C.d0, C.d1, C.d2, C.d3]
  rows.forEach((r, i) => {
    const y = P.rowY + i * P.rowH
    const mid = y + (P.rowH - 9) / 2 - 1
    drawText(ctx, r.day, lx, mid + 1, 9, depthColor[Math.max(0, Math.min(3, r.depth || 0))])
    drawText(ctx, r.time, lx + 32, mid + 1, 9.5, r.past ? C.d3 : C.ink4)
    const nameColor = r.past ? C.ink4 : (r.now ? C.orange : C.ink)
    drawText(ctx, ellipsis(r.name, 150, 11), lx + 68, mid, 11, nameColor)
    if (r.location) drawTextRight(ctx, ellipsis(r.location, 66, 9), right, mid + 1, 9, C.ink4)
  })

  if (rows.length === 0) drawText(ctx, "这周没有课了", lx, P.rowY, 11, C.ink4)

  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}

/* ================================================================ 分发 */

/* ================================================================ 超大 XXL */

function hexToRgb(hex) {
  const h = String(hex).replace("#", "")
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** DrawContext 没有渐变，用横向条带模拟（24 条，肉眼看不出来） */
function vGradient(ctx, x, y, w, h, c1, c2, steps) {
  steps = steps || 24
  const a = hexToRgb(c1)
  const b = hexToRgb(c2)
  const band = h / steps
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1)
    const rgb = a.map((v, k) => Math.round(v + (b[k] - v) * t))
    const hex = "#" + rgb.map(v => ("0" + v.toString(16)).slice(-2)).join("")
    fillRect(ctx, x, y + i * band, w, band + 0.6, hex, 1)
  }
}

function fillEllipse(ctx, cx, cy, rx, ry, color, alpha) {
  ctx.setFillColor(col(color, alpha == null ? 1 : alpha))
  ctx.fillEllipse(new Rect((cx - rx) * K, (cy - ry) * K, rx * 2 * K, ry * 2 * K))
}

function strokeEllipse(ctx, cx, cy, rx, ry, color, alpha, width) {
  const p = new Path()
  p.addEllipse(new Rect((cx - rx) * K, (cy - ry) * K, rx * 2 * K, ry * 2 * K))
  strokeP(ctx, p, color, alpha, width)
}

function strokeP(ctx, p, color, alpha, width) {
  ctx.addPath(p)
  ctx.setStrokeColor(col(color, alpha == null ? 1 : alpha))
  ctx.setLineWidth(width * K)
  ctx.strokePath()
}

/** 一张纸：米白 + 发丝边（Mac 上透一点，让系统玻璃上来） */
function pageSheet(ctx, x, y, w, h) {
  const p = new Path()
  p.addRoundedRect(new Rect(x * K, y * K, w * K, h * K), 10 * K, 10 * K)
  ctx.addPath(p)
  ctx.setFillColor(col("#fdfbf6", IS_MAC ? 0.78 : 1))
  ctx.fillPath()
  const q = new Path()
  q.addRoundedRect(new Rect(x * K, y * K, w * K, h * K), 10 * K, 10 * K)
  strokeP(ctx, q, "#3f5149", 0.22, 0.5)
}

/**
 * 打孔：四层——加强圈 / 孔洞 / 内阴影 / 下缘反光弧。
 * 反光弧那一道是纸的厚度，少了孔就变成一块深色圆点。
 */
function drawHole(ctx, cx, cy, r) {
  fillEllipse(ctx, cx, cy, r + 1.0, r + 1.0, "#fdfcf8", 1)
  strokeEllipse(ctx, cx, cy, r + 1.0, r + 1.0, C.ink, 0.30, 0.55)
  fillEllipse(ctx, cx, cy, r, r, "#a89f8e", 1)
  fillEllipse(ctx, cx - 0.6, cy - 0.8, Math.max(0.6, r - 1.0), Math.max(0.6, r - 1.0), "#cfc7b7", 1)
  const arc = new Path()
  arc.move(new Point((cx - r + 0.5) * K, (cy + 1.5) * K))
  arc.addQuadCurve(new Point((cx + r - 0.5) * K, (cy + 1.5) * K),
                          new Point(cx * K, (cy + r * 1.35) * K))
  strokeP(ctx, arc, "#fdfcf8", 0.9, 0.9)
  strokeEllipse(ctx, cx, cy, r, r, C.ink, 0.35, 0.55)
}

/** 活页环：三层描边（管身 / 暗边 / 高光），不用投影 */
function drawRing(ctx, lx, rx, y, arc) {
  function pathAt(dx, dy) {
    const p = new Path()
    p.move(new Point((lx + dx) * K, (y + dy) * K))
    p.addCurve(new Point((rx + dx) * K, (y + dy) * K),
                      new Point((lx + dx) * K, (y - arc + dy) * K),
                      new Point((rx + dx) * K, (y - arc + dy) * K))
    return p
  }
  strokeP(ctx, pathAt(0, 0), "#b7ae9d", 1, 3.2)
  strokeP(ctx, pathAt(0.45, 0.55), C.ink, 0.45, 1.12)
  strokeP(ctx, pathAt(-0.35, -0.45), "#fdfcf8", 0.95, 0.96)
}

/** "10:05" → 10.083（小时，小数） */
function hm(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim())
  if (!m) return null
  return Number(m[1]) + Number(m[2]) / 60
}

function buildExtraLarge(d) {
  const P = L.xxl
  const M = L.margin
  const W = P.w
  const H = P.h
  const ctx = newCanvas(W, H)

  // ---- 薄荷底 ----
  vGradient(ctx, 0, 0, W, H, "#e9f1ea", "#d3e3d8", 28)

  // ---- 两页纸 + 红线 ----
  pageSheet(ctx, P.pageLX, P.pageY, P.pageLW, P.pageH)
  pageSheet(ctx, P.pageRX, P.pageY, P.pageRW, P.pageH)
  fillRect(ctx, P.ruleL, P.pageY + 2, 1, P.pageH - 4, C.orange, 0.55)
  fillRect(ctx, P.ruleR, P.pageY + 2, 1, P.pageH - 4, C.orange, 0.55)

  // ---- 左页：待办 ----
  const lx = P.leftX + L.pad                       // 27
  const lw = P.leftW - L.pad * 2                   // 176
  const lRight = P.leftX + P.leftW - L.pad         // 203
  fillRound(ctx, P.leftX, P.todoY, P.leftW, P.todoH, L.radius, C.butter)

  fillRect(ctx, lx, P.todoY + L.pad + 1, 3, 10, C.orange)
  drawText(ctx, "待办", lx + 7, P.todoY + L.pad, 9, C.ink4)

  const todos = d.todos || []
  drawTextRight(ctx, (d.todoTotal != null ? d.todoTotal : todos.length) + " 件",
                lRight, P.todoY + L.pad, 9, C.ink4)

  const rowY0 = P.todoY + L.pad + 13
  if (todos.length === 0) {
    drawText(ctx, "今天没事", lx, rowY0 + 12, 11, C.ink4)
  } else {
    todos.slice(0, P.todoMax).forEach((t, i) => {
      const y = rowY0 + i * P.todoRowH
      const ty = y + (P.todoRowH - 11 * 1.2) / 2 - 1
      if (i > 0) fillRect(ctx, lx, y, lw, 1, "#78694f", 0.14)
      drawText(ctx, "○", lx, ty + 1, 9, C.ink4)
      // 截止标签先占位，标题剩下的宽度才用来画，避免两段文字撞在一起
      const dueW = t.dueLabel ? textWidth(t.dueLabel, 9) : 0
      const titleW = lw - 11 - (dueW ? dueW + 8 : 0)
      drawText(ctx, ellipsis(t.title || "", titleW, 11), lx + 11, ty, 11, C.ink)
      if (t.dueLabel) {
        const urgent = /逾期|今天/.test(t.dueLabel)
        drawTextRight(ctx, t.dueLabel, lRight, ty + 1, 9, urgent ? C.orange : C.ink4)
      }
    })
  }

  // ---- 左页：余额 ----
  fillRound(ctx, P.leftX, P.balY, P.leftW, P.balH, L.radius, C.peach)
  const by = P.balY + L.pad                         // 230
  drawText(ctx, "可花剩", lx, by, 9, C.ink4)
  drawText(ctx, ellipsis("¥" + money(d.money && d.money.left), lw, 19), lx, by + 11, 19, C.orange, true)
  const subY = P.balY + P.balH - L.pad - 9 * 1.2 - 2
  drawText(ctx, "本月 ¥" + money(d.money && d.money.monthSpent), lx, subY, 9, C.ink4)
  drawTextRight(ctx, "今日 ¥" + money(d.money && d.money.todaySpent), lRight, subY, 9, C.ink4)

  // ---- 右页：课表 ----
  drawText(ctx, "本周课表", P.col2X + 7, P.secY, 9, C.ink4)
  fillRect(ctx, P.col2X, P.secY + 1, 3, 10, C.orange)
  const gridData = d.grid || []
  drawTextRight(ctx, (d.weekTotal || 0) + " 节", P.col2X + P.col2W, P.secY, 9, C.ink4)

  // 日名
  const DOW = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
  const DEPTH = [C.d0, C.d0, C.d1, C.d2, C.d3, C.d3, C.d3]
  const todayDow = d.weekday ? DOW.indexOf(d.weekday) : -1
  for (let i = 0; i < 7; i++) {
    const cx = P.tlX + i * P.tlColW + P.tlColW / 2
    const tw = textWidth(DOW[i], 9)
    const color = i === todayDow ? C.ink : DEPTH[i]
    drawText(ctx, DOW[i], cx - tw / 2, P.dayY, 9, color)
  }

  // 网格线：整点实线、半点浅线、每天竖线
  const tlRight = P.col2X + P.col2W
  const tlBottom = P.tlTop + 12 * P.tlPxH                 // 328
  for (let h = 0; h <= 12; h++) {
    const y = P.tlTop + h * P.tlPxH
    fillRect(ctx, P.tlX, y, tlRight - P.tlX, 1, "#5a5042", 0.20)
    if (h < 12) fillRect(ctx, P.tlX, y + P.tlPxH / 2, tlRight - P.tlX, 1, "#5a5042", 0.09)
  }
  for (let i = 1; i < 7; i++) {
    fillRect(ctx, P.tlX + i * P.tlColW, P.tlTop, 1, tlBottom - P.tlTop, "#5a5042", 0.13)
  }
  // 小时标签
  for (let h = 0; h <= 12; h++) {
    const line = P.tlTop + h * P.tlPxH
    // 最后一个标签要放在线上面，否则会压出内容区底部
    const y = h === 12 ? line - 7 * 1.2 - 2 : line - 4.2
    drawTextRight(ctx, ("0" + (8 + h)).slice(-2) + ":00", P.tlX - 4, y, 7, C.ink4)
  }

  // 事件块
  gridData.forEach(c => {
    const dow = Number(c.dow || 0)
    const s = hm(c.start)
    const e = hm(c.end)
    if (dow < 1 || dow > 7 || s == null || e == null) return
    if (s < 8 || s >= 20) return
    const x = P.tlX + (dow - 1) * P.tlColW + 2
    const top = P.tlTop + (s - 8) * P.tlPxH
    const h = Math.max(P.evMinH, (e - s) * P.tlPxH - 2)
    const now = !!c.now
    fillRound(ctx, x, top, P.tlColW - 5, h, 4, now ? C.marker : C.mint, now ? 0.9 : 0.95)
    fillRect(ctx, x, top, 2, h, now ? C.orange : "#7fa892", 1)
    drawText(ctx, c.start, x + 5, top + 2.5, 7, C.ink4)
    const nameW = P.tlColW - 11
    const lines = wrap2(c.name || "", nameW, 9)
    drawText(ctx, lines[0], x + 5, top + 11, 9, now ? C.ink : C.ink2)
    if (lines[1] && h >= 30) drawText(ctx, lines[1], x + 5, top + 21, 9, now ? C.ink : C.ink2)
  })

  // 当前时间线
  const nowHm = hm(d.nowTime)
  if (nowHm != null && nowHm >= 8 && nowHm <= 20) {
    const y = P.tlTop + (nowHm - 8) * P.tlPxH
    fillRect(ctx, P.tlX - 4, y, tlRight - P.tlX + 4, 1.5, C.orange, 1)
    fillEllipse(ctx, P.tlX - 4, y + 0.75, 3.5, 3.5, C.orange, 1)
  }

  // ---- 装订：孔 + 环（画在最上层，压住红线）----
  for (let i = 0; i < P.holeN; i++) {
    const y = P.holeY1 + i * P.holeStep
    drawHole(ctx, P.holeLX, y, P.holeR)
    drawHole(ctx, P.holeRX, y, P.holeR)
    drawRing(ctx, P.holeLX, P.holeRX, y, P.ringArc)
  }

  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}


/* ================================================================ 超大竖排 XXL-TALL */

/** 旋转的矩形（和纸胶带用），不用 canvas transform，直接算四个角 */
function skewRect(ctx, x, y, w, h, deg, color, alpha) {
  const r = deg * Math.PI / 180
  const cos = Math.cos(r), sin = Math.sin(r)
  const cx = x + w / 2, cy = y + h / 2
  const pts = [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([dx, dy]) =>
    new Point((cx + dx*cos - dy*sin) * K, (cy + dx*sin + dy*cos) * K))
  const p = new Path()
  p.move(pts[0])
  for (let i = 1; i < 4; i++) p.addLine(pts[i])
  p.addLine(pts[0])
  ctx.addPath(p)
  ctx.setFillColor(col(color, alpha == null ? 1 : alpha))
  ctx.fillPath()
}

/** 和纸胶带：斜贴的纸条 + 竖条纹 */
function tape(ctx, x, y, w, h, deg, color) {
  skewRect(ctx, x, y, w, h, deg, color, 0.82)
  const r = deg * Math.PI / 180
  const cos = Math.cos(r), sin = Math.sin(r)
  for (let i = 0; i < w; i += 9) {
    const p = new Path()
    const x1 = x + i, y1 = y, x2 = x + i, y2 = y + h
    const cx = x + w / 2, cy = y + h / 2
    const ax = cx + (x1 - cx) * cos - (y1 - cy) * sin
    const ay = cy + (x1 - cx) * sin + (y1 - cy) * cos
    const bx = cx + (x2 - cx) * cos - (y2 - cy) * sin
    const by = cy + (x2 - cx) * sin + (y2 - cy) * cos
    p.move(new Point(ax * K, ay * K))
    p.addLine(new Point(bx * K, by * K))
    strokeP(ctx, p, "#ffffff", 0.22, 3)
  }
}

/** 水平点线（缝线） */
function dashedH(ctx, x, y, w, alpha) {
  const seg = 4, gap = 4
  let cursor = x
  while (cursor < x + w) {
    const len = Math.min(seg, x + w - cursor)
    fillRect(ctx, cursor, y, len, 1, C.ink, alpha)
    cursor += seg + gap
  }
}

function buildExtraLargeTall(d) { return buildTall(d, L.xxlTall) }
function buildExtraLargePhone(d) { return buildTall(d, L.xxlPhone) }

/** 竖版通用：手机 338×507 和 iPad 344×704 共用同一套画法，只有 L 里的数字不同 */
function buildTall(d, P) {
  const W = P.w
  const H = P.h
  const ctx = newCanvas(W, H)

  // ---- 薄荷底 ----
  vGradient(ctx, 0, 0, W, H, "#e9f1ea", "#d3e3d8", 30)

  // ---- 纸卡 ----
  const sp = new Path()
  sp.addRoundedRect(new Rect(P.sheetX * K, P.sheetY * K, P.sheetW * K, P.sheetH * K), 12 * K, 12 * K)
  ctx.addPath(sp)
  ctx.setFillColor(col("#fdfbf6", IS_MAC ? 0.9 : 1))
  ctx.fillPath()
  const sp2 = new Path()
  sp2.addRoundedRect(new Rect(P.sheetX * K, P.sheetY * K, P.sheetW * K, P.sheetH * K), 12 * K, 12 * K)
  strokeP(ctx, sp2, "#3f5149", 0.18, 0.5)

  // ---- 和纸胶带 ----
  tape(ctx, 6, 2, P.tapeW, P.tapeH, -3.2, "#f8dc4c")
  tape(ctx, W - P.tapeRW - 4, 8, P.tapeRW, P.tapeH, 2.6, "#f1ddd5")

  // ---- 标题 ----
  const BX = P.bodyX
  const BR = P.bodyX + P.bodyW            // 317
  const duo = d.duo || {}
  const todayInfo = duo.today || {}
  const tomInfo = duo.tomorrow || {}

  const heroLabel = "今天"
  marker(ctx, BX, P.hdY, 11, heroLabel)
  drawText(ctx, heroLabel, BX, P.hdY, 11, C.ink)
  drawText(ctx, (d.date || "").slice(5).replace("-", "月") + "日", BX + 34, P.hdY + 1, 9, C.ink4)
  if (d.week) drawTextRight(ctx, "第 " + d.week + " 周", BR, P.hdY + 1, 9, C.ink4)

  // ---- 缝线 ----
  dashedH(ctx, BX, P.stitchY, P.bodyW, 0.34)

  // ---- 双日时间线 ----
  drawDayColumn(ctx, P, BX, duo.today || {}, true)
  drawDayColumn(ctx, P, P.col2X, duo.tomorrow || {}, false)

  // 中间虚线书脊
  dashedV(ctx, P.spineX, P.spineTop, P.spineH, 0.28)

  // 现在线（只画在左列）
  const nowHm = hm(d.nowTime)
  if (nowHm != null && nowHm >= 8 && nowHm <= 20) {
    const y = P.plotY + (nowHm - 8) * P.pxh
    fillRect(ctx, BX + P.gutter, y, P.colW - P.gutter, 1.5, C.orange, 1)
    fillEllipse(ctx, BX + P.gutter, y + 0.75, 3.5, 3.5, C.orange, 1)
  }

  // ---- 待办卡 ----
  fillRound(ctx, BX, P.todoY, P.bodyW, P.todoH, L.radius, C.butter)
  const lx = BX + L.pad                        // 38
  const lRight = BX + P.bodyW - L.pad          // 306
  fillRect(ctx, lx, P.todoY + L.pad + 1, 3, 10, C.orange)
  drawText(ctx, "待办", lx + 7, P.todoY + L.pad, 9, C.ink4)
  const todos = d.todos || []
  drawTextRight(ctx, (d.todoTotal != null ? d.todoTotal : todos.length) + " 件",
                lRight, P.todoY + L.pad, 9, C.ink4)

  const rowY0 = P.todoY + L.pad + 13
  if (todos.length === 0) {
    drawText(ctx, "今天没事", lx, rowY0 + 12, 11, C.ink4)
  } else {
    todos.slice(0, P.todoMax).forEach((t, i) => {
      const y = rowY0 + i * P.todoRowH
      const ty = y + (P.todoRowH - 11 * 1.2) / 2 - 1
      if (i > 0) fillRect(ctx, lx, y, P.bodyW - L.pad * 2, 1, "#78694f", 0.22)
      drawText(ctx, "○", lx, ty + 1, 9, C.ink4)
      const dueW = t.dueLabel ? textWidth(t.dueLabel, 9) : 0
      const titleW = P.bodyW - L.pad * 2 - 11 - (dueW ? dueW + 8 : 0)
      drawText(ctx, ellipsis(t.title || "", titleW, 11), lx + 11, ty, 11, C.ink)
      if (t.dueLabel) {
        const urgent = /逾期|今天/.test(t.dueLabel)
        drawTextRight(ctx, t.dueLabel, lRight, ty + 1, 9, urgent ? C.orange : C.ink4)
      }
    })
  }
  // 折角
  const foldSize = 28
  const fx = BX + P.bodyW - foldSize
  const fy = P.todoY + P.todoH - foldSize
  const fp = new Path()
  fp.move(new Point((fx + foldSize) * K, fy * K))
  fp.addLine(new Point((fx + foldSize) * K, (fy + foldSize) * K))
  fp.addLine(new Point(fx * K, (fy + foldSize) * K))
  fp.addLine(new Point((fx + foldSize) * K, fy * K))
  ctx.addPath(fp)
  ctx.setFillColor(col("#e6d9ae"))
  ctx.fillPath()
  // 折线：让三角看着是「翻起来」的
  const fl = new Path()
  fl.move(new Point((fx + foldSize) * K, fy * K))
  fl.addLine(new Point(fx * K, (fy + foldSize) * K))
  strokeP(ctx, fl, "#b9a877", 0.75, 0.8)

  // ---- 余额卡 ----
  fillRound(ctx, BX, P.balY, P.bodyW, P.balH, L.radius, C.peach)
  drawText(ctx, "可花剩", lx, P.balY + L.pad, 9, C.ink4)
  drawText(ctx, ellipsis("¥" + money(d.money && d.money.left), P.bodyW - L.pad * 2, 19),
           lx, P.balY + L.pad + 11, 19, C.orange, true)
  const subY = P.balY + P.balH - L.pad - 9 * 1.2 - 2
  drawTextRight(ctx, "今日 ¥" + money(d.money && d.money.todaySpent) +
                     " · 本月 ¥" + money(d.money && d.money.monthSpent), lRight, subY, 9, C.ink4)

  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}

/** 一天的列：列头 + 小时格 + 事件块 */
function drawDayColumn(ctx, P, x, info, isToday) {
  const chdText = isToday ? "今天" : "明天"
  drawText(ctx, chdText, x, P.chdY, 9, isToday ? C.ink : C.ink4)
  if (info.day) drawText(ctx, String(info.day), x + 22, P.chdY - 1, 11, isToday ? C.ink : C.ink2)

  const labRight = x + P.gutter - 4          // 刻度右对齐
  const plotX = x + P.gutter
  const plotW = P.colW - P.gutter

  // 整点 / 半点线
  for (let k = 0; k <= 12; k++) {
    const y = P.plotY + k * P.pxh
    fillRect(ctx, plotX, y, plotW, 1, "#5a5042", 0.22)
    if (k < 12) fillRect(ctx, plotX, y + P.pxh / 2, plotW, 1, "#5a5042", 0.09)
  }
  // 刻度每 2 小时一个
  for (let k = 0; k <= 6; k++) {
    const y = P.plotY + k * 2 * P.pxh - 4.2
    drawTextRight(ctx, ("0" + (8 + k * 2)).slice(-2), labRight, y, 7, C.ink4)
  }

  // 事件块
  ;(info.courses || []).forEach(c => {
    const s = hm(c.start), e = hm(c.end)
    if (s == null || e == null || s < 8 || s >= 20) return
    const top = P.plotY + (s - 8) * P.pxh
    const h = Math.max(18, (e - s) * P.pxh - 1.5)
    const ex = plotX + (P.evInset - P.gutter)      // 事件比格线右移 2
    const ew = plotW - (P.evInset - P.gutter)
    const now = !!c.now
    fillRound(ctx, ex, top, ew, h, 4, now ? C.marker : C.mint, now ? 0.9 : 0.95)
    fillRect(ctx, ex, top, 2, h, now ? C.orange : "#7fa892", 1)
    const nameW = ew - 10
    const lines = wrap2(c.name || "", nameW, 9)
    drawText(ctx, lines[0], ex + 6, top + 2.5, 9, now ? C.ink : C.ink2)
    if (h >= 22 && c.start) drawText(ctx, c.start + "–" + (c.end || ""), ex + 6, top + 13.5, 7, C.ink4)
  })
}


/* 调试画面：参数填 debug 时，把组件真实信息印在上面 */
function buildDebug() {
  const ctx = newCanvas(338, 507)
  fillRect(ctx, 0, 0, 338, 507, "#ffffff", 1)
  const read = (fn, dft) => { try { const v = fn(); return v === undefined ? dft : String(v) } catch (e) { return "err:" + e.message } }
  const lines = [
    "family = " + read(() => config.widgetFamily, "undefined"),
    "isPhone = " + read(() => Device.isPhone(), "n/a"),
    "screen = " + read(() => Device.screenWidth(), "?") + " × " + read(() => Device.screenHeight(), "?"),
    "param = " + String((args.widgetParameter || "") || "(空)"),
    "build = " + BUILD_TAG,
    "k = " + K + " / mac = " + IS_MAC,
  ]
  lines.forEach((t, i) => {
    drawText(ctx, t, 14, 18 + i * 26, 13, "#111")
  })
  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  return attach(w, ctx)
}

function buildError(msg) {
  const w = new ListWidget()
  w.backgroundColor = col(C.paper)
  w.setPadding(14, 14, 14, 14)
  const a = w.addText("友记")
  a.font = Font.boldSystemFont(13)
  a.textColor = col(C.ink)
  w.addSpacer(3)
  const b = w.addText(msg)
  b.font = Font.systemFont(9)
  b.textColor = col(C.orange)
  b.lineLimit = 3
  return w
}

const family = config.widgetFamily || "medium"
let widget
let stage = "启动"
try {
  stage = "拉数据"
  const data = await fetchData()
  stage = "检查数据"
  if (!data || data.ok === false) throw new Error("ok=" + (data && data.ok))
  const _param = String((args.widgetParameter || "") || "").toLowerCase()
  if (_param === "debug") {
    widget = buildDebug()
    widget.refreshAfterDate = new Date(Date.now() + 60 * 1000)
    widget.url = BASE
    if (config.runsInWidget) Script.setWidget(widget)
    Script.complete()
  }
  stage = "画 " + family
  if (family === "small") widget = buildSmall(data)
  else if (family === "large") widget = buildLarge(data)
  else if (family === "extraLarge" || family === "extra_large" || family === "extraLargePortrait") {
    /* iOS 27 起 4:6 竖版报的是 extraLargePortrait，不是 extraLarge
     * （Apple 文档：extraLarge 只在 iPad，extraLargePortrait 从 iOS/iPadOS 27 才有）
     * 手机 4:6 = 338×507，iPad 竖屏 = 344×704，两个尺寸画法一样、数字不同。 */
    const param = String((args.widgetParameter || "") || "").toLowerCase()
    let phone = false
    try { phone = Device.isPhone() } catch (e) { try { phone = Device.screenWidth() < 600 } catch (e2) { phone = false } }
    const tallVariant = () => (phone ? buildExtraLargePhone(data) : buildExtraLargeTall(data))
    if (param === "wide") widget = buildExtraLarge(data)
    else if (param === "tall") widget = tallVariant()
    else if (family === "extraLargePortrait") widget = tallVariant()
    else widget = buildExtraLarge(data)          // extraLarge 只在 iPad，是横版 704×344
  }
  else widget = buildMedium(data)
  widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000)
  widget.url = BASE
} catch (e) {
  const kind = (e && e.kind) || ""
  if (kind === "TOKEN") {
    widget = buildError("令牌失效了\n去友记设置里重新复制脚本")
  } else if (kind === "NET") {
    widget = buildError("连不上友记\n检查网络，或电脑上的服务没开")
  } else {
    // 把出错阶段和原始信息印出来，省得抓瞎
    const detail = String((e && e.message) || e || "未知").slice(0, 60)
    widget = buildError("出错于：" + stage + "\n" + detail)
  }
}

if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  if (family === "large" || family === "extraLarge") await widget.presentLarge()
  else if (family === "small") await widget.presentSmall()
  else await widget.presentMedium()
}
Script.complete()
