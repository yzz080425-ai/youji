import SwiftUI

/// 按设计稿坐标绘制（`docs/widget-design/SPEC.md`）。
/// 设计稿是固定画布（小 158×158 / 中 338×158 / 大 338×338 / 超大 704×344 / 竖 338×507），
/// 实际尺寸由系统给，所以画完整体等比缩放。
/// 系统在「调暗 / 着色」外观下会把小组件当遮罩渲染：颜色被丢弃，只剩明暗。
/// 这时如果还铺一整块不透明的纸 + 卡片，整片亮度一样，用户看到的就是一张空白卡。
/// 打开这个开关后：不画任何色块，只画文字；颜色统一用 .primary，
/// 由系统按玻璃的明暗自动取黑或白（写死白色在浅色玻璃上等于隐身）。
var monoRender = false

enum Theme {
    static let paperTop = Color(red: 0.973, green: 0.961, blue: 0.933)   // #f8f5ee
    static let paperBot = Color(red: 0.925, green: 0.902, blue: 0.855)   // #ece6da
    static let paperWhite = Color(red: 0.992, green: 0.984, blue: 0.965) // #fdfbf6 比底纸更白
    static let mint     = Color(red: 0.882, green: 0.925, blue: 0.890)   // #e1ece3
    static let peach    = Color(red: 0.945, green: 0.867, blue: 0.835)   // #f1ddd5
    static let marker   = Color(red: 0.973, green: 0.863, blue: 0.298)   // #f8dc4c
    static let ink      = Color(red: 0.165, green: 0.141, blue: 0.125)   // #2a2420
    static let ink2     = Color(red: 0.290, green: 0.259, blue: 0.231)   // #4a423b
    static let ink3     = Color(red: 0.353, green: 0.333, blue: 0.306)   // #5a554e
    static let ink4     = Color(red: 0.557, green: 0.533, blue: 0.498)   // #8e887f
    static let orange   = Color(red: 0.875, green: 0.420, blue: 0.235)   // #df6b3c
    static let tape     = Color(red: 0.878, green: 0.827, blue: 0.733)   // 和纸胶带
    static let slip     = Color(red: 0.984, green: 0.973, blue: 0.945)   // #fbf8f1 卡片纸
    static let butter   = Color(red: 0.961, green: 0.925, blue: 0.796)   // #f5eccb 待办黄油
    static let sheet    = Color(red: 0.992, green: 0.984, blue: 0.965)   // #fdfbf6 纸面
    static let sageDeep = Color(red: 0.914, green: 0.945, blue: 0.918)   // #e9f1ea
    static let sage2    = Color(red: 0.827, green: 0.890, blue: 0.847)   // #d3e3d8
}

/// 调试：给每个模块画虚线框，用来看间距和圆角
enum DebugBox {
    #if WIDGET_DEBUG
    static let on = true
    #else
    static let on = false
    #endif

    static func stroke(_ ctx: inout GraphicsContext, _ r: CGRect, _ color: Color, radius: CGFloat = 0) {
        guard on else { return }
        let path = radius > 0
            ? Path(roundedRect: r, cornerRadius: radius, style: .continuous)
            : Path(r)
        ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 0.5, dash: [2, 1.5]))
    }
}

enum Design {
    static let small  = CGSize(width: 158, height: 158)
    static let medium = CGSize(width: 338, height: 158)
    static let large  = CGSize(width: 338, height: 338)
    static let wide   = CGSize(width: 704, height: 344)
    static let tallPhone = CGSize(width: 338, height: 507)
    static let tallPad   = CGSize(width: 344, height: 704)
}

// MARK: - 画笔

private func f(_ size: CGFloat) -> Font {
    .system(size: size, weight: .semibold)
}

private func cut(_ s: String, _ n: Int) -> String {
    s.count <= n ? s : String(s.prefix(n)) + "…"
}

/// 纸底：暖白渐变 + 一点纸纹
private func drawPaper(_ ctx: inout GraphicsContext, _ r: CGRect) {
    if monoRender { return }
    ctx.fill(Path(r), with: .linearGradient(
        Gradient(colors: [Theme.paperTop, Theme.paperBot]),
        startPoint: CGPoint(x: r.minX, y: r.minY),
        endPoint: CGPoint(x: r.maxX, y: r.maxY)
    ))
    // 细密横纹，模拟纸纤维
    var i = r.minY + 3
    while i < r.maxY {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: i))
        p.addLine(to: CGPoint(x: r.maxX, y: i))
        ctx.stroke(p, with: .color(Theme.ink.opacity(0.022)), lineWidth: 0.5)
        i += 4
    }
}

/// 卡片：歪一点点的圆角矩形
private func drawCard(_ ctx: inout GraphicsContext, rect: CGRect, fill: Color, radius: CGFloat = 12) {
    if monoRender {
        DebugBox.stroke(&ctx, rect, Color.white.opacity(0.35), radius: radius)
        return
    }
    let path = Path(roundedRect: rect, cornerRadius: radius, style: .continuous)
    var c = ctx
    c.addFilter(.shadow(color: Theme.ink.opacity(0.045), radius: 1.5, x: 0, y: 0.8))
    c.fill(path, with: .color(fill))
    DebugBox.stroke(&ctx, rect, Color(red: 0, green: 0.45, blue: 1).opacity(0.85), radius: radius)
}

