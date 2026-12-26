// 友记 · Mac 桌面组件
//
// 为什么不用 Scriptable：
//   Mac 上 Scriptable 的组件是 iPhone 投过来的镜像，刷新要等系统同步，慢到没法用。
//   这个程序直接在桌面层开一个无边框窗口，每 20 秒自己去拉 /api/widget，
//   页面（/widget.html）和 iPad 组件用同一套设计稿。
//
// 编译：bash tools/编译桌面组件.command
// 自启：~/Library/LaunchAgents/com.friend.widget.plist
//
// 行为：
//   · 窗口层级 desktopIconWindow —— 和桌面图标同级，永远在所有应用窗口下面
//   · 不接收鼠标 —— 挡不住桌面图标；按住 ⌥ 点窗口才进入拖动
//   · 位置拖完记住，存在 UserDefaults
//   · 菜单栏有个小图标：重新载入 / 打开设置 / 退出

import Cocoa
import WebKit

let kServerBase = "http://127.0.0.1:8787"
let kDesignW: CGFloat = 704
let kDesignH: CGFloat = 344
let kMargin: CGFloat = 24

let configDir = ("~/Library/Application Support/YoujiWidget" as NSString).expandingTildeInPath
let configPath = (configDir as NSString).appendingPathComponent("config.json")

// MARK: - 配置

struct Config: Codable {
    var token: String
    var screen: Int?
    var x: Double?
    var y: Double?
}

func readConfig() -> Config? {
    guard let raw = try? String(contentsOfFile: configPath, encoding: .utf8),
          let data = raw.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(Config.self, from: data)
}

func writeConfig(_ c: Config) {
    try? FileManager.default.createDirectory(atPath: configDir, withIntermediateDirectories: true)
    if let data = try? JSONEncoder().encode(c),
       let s = String(data: data, encoding: .utf8) {
        try? s.write(toFile: configPath, atomically: true, encoding: .utf8)
    }
}

// MARK: - 窗口

final class WidgetWindow: NSWindow {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: WidgetWindow!
    var web: WKWebView!
    var statusItem: NSStatusItem?
    var cfg: Config!
    var dragMode = false
    var dragStart: NSPoint = .zero
    var winStart: NSRect = .zero

    func applicationDidFinishLaunching(_ note: Notification) {
        guard let c = readConfig(), !c.token.isEmpty else {
            alert("缺少配置", "先运行 tools/编译桌面组件.command 生成配置。")
            NSApp.terminate(nil)
            return
        }
        cfg = c
        buildWindow()
        buildStatusItem()
        NotificationCenter.default.addObserver(self, selector: #selector(screensChanged),
                                               name: NSApplication.didChangeScreenParametersNotification,
                                               object: nil)
        // 拖拽监听：按住 ⌥ 才允许拖动
        NSEvent.addLocalMonitorForEvents(matching: [.flagsChanged]) { [weak self] e in
            guard let self else { return e }
            let on = e.modifierFlags.contains(.option)
            if on != self.dragMode {
                self.dragMode = on
                self.window.ignoresMouseEvents = !on
            }
            return e
        }
    }

    @objc func screensChanged() { placeWindow() }

    func buildWindow() {
        let rect = NSRect(x: 0, y: 0, width: kDesignW, height: kDesignH)
        window = WidgetWindow(contentRect: rect, styleMask: [.borderless],
                              backing: .buffered, defer: false)
        window.isOpaque = false
        window.backgroundColor = .clear
        window.hasShadow = false
        window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)))
        window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        window.ignoresMouseEvents = true

        let conf = WKWebViewConfiguration()
        conf.suppressesIncrementalRendering = false
        web = WKWebView(frame: rect, configuration: conf)
        web.autoresizingMask = [.width, .height]
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")   // 让圆角外透明
        web.wantsLayer = true
        web.layer?.cornerRadius = 26
        web.layer?.masksToBounds = true
        window.contentView = web

        placeWindow()
        load()
        window.orderFrontRegardless()
    }

    /// 右上角；拖过就按记住的位置
    func placeWindow() {
        let screens = NSScreen.screens
        let screen = (cfg.screen != nil && cfg.screen! < screens.count)
            ? screens[cfg.screen!] : (NSScreen.main ?? screens[0])
        let vf = screen.visibleFrame
        var w = kDesignW
        var h = kDesignH
        let maxW = vf.width - kMargin * 2
        if w > maxW { w = maxW; h = w * kDesignH / kDesignW }
        var x: CGFloat
        var y: CGFloat
        if let sx = cfg.x, let sy = cfg.y {
            x = CGFloat(sx); y = CGFloat(sy)
        } else {
            x = vf.maxX - w - kMargin
            y = vf.maxY - h - kMargin
        }
        window.setFrame(NSRect(x: x, y: y, width: w, height: h), display: true)
    }

    func load() {
        let url = String(format: "%@/widget.html?token=%@", kServerBase,
                         cfg.token.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? cfg.token)
        if let u = URL(string: url) {
            web.load(URLRequest(url: u))
        }
    }

    // 服务没起来时，30 秒后再试
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [weak self] in self?.load() }
    }

    // MARK: 菜单栏

    func buildStatusItem() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.title = "▤"
        let menu = NSMenu()
        menu.addItem(withTitle: "重新载入", action: #selector(reload), keyEquivalent: "r").target = self
        menu.addItem(withTitle: "拖动位置（按住 ⌥ 拖窗口）", action: #selector(showHint), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "打开友记设置", action: #selector(openSettings), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "退出", action: #selector(quit), keyEquivalent: "q").target = self
        item.menu = menu
        statusItem = item
    }

    @objc func reload() { load() }
    @objc func quit() { NSApp.terminate(nil) }
    @objc func openSettings() {
        if let u = URL(string: kServerBase + "/#/settings") { NSWorkspace.shared.open(u) }
    }
    @objc func showHint() {
        alert("怎么挪位置", "按住 ⌥（Option）再拖窗口。松开 ⌥ 就恢复成不接收点击。")
    }

    func alert(_ title: String, _ body: String) {
        let a = NSAlert()
        a.messageText = title
        a.informativeText = body
        a.runModal()
    }

    func applicationWillTerminate(_ note: Notification) {
        // 记住位置
        if let w = window {
            cfg.x = Double(w.frame.origin.x)
            cfg.y = Double(w.frame.origin.y)
            writeConfig(cfg)
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
