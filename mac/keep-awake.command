#!/bin/bash
# 让 Mac 不睡着 + 启动服务（推送必须服务在线才发得出去）
# 用法：终端里 bash mac/keep-awake.command
cd "$(dirname "$0")/.." || exit 1

if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi

PORT=$("$PY" - <<'PYEOF'
import json
try:
    with open("config.json", encoding="utf-8-sig") as f:
        print(int(json.load(f).get("port") or 8787))
except Exception:
    print(8787)
PYEOF
)

echo "正在启动（保持不休眠）…"
echo "本机访问：   http://127.0.0.1:$PORT"
echo "手机访问：   用 Tailscale 的 https 地址（见 MAC-推送配置.md）"
echo ""
echo "按 Ctrl+C 停止"
echo ""

# caffeinate -i：只要这个进程在跑，Mac 就不会因为闲置而休眠
exec caffeinate -i "$PY" server.py "$PORT"