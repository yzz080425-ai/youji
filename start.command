#!/bin/bash
# macOS / Linux 启动脚本（双击不行就在终端里运行：bash start.command）
cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
  PY=python3
elif command -v python >/dev/null 2>&1; then
  PY=python
else
  echo "没找到 Python。先装一个：https://www.python.org/downloads/"
  echo "（或者终端运行 brew install python）"
  read -r -p "按回车退出…" _
  exit 1
fi

PORT=$("$PY" - <<'PYEOF'
import json, os
p = os.path.join(os.path.dirname(os.path.abspath("server.py")), "config.json")
try:
    with open("config.json", encoding="utf-8-sig") as f:
        print(int(json.load(f).get("port") or 8787))
except Exception:
    print(8787)
PYEOF
)

echo "正在启动生活助理…"
echo "端口：$PORT"
echo "打开浏览器访问： http://127.0.0.1:$PORT"
echo "演示账号：demo@local / demo1234"
echo "（按 Ctrl+C 停止服务）"
echo ""
exec "$PY" server.py "$PORT"