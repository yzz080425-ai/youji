#!/usr/bin/env python3
"""清理 dist 里堆积的历史构建产物。

`vite.config.ts` 里 `emptyOutDir: false` 是有意为之：手机上没及时更新的
Service Worker 可能还指着上一版的 JS 文件名，直接清空会 404 白屏。

但每次构建都会多留一整套文件，攒到现在已经 176 个 JS / 32MB。这个脚本的
做法是保守裁剪：只保留

  1. 当前 index.html 正在引用的资源
  2. 最近一次构建的 index-*.js / index-*.css（给还差一拍的老客户端兜底）

其余全部删掉。跑之前建议先备份 dist。

用法：
    python3 tools/prune_dist.py --dry-run   # 先看要删什么
    python3 tools/prune_dist.py             # 真删
"""
import argparse
import os
import re
import sys

DIST = os.path.join("web-app", "dist")
ASSETS = os.path.join(DIST, "assets")


def referenced():
    """index.html 里实际引用到的资源文件名。"""
    html = os.path.join(DIST, "index.html")
    if not os.path.exists(html):
        raise SystemExit("找不到 %s，先构建一次" % html)
    text = open(html, encoding="utf-8").read()
    names = set()
    for m in re.finditer(r"assets/([A-Za-z0-9._-]+)", text):
        names.add(m.group(1))
    return names


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--keep-generations", type=int, default=1)
    args = ap.parse_args()

    if not os.path.isdir(ASSETS):
        raise SystemExit("找不到 %s" % ASSETS)

    live = referenced()
    files = [f for f in os.listdir(ASSETS) if os.path.isfile(os.path.join(ASSETS, f))]

    # 结构是 index-<hash>.js / index-<hash>.css，按修改时间挑出上一代兜底
    def mtime(f):
        return os.path.getmtime(os.path.join(ASSETS, f))

    by_name = {}
    for f in files:
        m = re.match(r"^(.*)-[A-Za-z0-9_-]{8}\.(js|css)$", f)
        key = (m.group(1), m.group(2)) if m else (f, "")
        by_name.setdefault(key, []).append(f)

    backup = set()
    if args.keep_generations > 0:
        for key, group in by_name.items():
            group.sort(key=mtime, reverse=True)
            for f in group[:args.keep_generations]:
                backup.add(f)

    keep = live | backup
    drop = [f for f in files if f not in keep]

    freed = sum(os.path.getsize(os.path.join(ASSETS, f)) for f in drop)
    print("当前引用 %d 个，上一代兜底 %d 个，待删 %d 个（%.1f MB）"
          % (len(live), len(backup - live), len(drop), freed / 1024 / 1024))

    if args.dry_run:
        for f in sorted(drop)[:15]:
            print("  将删除", f)
        if len(drop) > 15:
            print("  …还有 %d 个" % (len(drop) - 15))
        return 0

    for f in drop:
        os.remove(os.path.join(ASSETS, f))
    print("✓ 已删除 %d 个文件，释放 %.1f MB" % (len(drop), freed / 1024 / 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
