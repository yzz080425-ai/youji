import WidgetKit
import SwiftUI

// MARK: - 时间线

struct Entry: TimelineEntry {
    let date: Date
    let snap: WidgetSnapshot?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snap: nil) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        Task { completion(Entry(date: Date(), snap: await WidgetAPI.load())) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let snap = await WidgetAPI.load()
            let entry = Entry(date: Date(), snap: snap)
            let next = Calendar.current.date(byAdding: .minute, value: 20, to: Date())
                ?? Date().addingTimeInterval(1200)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }
}

// MARK: - 画布

/// 画哪种版式 —— 由 system family 决定，不能靠「尺寸相等」去猜。
/// （之前用 `switch design { case Design.large: ... }`，一旦画布高度按实际比例变成
///   338×355 就不再等于 338×338，直接掉到 default 跑去画竖版，手机上就是大号变竖版、还溢出。）
enum WidgetKind {
    case small
    case medium
    case large(designH: CGFloat)
    case wide
    case tall(designH: CGFloat)

    var design: CGSize {
        switch self {
        case .small:  return Design.small
        case .medium: return Design.medium
        case .large(let h), .tall(let h): return CGSize(width: 338, height: h)
        case .wide:   return Design.wide
        }
    }

    var isTall: Bool {
        if case .tall = self { return true }
        return false
    }
}

/// 按设计稿坐标绘制，再等比缩放到系统给的实际尺寸。
struct WidgetRenderer: View {
    let entry: Entry
    @Environment(\.widgetFamily) private var family
    /// fullColor = 正常彩色；accented / vibrant = 系统调暗或着色，只保留明暗
    @Environment(\.widgetRenderingMode) private var renderingMode

    var body: some View {
        content
    }

    /// 容器背景：调暗/着色外观下交给系统玻璃，正常彩色下用纸的渐变
    @ViewBuilder
    private var content: some View {
        GeometryReader { geo in
            let kind = kind(for: geo.size)
            Canvas { ctx, size in
                // 两种情形都要走「简洁版」：
                //   1. 系统明确要求非彩色渲染（调暗/着色外观）
                //   2. 在 Mac 上跑（iOS App on Mac）——Mac 桌面的玻璃是外层合成的，
                //      renderingMode 仍是 fullColor，只靠它判断不够
                if #available(iOS 18.0, *) {
                    monoRender = renderingMode != .fullColor || ProcessInfo.processInfo.isiOSAppOnMac
                } else {
                    monoRender = ProcessInfo.processInfo.isiOSAppOnMac
                }

                let design = kind.design
                let sc = kind.isTall
                    ? size.width / design.width                       // 竖版：按宽度铺满
                    : min(size.width / design.width, size.height / design.height)

                var c = ctx
                if kind.isTall {
                    c.scaleBy(x: sc, y: sc)
                } else {
                    if !monoRender {
                        ctx.fill(Path(CGRect(origin: .zero, size: size)), with:
                            .linearGradient(Gradient(colors: [Theme.paperTop, Theme.paperBot]),
                                            startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
                    }
                    // 垂直居中：实际尺寸比设计稿高一点（364×382 vs 338×338）时上下各留一点，
                    // 顶部对齐会让卡片贴住底边、纸边消失。
                    c.translateBy(x: (size.width - design.width * sc) / 2,
                                  y: (size.height - design.height * sc) / 2)
                    c.scaleBy(x: sc, y: sc)
                }

                switch kind {
                case .small:            Painter.small(&c, entry.snap)
                case .medium:           Painter.medium(&c, entry.snap)
                case .large(let h):     Painter.large(&c, entry.snap, designH: h)
                case .wide:             Painter.wide(&c, entry.snap)
                case .tall(let h):      Painter.tall(&c, entry.snap, TallLayout.dynamic(h: h))
                }
            }
        }
        .containerBackground(for: .widget) {
            if #available(iOS 18.0, *), renderingMode != .fullColor {
                Color.clear
            } else {
                LinearGradient(colors: [Theme.paperTop, Theme.paperBot],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
            }
        }
    }

    /// 每种 family 用哪套版式；画布高度一律按实际宽高比算，避免留白不一致
    private func kind(for actual: CGSize) -> WidgetKind {
        let w = actual.width > 0 ? actual.width : 338
        let h = actual.height > 0 ? 338 * actual.height / w : 338

        if #available(iOS 27.0, *) {
            if family == .systemExtraLargePortrait {
                return .tall(designH: max(300, min(900, h)))
            }
        }
        switch family {
        case .systemSmall:  return .small
        case .systemMedium: return .medium
        case .systemLarge:  return .large(designH: max(338, h))
        case .systemExtraLarge:
            // 横版（704×344）用活页本；接近方形的按竖版处理
            return actual.width / max(1, actual.height) > 1.6
                ? .wide
                : .tall(designH: max(300, min(900, h)))
        default:            return .medium
        }
    }
}

// MARK: - 注册

private var supportedFamilies: [WidgetFamily] {
    var list: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge]
    // 竖版超大是 iOS 27 才有的尺寸（手机 4:6 那张）
    if #available(iOS 27.0, *) { list.append(.systemExtraLargePortrait) }
    return list
}

@main
struct YouJiWidget: Widget {
    let kind = "YouJiWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            WidgetRenderer(entry: entry)
        }
        // 设计稿自己留 16pt 外边距，不能再让系统加一层
        .contentMarginsDisabled()
        .configurationDisplayName("友记")
        .description("今天有什么、还有几件事、还能花多少。")
        .supportedFamilies(supportedFamilies)
    }
}
