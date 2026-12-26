#!/bin/bash
# 友记 · 装到真机
#
# 免费账号的签名 7 天过期，到期后跑这个重装一次即可。
# 用法：bash ios/装到手机.command

set -e

DEVICE="00008150-000D54541110C01C"      # iPhoneyzz (iPhone 17 Pro Max)
BUNDLE="com.friend.youji"
DD="/tmp/youji-dd-device"
APP="$DD/Build/Products/Debug-iphoneos/YouJi.app"

cd "$(dirname "$0")/.."

echo "① 编译并签名"
xcodebuild -project ios/YouJi.xcodeproj -scheme YouJi \
  -destination "platform=iOS,id=$DEVICE" \
  -derivedDataPath "$DD" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  build 2>&1 | grep -E "error:|BUILD" || true

if [ ! -d "$APP" ]; then
  echo "  ✗ 没编出来，看上面的报错"
  exit 1
fi
echo "   完成"

echo "② 装到手机"
xcrun devicectl device install app --device "$DEVICE" "$APP" 2>&1 | grep -E "bundleID|error|App installed" || true

echo "③ 启动"
xcrun devicectl device process launch --device "$DEVICE" "$BUNDLE" 2>&1 | tail -2

echo
echo "✓ 完成。第一次装如果启动失败，去手机上信任一下证书："
echo "  设置 → 通用 → VPN与设备管理 → Apple Development: 8619883735067 → 信任"
