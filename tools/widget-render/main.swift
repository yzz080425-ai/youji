import SwiftUI
import AppKit

// 把 Painter 画的东西输出成 PNG，用来和设计稿并排比对。

func snapshot() -> WidgetSnapshot? {
    let path = "/tmp/youji-snap.json"
    guard let data = try? Data(contentsOf: URL(fileURLWithPath: path)) else { return nil }
    return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
}

@MainActor
func render(name: String, design: CGSize, draw: @escaping (inout GraphicsContext) -> Void) {
    let scale: CGFloat = 2
    let view = Canvas { ctx, _ in
        var c = ctx
        draw(&c)
    }
    .frame(width: design.width, height: design.height)
    .background(monoRender ? Color(red: 0.22, green: 0.20, blue: 0.18) : Color(red: 0.973, green: 0.961, blue: 0.933))

    let renderer = ImageRenderer(content: view)
    renderer.scale = scale
    guard let cg = renderer.cgImage else {
        print("✗ \(name) 渲染失败")
        return
    }
    let rep = NSBitmapImageRep(cgImage: cg)
    guard let png = rep.representation(using: .png, properties: [:]) else { return }
    let out = "/tmp/widget-render/\(name).png"
    try? FileManager.default.createDirectory(atPath: "/tmp/widget-render", withIntermediateDirectories: true)
    try? png.write(to: URL(fileURLWithPath: out))
    print("✓ \(out)  \(cg.width)×\(cg.height)")
}

@main
struct App {
    @MainActor
    static func main() async {
        let snap = snapshot()
        print(snap == nil ? "⚠ 没读到快照，用空数据" : "✓ 数据已载入")

        await render(name: "small-158", design: CGSize(width: 158, height: 158)) { c in
            Painter.small(&c, snap)
        }
        await render(name: "medium-338x158", design: CGSize(width: 338, height: 158)) { c in
            Painter.medium(&c, snap)
        }
        await render(name: "large-338", design: CGSize(width: 338, height: 338)) { c in
            Painter.large(&c, snap)
        }
        // 手机大号真实比例 364×382
        let lw = 364.0, lh = 382.0
        let dH = 338 * lh / lw
        await render(name: "large-phone", design: CGSize(width: 338, height: dH)) { c in
            Painter.large(&c, snap, designH: dH)
        }

        await render(name: "wide-704x344", design: CGSize(width: 704, height: 344)) { c in
            Painter.wide(&c, snap)
        }
        await render(name: "tall-phone-338x507", design: CGSize(width: 338, height: 507)) { c in
            Painter.tall(&c, snap, TallLayout.phone)
        }
        // 用 15:25 的假数据验证「现在时间线」
        if let data = try? Data(contentsOf: URL(fileURLWithPath: "/tmp/youji-snap-1525.json")),
           let snap2 = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) {
            await render(name: "wide-nowline", design: CGSize(width: 704, height: 344)) { c in
                Painter.wide(&c, snap2)
            }
            await render(name: "tall-nowline", design: CGSize(width: 338, height: 507)) { c in
                Painter.tall(&c, snap2, TallLayout.phone)
            }
        }

        // 手机上真实比例：247×420 → 设计空间 338×575
        let realH = 420.0 / (247.0 / 338.0)
        // 手机上那个近正方形的「超大竖版」：340×343 → 设计空间 338×341
        await render(name: "tall-square", design: CGSize(width: 338, height: 341)) { c in
            Painter.tall(&c, snap, TallLayout.dynamic(h: 341))
        }

        await render(name: "tall-real", design: CGSize(width: 338, height: realH)) { c in
            Painter.tall(&c, snap, TallLayout.dynamic(h: realH))
        }

        // 模拟 macOS「调暗 / 清除」外观：只看明暗，色块全去掉
        monoRender = true
        await render(name: "small-mono", design: CGSize(width: 158, height: 158)) { c in
            Painter.small(&c, snap)
        }
        await render(name: "medium-mono", design: CGSize(width: 338, height: 158)) { c in
            Painter.medium(&c, snap)
        }
        await render(name: "large-mono", design: CGSize(width: 338, height: 338)) { c in
            Painter.large(&c, snap)
        }
        await render(name: "wide-mono", design: CGSize(width: 704, height: 344)) { c in
            Painter.wide(&c, snap)
        }
        await render(name: "tallpad-mono", design: CGSize(width: 344, height: 704)) { c in
            Painter.tall(&c, snap, TallLayout.pad)
        }
        await render(name: "tall-mono", design: CGSize(width: 338, height: 507)) { c in
            Painter.tall(&c, snap, TallLayout.phone)
        }
        monoRender = false

        await render(name: "tall-pad-344x704", design: CGSize(width: 344, height: 704)) { c in
            Painter.tall(&c, snap, TallLayout.pad)
        }
    }
}
