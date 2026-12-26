# 友记 · 分层架构与接口契约

> 这份文件是**维护用的地图**：谁依赖谁、哪里可以改、哪里不能动。
> 改动前先确认"我在哪一层"，改完对照最后一节自检。
> 数据全部来自代码实测（2026-12-22），不是凭印象写的。

---

## 一、现状速写

| 部分 | 规模 | 结构 |
|---|---|---|
| `server.py` | 3639 行 | 单文件，4 层混在一起 |
| `push.mjs` | 146 行 | 独立进程（Node），只做 Web Push 加密发送 |
| `web-app/src` | 9695 行 | 分层已经清晰（见第四节） |
| HTTP 接口 | 32 条 | 见第三节，**这是对外契约，不许改** |

依赖测量结果（`server.py` 顶层函数之间的调用）：

**被依赖最多（改它影响面最大）**

```
6 处  now_iso            6 处  _ai_error_text      5 处  dashboard
4 处  db                4 处  load_cfg            4 处  schedule_for
4 处  web_push_to_user  3 处  ensure_dirs         3 处  today_str
```

**耦合最重（一个函数干了太多事）**

```
shortcut_commit   调 7 个函数 / 1076 行块（含 Handler 类，实际约 54 行逻辑）
push_tick         调 7 个函数
ai_chat           调 7 个函数
dashboard         调 6 个函数 / 104 行
_push_bundle      调 6 个函数
parse_homework    调 6 个函数
```

---

## 二、后端四层定义

```
┌─────────────────────────────────────────────────┐
│  L4  传输层  Handler / do_GET / do_POST …        │
│      只做：解析请求 → 鉴权 → 调 L3 → 序列化 JSON   │
│      禁止：写 SQL、算业务规则、组装推送文案         │
├─────────────────────────────────────────────────┤
│  L3  领域层  dashboard / quick_parse /           │
│      _push_bundle / ai_chat / parse_homework /   │
│      timetable_from_qr / shortcut_*              │
│      只做：业务规则 + 事务编排                     │
│      禁止：碰 handler、写 HTTP 头、拼 JSON 字符串  │
├─────────────────────────────────────────────────┤
│  L2  仓储层  db / ensure_column / 各表 CRUD       │
│      只做：SQL 与行↔字典转换                       │
│      禁止：业务判断（比如"预算为 0 就回退"）        │
├─────────────────────────────────────────────────┤
│  L1  基础层  _load_config / now_iso / today_str / │
│      get_secret / hash_pw / _http_json / 常量     │
│      只做：与业务无关的通用能力                     │
│      禁止：import L2/L3/L4                        │
└─────────────────────────────────────────────────┘
```

**调用方向只能向下**：L4 → L3 → L2 → L1。反向调用一律视为缺陷。

### 各层入口契约（签名冻结）

| 层 | 函数 | 输入 | 输出 | 备注 |
|---|---|---|---|---|
| L1 | `now_iso()` | — | `str` `"2026-12-22T10:00:00"` | 本地时间、无时区 |
| L1 | `today_str()` | — | `str` `"2026-12-22"` | |
| L1 | `db()` | — | `sqlite3.Connection`（`row_factory=Row`） | **调用方负责 `close()`** |
| L1 | `_http_json(url, timeout=12)` | url | `dict` | 网络失败抛异常 |
| L2 | `ensure_column(conn, table, col, decl)` | | `None` | 幂等，启动时调用 |
| L2 | `load_cfg(conn, uid)` | | `dict` | settings 行 |
| L2 | `load_categories(conn, uid)` | | `{"expense":[…],"income":[…]}` | |
| L3 | `dashboard(conn, uid)` | | `dict`，键见 `types.ts: Dashboard` | **前端契约，键名不许改** |
| L3 | `schedule_for(tt, d)` | 课表 dict + `date` | `list[dict]` | `start/end/name/location/teacher` |
| L3 | `week_of(d, week1_monday)` | | `int` 或 `None` | |
| L3 | `quick_parse(text, income_names)` | | `(ok: bool, dict\|str)` | 失败时第二个值是错误文案 |
| L3 | `_push_bundle(conn, uid, kind, row=None)` | | `(title, short, detail, long_text)` | 4 元组，顺序不许改 |
| L3 | `human_left(minutes)` | | `str` | `"3 小时 20 分"` |
| L4 | `_json(obj, code=200)` | | — | 直接写响应 |
| L4 | `_err(code, msg)` | | — | `{"error": msg}` |

---

## 三、对外契约（冻结）

### 3.1 HTTP 接口 32 条

改动这些等于改契约：**新增可以，改名/改字段/改状态码不行**。

