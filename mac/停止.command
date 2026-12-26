#!/bin/bash
# 停止后台运行的服务
cd "$(dirname "$0")/.." || exit 1

if pkill -f "server.py" 2>/dev/null; then
  echo "✅ 已停止服务"
else
  echo "服务本来就没在跑"
fi

TS="/Applications/Tailscale.app/Contents/MacOS/Tailscale"
[ -x "$TS" ] || TS="$(command -v tailscale 2>/dev/null)"
if [ -n "$TS" ] && [ -x "$TS" ]; then
  "$TS" serve --bg off >/dev/null 2>&1 && echo "✅ 已关闭 https 隧道"
fi
read -r -p "按回车关闭…" _