#!/bin/bash
# 一键启动：跑起服务 + 开 https 隧道 + 打印手机地址
# 用法：终端里输入  bash mac/一键启动.command   （或者把文件拖进终端）
#
# 做了三件事：
#   1. 后台启动服务（顺便让 Mac 不休眠）
#   2. 用 Tailscale 把 8787 变成 https 地址
#   3. 打印出手机的访问地址，并在 Mac 上打开浏览器

cd "$(dirname "$0")/.." || exit 1
APP_DIR="$(pwd)"

echo "════════════════════════════════════════"
echo "  生活助理 · 一键启动"
echo "════════════════════════════════════════"
echo ""

# ---------- 1. 找 Python ----------
if command -v python3 >/dev/null 2>&1; then
  PY=python3
elif command -v python >/dev/null 2>&1; then
  PY=python
else
  echo "❌ 没找到 Python。"
  echo ""
  echo "   去这里下载安装（一路点「继续」就行）："
  echo "   https://www.python.org/downloads/"
  echo ""
  echo "   装完关掉这个窗口，重新打开再试一次。"
  read -r -p "按回车关闭…" _
  exit 1
fi
echo "✓ Python：$($PY --version 2>&1)"

# ---------- 2. 读端口 ----------
PORT=$("$PY" - <<'PYEOF'
import json
try:
    with open("config.json", encoding="utf-8-sig") as f:
        print(int(json.load(f).get("port") or 8787))
except Exception:
    print(8787)
PYEOF
)
echo "✓ 端口：$PORT"

# ---------- 3. 已经在跑就不重复启动 ----------
if curl -s --max-time 2 "http://127.0.0.1:$PORT/api/health" | grep -q '"ok"'; then
  echo "✓ 服务已经在运行，不重复启动"
else
  mkdir -p data
  nohup caffeinate -i "$PY" server.py "$PORT" >> data/server.log 2>&1 &
  echo "… 正在启动服务"
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    if curl -s --max-time 2 "http://127.0.0.1:$PORT/api/health" | grep -q '"ok"'; then break; fi
  done
  if curl -s --max-time 2 "http://127.0.0.1:$PORT/api/health" | grep -q '"ok"'; then
    echo "✓ 服务已启动"
  else
    echo "❌ 服务没起来，最后 15 行日志："
    echo "───────────────────────────────"
    tail -n 15 data/server.log 2>/dev/null
    echo "───────────────────────────────"
    read -r -p "按回车关闭…" _
    exit 1
  fi
fi

# ---------- 4. 找 Tailscale ----------
TS=""
for p in "/Applications/Tailscale.app/Contents/MacOS/Tailscale" "$(command -v tailscale 2>/dev/null || true)"; do
  if [ -n "$p" ] && [ -x "$p" ]; then TS="$p"; break; fi
done

echo ""
if [ -z "$TS" ]; then
  echo "⚠️  没找到 Tailscale —— 手机暂时收不到推送。"
  echo ""
  echo "   下载安装（点 Download / 继续 / 允许）："
  echo "   https://tailscale.com/download/mac"
  echo ""
  echo "   装好、登录之后，直接重新运行本脚本就行，"
  echo "   **不需要在菜单里找 Install CLI**（脚本会用 App 里的完整路径）。"
  echo ""
  echo "   现在只能本机用： http://127.0.0.1:$PORT"
  open "http://127.0.0.1:$PORT" 2>/dev/null
  read -r -p "按回车关闭…" _
  exit 0
fi
echo "✓ Tailscale：$TS"

# ---------- 5. 确认 Tailscale 在运行、已登录 ----------
if ! "$TS" status >/dev/null 2>&1; then
  echo "… Tailscale 没在运行，帮你打开"
  open -a Tailscale 2>/dev/null
  sleep 4
fi

if ! "$TS" status 2>/dev/null | grep -q "100\."; then
  echo ""
  echo "⚠️  Tailscale 好像还没登录（或者没连上）。"
  echo "   点右上角菜单栏的 Tailscale 图标 → Login，登录后重新运行本脚本。"
  echo ""
fi

# ---------- 6. 开 https ----------
echo "… 正在开启 https 隧道"
SERVE_ERR=$("$TS" serve --bg "$PORT" 2>&1)
if ! echo "$SERVE_ERR" | grep -qi "error\|denied\|failed\|not permitted"; then
  SERVE_ERR=""
fi

# 没权限的话用 sudo 再试一次（会提示输入 Mac 密码）
if [ -n "$SERVE_ERR" ]; then
  echo "… 需要管理员权限，请输入 Mac 开机密码（输入时不显示字符，正常）"
  sudo "$TS" serve --bg "$PORT" >/dev/null 2>&1 || true
fi

URL=$("$TS" serve status 2>/dev/null | grep -o 'https://[^ ]*' | head -1)
if [ -z "$URL" ]; then
  URL=$(sudo "$TS" serve status 2>/dev/null | grep -o 'https://[^ ]*' | head -1)
fi

if [ -z "$URL" ]; then
  echo ""
  echo "❌ https 隧道没开起来。"
  echo ""
  echo "   先看具体报错（把结果发我）："
  echo "   sudo \"$TS\" serve --bg $PORT"
  echo ""
  echo "   最常见的两个原因："
  echo "   1) Tailscale 没登录 —— 点菜单栏图标 Login"
  echo "   2) 后台没开 HTTPS —— 打开下面这个页面，找 HTTPS Certificates 点 Enable："
  echo "      https://login.tailscale.com/admin/dns"
  echo ""
  open "https://login.tailscale.com/admin/dns" 2>/dev/null
  read -r -p "按回车关闭…" _
  exit 1
fi

# 去掉末尾斜杠
URL="${URL%/}"

echo ""
echo "════════════════════════════════════════"
echo "  ✅ 全部就绪"
echo "════════════════════════════════════════"
echo ""
echo "  手机打开这个地址（复制下面这行）："
echo ""
echo "      $URL"
echo ""
echo "  演示账号： demo@local  密码： demo1234"
echo ""
echo "  iPhone：Safari 打开 → 分享 → 添加到主屏幕 →"
echo "          从主屏幕图标进入 → 设置 → 推送 → 打开"
echo ""
echo "  Mac 本机也能用： http://127.0.0.1:$PORT"
echo ""
echo "  关闭服务：   bash mac/停止.command"
echo "  看日志：     tail -f data/server.log"
echo ""
echo "════════════════════════════════════════"

open "http://127.0.0.1:$PORT" 2>/dev/null
read -r -p "按回车关闭这个窗口（服务会继续在后台跑）…" _
