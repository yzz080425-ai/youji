#!/bin/bash
# 卸载开机自启
PLIST="$HOME/Library/LaunchAgents/com.friend.lifeassistant.plist"
if [ -f "$PLIST" ]; then
  launchctl unload "$PLIST" 2>/dev/null || true
  rm -f "$PLIST"
  echo "✅ 已卸载开机自启"
else
  echo "没有找到自启配置，无需卸载"
fi