"""给一个新装的实例灌一份示例数据，方便第一次打开时看到「有内容」的样子。

用法：
    python tools/seed_demo.py                 # 默认 http://127.0.0.1:8787
    python tools/seed_demo.py http://127.0.0.1:9000

前提：服务已经启动，并且库里已经有演示账号 demo@local / demo1234
（首次启动时会自动创建）。
"""

import datetime as dt
import json
import sys
import urllib.error
import urllib.request

try:  # Windows 控制台默认 GBK，带符号的日志会崩
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
EMAIL = "demo@local"
PASSWORD = "demo1234"


def call(path, method="GET", body=None, token=None):
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "ignore")
        raise SystemExit("请求失败 %s %s -> %s %s" % (method, path, e.code, detail[:200]))


def main():
    print("→ 登录演示账号")
    token = call("/api/auth/login", "POST", {"email": EMAIL, "password": PASSWORD}).get("token")
    if not token:
        raise SystemExit("登录失败，先启动服务并确认 demo 账号存在")

    today = dt.date.today()
    at = lambda d, hh, mm: (today + dt.timedelta(days=d)).strftime("%Y-%m-%d ") + "%02d:%02d" % (hh, mm)

    def as_list(res):
        if isinstance(res, list):
            return res
        for key in ("todos", "expenses", "rows", "items"):
            if isinstance(res, dict) and isinstance(res.get(key), list):
                return res[key]
        return []

    print("→ 清掉旧的示例待办 / 账单（可重复运行）")
    for t in as_list(call("/api/todos", token=token)):
        call("/api/todos/%s" % t["id"], "DELETE", token=token)
    for e in as_list(call("/api/expenses", token=token)):
        call("/api/expenses/%s" % e["id"], "DELETE", token=token)

    print("→ 写待办")
    todos = [
        ("交电子商务实务第 3 章作业", at(2, 23, 59)),
        ("竹廉主题演讲比赛观众", at(1, 18, 30)),
        ("给妈妈打电话", at(1, 20, 0)),
        ("预约校医院拔智齿", at(4, 15, 0)),
        ("还图书馆的书", at(5, 12, 0)),
    ]
    for title, due in todos:
        call("/api/todos", "POST", {"title": title, "due": due}, token)

    print("→ 写账单")
    rows = [
        ("expense", 18.0, "三餐", "午饭", at(0, 12, 10), "微信", False),
        ("expense", 12.0, "餐饮", "奶茶", at(0, 15, 20), "微信", False),
        ("expense", 4.0, "交通", "地铁", at(-1, 8, 40), "微信", False),
        ("expense", 68.5, "日用品", "超市采购", at(-1, 19, 5), "微信", False),
        ("expense", 30.0, "通讯", "话费", at(-2, 10, 0), "微信", False),
        ("expense", 331.0, "购物", "买衣服（不计预算）", at(-1, 13, 13), "微信", True),
        # 再铺一段两周的日常，让仪表盘和环形图有东西看（不是只有 6 笔）
        ("expense", 9.0, "三餐", "早餐 · 包子豆浆", at(-2, 7, 30), "微信", False),
        ("expense", 16.0, "三餐", "晚饭 · 食堂", at(-2, 18, 10), "校园卡", False),
        ("expense", 22.0, "三餐", "午饭 · 麻辣烫", at(-3, 12, 30), "微信", False),
        ("expense", 15.0, "餐饮", "奶茶", at(-3, 16, 0), "微信", False),
        ("expense", 4.0, "交通", "公交来回", at(-4, 8, 0), "微信", False),
        ("expense", 45.0, "学习", "打印 + 装订讲义", at(-4, 14, 0), "微信", False),
        ("expense", 28.0, "娱乐", "电影票", at(-5, 19, 30), "微信", False),
        ("expense", 12.0, "三餐", "早饭", at(-5, 7, 20), "微信", False),
        ("expense", 20.0, "三餐", "午饭", at(-7, 12, 0), "校园卡", False),
        ("expense", 6.0, "餐饮", "咖啡", at(-7, 15, 0), "微信", False),
        ("expense", 36.0, "购物", "日用品 · 洗衣液", at(-8, 20, 0), "微信", False),
        ("expense", 18.0, "三餐", "晚饭", at(-8, 18, 0), "微信", False),
        ("expense", 15.0, "医疗", "感冒药", at(-9, 11, 0), "微信", False),
        ("expense", 25.0, "交通", "打车回学校", at(-10, 21, 0), "微信", False),
        # 先补一笔进账，保证账户余额是正数（不然示例数据一打开就是负资产）
        ("income", 2000.0, "生活费", "家里打的生活费", at(-6, 9, 0), "工商银行3783", False),
        ("income", 300.0, "红包", "过年红包", at(-3, 20, 0), "微信", False),
    ]
    for kind, amount, cat, note, date, account, excluded in rows:
        payload = {"type": kind, "amount": amount, "category": cat, "note": note,
                   "date": date, "account": account}
        if excluded:
            payload["exclude_budget"] = 1
        call("/api/expenses", "POST", payload, token)

    print("→ 写课表")
    monday = today - dt.timedelta(days=today.isoweekday() - 1)
    periods = {
        "1": {"start": "08:00", "end": "08:45"},
        "2": {"start": "08:55", "end": "09:40"},
        "3": {"start": "10:05", "end": "10:50"},
        "4": {"start": "11:00", "end": "11:45"},
        "5": {"start": "13:30", "end": "14:15"},
        "6": {"start": "14:25", "end": "15:10"},
        "7": {"start": "15:25", "end": "16:10"},
        "8": {"start": "16:20", "end": "17:05"},
    }
    weeks = list(range(1, 21))
    courses = [
        {"name": "商务数据调查与分析", "location": "新实训楼504", "teacher": "王老师",
         "day": 1, "periods": ["1", "2"], "weeks": weeks},
        {"name": "国家安全教育", "location": "3-202", "teacher": "李老师",
         "day": 1, "periods": ["7"], "weeks": weeks},
        {"name": "大学英语", "location": "外语楼301", "teacher": "",
         "day": 2, "periods": ["3", "4"], "weeks": weeks},
        {"name": "高等数学", "location": "教学楼602", "teacher": "",
         "day": 3, "periods": ["1", "2"], "weeks": weeks},
        {"name": "体育", "location": "操场", "teacher": "",
         "day": 4, "periods": ["3", "4"], "weeks": weeks},
        {"name": "现代汉语", "location": "文科楼208", "teacher": "",
         "day": 5, "periods": ["5", "6"], "weeks": weeks},
    ]
    call("/api/timetable", "PUT",
         {"week1Monday": monday.isoformat(), "totalWeeks": 20,
          "periods": periods, "courses": courses}, token)

    print("→ 设置预算 / 城市")
    call("/api/settings", "PUT",
         {"brief_at": "06:30", "preview_at": "21:30", "class_advance": 30,
          "monthly_budget": 1300, "city": "上海"}, token)

    print("完成  打开 %s 用 %s / %s 登录看看" % (BASE, EMAIL, PASSWORD))


if __name__ == "__main__":
    main()
