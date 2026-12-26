#!/bin/bash
# 一次性安装「登录后自动启动服务 + 自动开 HTTPS 隧道」
# 用法：终端里 bash mac/install-autostart.command
# 卸载：bash mac/uninstall-autostart.command

set -e
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/com.friend.lifeassistant.plist"
LABEL="com.friend.lifeassistant"

echo "项目目录：$APP_DIR"

# 找 tailscale 可执行文件
TS=""
for p in "/Applications/Tailscale.app/Contents/MacOS/Tailscale" "$(command -v tailscale 2>/dev/null || true)"; do
  if [ -n "$p" ] && [ -x "$p" ]; then TS="$p"; break; fi
done

if [ -z "$TS" ]; then
  echo ""
  echo "⚠️  没找到 Tailscale。"
  echo "    没有它的话，手机连不上、也收不到推送。"
  echo "    先装：https://tailscale.com/download/mac  （装完再跑一次这个脚本）"
  echo ""
  read -r -p "仍然继续安装「只启动服务、不开隧道」？(y/N) " ans
  [ "$ans" = "y" ] || [ "$ans" = "Y" ] || exit 1
fi

if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi

mkdir -p "$HOME/Library/LaunchAgents"

{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
  echo '<plist version="1.0">'
  echo '<dict>'
  echo "  <key>Label</key><string>$LABEL</string>"
  echo '  <key>ProgramArguments</key>'
  echo '  <array>'
  echo '    <string>/bin/bash</string>'
  echo '    <string>-lc</string>'
  if [ -n "$TS" ]; then
    echo "    <string>cd '$APP_DIR' && '$TS' serve --bg $(python3 -c "print(8787)" 2>/dev/null || echo 8787) >/dev/null 2>&1; exec caffeinate -i $PY server.py</string>"
  else
    echo "    <string>cd '$APP_DIR' && exec caffeinate -i $PY server.py</string>"
  fi
  echo '  </array>'
  echo '  <key>RunAtLoad</key><true/>'
  echo '  <key>KeepAlive</key><false/>'
  echo '  <key>StandardOutPath</key>'
  echo '  <string>'"$APP_DIR"'/data/server.log</string>'
  echo '  <key>StandardErrorPath</key>'
  echo '  <string>'"$APP_DIR"'/data/server.log</string>'
  echo '  <key>WorkingDirectory</key><string>'"$APP_DIR"'</string>'
  echo '</dict>'
  echo '</plist>'
} > "$PLIST"

mkdir -p "$APP_DIR/data"
launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"

echo ""
echo "✅ 已安装：$PLIST"
echo "   下次登录 Mac 会自动启动服务（并且保持不休眠）。"
echo ""
echo "现在立刻启动一次："
echo "   launchctl start $LABEL"
echo ""
echo "看日志：  tail -f '$APP_DIR/data/server.log'"
echo "卸载：    bash mac/uninstall-autostart.command"