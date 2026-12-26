#!/bin/bash
# 本地渲染小组件预览图（不用装到手机）
# 出图：/tmp/widget-render/*.png
set -e
cd "$(dirname "$0")/.."

# 拿最新数据
TOKEN=$(curl -s -X POST http://127.0.0.1:8787/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"demo@local","password":"demo1234"}' \
  | /usr/bin/python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
WT=$(curl -s http://127.0.0.1:8787/api/widget/token -H "Authorization: Bearer $TOKEN" \
  | /usr/bin/python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
curl -s "http://127.0.0.1:8787/api/widget?token=$WT" > /tmp/youji-snap.json

cd tools/widget-render
swiftc -O -parse-as-library -o /tmp/wrender main.swift \
  ../../ios/YouJiWidget/Renderer.swift \
  ../../ios/YouJiWidget/WidgetData.swift \
  ../../ios/YouJiWidget/Token.generated.swift
/tmp/wrender