| 方法 | 路由 | 归属领域 |
|---|---|---|
| GET | `/api/health` `/api/auth/mode` | 运维 / 认证 |
| GET | `/api/me` `/api/dashboard` `/api/settings` | 账户 · 首页 · 设置 |
| GET | `/api/expenses` `/api/accounts` `/api/categories` `/api/subscription` `/api/transfer` | 记账 |
| GET | `/api/todos` | 待办 |
| GET | `/api/timetable` | 课表 |
| GET | `/api/push/vapid` `/api/push/last` | 推送 |
| GET/POST | `/api/widget/token` `/api/widget` `/api/widget/script` | 桌面小组件（只读令牌） |
| GET | `/api/shortcut/ping` `/api/shortcut/commit` | 快捷指令 |
| POST | `/api/auth/login` `/api/auth/register` `/api/me/password` | 认证 |
| POST | `/api/expenses` `/api/accounts` `/api/redeem` `/api/transfer` | 记账 |
| POST | `/api/todos` `/api/todos/batch` `/api/homework/parse` | 待办 · 作业导入 |
| POST | `/api/timetable/qr` | 课表二维码导入 |
| POST | `/api/quick` | 一句话记账 |
| POST | `/api/ai/chat` `/api/ai/chat/stream` | AI 小助 |
| POST | `/api/push/subscribe` `/api/push/unsubscribe` `/api/push/test` `/api/push/preview` | 推送 |
| POST | `/api/shortcut/analyze` `/api/shortcut/auto` | 快捷指令 |
| PATCH | `/api/me` | 账户 |
| PUT | `/api/settings` `/api/categories` `/api/timetable` | 设置 · 分类 · 课表 |
| DELETE | `/api/expenses/{id}` `/api/todos/{id}` `/api/accounts/{id}` | 通用删除 |

鉴权：除 `health` `auth/mode` `auth/login` `auth/register` `shortcut/*?(带 token)` 外，一律
`Authorization: Bearer <token>`；未登录返回 401。

### 3.2 前端契约 `web-app/src/api.ts`

59 个导出的函数签名 + `types.ts` 的 12 个类型 = 前端与后端的全部约定。

**规则**：页面只允许 `import { … } from '../api'`，不许自己 `fetch('/api/…')`。
当前唯一例外是 `Shredder.tsx` 里的 `fetch(src)`（取本地图片资源，不是接口）。

---

## 四、前端分层（现状良好，保持）

```
App.tsx            路由与导航
  └ pages/         7 个页面，互相不 import
      └ components/  22 个组件，不 import pages
          └ lib/      backdrop / dataEvents / nav / todoParse / image（纯函数，不 import 上层）
api.ts  ←—— 唯一的网络边界（pages 和 components 都从这里取数据）
types.ts ←—— 共享类型
```

实测检查结果：

- 组件反向依赖页面：**0 处** ✓
- 页面互相依赖：**0 处** ✓
- lib 反向依赖上层：**0 处** ✓
- 页面绕过 `api.ts` 直接调接口：**0 处** ✓

这套结构已经解耦，改动时遵守三点即可：页面不加业务算法（放 `lib`）、组件不直接调接口
（经 props 或 `api.ts`）、跨页刷新走 `lib/dataEvents` 的 `lc-data-changed` 事件。

---

## 五、当前的分层缺陷（待逐步消除）

| # | 缺陷 | 实测证据 | 影响 |
|---|---|---|---|
| 1 | **L4 里写 SQL** | `Handler` 内 `conn.execute(` **62 处** | 改表结构要动传输层，最容易漏改 |
| 2 | **L3 直接写 HTTP** | `ai_chat` `ai_chat_stream` `parse_homework` `timetable_from_qr` `timetable_from_photo` 都收 `handler` 参数并自己写响应 | 业务函数无法单测、无法复用 |
| 3 | **L3 里混 L1** | `dashboard` 调 `now_iso` `today_str` 等 6 个函数 | 边界模糊但不致命 |
| 4 | **魔法数字分散** | `advance_minutes` 默认 30 出现在 3 处、`1500` 预算兜底写在 `dashboard` | 改口径容易漏 |

---

## 六、解耦路线（每步独立可验收，接口不变）

> 原则：**每一步只动一层**，跑通「改完 32 条接口的响应与改前逐字节一致」才进下一步。

| 步骤 | 只动 | 做什么 | 验收 |
|---|---|---|---|
| **S1** | L2 仓储层 | 把 `Handler` 里 62 处 `conn.execute` 抽成仓储函数（`repo_todos_*` `repo_expenses_*` …），Handler 只调用 | 32 条接口响应不变 |
| **S2** | L3 领域层 | 5 个收 `handler` 的函数改成返回 `(status: int, payload: dict)`，由 Handler 负责写响应 | 响应不变；业务函数可脱离 HTTP 调用 |
| **S3** | L1 基础层 | 抽出 `constants.py` 集中魔法数字（默认提前分钟、预算兜底、上限） | 数值不变 |
| **S4** | L3 | 若 `server.py` 仍 >2500 行，按领域拆成 `api/todos.py` `api/expenses.py` … | 全部接口回归通过 |