/// 书页：外侧两角圆、贴着书脊的一侧是直角
private func pagePath(_ r: CGRect, radius: CGFloat, roundLeft: Bool) -> Path {
    var p = Path()
    let R = radius
    if roundLeft {
        p.move(to: CGPoint(x: r.maxX, y: r.minY))
        p.addLine(to: CGPoint(x: r.minX + R, y: r.minY))
        p.addArc(center: CGPoint(x: r.minX + R, y: r.minY + R), radius: R,
                 startAngle: .degrees(-90), endAngle: .degrees(180), clockwise: true)
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY - R))
        p.addArc(center: CGPoint(x: r.minX + R, y: r.maxY - R), radius: R,
                 startAngle: .degrees(180), endAngle: .degrees(90), clockwise: true)
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
    } else {
        p.move(to: CGPoint(x: r.minX, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX - R, y: r.minY))
        p.addArc(center: CGPoint(x: r.maxX - R, y: r.minY + R), radius: R,
                 startAngle: .degrees(-90), endAngle: .degrees(0), clockwise: false)
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY - R))
        p.addArc(center: CGPoint(x: r.maxX - R, y: r.maxY - R), radius: R,
                 startAngle: .degrees(0), endAngle: .degrees(90), clockwise: false)
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY))
    }
    p.closeSubpath()
    return p
}

/// 和纸胶带：斜贴 + 竖纹
private func drawTape(_ ctx: inout GraphicsContext, center: CGPoint, width: CGFloat, height: CGFloat, angle: Double, color: Color = Theme.tape) {
    if monoRender { return }
    var c = ctx
    c.translateBy(x: center.x, y: center.y)
    c.rotate(by: .degrees(angle))
    c.translateBy(x: -center.x, y: -center.y)
    let rect = CGRect(x: center.x - width / 2, y: center.y - height / 2, width: width, height: height)
    c.fill(Path(rect), with: .color(color.opacity(0.92)))
    // 竖纹
    var x = rect.minX + 2
    while x < rect.maxX {
        var p = Path()
        p.move(to: CGPoint(x: x, y: rect.minY))
        p.addLine(to: CGPoint(x: x, y: rect.maxY))
        c.stroke(p, with: .color(Theme.ink.opacity(0.05)), lineWidth: 0.7)
        x += 3
    }
}

/// 荧光笔：主笔 + 两笔叠加
private func drawMarker(_ ctx: inout GraphicsContext, rect: CGRect) {
    var c = ctx
    c.translateBy(x: rect.midX, y: rect.midY)
    c.rotate(by: .degrees(-0.7))
    c.translateBy(x: -rect.midX, y: -rect.midY)
    c.fill(Path(roundedRect: rect, cornerRadius: 1.5), with: .color(Theme.marker.opacity(0.94)))
    var r2 = rect.offsetBy(dx: 1.5, dy: -1.2)
    r2.size.width *= 0.98
    c.fill(Path(roundedRect: r2, cornerRadius: 1.5), with: .color(Theme.marker.opacity(0.42)))
    var r3 = rect.offsetBy(dx: -1.2, dy: 1.4)
    r3.size.width *= 0.96
    c.fill(Path(roundedRect: r3, cornerRadius: 1.5), with: .color(Theme.marker.opacity(0.30)))
}

/// 缝线
private func drawSewLine(_ ctx: inout GraphicsContext, from: CGPoint, to: CGPoint) {
    var p = Path()
    p.move(to: from)
    p.addLine(to: to)
    ctx.stroke(p, with: .color(Theme.ink.opacity(0.28)),
               style: StrokeStyle(lineWidth: 1, dash: [4, 4]))
}

private func text(_ ctx: inout GraphicsContext, _ s: String, at p: CGPoint,
                  size: CGFloat, color: Color, weight: Font.Weight = .regular, anchor: UnitPoint = .topLeading) {
    let w = textWidth(s, size)
    let h = size * 1.22
    let box: CGRect
    switch anchor {
    case .topTrailing: box = CGRect(x: p.x - w, y: p.y, width: w, height: h)
    case .center:      box = CGRect(x: p.x - w / 2, y: p.y - h / 2, width: w, height: h)
    default:           box = CGRect(x: p.x, y: p.y, width: w, height: h)
    }
    DebugBox.stroke(&ctx, box, Color(red: 0.85, green: 0, blue: 0.45).opacity(0.9))
    ctx.draw(
        Text(s).font(.system(size: size, weight: weight))
            // 遮罩模式用 .primary：系统会按玻璃明暗自动给黑/白，
            // 写死白色的话，浅色玻璃上就是白字白底，看起来完全空白
            .foregroundStyle(monoRender ? Color.primary : color),
        at: p, anchor: anchor
    )
}

// MARK: - 文字宽度估算（和 widget.js 的 textWidth 一致）

private func charWidth(_ c: Character) -> Double {
    if c.isASCII {
        if c.isLetter || c.isNumber { return 0.56 }
        if ":.·,，。-—".contains(c) { return 0.28 }
        return 0.5
    }
    return 1.0   // 汉字及全角
}

private func textWidth(_ s: String, _ size: CGFloat) -> CGFloat {
    CGFloat(s.reduce(0.0) { $0 + charWidth($1) }) * size
}

/// 按宽度截断，超了加省略号（对应 widget.js 的 ellipsis）
private func ell(_ s: String, _ maxW: CGFloat, _ size: CGFloat) -> String {
    if textWidth(s, size) <= maxW { return s }
    var out = ""
    for ch in s {
        if textWidth(out + String(ch) + "…", size) > maxW { break }
        out.append(ch)
    }
    return out + "…"
}

private func dayColor(_ label: String) -> Color {
    switch label {
    case "今天": return Theme.ink
    case "明天": return Color(red: 0.42, green: 0.39, blue: 0.35)   // #6b6458
    case "后天": return Theme.ink4
    default:     return Color(red: 0.66, green: 0.64, blue: 0.59)   // #a9a297
    }
}

