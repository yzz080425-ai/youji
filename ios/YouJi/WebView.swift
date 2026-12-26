import SwiftUI
import WebKit
import WidgetKit

/// WKWebView 的 SwiftUI 包装
struct WebView: UIViewRepresentable {
    let url: URL
    let reloadToken: Int

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let conf = WKWebViewConfiguration()
        conf.allowsInlineMediaPlayback = true
        conf.websiteDataStore = .default()

        // 网页 → 原生 的通道，用来存 / 清登录令牌
        conf.userContentController.add(context.coordinator, name: "youjiToken")
        // 网页里数据一变（记账、加待办…）就走这里刷新桌面小组件
        conf.userContentController.add(context.coordinator, name: "youjiWidget")

        // 页面脚本跑之前注入：
        //   1. 「我在原生壳里」的标记（网页据此跳过 Service Worker 等 PWA 补丁）
        //   2. 钥匙串里的令牌（不用等网页去 localStorage 里找）
        //   3. 存 / 清令牌的小工具函数
        let token = Keychain.load() ?? ""
        let boot = """
        window.__YOUJI_NATIVE__ = true;
        window.__YOUJI_TOKEN__ = "\(token)";
        window.youjiWidget = {
          refresh: function () {
            try { window.webkit.messageHandlers.youjiWidget.postMessage({ op: "refresh" }); } catch (e) {}
          }
        };
        window.youjiToken = {
          save: function (t) { window.__YOUJI_TOKEN__ = t;
            try { window.webkit.messageHandlers.youjiToken.postMessage({ op: "save", token: t }); } catch (e) {} },
          clear: function () { window.__YOUJI_TOKEN__ = undefined;
            try { window.webkit.messageHandlers.youjiToken.postMessage({ op: "clear" }); } catch (e) {} }
        };
        """
        conf.userContentController.addUserScript(
            WKUserScript(source: boot, injectionTime: .atDocumentStart, forMainFrameOnly: false)
        )

        // 页面渲染前先套一次（用当前窗口的安全区），加载完再校准一次
        let earlyTop = Coordinator.currentTopInset()
        let earlyJS = """
        (function () {
          var st = document.createElement('style');
          st.id = 'yj-safe';
          st.textContent = ':root{--yj-safe-top:' + \(earlyTop) + 'px}' +
                           'body{padding-top:calc(16px + var(--yj-safe-top,0px)) !important}';
          document.head.appendChild(st);
        })();
        """
        conf.userContentController.addUserScript(
            WKUserScript(source: earlyJS, injectionTime: .atDocumentEnd, forMainFrameOnly: false)
        )

        let web = WKWebView(frame: .zero, configuration: conf)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .onDrag      // 滑内容区收键盘，iOS 原生手感
        web.isInspectable = true            // 让 Mac 上的 Safari 能调试它
        // 每次都重新取 HTML（带 hash 的素材仍然走缓存），避免改完样式看到旧页面
        web.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        context.coordinator.web = web
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        if context.coordinator.lastToken != reloadToken {
            context.coordinator.lastToken = reloadToken
            web.reload()
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        weak var web: WKWebView?
        var lastToken = 0
        private var lastTopInset: CGFloat = -1

        /// 当前窗口的顶部安全区（状态栏高度）
        static func currentTopInset() -> CGFloat {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            let window = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }
                ?? scenes.flatMap { $0.windows }.first
            return window?.safeAreaInsets.top ?? 47
        }

        /// 网页里的 env(safe-area-inset-top) 在 WKWebView 里拿不到真实值，
        /// 会把标题压到状态栏底下。这里由原生算好，塞个 CSS 变量给网页用。
        func injectSafeArea(_ webView: WKWebView) {
            let top = webView.safeAreaInsets.top
            guard abs(top - lastTopInset) > 0.5 else { return }
            lastTopInset = top
            let js = """
            (function () {
              var st = document.getElementById('yj-safe');
              if (!st) { st = document.createElement('style'); st.id = 'yj-safe'; document.head.appendChild(st); }
              st.textContent =
                ':root{--yj-safe-top:' + \(top) + 'px}' +
                'body{padding-top:calc(16px + var(--yj-safe-top,0px)) !important}';
            })();
            """
            webView.evaluateJavaScript(js, completionHandler: nil)
        }

        // 网页发来的存 / 清令牌请求
        func userContentController(_ controller: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            if message.name == "youjiWidget" {
                WidgetCenter.shared.reloadAllTimelines()
                return
            }
            guard message.name == "youjiToken",
                  let body = message.body as? [String: Any],
                  let op = body["op"] as? String else { return }
            switch op {
            case "save":
                if let t = body["token"] as? String, !t.isEmpty { Keychain.save(t) }
            case "clear":
                Keychain.delete()
            default:
                break
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            injectSafeArea(webView)
            // 调试用：环境变量里给了令牌就直接写进登录态，跳过登录
            #if DEBUG
            if !debugTokenInjected,
               let token = ProcessInfo.processInfo.environment["YOUJI_DEBUG_TOKEN"], !token.isEmpty {
                debugTokenInjected = true
                let js = "window.youjiToken.save('\(token)'); localStorage.setItem('lc_token', '\(token)'); location.href = '/';"
                webView.evaluateJavaScript(js, completionHandler: nil)
            }
            #endif
        }

        #if DEBUG
        private var debugTokenInjected = false
        #endif

        // 连不上时 5 秒后自动重试一次
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
                webView.load(URLRequest(url: webView.url ?? AppConfig.homeURL,
                                       cachePolicy: .reloadIgnoringLocalCacheData))
            }
        }
    }
}
