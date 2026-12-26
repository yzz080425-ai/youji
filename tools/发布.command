#!/bin/bash
# 友记 · 一键发布
#
# 为什么有两份：
#   工作区 ~/Documents/友记-生活助理-源码-v1.7    ← 改代码在这里（对话工作区）
#   运行版 ~/Applications/友记-生活助理-源码-v1.7  ← 服务跑这一份，因为 macOS
#                                                    隐私保护不让开机自启读「文稿」
#
# 改完代码跑这个脚本，把工作区同步到运行版、重新构建前端、重启服务。
#
# 用法：bash tools/发布.command

set -e

DOC="$HOME/Documents/友记-生活助理-源码-v1.7"
LIVE="$HOME/Applications/友记-生活助理-源码-v1.7"
NODE="$HOME/.local/node/bin"

if [ ! -d "$DOC" ]; then echo "✗ 找不到工作区：$DOC"; exit 1; fi
if [ ! -d "$LIVE" ]; then echo "✗ 找不到运行版：$LIVE"; exit 1; fi

echo "① 同步代码 工作区 → 运行版（保留 data 和 node_modules）"
rsync -a --delete \
  --exclude 'data/' \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  "$DOC/" "$LIVE/"
echo "   完成"

echo "② 构建前端"
if [ -x "$NODE/node" ]; then
  cd "$LIVE/web-app"
  PATH="$NODE:$PATH" node node_modules/typescript/bin/tsc -b
  PATH="$NODE:$PATH" node node_modules/vite/bin/vite.js build > /dev/null
  echo "   完成"
else
  echo "   ⚠ 没找到 node（$NODE），跳过构建"
fi

echo "③ 重启服务"
launchctl kickstart -k "gui/$(id -u)/com.friend.lifeassistant"
for i in 1 2 3 4 5 6 7 8; do
  sleep 1
  if curl -s --max-time 2 http://127.0.0.1:8787/api/health | grep -q '"ok"'; then
    echo "   服务已起来"
    break
  fi
done

echo "④ 检查"
printf "   本地： "; curl -s --max-time 3 http://127.0.0.1:8787/api/health || echo "无响应"
printf "\n   版本： "; curl -s --max-time 3 http://127.0.0.1:8787/sw.js | sed -n '2p'
printf "   公网： "; curl -s -o /dev/null -w "%{http_code}\n" --max-time 12 \
  https://mac-mini.tailc3bfc8.ts.net/api/health

echo
echo "✓ 发布完成"
