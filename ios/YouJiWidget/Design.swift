import SwiftUI

/// 手账纸配色，和后端那套 CSS 变量对齐
enum Palette {
    static let paper = Color(red: 0.98, green: 0.96, blue: 0.93)   // --paper
    static let ink   = Color(red: 0.23, green: 0.20, blue: 0.17)   // --ink
    static let soft  = Color(red: 0.55, green: 0.51, blue: 0.47)   // 次要文字
    static let mark  = Color(red: 0.96, green: 0.89, blue: 0.48)   // --marker 荧光笔
    static let accent = Color(red: 0.85, green: 0.45, blue: 0.31)  // --accent 珊瑚
    static let sage  = Color(red: 0.66, green: 0.78, blue: 0.73)   // --sage
}

/// 荧光笔标题：文字下面一道略歪的黄条
struct MarkerText: View {
    let text: String
    var size: CGFloat
    var color: Color = Palette.ink

    var body: some View {
        Text(text)
            .font(.system(size: size, weight: .heavy, design: .rounded))
            .foregroundStyle(color)
            .padding(.horizontal, 2)
            .background(alignment: .bottom) {
                Rectangle()
                    .fill(Palette.mark.opacity(0.85))
                    .frame(height: size * 0.42)
                    .offset(y: -size * 0.10)
                    .rotationEffect(.degrees(-0.6))
            }
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

/// 缝线分隔
struct SewLine: View {
    var body: some View {
        Rectangle()
            .fill(Palette.soft.opacity(0.35))
            .frame(height: 1)
            .overlay(
                Rectangle()
                    .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    .foregroundStyle(Palette.soft.opacity(0.55))
                    .frame(height: 1)
            )
    }
}

/// 纸卡片：铅笔描边 + 歪角
struct PaperCard<Content: View>: View {
    var corner: CGFloat = 10
    @ViewBuilder var content: Content

    var body: some View {
        content
            .padding(9)
            .background(
                RoundedRectangle(cornerRadius: corner, style: .continuous)
                    .fill(Palette.paper)
            )
            .overlay(
                RoundedRectangle(cornerRadius: corner, style: .continuous)
                    .strokeBorder(Palette.ink.opacity(0.28), lineWidth: 1)
            )
    }
}
