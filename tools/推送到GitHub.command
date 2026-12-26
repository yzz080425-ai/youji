#!/bin/bash
# 把友记的代码推到 GitHub
#
# 用法：双击这个文件，按提示粘贴仓库地址。
# 需要一次性输入：GitHub 用户名 + Personal Access Token（不是登录密码，下面会教怎么生成）
set -e
cd "$(dirname "$0")/.."

echo "════════════════════════════════════════"
echo "  把「友记」推到 GitHub"
echo "════════════════════════════════════════"
echo
echo "如果你还没建仓库，先去浏览器（代理要开着）："
echo "  https://github.com/new"
echo
echo "  仓库名填：youji"
echo "  Owner：你的账号"
echo "  Visibility：Public（比赛要能点开）"
echo "  【不要】勾 Add a README file / .gitignore / license"
echo "  点 Create repository"
echo
echo "建完后页面会显示仓库地址，形如："
echo "  https://github.com/你的用户名/youji.git"
echo

if git remote get-url origin >/dev/null 2>&1; then
  echo "当前已配置：$(git remote get-url origin)"
  read -r -p "要换地址吗？直接回车跳过，或粘贴新地址：" NEW
  [ -n "$NEW" ] && git remote set-url origin "$NEW" && echo "✓ 已更新"
else
  read -r -p "把仓库地址粘贴到这里，回车确认：" URL
  if [ -z "$URL" ]; then echo "✗ 没填地址，退出"; read -r -p "按回车关闭"; exit 1; fi
  git remote add origin "$URL"
  echo "✓ 已设置：$URL"
fi

echo
echo "────────────────────────────────────────"
echo "  下一步会要求输入用户名和密码"
echo "────────────────────────────────────────"
echo
echo "  Username：你的 GitHub 用户名"
echo "  Password：**不是登录密码**，是 Personal Access Token"
echo
echo "  还没生成过？打开（代理要开着）："
echo "    https://github.com/settings/tokens/new"
echo "    · Note 填：youji"
echo "    · Expiration 选：90 days"
echo "    · 勾选 repo（整行都勾）"
echo "    · 拉到底点 Generate token"
echo "    · 复制 ghp_ 开头的那一串（只显示一次）"
echo
read -r -p "准备好了按回车开始推送…"

git config credential.helper osxkeychain
git config http.proxy http://127.0.0.1:7890
git config https.proxy http://127.0.0.1:7890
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
  echo "  1. 浏览器打开上面的地址，确认 README 和三张截图正常显示"
  echo "  2. 在仓库搜索框搜 2968728122，应该搜不到"
  echo "  3. 把地址填进报名表"
  echo
else
  echo
  echo "✗ 推送失败，常见原因："
  echo "  · token 复制少了或过期了 → 重新生成一个"
  echo "  · 仓库不是空的（勾了 README）→ 删掉重建一个空仓库"
  echo "  · 代理没开 → 打开 ApexCore 再试"
  echo
fi
read -r -p "按回车关闭这个窗口"
