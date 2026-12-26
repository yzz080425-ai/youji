#!/bin/bash
# 友记 · 编译并安装 Mac 桌面组件
#
# 干什么：
#   ① 用 swiftc 把 DesktopWidget.swift 编成 /Applications 里的 .app
#   ② 从运行版的数据库读小组件令牌，写进配置
#   ③ 装开机自启（LaunchAgent）
#   ④ 起起来
#
# 用法：bash tools/编译桌面组件.command
# 重装：改完 Swift 再跑一次就行

set -e

DOC="$HOME/Documents/友记-生活助理-源码-v1.7"
LIVE="$HOME/Applications/友记-生活助理-源码-v1.7"
APP="$HOME/Applications/友记桌面组件.app"
BIN="$APP/Contents/MacOS/YoujiWidget"
SRC="$DOC/mac/widget/DesktopWidget.swift"
CFG_DIR="$HOME/Library/Application Support/YoujiWidget"
PLIST="$HOME/Library/LaunchAgents/com.friend.widget.plist"

echo "① 编译"
if ! command -v swiftc >/dev/null 2>&1; then
  echo "  ✗ 没找到 swiftc，先装 Xcode 命令行工具：xcode-select --install"
  exit 1
fi
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<PLISTXML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>友记桌面组件</string>
  <key>CFBundleIdentifier</key><string>com.friend.widget</string>
  <key>CFBundleExecutable</key><string>YoujiWidget</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLISTXML

swiftc -O "$SRC" -o "$BIN" -framework Cocoa -framework WebKit
codesign --force --sign - "$APP" >/dev/null 2>&1 || true
echo "   完成：$APP"

echo "② 读令牌"
DB="$LIVE/data/app.db"
if [ ! -f "$DB" ]; then echo "  ✗ 找不到数据库：$DB"; exit 1; fi
TOKEN=$(sqlite3 "$DB" "SELECT widget_token FROM settings WHERE widget_token IS NOT NULL AND widget_token<>'' LIMIT 1;" 2>/dev/null || true)
if [ -z "$TOKEN" ]; then
  echo "  ✗ 还没有小组件令牌。先在友记 → 设置 → 桌面小组件里点一次生成。"
  exit 1
fi
mkdir -p "$CFG_DIR"
printf '{"token":"%s"}\n' "$TOKEN" > "$CFG_DIR/config.json"
echo "   已写入 $CFG_DIR/config.json"

echo "③ 装开机自启"
cat > "$PLIST" <<PLISTXML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.friend.widget</string>
  <key>ProgramArguments</key><array><string>$BIN</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>LimitLoadToSessionType</key><string>Aqua</string>
  <key>StandardErrorPath</key><string>/tmp/youji-widget.log</string>
  <key>StandardOutPath</key><string>/tmp/youji-widget.log</string>
</dict></plist>
PLISTXML
launchctl bootout "gui/$(id -u)/com.friend.widget" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || true
launchctl kickstart -k "gui/$(id -u)/com.friend.widget" 2>/dev/null || true

echo "④ 检查"
sleep 2
if pgrep -f "YoujiWidget" >/dev/null; then
  echo "   ✓ 组件进程在跑（PID $(pgrep -f YoujiWidget | head -1)）"
else
  echo "   ⚠ 进程没起来，看日志：tail -20 /tmp/youji-widget.log"
fi
echo
echo "✓ 完成。桌面右上角应该出现了。"
echo "  挪位置：按住 ⌥ 拖。菜单栏 ▤ 可以重新载入 / 退出。"