/// 荧光笔：起点比文字左移 1pt，宽 = 估算字宽 + 2，高固定 10（widget.js 的做法）
private func marker(_ ctx: inout GraphicsContext, x: CGFloat, y: CGFloat, size: CGFloat, text t: String) {
    if monoRender { return }
    let bandY = y + size * 0.55
    let w = textWidth(t, size) + 2
    var c = ctx
    c.translateBy(x: x + w / 2, y: bandY + 5)
    c.rotate(by: .degrees(-0.6))
    c.translateBy(x: -(x + w / 2), y: -(bandY + 5))
    c.fill(Path(CGRect(x: x - 1, y: bandY, width: w, height: 10)), with: .color(Theme.marker.opacity(0.95)))
}

private func bullet(_ ctx: inout GraphicsContext, x: CGFloat, y: CGFloat) {
    text(&ctx, "●", at: CGPoint(x: x, y: y + 2), size: 7, color: Theme.orange, weight: .bold)
}

private func dashedV(_ ctx: inout GraphicsContext, x: CGFloat, y0: CGFloat, h: CGFloat) {
    var p = Path()
    p.move(to: CGPoint(x: x, y: y0))
    p.addLine(to: CGPoint(x: x, y: y0 + h))
    ctx.stroke(p, with: .color(Theme.ink.opacity(0.28)),
               style: StrokeStyle(lineWidth: 1, dash: [4, 4]))
}

// MARK: - 各尺寸（坐标逐条对应 web-app/public/widget.js）

enum Painter {

    /// 小号 · buildSmall
    static func small(_ ctx: inout GraphicsContext, _ snap: WidgetSnapshot?) {
        let hero = snap?.hero
        let empty = hero?.empty ?? true
        let label = ell(hero?.label ?? "", 126, empty ? 23 : 25)

        bullet(&ctx, x: 16, y: 16)
        text(&ctx, empty ? "今天" : "接下来", at: CGPoint(x: 27, y: 16), size: 10, color: Theme.ink4)
        if let w = snap?.week {
            text(&ctx, "第 \(w) 周", at: CGPoint(x: 142, y: 16), size: 10, color: Theme.ink4, anchor: .topTrailing)
        }

        let size: CGFloat = empty ? 23 : 25
        marker(&ctx, x: 16, y: 39, size: size, text: label)
        text(&ctx, label, at: CGPoint(x: 16, y: 39), size: size, color: Theme.ink, weight: .bold)

        text(&ctx, ell(hero?.name ?? "", 126, 12), at: CGPoint(x: 16, y: 73), size: 12, color: Theme.ink2)
        if let m = hero?.meta, !m.isEmpty {
            text(&ctx, ell(m, 126, 10), at: CGPoint(x: 16, y: 92), size: 10, color: Theme.orange)
        }

        let left = snap?.todayLeftCount ?? 0
        let foot: String
        if empty {
            foot = left > 0 ? "还剩 \(left) 节课" : "今天课都上完了"
        } else {
            foot = "今天还剩 \(left) 节"
        }
        text(&ctx, ell(foot, 126, 9), at: CGPoint(x: 16, y: 129), size: 9, color: Theme.ink4)
    }

    /// 中号 · buildMedium
    static func medium(_ ctx: inout GraphicsContext, _ snap: WidgetSnapshot?) {
        let hero = snap?.hero
        let empty = hero?.empty ?? true

        bullet(&ctx, x: 16, y: 16)
        text(&ctx, empty ? "今天" : "接下来", at: CGPoint(x: 27, y: 16), size: 10, color: Theme.ink4)
        if let w = snap?.week {
            text(&ctx, "第 \(w) 周", at: CGPoint(x: 322, y: 16), size: 10, color: Theme.ink4, anchor: .topTrailing)
        }

        // 左卡 16..192
        drawCard(&ctx, rect: CGRect(x: 16, y: 36, width: 176, height: 106), fill: Theme.mint)
        let size: CGFloat = empty ? 23 : 26
        let label = ell(hero?.label ?? "", 154, size)
        marker(&ctx, x: 27, y: 47, size: size, text: label)
        text(&ctx, label, at: CGPoint(x: 27, y: 47), size: size, color: Theme.ink, weight: .bold)
        text(&ctx, ell(hero?.name ?? "", 154, 12), at: CGPoint(x: 27, y: 82), size: 12, color: Theme.ink2)
        if let m = hero?.meta, !m.isEmpty {
            text(&ctx, ell(m, 154, 10), at: CGPoint(x: 27, y: 100), size: 10, color: Theme.orange)
        }

        // 虚线落在 8pt 空隙正中
        dashedV(&ctx, x: 196, y0: 42, h: 94)

        // 右卡 200..322
        drawCard(&ctx, rect: CGRect(x: 200, y: 36, width: 122, height: 106), fill: Theme.peach)
        text(&ctx, "可花剩", at: CGPoint(x: 211, y: 47), size: 9, color: Theme.ink4)
        text(&ctx, moneyText(snap), at: CGPoint(x: 211, y: 63), size: 19, color: Theme.orange, weight: .bold)
        text(&ctx, monthText(snap), at: CGPoint(x: 211, y: 118), size: 9, color: Theme.ink4)
    }

