#!/bin/bash
# 把友记的代码推到 Gitee（码云）
#
# 用法：双击这个文件，按提示粘贴仓库地址即可。
# 第一次会要求输入 Gitee 的用户名和密码，输一次之后系统会记住。
set -e
cd "$(dirname "$0")/.."

echo "════════════════════════════════════════"
echo "  把「友记」推到 Gitee"
echo "════════════════════════════════════════"
echo

# 已经有 origin 就先看看
if git remote get-url origin >/dev/null 2>&1; then
  echo "当前已配置的仓库地址："
  echo "  $(git remote get-url origin)"
  echo
  read -r -p "要换一个地址吗？直接回车跳过，或粘贴新地址：" NEW
  if [ -n "$NEW" ]; then
    git remote set-url origin "$NEW"
    echo "✓ 已更新地址"
  fi
else
  echo "第 1 步：在浏览器打开 https://gitee.com/projects/new"
  echo "  · 仓库名称填：youji"
  echo "  · 路径会自动填成 youji"
  echo "  · 选择「开源」（公开）"
  echo "  · 【不要】勾选「使用 Readme 文件初始化这个仓库」"
  echo "  · 点「创建」"
  echo
  echo "第 2 步：创建完成后，页面上会显示仓库地址"
  echo "  形如：https://gitee.com/你的用户名/youji.git"
  echo
  read -r -p "把仓库地址粘贴到这里，回车确认：" URL
  if [ -z "$URL" ]; then
    echo "✗ 没填地址，退出"
    exit 1
  fi
  git remote add origin "$URL"
  echo "✓ 已设置仓库地址：$URL"
fi

echo
echo "第 3 步：开始推送（第一次会要用户名和密码）"
echo "────────────────────────────────────────"
echo

git config credential.helper osxkeychain
git branch -M main 2>/dev/null || true

if git push -u origin main; then
  echo
  echo "════════════════════════════════════════"
  echo "  ✓ 推送成功"
  echo "════════════════════════════════════════"
  REPO=$(git remote get-url origin | sed 's/\.git$//')
  echo
  echo "仓库地址：$REPO"
  echo
  echo "接下来："
  echo "  1. 用浏览器打开上面这个地址，确认 README 和三张截图显示正常"
  echo "  2. 在仓库页搜索 2968728122，应该搜不到（搜到就立刻停）"
  echo "  3. 把地址填进报名表的「代码仓库」一栏"
  echo
  read -r -p "按回车关闭这个窗口"
else
  echo
  echo "✗ 推送失败"
  echo
  echo "常见原因："
  echo "  · 用户名或密码输错 —— 重新双击本文件再试一次"
  echo "  · 仓库地址填错 —— 确认结尾是 .git"
  echo "  · 仓库里已经有 README —— 需要先建一个空仓库"
  echo
  read -r -p "按回车关闭这个窗口"
  exit 1
fi
