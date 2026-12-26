#!/bin/bash
# 把服务暴露成「公网 https 地址」——手机不装 Tailscale 也能打开
# 用法：bash mac/开公网地址.command
#
# 和「一键启动」的区别：
#   一键启动 = serve（只有你自己的 Tailscale 设备能访问，手机必须装 Tailscale）
#   本脚本   = funnel（任何人凭链接都能访问，手机不用装任何东西）

cd "$(dirname "$0")/.." || exit 1

PORT=$(
  if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi
  "$PY" - <<'PYEOF'
import json
try:
    with open("config.json", encoding="utf-8-sig") as f:
        print(int(json.load(f).get("port") or 8787))
except Exception:
    print(8787)
PYEOF
)

TS=""
for p in "/Applications/Tailscale.app/Contents/MacOS/Tailscale" "$(command -v tailscale 2>/dev/null || true)"; do
  if [ -n "$p" ] && [ -x "$p" ]; then TS="$p"; break; fi
done

if [ -z "$TS" ]; then
  echo "❌ 没找到 Tailscale，先装：https://tailscale.com/download/mac"
  read -r -p "按回车关闭…" _
  exit 1
fi

echo "════════════════════════════════════════"
echo "  开启公网地址（手机不用装 Tailscale）"
echo "════════════════════════════════════════"
echo ""

# 先确认服务在跑
if ! curl -s --max-time 2 "http://127.0.0.1:$PORT/api/health" | grep -q '"ok"'; then
  echo "⚠️  本机服务没在跑，先运行： bash mac/一键启动.command"
  echo "   （或者继续，隧道开好后服务起来也能访问）"
  echo ""
fi

echo "… 正在开启（需要管理员权限，会要你输 Mac 密码）"
echo ""

sudo "$TS" funnel --bg "$PORT"

echo ""
echo "────────────────────────────────────────"
STATUS=$(sudo "$TS" serve status 2>/dev/null)
echo "$STATUS"
echo "────────────────────────────────────────"

URL=$(echo "$STATUS" | grep -o 'https://[^ ]*' | head -1)
if [ -n "$URL" ]; then
  echo ""
  echo "✅ 手机打开这个地址（不用装 Tailscale）："
  echo ""
  echo "      $URL"
  echo ""
  echo "iPhone：Safari 打开 → 分享 → 添加到主屏幕 → 从图标进入 → 设置 → 推送 → 打开"
else
  echo ""
  echo "⚠️  没拿到地址。如果刚才那行提示里有链接，点开它启用 Funnel，然后重新运行本脚本。"
  echo "   也可以手动检查："
  echo "   https://login.tailscale.com/admin/dns      （开启 HTTPS Certificates）"
  echo "   https://login.tailscale.com/admin/acls     （确认允许 funnel）"
fi

echo ""
read -r -p "按回车关闭这个窗口（隧道会继续在后台跑）…" _