    /// 大号 · buildLarge
    /// - Parameter designH: 设计画布高度。手机的方形组件实际是 364×382（不是正方形），
    ///   按宽度缩放后高度会多出 18pt；把这段给卡片 B，四周才会是同一个 16pt 边距。
    static func large(_ ctx: inout GraphicsContext, _ snap: WidgetSnapshot?, designH: CGFloat = 338) {
        let hero = snap?.hero
        let empty = hero?.empty ?? true

        bullet(&ctx, x: 16, y: 16)
        text(&ctx, empty ? "今天" : "接下来", at: CGPoint(x: 27, y: 16), size: 10, color: Theme.ink4)
        if let w = snap?.week {
            text(&ctx, "第 \(w) 周", at: CGPoint(x: 322, y: 16), size: 10, color: Theme.ink4, anchor: .topTrailing)
        }

        // 卡片 A / B 平分多出来的高度（手机上是 338×355，多 17pt），
        // 否则全给 B 会让它 187 高、只有 1 条课程时一大片空白
        let extra = max(0, designH - 338)
        let aH = 108 + extra * 0.5
        let aBottom = 36 + aH
        drawCard(&ctx, rect: CGRect(x: 16, y: 36, width: 306, height: aH), fill: Theme.mint)
        text(&ctx, empty ? "今天" : "下一件事", at: CGPoint(x: 27, y: 47), size: 9, color: Theme.ink4)

        let size: CGFloat = empty ? 23 : 24
        let label = ell(hero?.label ?? "", 160, size)
        marker(&ctx, x: 27, y: 60, size: size, text: label)
        text(&ctx, label, at: CGPoint(x: 27, y: 60), size: size, color: Theme.ink, weight: .bold)
        text(&ctx, ell(hero?.name ?? "", 160, 12), at: CGPoint(x: 27, y: 96), size: 12, color: Theme.ink2)
        if let m = hero?.meta, !m.isEmpty {
            text(&ctx, ell(m, 160, 10), at: CGPoint(x: 27, y: 114), size: 10, color: Theme.orange)
        }

        dashedV(&ctx, x: 200, y0: 42, h: aBottom - 42 - 6)

        text(&ctx, "可花剩", at: CGPoint(x: 311, y: 47), size: 9, color: Theme.ink4, anchor: .topTrailing)
        text(&ctx, moneyText(snap), at: CGPoint(x: 311, y: 63), size: 19, color: Theme.orange, weight: .bold, anchor: .topTrailing)
        // 本月贴着卡 A 的底：卡底 − 11 − 行高(9×1.2) − 2 光学余量
        text(&ctx, monthText(snap), at: CGPoint(x: 311, y: aBottom - 11 - 10.8 - 2),
             size: 9, color: Theme.ink4, anchor: .topTrailing)

        // 卡片 B：起点跟着卡 A 的底走，高度铺到内容区底（多出来的高度两张卡平分）
        let bY = aBottom + 8
        let bH = max(150, designH - 16 - bY)
        drawCard(&ctx, rect: CGRect(x: 16, y: bY, width: 306, height: bH), fill: Theme.slip)
        ctx.fill(Path(CGRect(x: 27, y: bY + 12, width: 3, height: 10)), with: .color(Theme.orange))
        text(&ctx, "本周课程", at: CGPoint(x: 34, y: bY + 11), size: 9, color: Theme.ink4)

        let total = snap?.weekTotal ?? 0
        let shown = min(4, (snap?.courses ?? []).count)
        let countText = total > shown ? "\(shown) 节 · 还有 \(total - shown)" : "\(total) 节"
        text(&ctx, countText, at: CGPoint(x: 311, y: bY + 11), size: 9, color: Theme.ink4, anchor: .topTrailing)

        for (i, c) in (snap?.courses ?? []).prefix(4).enumerated() {
            let y = bY + 29 + CGFloat(i * 30)
            let isNow = !empty && i == 0 && c.day == "今天"
            text(&ctx, c.day, at: CGPoint(x: 27, y: y), size: 9, color: dayColor(c.day))
            text(&ctx, c.time, at: CGPoint(x: 59, y: y), size: 9.5, color: Theme.ink4)
            text(&ctx, ell(c.name, 190, 11), at: CGPoint(x: 95, y: y - 1), size: 11,
                 color: isNow ? Theme.orange : Theme.ink)
            text(&ctx, ell(c.location, 70, 9), at: CGPoint(x: 311, y: y), size: 9, color: Theme.ink4, anchor: .topTrailing)
        }
    }

}

// MARK: - 超大 / 竖版

extension Painter {

