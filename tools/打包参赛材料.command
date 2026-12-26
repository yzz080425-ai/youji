#!/bin/bash
# 把参赛材料打成一个 zip，方便作为邮件附件发送
#
# 用法：
#   1. 把录好的视频重命名成「友记-演示.mp4」，放到桌面上
#   2. 双击本文件
#   3. 桌面会生成「友记-参赛材料.zip」
set -e
cd "$(dirname "$0")/.."

STAGE="$(mktemp -d)"
OUT="$HOME/Desktop/友记-参赛材料.zip"
VIDEO="$HOME/Desktop/友记-演示.mp4"

echo "════════════════════════════════════════"
echo "  打包参赛材料"
echo "════════════════════════════════════════"
echo

python3 - "$STAGE" <<'PY'
import io, sys
stage = sys.argv[1]
md = io.open("docs/competition/作品简介.md", encoding="utf-8").read()
body = md.split("---")[1].strip()
io.open(stage + "/作品简介.txt", "w", encoding="utf-8").write(
    "友记 · 生活助理\n\n" + body + "\n\n"
    "体验地址：https://mac-mini.tailc3bfc8.ts.net\n"
    "演示账号：demo@local / demo1234\n"
    "代码仓库：https://github.com/yzz080425-ai/youji\n"
    "开发者：叶政泽　19883735067　2968728122@qq.com\n"
)
PY
echo "  ✓ 作品简介.txt"

if [ -f "docs/career/友记-开发决策记录.pdf" ]; then
  cp "docs/career/友记-开发决策记录.pdf" "$STAGE/友记-开发决策记录.pdf"
  echo "  ✓ 友记-开发决策记录.pdf"
fi

if [ -f "$VIDEO" ]; then
  cp "$VIDEO" "$STAGE/友记-演示.mp4"
  SIZE=$(du -m "$VIDEO" | cut -f1)
  echo "  ✓ 友记-演示.mp4（${SIZE}MB）"
  if [ "$SIZE" -gt 50 ]; then
    echo "    ⚠️ 超过 50MB，163 邮箱可能发不出去，先用剪映压缩一版"
  fi
else
  echo "  ⚠️ 没找到桌面的「友记-演示.mp4」"
  echo "     录好后重命名放到桌面，再跑一次本文件"
fi

rm -f "$OUT"
python3 - "$STAGE" "$OUT" <<'PY'
import os, sys, zipfile
stage, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name in sorted(os.listdir(stage)):
        z.write(os.path.join(stage, name), name)
PY
rm -rf "$STAGE"

echo
echo "════════════════════════════════════════"
echo "  ✓ 已生成：$OUT"
echo "════════════════════════════════════════"
echo
echo "接下来："
echo "  1. 收件人：fourthwave@vip.163.com"
echo "  2. 主题：姓名+联系方式+作品简介"
echo "     原文见 docs/career/参赛邮件.md"
echo "  3. 正文同样照那份文件复制，加入这个 zip"
echo
read -r -p "按回车关闭这个窗口"
