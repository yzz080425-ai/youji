#!/usr/bin/env python3
"""接口快照：把只读接口的响应存成基线，改完代码再比一次。

用法：
    python3 tools/api_snapshot.py            # 生成/更新基线 docs/api-baseline.json
    python3 tools/api_snapshot.py --check    # 和基线比对，有差异返回 1

只采集 GET 只读接口，不碰任何写接口，所以对线上库安全。

约定：分层的「接口冻结」指的是
  - 路径、方法不变
  - 响应里的字段名、嵌套结构、类型不变
默认只比「字段名 + 嵌套结构」，标量值一律不参与比较——这样同一份基线
既能校验线上有数据的库，也能校验刚建好的空库。加 --strict 才连数值一起比。
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("YOUJI_BASE", "http://127.0.0.1:8787")
EMAIL = os.environ.get("YOUJI_EMAIL", "demo@local")
PASSWORD = os.environ.get("YOUJI_PASSWORD", "demo1234")

# 只读 GET 接口（写接口会让数据变化，收益低风险高，不纳入快照）
ROUTES = [
    "/api/auth/mode",
    "/api/me",
    "/api/dashboard",
    "/api/expenses",
    "/api/accounts",
    "/api/categories",
    "/api/todos",
    "/api/timetable",
    "/api/settings",
    "/api/push/vapid",
    "/api/push/last",
    "/api/subscription",
]


def request(path, method="GET", body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode() or "null")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "null")


def shape(value):
    """把响应压成「结构指纹」：只看键名和容器结构，不看具体内容。

    规则：
      - 标量（字符串/数字/布尔/null）一律记成 "value"，值变动不算契约变化
      - 对象记成 {键: 指纹}
      - 列表记成 {"$list": [元素指纹...]}；空列表记 {"$list": None}，
        因为空表推不出元素长什么样，比较时遇到 None 就跳过元素比对
    """
    if isinstance(value, dict):
        return {k: shape(v) for k, v in sorted(value.items())}
    if isinstance(value, list):
        if not value:
            return {"$list": None}
        seen, out = set(), []
        for item in value:
            sig = json.dumps(shape(item), ensure_ascii=False, sort_keys=True)
            if sig not in seen:
                seen.add(sig)
                out.append(shape(item))
        return {"$list": out}
    return "value"


def compare(old, new, path="", errors=None, warnings=None):
    """逐项比对两个指纹。少字段/类型变化 = 错误；多字段 = 提醒。"""
    errors = [] if errors is None else errors
    warnings = [] if warnings is None else warnings

    if isinstance(old, dict) and "$list" in old:
        if not isinstance(new, dict) or "$list" not in new:
            errors.append("%s 从列表变成了别的类型" % (path or "根"))
            return errors, warnings
        a, b = old["$list"], new["$list"]
        if a is None or b is None:
            return errors, warnings          # 空表，元素结构未知，跳过
        sa = {json.dumps(x, sort_keys=True, ensure_ascii=False) for x in a}
        sb = {json.dumps(x, sort_keys=True, ensure_ascii=False) for x in b}
        if sa - sb:
            errors.append("%s 里有元素的结构变了" % (path or "根"))
        if sb - sa:
            warnings.append("%s 里出现了新的元素结构（新增，允许）" % (path or "根"))
        return errors, warnings

    if isinstance(old, dict) and isinstance(new, dict):
        for k in sorted(set(old) - set(new)):
            errors.append("%s 少了字段 %s" % (path or "根", k))
        for k in sorted(set(new) - set(old)):
            warnings.append("%s 多了字段 %s（新增，允许）" % (path or "根", k))
        for k in sorted(set(old) & set(new)):
            compare(old[k], new[k], "%s.%s" % (path, k) if path else k, errors, warnings)
        return errors, warnings

    if isinstance(old, list) and isinstance(new, list):
        sa = {json.dumps(x, sort_keys=True, ensure_ascii=False) for x in old}
        sb = {json.dumps(x, sort_keys=True, ensure_ascii=False) for x in new}
        if sa - sb:
            errors.append("%s 里元素结构变了" % (path or "根"))
        if sb - sa:
            warnings.append("%s 里出现了新的元素结构（新增，允许）" % (path or "根"))
        return errors, warnings

    if isinstance(old, (dict, list)) != isinstance(new, (dict, list)):
        errors.append("%s 的嵌套类型变了" % (path or "根"))
    return errors, warnings


def collect(strict=False):
    status, body = request("/api/auth/login", "POST", {"email": EMAIL, "password": PASSWORD})
    if status != 200 or not isinstance(body, dict) or not body.get("token"):
        raise SystemExit("登录失败：%s %s" % (status, body))
    token = body["token"]

    snap = {}
    for path in ROUTES:
        code, payload = request(path, token=token)
        snap[path] = {
            "status": code,
            "body": payload if strict else shape(payload),
        }
    return snap


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只比对，不写基线")
    ap.add_argument("--strict", action="store_true", help="连数值一起比")
    ap.add_argument("--file", default=os.path.join("docs", "api-baseline.json"))
    args = ap.parse_args()

    current = collect(strict=args.strict)

    if not args.check:
        os.makedirs(os.path.dirname(args.file), exist_ok=True)
        with open(args.file, "w", encoding="utf-8") as f:
            json.dump(current, f, ensure_ascii=False, indent=2, sort_keys=True)
            f.write("\n")
        print("基线已写入 %s（%d 条接口）" % (args.file, len(current)))
        return 0

    if not os.path.exists(args.file):
        raise SystemExit("基线不存在：先用不带 --check 跑一次")
    with open(args.file, encoding="utf-8") as f:
        baseline = json.load(f)

    errors, warnings = [], []
    for path in sorted(set(baseline) | set(current)):
        old, new = baseline.get(path), current.get(path)
        if old is None:
            warnings.append("%s  新增接口（基线里没有）" % path)
            continue
        if new is None:
            errors.append("%s  接口消失" % path)
            continue
        if old.get("status") != new.get("status"):
            errors.append("%s  状态码 %s → %s" % (path, old.get("status"), new.get("status")))
            continue
        compare(old.get("body"), new.get("body"), path, errors, warnings)

    for w in warnings:
        print("  ⚠ " + w)
    if not errors:
        print("✓ %d 条只读接口的字段与结构都和基线一致%s"
              % (len(current), "（有 %d 处新增，允许）" % len(warnings) if warnings else ""))
        return 0

    print("✗ 发现 %d 处契约破坏：" % len(errors))
    for e in errors:
        print("  " + e)
    return 1


if __name__ == "__main__":
    sys.exit(main())