    /// 超大横 704×344 · 活页本（buildXxl）
    static func wide(_ ctx: inout GraphicsContext, _ snap: WidgetSnapshot?) {
        let full = CGRect(x: 0, y: 0, width: 704, height: 344)
        if !monoRender {
            ctx.fill(Path(full), with: .linearGradient(
                Gradient(colors: [Color(red: 0.882, green: 0.925, blue: 0.890),
                                  Color(red: 0.827, green: 0.890, blue: 0.847)]),
                startPoint: CGPoint(x: 0, y: 0), endPoint: CGPoint(x: 704, y: 344)))
        }

        // 左页 / 右页：外侧圆角 12，贴书脊那侧是直角
        let leftPage = CGRect(x: 12, y: 12, width: 228, height: 320)
        let rightPage = CGRect(x: 252, y: 12, width: 440, height: 320)
        if !monoRender {
            var pc = ctx
            pc.addFilter(.shadow(color: Theme.ink.opacity(0.10), radius: 3, x: 0, y: 2))
            pc.fill(Path(roundedRect: leftPage, cornerRadius: 12, style: .continuous), with: .color(Theme.sheet))
            pc.fill(Path(roundedRect: rightPage, cornerRadius: 12, style: .continuous), with: .color(Theme.sheet))
        }
        DebugBox.stroke(&ctx, leftPage, .blue, radius: 12)
        DebugBox.stroke(&ctx, rightPage, .blue, radius: 12)

        if !monoRender {
            for x in [218.0, 272.0] {
                var p = Path()
                p.move(to: CGPoint(x: x, y: 12)); p.addLine(to: CGPoint(x: x, y: 332))
                ctx.stroke(p, with: .color(Theme.orange.opacity(0.55)), lineWidth: 1)
            }
        }
        for k in 0..<(monoRender ? 0 : 4) {
            let y = 84.0 + Double(k) * 70
            for x in [229.0, 262.0] {
                let hole = Path(ellipseIn: CGRect(x: x - 4.6, y: y - 4.6, width: 9.2, height: 9.2))
                ctx.fill(hole, with: .color(Color(red: 0.66, green: 0.62, blue: 0.56)))
                ctx.stroke(hole, with: .color(Theme.ink.opacity(0.35)), lineWidth: 0.9)
            }
            var ring = Path()
            ring.move(to: CGPoint(x: 229, y: y + 3))       // 左竖脚
            ring.addLine(to: CGPoint(x: 229, y: y - 1))
            ring.addCurve(to: CGPoint(x: 262, y: y - 1),
                          control1: CGPoint(x: 229, y: y - 26),
                          control2: CGPoint(x: 262, y: y - 26))
            ring.addLine(to: CGPoint(x: 262, y: y + 3))    // 右竖脚
            ctx.stroke(ring, with: .color(Color(red: 0.72, green: 0.68, blue: 0.62)), lineWidth: 3.2)
            ctx.stroke(ring, with: .color(Theme.ink.opacity(0.30)), lineWidth: 1.1)
            // 高光
            ctx.stroke(ring, with: .color(Color(red: 0.99, green: 0.98, blue: 0.97).opacity(0.75)), lineWidth: 0.9)
        }

        // 左页待办
        drawCard(&ctx, rect: CGRect(x: 16, y: 16, width: 198, height: 195),
                 fill: Color(red: 0.961, green: 0.925, blue: 0.796), radius: 12)
        ctx.fill(Path(CGRect(x: 27, y: 27, width: 3, height: 10)), with: .color(Theme.orange))
        text(&ctx, "待办", at: CGPoint(x: 34, y: 26), size: 9, color: Theme.ink4)
        text(&ctx, "\(snap?.todoTotal ?? 0) 件", at: CGPoint(x: 203, y: 26), size: 9, color: Theme.ink4, anchor: .topTrailing)
        for (i, t) in (snap?.todos ?? []).prefix(4).enumerated() {
            let y = CGFloat(52 + i * 40)
            ctx.stroke(Path(ellipseIn: CGRect(x: 27, y: y + 2, width: 9, height: 9)),
                       with: .color(Theme.ink.opacity(0.55)), lineWidth: 1.1)
            text(&ctx, ell(t.title, 110, 11), at: CGPoint(x: 43, y: y), size: 11, color: Theme.ink)
            text(&ctx, t.dueLabel, at: CGPoint(x: 203, y: y + 2), size: 9,
                 color: t.dueLabel.contains("逾期") ? Theme.orange : Theme.ink4, anchor: .topTrailing)
            if i < 3 {
                var sep = Path()
                sep.move(to: CGPoint(x: 27, y: y + 26)); sep.addLine(to: CGPoint(x: 203, y: y + 26))
                ctx.stroke(sep, with: .color(Theme.ink.opacity(0.10)), lineWidth: 0.8)
            }
        }

        // 左页余额
        drawCard(&ctx, rect: CGRect(x: 16, y: 219, width: 198, height: 109), fill: Theme.peach, radius: 12)
        text(&ctx, "可花剩", at: CGPoint(x: 27, y: 231), size: 9, color: Theme.ink4)
        text(&ctx, moneyText(snap), at: CGPoint(x: 27, y: 245), size: 19, color: Theme.orange, weight: .bold)
        if let m = snap?.money {
            text(&ctx, "本月已花 ¥" + amount(m.monthSpent), at: CGPoint(x: 27, y: 309), size: 9, color: Theme.ink4)
            text(&ctx, "今日 ¥" + amount(m.todaySpent), at: CGPoint(x: 203, y: 309), size: 9, color: Theme.ink4, anchor: .topTrailing)
        }

        // 右页课表
        ctx.fill(Path(CGRect(x: 276, y: 27, width: 3, height: 10)), with: .color(Theme.orange))
        text(&ctx, "本周课表", at: CGPoint(x: 283, y: 26), size: 9, color: Theme.ink4)
        text(&ctx, "\(snap?.weekTotal ?? 0) 节", at: CGPoint(x: 688, y: 26), size: 9, color: Theme.ink4, anchor: .topTrailing)

        let axisW = 30.0, colW = 54.0, pxH = 23.0, gridTop = 52.0   // 52 + 12×23 = 328，正好落在纸页内
        let leftX = 276.0
        for (i, n) in ["周一", "周二", "周三", "周四", "周五", "周六", "周日"].enumerated() {
            text(&ctx, n, at: CGPoint(x: leftX + axisW + CGFloat(i) * colW + colW / 2, y: 36),
                 size: 9, color: Theme.ink4, anchor: .top)
        }
        for h in 0...12 {
            let y = gridTop + CGFloat(h) * pxH
            var p = Path()
            p.move(to: CGPoint(x: leftX + axisW, y: y))
            p.addLine(to: CGPoint(x: leftX + axisW + colW * 7, y: y))
            ctx.stroke(p, with: .color(Theme.ink.opacity(h % 2 == 0 ? 0.20 : 0.09)), lineWidth: 1)
            if h < 12 {
                text(&ctx, String(format: "%02d:00", 8 + h), at: CGPoint(x: leftX + axisW - 4, y: y - 3),
                     size: 7, color: Theme.ink4, anchor: .topTrailing)
            }
        }
        // 现在时间线：橙 1.5pt + 左端 7pt 圆点
        // 超出课表时段时贴在上下边缘（早上 8 点前沿顶、晚上 8 点后沿底），保证始终可见
        if let nowMin = hm(snap?.nowTime ?? "") {
            let clamped = min(max(nowMin, 480), 1200)
            let y = gridTop + CGFloat(Double(clamped - 480) / 60) * pxH
            let x0 = leftX + axisW
            ctx.fill(Path(CGRect(x: x0, y: y, width: colW * 7, height: 1.5)),
                     with: .color(Theme.orange))
            ctx.fill(Path(ellipseIn: CGRect(x: x0 - 3.5, y: y - 2.75, width: 7, height: 7)),
                     with: .color(Theme.orange))
        }

        for c in (snap?.grid ?? []) {
            guard let sMin = hm(c.start), let eMin = hm(c.end) else { continue }
            let sh = (Double(sMin) - 480) / 60, eh = (Double(eMin) - 480) / 60
            guard eh > 0, sh < 12 else { continue }
            let y = gridTop + CGFloat(max(0, sh)) * pxH
            let h = max(32, CGFloat(min(eh, 12) - max(0, sh)) * pxH - 2)
            let x = leftX + axisW + CGFloat(c.dow - 1) * colW + 1
            let rect = CGRect(x: x, y: y, width: colW - 3, height: h)
            // 遮罩模式下也保留课程块，只是换成半透明主色——不然一堆文字飘在时间轴上分不清格子
            ctx.fill(Path(roundedRect: rect, cornerRadius: 4),
                     with: .color(monoRender
                                  ? Color.primary.opacity(c.now ? 0.22 : 0.12)
                                  : (c.now ? Theme.marker.opacity(0.85) : Theme.mint.opacity(0.96))))
            ctx.fill(Path(CGRect(x: rect.minX, y: rect.minY, width: 2, height: rect.height)),
                     with: .color(monoRender
                                  ? Color.primary.opacity(c.now ? 0.75 : 0.45)
                                  : (c.now ? Theme.orange : Color(red: 0.498, green: 0.659, blue: 0.573))))
            text(&ctx, c.start, at: CGPoint(x: rect.minX + 4, y: rect.minY + 2), size: 7, color: Theme.ink4)
            text(&ctx, ell(c.name, colW - 8, 9), at: CGPoint(x: rect.minX + 4, y: rect.minY + 11),
                 size: 9, color: c.now ? Theme.ink : Theme.ink2)
        }
    }

}