### 接口快照工具（强制验收手段）

```bash
python3 tools/api_snapshot.py           # 生成基线 docs/api-baseline.json
python3 tools/api_snapshot.py --check    # 改完比对
YOUJI_BASE=http://127.0.0.1:8899 python3 tools/api_snapshot.py --check   # 针对副本实例
```

采 12 条只读 GET 接口，比对的是**字段名与嵌套结构**：

| 情况 | 判定 |
|---|---|
| 少了字段 / 嵌套类型变了 / 状态码变了 | ✗ 契约破坏，退出码 1 |
| 多了字段（新增能力） | ⚠ 提醒但放行 |
| 数值、字符串、null 与空列表之间的差异 | 忽略（那是数据差异，不是契约） |

所以同一份基线既能校验**有数据的线上库**，也能校验**刚建好的空库**——
实测两种库都返回「✓ 字段与结构一致」，而把 `totalWeeks` 改名成 `totalWeeksX`
会被判为「少了字段 totalWeeks」并返回 1。

### 清理工具

```bash
python3 tools/prune_dist.py --dry-run   # 看要删什么
python3 tools/prune_dist.py             # 真删（保留当前引用 + 上一代兜底）
```

`dist` 因为 `emptyOutDir: false` 会一直堆历史构建产物（曾经堆到 176 个 JS / 32MB），
这个脚本保守裁剪到只留当前版本和上一代。

---

## 七、改代码的协议（每次开工前照做）

### 7.1 声明范围

改之前先回答三行：

```
本次只修改：【XX 层】
涉及文件：
不动的部分：其他层 + 第三节全部对外契约
```

层名只能填：`L1 基础层` / `L2 仓储层` / `L3 领域层` / `L4 传输层` / `前端 lib` /
`前端 组件` / `前端 页面` / `样式` / `文档`。

### 7.2 允许与禁止

| 你在改 | 可以直接改 | 必须保持原样 |
|---|---|---|
| L1 | 本层函数实现 | L1 的函数签名 |
| L2 | 本层 SQL 与转换 | 表结构（要改先写迁移）、L3 调用的函数名与返回形状 |
| L3 | 业务规则、编排顺序 | 函数签名、返回结构、所有 HTTP 响应字段 |
| L4 | 路由内的解析与错误码分支 | 路由路径、方法、请求体字段、响应字段 |
| 前端 lib | 纯函数实现 | 导出名与入参 |
| 前端 组件 | 内部结构与样式 | props 名字与类型 |
| 前端 页面 | 布局与交互 | 调用的 `api.ts` 函数名、`types.ts` 类型 |

### 7.3 收工自检

1. 改动是否全部落在声明的层里？（`git diff --stat` 看一眼）
2. 第三节的 32 条接口，路径/方法/字段有没有变？
3. `web-app/src/api.ts` 的导出有没有少？签名有没有变？
4. `docs/skills/looseleaf-ui/SKILL.md` 的视觉规范有没有被违反？
5. 版本号两处 bump、`tsc -b` 0 错误、`vite build` 通过。

---

## 八、模块边界速查（改谁之前看这里）

| 我想改… | 属于 | 会影响 | 安全做法 |
|---|---|---|---|
| 首页数据构成 | L3 `dashboard` | 首页、推送、AI 统计 | 只加字段，不改已有键名 |
| 记账口径 | L3 `dashboard` + `_counted` | 所有金额显示 | 同步改 `types.ts` 与 `AGENTS.md` 的口径说明 |
| 表字段 | L2 `init_db` | 所有读该表的接口 | 用 `ensure_column` 加，不删不改名 |
| 推送文案 | L3 `_push_bundle` | 早报/预告/课前提醒 | 保持 4 元组返回 |
| 推送发送 | `push.mjs` | 所有推送 | 命令 `keygen`/`send` 不变 |
| AI 提示词 | L3 `_ai_system_prompt` | AI 回答质量 | 不动 `ai_tools()` 的 schema |
| 学习通导入 | L3 `timetable_from_qr` | 课表导入 | 只许 `*.chaoxing.com`，别放宽 |
| 某个页面的样子 | 前端 页面 | 该页 | 不改 `api.ts` |
| 卡片/按钮的样子 | 前端 组件 | 所有用它的页面 | 不改 props |
| 颜色/字号 | 样式 | 全局 | 走 SKILL.md 的变量 |

---

## 九、一句话记住

**接口是合同，实现是私事。**
L4 只管收发，L3 只管规则，L2 只管存取，L1 只管工具；
每次只动一层，合同不动，内部随便改。
