#!/bin/bash
# 把「某个账号」的小组件只读令牌写进 iOS 扩展的源码里
#
# 用法：
#   bash tools/生成小组件令牌.command                        # 默认 demo 账号
#   bash tools/生成小组件令牌.command you@mail.com           # 指定账号（按邮箱匹配）
#
# 为什么写死：小组件扩展和主 App 之间共享数据需要 App Group，
# 免费开发者账号不给这个能力。先用「编译时写死」绕过去，换了付费账号再改。
#
# 令牌从运行版的 data/app.db 直接读，不需要密码；
# 如果那个账号还没有令牌，先去 App 设置页点一下「生成小组件令牌」。
set -e
cd "$(dirname "$0")/.."

EMAIL="${1:-demo@local}"
DB="$HOME/Applications/友记-生活助理-源码-v1.7/data/app.db"

if [ ! -f "$DB" ]; then
  echo "✗ 找不到运行版数据库：$DB"
  echo "  先跑一次 bash tools/发布.command"
  exit 1
fi

read -r WT NAME <<<"$(/usr/bin/python3 - "$DB" "$EMAIL" <<'PY'
import sqlite3, sys
db, email = sys.argv[1], sys.argv[2]
c = sqlite3.connect(db)
row = c.execute("""
    select coalesce(s.widget_token,''), coalesce(u.name,'')
    from users u left join settings s on s.user_id = u.id
    where lower(u.email) = lower(?)
""", (email,)).fetchone()
if not row:
    print(" \t")
elif not row[0]:
    print("\t%s" % row[1])
else:
    print("%s\t%s" % (row[0], row[1]))
PY
)"

if [ -z "${WT// /}" ]; then
  echo "✗ 账号 $EMAIL 还没有小组件令牌"
  echo "  去 App「设置」页点一下「生成小组件令牌」，再重跑这条命令"
  exit 1
fi

cat > ios/YouJiWidget/Token.generated.swift <<SWIFT
// 自动生成，勿手改。重新生成：bash tools/生成小组件令牌.command <邮箱>
import Foundation

enum WidgetConfig {
    static let token = "$WT"
    static let baseURLString = "https://mac-mini.tailc3bfc8.ts.net"
}
SWIFT

echo "✓ 令牌已写入 ios/YouJiWidget/Token.generated.swift"
echo "  账号：$EMAIL ${NAME:+（$NAME）}"
echo "  令牌：${WT:0:10}…"
echo
echo "下一步：bash ios/装到手机.command"