// MARK: - 金额 / 时间

private func moneyText(_ snap: WidgetSnapshot?) -> String {
    guard let v = snap?.money.left else { return "—" }
    return "¥" + amount(v)
}

private func amount(_ v: Double) -> String {
    let r = (v * 100).rounded() / 100
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.usesGroupingSeparator = true
    f.minimumFractionDigits = r == r.rounded() ? 0 : 2
    f.maximumFractionDigits = 2
    return f.string(from: NSNumber(value: r)) ?? "\(r)"
}

private func monthText(_ snap: WidgetSnapshot?) -> String {
    guard let m = snap?.money else { return "" }
    return "本月 ¥" + amount(m.monthSpent)
}

private func hm(_ s: String) -> Int? {
    let p = s.split(separator: ":")
    guard p.count == 2, let h = Int(p[0]), let m = Int(p[1]) else { return nil }
    return h * 60 + m
}

// MARK: - 竖版布局表（对应 widget.js 的 L.xxlPhone / L.xxlTall）

struct TallLayout {
    let w, h: CGFloat
    let sheetX, sheetY, sheetW, sheetH: CGFloat
    let bodyX, bodyW, hdY, stitchY: CGFloat
    let colW, col2X, spineX, spineTop, spineH: CGFloat
    let chdY, plotY, plotH, gutter, evInset, pxh: CGFloat
    let todoY, todoH, balY, balH, todoRowH: CGFloat
    let todoMax: Int
    let tapeH, tapeW, tapeRW: CGFloat

    static let phone = TallLayout(
        w: 338, h: 507,
        sheetX: 16, sheetY: 16, sheetW: 306, sheetH: 475,
        bodyX: 27, bodyW: 284, hdY: 27, stitchY: 55,
        colW: 138, col2X: 173, spineX: 169, spineTop: 86, spineH: 200,
        chdY: 64, plotY: 86, plotH: 200, gutter: 20, evInset: 22, pxh: 16.6667,
        todoY: 294, todoH: 107, balY: 409, balH: 71, todoRowH: 36,
        todoMax: 2, tapeH: 20, tapeW: 88, tapeRW: 70)

    /// 按实际高度重算纵向位置：横向沿用设计值，纵向把多出来的空间全给双日时间线。
    /// 手机上的真实小组件是 247×420（比例 0.59），和设计稿 338×507（0.67）不一样，
    /// 直接等比缩放会留白，所以这里按真实高度重排。
    static func dynamic(h: CGFloat) -> TallLayout {
        // 不能再设「最小高度」：手机上这个尺寸可能只有 340×343（近似正方形），
        // 硬撑到 420 就会画到画布外面，看起来就是待办卡被切掉一半。
        let H = max(300, min(900, h))
        let sheetH = H - 32
        let bottomPad: CGFloat = 11
        let gap: CGFloat = 8
        let plotY: CGFloat = 86

        // 先把两张卡按设计值排，放不下就等比压缩，保证永远落在画布里
        var balH: CGFloat = 71
        var todoH: CGFloat = 107
        let avail = H - 16 - bottomPad - plotY - gap * 2   // 双日时间线最多能占多少
        if avail - balH - todoH < 110 {
            let room = max(110, avail - 110)
            let ratio = room / (71 + 107)
            balH = max(42, 71 * ratio)
            todoH = max(58, 107 * ratio)
        }

        let balY = H - 16 - bottomPad - balH
        let todoY = balY - gap - todoH
        let plotEnd = todoY - gap
        let plotH = max(70, plotEnd - plotY)
        return TallLayout(
            w: 338, h: H,
            sheetX: 16, sheetY: 16, sheetW: 306, sheetH: sheetH,
            bodyX: 27, bodyW: 284, hdY: 27, stitchY: 55,
            colW: 138, col2X: 173, spineX: 169, spineTop: 86, spineH: plotH,
            chdY: 64, plotY: 86, plotH: plotH, gutter: 20, evInset: 22, pxh: plotH / 12,
            todoY: todoY, todoH: todoH, balY: balY, balH: balH, todoRowH: 36,
            todoMax: 2, tapeH: 20, tapeW: 88, tapeRW: 70)
    }

