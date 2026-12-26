import SwiftUI
import WidgetKit

@main
struct YouJiApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

/// App 的根视图：一个网页容器 + 加载态 + 出错重试
struct ContentView: View {
    @State private var reloadToken = 0

    var body: some View {
        ZStack {
            // 和页面底色一致，避免加载瞬间闪白
            Color(red: 0.66, green: 0.78, blue: 0.73).ignoresSafeArea()
            WebView(url: AppConfig.homeURL, reloadToken: reloadToken)
                .ignoresSafeArea()          // 铺满整屏，安全区交给网页自己的 CSS 处理
        }
        .onAppear {
            // 每次打开 App 都强制刷新桌面小组件，
            // 否则改完样式要等最多 20 分钟才看得到
            WidgetCenter.shared.reloadAllTimelines()
        }
        .onOpenURL { url in
            // 以后接 deep link 用
            _ = url
        }
    }
}

enum AppConfig {
    /// 模拟器连本机服务，真机连公网
    static var homeURL: URL {
        #if targetEnvironment(simulator)
        return URL(string: "http://127.0.0.1:8787/")!
        #else
        return URL(string: "https://mac-mini.tailc3bfc8.ts.net/")!
        #endif
    }
}
