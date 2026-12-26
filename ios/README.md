# 友记 iOS App（原生壳）

> 这是把网页装进原生 App 的第一阶段：**壳**。
> 现在只做一件事——用 WKWebView 显示你现有的网页，验证「在原生容器里长得一样」。

## 目录

```
ios/
├── YouJi.xcodeproj          Xcode 工程
└── YouJi/
    ├── App.swift            入口 + 根视图
    ├── WebView.swift        WKWebView 包装（含调试自动登录）
    ├── Info.plist           权限、ATS、启动画面
    └── Assets.xcassets      图标、主题色
```

## 怎么跑

### 在 Xcode 里（推荐）

```bash
open ios/YouJi.xcodeproj
```

然后按 **⌘R**。

> ⚠️ Xcode 27 里原来的「Simulator」已经并进了 **DeviceHub**：
> `open /Applications/Xcode.app/Contents/Applications/DeviceHub.app`

### 命令行

```bash
xcodebuild -project ios/YouJi.xcodeproj -scheme YouJi \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  -derivedDataPath /tmp/youji-dd CODE_SIGNING_ALLOWED=NO build

xcrun simctl boot "iPhone 18 Pro"
xcrun simctl install "iPhone 18 Pro" /tmp/youji-dd/Build/Products/Debug-iphonesimulator/YouJi.app
xcrun simctl launch "iPhone 18 Pro" com.friend.youji
xcrun simctl io "iPhone 18 Pro" screenshot /tmp/shot.png
```

## 地址是怎么定的

`App.swift` 里的 `AppConfig.homeURL`：

- **模拟器** → `http://127.0.0.1:8787/`（连你 Mac 上的服务）
- **真机** → `https://mac-mini.tailc3bfc8.ts.net/`

## 调试技巧

### 1. 用 Safari 调 App 里的网页

App 跑起来之后：

```
Mac 上 Safari → 开发 → 模拟器 → 友记
```

会得到完整的 Web Inspector：看 DOM、改 CSS 实时生效、看网络、打断点。
（真机需要：iPhone 设置 → Safari → 高级 → 打开网页检查器）

`WebView.swift` 里设了 `web.isInspectable = true`，这行就是为它开的。

### 2. 跳过登录（调试用）

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@local","password":"demo1234"}' | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")

SIMCTL_CHILD_YOUJI_DEBUG_TOKEN="$TOKEN" xcrun simctl launch "iPhone 18 Pro" com.friend.youji
```

App 启动后会把令牌写进 localStorage 并跳回首页，省得每次手动登录。
**只在 Debug 编译里生效**（`#if DEBUG`），Release 包里没有这段。

## 桌面小组件（WidgetKit）

```
ios/YouJiWidget/
├── YouJiWidget.swift     Widget 注册 + 时间线
├── Renderer.swift        按设计稿坐标用 Canvas 画（五种尺寸）
├── WidgetData.swift      /api/widget 数据模型 + 请求
├── Design.swift          配色和组件（旧版，保留）
└── Token.generated.swift 只读令牌（脚本生成）
```

**坐标来源**：`web-app/public/widget.js` 的 `const L` 表。
⚠️ `docs/widget-design/SPEC.md` 的文字有的已经过时（比如中号倒计时 y 写 92，源码是 100），**改之前以 widget.js 为准**。

**本地预览（不用装手机）**：

```bash
bash tools/小组件预览.command      # 出 5 张 PNG 到 /tmp/widget-render
```

**调试虚线框**：编译时加 `OTHER_SWIFT_FLAGS='-DWIDGET_DEBUG'`，
每个卡片/文字都会套虚线框，用来量间距和圆角。正式版不要带。

**竖版特殊处理**：手机上超大竖版真实尺寸是 **247×420**（不是设计稿的 338×507），
所以纵向按实际高度动态重排（`TallLayout.dynamic(h:)`），横向沿用设计值。

**刷新**：打开 App 会调 `WidgetCenter.reloadAllTimelines()` 强制重画，
否则改完样式要等最多 20 分钟。

## 已验证

- [x] 编译通过（Xcode 27.3 / iOS 27.3 模拟器）
- [x] 全屏铺满，状态栏不遮挡内容
- [x] 登录页渲染正常
- [x] 登录后首页完整（资产、待办、课表、底部导航）
- [x] 模拟器能连本机服务（`127.0.0.1:8787`）
- [x] **真机（iPhone 17 Pro Max）安装并运行**
- [x] **原生壳里不再请求 `sw.js` / `manifest`**
- [x] **登录态存系统钥匙串，覆盖安装后自动登录**
- [x] **WidgetKit 小组件（小/中/大/超大横/手机竖版）真机可用**
- [x] **免费开发者账号可以签名并运行小组件扩展**
- [x] **顶部安全区由原生注入，标题不再被状态栏遮住**

## 原生和网页怎么共存

同一份网页代码，两边都对：

| | 浏览器 / PWA | 原生壳 |
|---|---|---|
| Service Worker | 注册（离线可用）| **不注册** |
| 「添加到主屏幕」提示 | 显示 | **跳过** |
| 令牌存储 | localStorage | localStorage + **钥匙串** |

靠的是一行注入的标记：

```js
window.__YOUJI_NATIVE__ = true;   // WebView.swift 在页面脚本前注入
```

网页侧读它（`web-app/src/lib/native.ts`）决定走哪条路。

## 下一步（见 docs/NATIVE-MIGRATION.md）

1. 拆掉 PWA 补丁（sw.js / manifest / 安装检测）
2. 登录态换 Keychain
3. 加 WidgetKit 小组件
4. 推送换 APNs（要付费账号）