    static let pad = TallLayout(
        w: 344, h: 704,
        sheetX: 16, sheetY: 16, sheetW: 312, sheetH: 672,
        bodyX: 27, bodyW: 290, hdY: 27, stitchY: 55,
        colW: 141, col2X: 176, spineX: 172, spineTop: 86, spineH: 341,
        chdY: 64, plotY: 86, plotH: 341, gutter: 20, evInset: 22, pxh: 28.4167,
        todoY: 435, todoH: 155, balY: 598, balH: 79, todoRowH: 40,
        todoMax: 3, tapeH: 22, tapeW: 96, tapeRW: 78)
}

extension Painter {

    /// 竖版 · buildTall
    static func tall(_ ctx: inout GraphicsContext, _ snap: WidgetSnapshot?, _ P: TallLayout) {
        // 薄荷底
        if !monoRender {
            ctx.fill(Path(CGRect(x: 0, y: 0, width: P.w, height: P.h)), with: .linearGradient(
                Gradient(colors: [Theme.sageDeep, Theme.sage2]),
                startPoint: .zero, endPoint: CGPoint(x: 0, y: P.h)))
        }

        // 纸卡
        let sheet = CGRect(x: P.sheetX, y: P.sheetY, width: P.sheetW, height: P.sheetH)
        let sheetPath = Path(roundedRect: sheet, cornerRadius: 12, style: .continuous)
        if !monoRender {
            var sc = ctx
            sc.addFilter(.shadow(color: Theme.ink.opacity(0.10), radius: 3, x: 0, y: 2))
            sc.fill(sheetPath, with: .color(Theme.sheet))
            ctx.stroke(sheetPath, with: .color(Color(red: 0.25, green: 0.32, blue: 0.29).opacity(0.18)), lineWidth: 0.5)
        }
        DebugBox.stroke(&ctx, sheet, .blue, radius: 12)

        // 和纸胶带
        drawTape(&ctx, center: CGPoint(x: 6 + P.tapeW / 2, y: 2 + P.tapeH / 2),
                 width: P.tapeW, height: P.tapeH, angle: -3.2, color: Theme.marker)
        drawTape(&ctx, center: CGPoint(x: P.w - P.tapeRW - 4 + P.tapeRW / 2, y: 8 + P.tapeH / 2),
                 width: P.tapeRW, height: P.tapeH, angle: 2.6, color: Theme.peach)

        // 标题
        let BX = P.bodyX, BR = P.bodyX + P.bodyW
        marker(&ctx, x: BX, y: P.hdY, size: 11, text: "今天")
        text(&ctx, "今天", at: CGPoint(x: BX, y: P.hdY), size: 11, color: Theme.ink)
        let dparts = (snap?.date ?? "").split(separator: "-")
        let dateText = dparts.count == 3 ? "\(dparts[1])月\(dparts[2])日" : ""
        text(&ctx, dateText, at: CGPoint(x: BX + 34, y: P.hdY + 1), size: 9, color: Theme.ink4)
        if let w = snap?.week {
            text(&ctx, "第 \(w) 周", at: CGPoint(x: BR, y: P.hdY + 1), size: 9, color: Theme.ink4, anchor: .topTrailing)
        }

        // 缝线
        var stitch = Path()
        stitch.move(to: CGPoint(x: BX, y: P.stitchY))
        stitch.addLine(to: CGPoint(x: BX + P.bodyW, y: P.stitchY))
        ctx.stroke(stitch, with: .color(Theme.ink.opacity(0.34)), style: StrokeStyle(lineWidth: 1, dash: [4, 4]))

        // 双日时间线
        dayColumn(&ctx, P, x: BX, day: snap?.duo.today, isToday: true)
        dayColumn(&ctx, P, x: P.col2X, day: snap?.duo.tomorrow, isToday: false)

        var spine = Path()
        spine.move(to: CGPoint(x: P.spineX, y: P.spineTop))
        spine.addLine(to: CGPoint(x: P.spineX, y: P.spineTop + P.spineH))
        ctx.stroke(spine, with: .color(Theme.ink.opacity(0.28)), style: StrokeStyle(lineWidth: 1, dash: [4, 4]))

        // 现在线（只画左列）
        if let nowMin = hm(snap?.nowTime ?? "") {
            let clamped = min(max(nowMin, 480), 1200)
            let y = P.plotY + CGFloat(Double(clamped - 480) / 60) * P.pxh
            ctx.fill(Path(CGRect(x: BX + P.gutter, y: y, width: P.colW - P.gutter, height: 1.5)),
                     with: .color(Theme.orange))
            ctx.fill(Path(ellipseIn: CGRect(x: BX + P.gutter - 1.75, y: y - 1, width: 3.5, height: 3.5)),
                     with: .color(Theme.orange))
        }

        // 待办卡
        let todoRect = CGRect(x: BX, y: P.todoY, width: P.bodyW, height: P.todoH)
        drawCard(&ctx, rect: todoRect, fill: Theme.butter)
        let lx = BX + 11, lRight = BX + P.bodyW - 11
        ctx.fill(Path(CGRect(x: lx, y: P.todoY + 12, width: 3, height: 10)), with: .color(Theme.orange))
        text(&ctx, "待办", at: CGPoint(x: lx + 7, y: P.todoY + 11), size: 9, color: Theme.ink4)
        text(&ctx, "\(snap?.todoTotal ?? 0) 件", at: CGPoint(x: lRight, y: P.todoY + 11), size: 9, color: Theme.ink4, anchor: .topTrailing)

        let rowY0 = P.todoY + 11 + 13
        let todos = snap?.todos ?? []
        // 卡片被压缩时，能放几行就画几行，画满不溢出
        let fitRows = max(1, Int((P.todoH - 46) / P.todoRowH))
        if todos.isEmpty {
            text(&ctx, "今天没事", at: CGPoint(x: lx, y: rowY0 + 12), size: 11, color: Theme.ink4)
        } else {
            for (i, t) in todos.prefix(min(P.todoMax, fitRows)).enumerated() {
                let y = rowY0 + CGFloat(i) * P.todoRowH
                let ty = y + (P.todoRowH - 11 * 1.2) / 2 - 1
                if i > 0 {
                    ctx.fill(Path(CGRect(x: lx, y: y, width: P.bodyW - 22, height: 1)),
                             with: .color(Color(red: 0.47, green: 0.41, blue: 0.31).opacity(0.22)))
                }
                text(&ctx, "○", at: CGPoint(x: lx, y: ty + 1), size: 9, color: Theme.ink4)
                text(&ctx, ell(t.title, P.bodyW - 22 - 11 - 40, 11), at: CGPoint(x: lx + 11, y: ty), size: 11, color: Theme.ink)
                let urgent = t.dueLabel.contains("逾期") || t.dueLabel.contains("今天")
                text(&ctx, t.dueLabel, at: CGPoint(x: lRight, y: ty + 1), size: 9,
                     color: urgent ? Theme.orange : Theme.ink4, anchor: .topTrailing)
            }
        }

        // 折角
        let fold: CGFloat = min(28, P.todoH * 0.32)
        let fx = BX + P.bodyW - fold, fy = P.todoY + P.todoH - fold
        if !monoRender {
        var tri = Path()
        tri.move(to: CGPoint(x: fx + fold, y: fy))
        tri.addLine(to: CGPoint(x: fx + fold, y: fy + fold))
        tri.addLine(to: CGPoint(x: fx, y: fy + fold))
        tri.closeSubpath()
        ctx.fill(tri, with: .color(Color(red: 0.902, green: 0.851, blue: 0.682)))
        }

        // 余额卡
        drawCard(&ctx, rect: CGRect(x: BX, y: P.balY, width: P.bodyW, height: P.balH), fill: Theme.peach)
        text(&ctx, "可花剩", at: CGPoint(x: lx, y: P.balY + 11), size: 9, color: Theme.ink4)
        text(&ctx, moneyText(snap), at: CGPoint(x: lx, y: P.balY + 24), size: 19, color: Theme.orange, weight: .bold)
        if let m = snap?.money {
            text(&ctx, "本月 ¥" + amount(m.monthSpent) + "　今日 ¥" + amount(m.todaySpent),
                 at: CGPoint(x: lRight, y: P.balY + P.balH - 20), size: 9, color: Theme.ink4, anchor: .topTrailing)
        }
    }

    /// 一天一列：列头 + 刻度 + 事件块
    private static func dayColumn(_ ctx: inout GraphicsContext, _ P: TallLayout,
                                  x: CGFloat, day: WidgetSnapshot.DuoDay?, isToday: Bool) {
        text(&ctx, isToday ? "今天" : "明天", at: CGPoint(x: x, y: P.chdY), size: 9,
             color: isToday ? Theme.ink : Theme.ink4)
        if let d = day?.day {
            text(&ctx, "\(d)", at: CGPoint(x: x + 22, y: P.chdY - 1), size: 11,
                 color: isToday ? Theme.ink : Theme.ink2)
        }

        let labRight = x + P.gutter - 4
        let plotX = x + P.gutter
        let plotW = P.colW - P.gutter

        for k in 0...12 {
            let y = P.plotY + CGFloat(k) * P.pxh
            ctx.fill(Path(CGRect(x: plotX, y: y, width: plotW, height: 1)),
                     with: .color(Color(red: 0.35, green: 0.31, blue: 0.26).opacity(0.22)))
            if k < 12 {
                ctx.fill(Path(CGRect(x: plotX, y: y + P.pxh / 2, width: plotW, height: 1)),
                         with: .color(Color(red: 0.35, green: 0.31, blue: 0.26).opacity(0.09)))
            }
        }
        for k in 0...6 {
            let y = P.plotY + CGFloat(k) * 2 * P.pxh - 4.2
            text(&ctx, String(format: "%02d", 8 + k * 2), at: CGPoint(x: labRight, y: y), size: 7,
                 color: Theme.ink4, anchor: .topTrailing)
        }

        for c in day?.courses ?? [] {
            guard let s = hm(c.start), let e = hm(c.end), s >= 480, s < 1200 else { continue }
            let top = P.plotY + CGFloat(Double(s - 480) / 60) * P.pxh
            let h = max(18, CGFloat(Double(e - s) / 60) * P.pxh - 1.5)
            let ex = plotX + (P.evInset - P.gutter)
            let ew = plotW - (P.evInset - P.gutter)
            DebugBox.stroke(&ctx, CGRect(x: ex, y: top, width: ew, height: h), .green, radius: 4)
            ctx.fill(Path(roundedRect: CGRect(x: ex, y: top, width: ew, height: h), cornerRadius: 4),
                     with: .color(monoRender
                                  ? Color.primary.opacity(c.now ? 0.22 : 0.12)
                                  : (c.now ? Theme.marker.opacity(0.90) : Theme.mint.opacity(0.95))))
            ctx.fill(Path(CGRect(x: ex, y: top, width: 2, height: h)),
                     with: .color(monoRender
                                  ? Color.primary.opacity(c.now ? 0.75 : 0.45)
                                  : (c.now ? Theme.orange : Color(red: 0.498, green: 0.659, blue: 0.573))))
            text(&ctx, ell(c.name, ew - 10, 9), at: CGPoint(x: ex + 6, y: top + 2.5), size: 9,
                 color: c.now ? Theme.ink : Theme.ink2)
            if h >= 22, !c.start.isEmpty {
                text(&ctx, c.start + "–" + c.end, at: CGPoint(x: ex + 6, y: top + 13.5), size: 7, color: Theme.ink4)
            }
        }
    }
}
