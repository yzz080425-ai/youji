# 项目说明（给接手的 AI / 开发者）

> 这份文件是**交接文档**。在任何 AI 编程助手里打开这个项目，先读这份，再动手。
> 最后更新：2026-12-20（v1.6）

---

## 一、这是什么

**友记 · 生活助理**：一个移动优先的个人生活助理 PWA。

- 课表（周视图、自定义周次、今天还剩几节）
- 待办（撕纸机完成动效、左滑删除、截止倒计时）
- 记账（收支、分类、账户扣款、报销回补、月预算、仪表盘）
- Web 推送（早报天气/穿衣、前一晚预告明日课程、课前 30 分钟提醒）
- 可选 AI 小助（一句话记账、对话问答，需自填 API Key）

界面是**手账纸质感**：写字板待办、信封推送、缝线分隔线、手写勾选框、自绘数字/日期键盘。
**没有用任何 UI 组件库**，全部手写 CSS。

---

## 二、技术栈与目录

```
life-assistant-template/
├─ server.py            后端（Python 标准库 + SQLite，零第三方依赖）
├─ push.mjs             Web Push 实现（Node，aes128gcm + VAPID，无依赖）
├─ config.example.json  配置模板（port / public_url / node_bin / allow_register）
├─ ai.local.example.json AI 小助配置模板
├─ tools/seed_demo.py   示例数据脚本（可重复运行）
├─ mac/                 macOS 启动脚本（一键启动 / 开公网地址 / 停止 / 自启）
├─ start.command        Mac 简单启动
├─ start.bat            Windows 启动
├─ start-hidden.pyw     Windows 后台启动（无黑窗）
├─ docs/
│  ├─ screenshots/      6 张界面截图
│  ├─ design/           58 张设计过程稿（参考用，不影响运行）
│  ├─ licenses/         字体许可证
│  ├─ marketing-deck.html + gen-marketing.mjs   售卖配图生成器
├─ web-app/             前端（React 19 + TS + Vite）
│  ├─ src/pages/        Home / Todos / Expenses / Accounts / Timetable / Settings / Categories
│  ├─ src/components/   见下方「组件清单」
│  ├─ src/lib/          backdrop(遮罩防穿透) / dataEvents(跨页刷新) / nav / todoParse
│  ├─ src/*.css         looseleaf(调色板+字体) / paper-theme / rough(手绘质感) / index
│  └─ dist/             构建产物，后端直接托管
└─ data/                运行时生成：app.db / secret.txt / vapid.json（不提交）
```

**版本**：git tag `v1.0` → `v1.6`。

---

## 二·五、⚠ 项目有两份，别搞混

macOS 的隐私保护**不允许开机自启的后台进程读 `~/Documents`**
（实测报 `chdir: Operation not permitted`，服务直接起不来）。所以固定成两份：

| 位置 | 角色 | 谁在用 |
|---|---|---|
| `~/Documents/友记-生活助理-源码-v1.7` | **工作区**，改代码在这里 | 对话 / 编辑器 |
| `~/Applications/友记-生活助理-源码-v1.7` | **运行版**，服务跑这一份 | 开机自启、手机访问 |

- 数据（`data/app.db`）**只在运行版里**，工作区那份没有 `data/`
- 改完代码必须发布，否则改动不生效：

```bash
bash tools/发布.command
```

它做三件事：同步代码到运行版（保留 data/node_modules）→ 构建前端 → 重启服务并自检。

**别删工作区目录**——对话的工作区就在那儿，删了会话的默认目录就没了。

---

## 三、跑起来（Mac）

```bash
cd 项目目录
bash mac/一键启动.command      # 启动服务 + 保持不休眠 + 开 https 隧道
bash mac/开公网地址.command    # 想手机不装 Tailscale 也能访问时用
bash mac/停止.command          # 停止
```

默认端口 **8787**，默认监听 `127.0.0.1`。手动启动：

```bash
python3 server.py            # 默认 8787
python3 server.py 9000       # 指定端口
python3 server.py 8787 0.0.0.0   # 局域网可访问
```

演示账号：`demo@local` / `demo1234`（首次启动自动创建 + 写入示例数据）。

### 前端开发

```bash
cd web-app
npm install
npm run dev          # 热更新（后端仍需单独跑）
npx vite build       # 构建进 dist，后端直接托管，刷新即生效
```

> ⚠️ `npm run build` 会执行 `tsc -b && vite build`，类型报错会中断构建。
> 只改样式/文档时可以直接 `npx vite build` 跳过类型检查。

---

## 四、后端结构（server.py）

单文件，约 2700 行，用 `http.server.ThreadingHTTPServer`。

### 关键常量（文件开头）

```python
BASE / DATA / WEB        # 路径
CONFIG = _load_config()  # 读 config.json（utf-8-sig，兼容 BOM）
PUBLIC_URL               # 推送 VAPID 用的地址
ALLOW_REGISTER           # 是否开放注册
PORT / HOST              # 端口、监听地址
```

### 主要接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/auth/mode` | 返回 `{allow_register}`，前端据此显示注册入口 |
| POST | `/api/auth/login` | 登录，返回 token（HMAC 自签，30 天）|
| POST | `/api/auth/register` | 注册（`ALLOW_REGISTER` 为假时返回 403）|
| GET/PATCH | `/api/me` | 当前用户 / 改资料 |
| POST | `/api/me/password` | 改密码 |
| GET | `/api/dashboard` | **首页聚合数据**（待办、今日课表、金额、本周课表…）|
| GET/POST | `/api/expenses` | 账单列表 / 新增 |
| DELETE | `/api/expenses/{id}` | 删账 |
| GET/POST | `/api/todos` | 待办 |
| POST | `/api/todos/batch` | 批量建待办（作业导入用）：`{items:[{title,due,advanceMinutes}]}`，同标题+截止的会自动跳过 |
| POST | `/api/homework/parse` | 学习通作业截图/文字 → 待办草案：`{text?|image?}`，返回 `{items}`，**不写库** |
| PATCH | `/api/todos/{id}/complete` | 打勾 |
| DELETE | `/api/todos/{id}` | 删除 |
| GET/PUT | `/api/timetable` | 课表整份 JSON 读写 |
| POST | `/api/timetable/qr` | 学习通课表二维码导入：传 `{url: 二维码解出的链接}`，返回 `{courses,totalWeeks,week1Monday,periods}`，**不写库** |
| GET/POST | `/api/accounts` | 账户 |
| GET/PUT | `/api/categories` | 分类 |
| GET/PUT | `/api/settings` | 设置（推送时间、预算、城市…）|
| POST | `/api/quick` | 一句话记账（「午饭 18 奶茶 12」拆两笔，自动识别收入词）|
| POST | `/api/ai/chat` | AI 小助对话 |
| POST | `/api/ai/chat/stream` | 同上但**流式输出**（SSE）：`data:{"t":"文字"}` 逐段、`data:{"done":true,"reply":...,"action":...}` 收尾、`data:{"error":...}` 出错；确认卡照旧走 `action` |
| GET | `/api/push/vapid` | 推送公钥 + 已订阅设备数 |
| POST | `/api/push/subscribe` | 订阅 |
| POST | `/api/push/unsubscribe` | 取消 |
| POST | `/api/push/test` | 发测试推送 |
| POST | `/api/push/preview` | 立即生成一条推送（`send:true` 时同时发出）|
| GET | `/api/push/last` | 最近一条推送内容（首页信封用）|
| GET/POST | `/api/widget/token` | 查看 / 生成 / 重置桌面小组件只读令牌（需登录，`rotate:true` 换新） |
| GET | `/api/widget?token=…` | 小组件快照（凭令牌免登录）：`hero` 主角、`courses` 本周剩余课、`money` |
| GET | `/api/widget/script?token=…` | 返回填好地址与令牌的 Scriptable 脚本（`text/plain`） |

鉴权：`Authorization: Bearer <token>`。

### 数据库表

`users` / `subscriptions` / `redeem_codes` / `accounts` / `expenses` / `todos` /
`settings` / `push_subs` / `push_log` / `push_msgs`

- 所有表都有 `user_id`，数据按用户隔离
- 课表整份 JSON 存在 `settings.timetable`
- `settings` 关键列：`monthly_income` `monthly_saving` `monthly_budget` `week1_monday`
  `total_weeks` `timetable` `categories` `email_to` `push_enabled` `brief_at`
  `preview_at` `class_advance` `city` `lat` `lon`
- 密码 PBKDF2-SHA256（12 万轮）
- 迁移用 `ensure_column(conn, table, col, decl)`，加字段就加一行

### 记账口径（重要，改财务相关必须先懂这个）

- `exclude_stats`（不记收支统计）：不进「本月已花」、不进账单汇总、不进图表
- `exclude_budget`（不计入预算）：算「已花」，但不从月预算里扣
- 月预算 = `settings.monthly_budget`；为 0 时退回「收入 − 储蓄」，再没有就用 1500

### 推送逻辑

- `push_tick()` 每 30 秒跑一次，用 `push_log` 去重（`user_id + kind + day`）
  - `brief`：早报，**只有天气 + 穿衣**（`detail.showCourses=false`）
  - `preview`：明日预告，天气 + 穿衣 + 次日课程
  - `class_{时刻}_{序号}`：课前提醒，提前 `settings.class_advance` 分钟
  - `todo_{id}`：待办/作业截止提醒，按 `todos.advance_minutes` 提前推；错过 10 分钟不补发
- `_push_bundle()` 组装 `(title, short, detail, long_text)`：`short` 进锁屏，`detail` 进 App
- `web_push_to_user()` 返回 `(ok, total, errors)` —— **永远是 3 元组**，别改
- `push.mjs` 命令：`keygen`（生成 VAPID）/ `send <json>`
- VAPID 的 `sub` 必须是真实邮箱（`mailto:`），否则苹果返回 403 BadJwtToken

---

## 五、前端结构

### 页面 → 组件对应

| 页面 | 主要组件 |
|---|---|
| `Home.tsx` | `PushEnvelope`（右上角信封）、`SwipeRow`（待办行）、`InkCheckbox`、`WeekSheet`（本周课表弹层）|
| `Todos.tsx` | `Shredder`（撕纸机完成）、`SwipeRow`、`TodoEditDrawer` |
| `Expenses.tsx` | `Drawer`（记一笔/编辑）、`NumberPad`、`DatePad`、`PaperSelect`、`FinanceDash`（仪表盘）|
| `Accounts.tsx` | `NumberPad`、`PaperSelect` |
| `Timetable.tsx` | `NumberPad`、`WeekSheet` |
| `Settings.tsx` | `PaperTime`、`PaperSelect`、`PushToggle`、`useToast` |
| `Categories.tsx` | 拖拽排序 |

### 设计系统

- 调色板与字体在 `src/looseleaf.css` 顶部（`--paper` `--ink` `--marker` `--accent` 等）
- 手绘/撕纸质感在 `rough.css`（撕边 border-image、`.sec-hd` 缝线、卡片歪角 `--rough-card`）
- 纸张主题在 `paper-theme.css`
- 字体只有一款：站酷快乐体（`public/fonts/`），OFL 授权

### 加一个新页面

1. 在 `src/pages/` 建 `Xxx.tsx` + `Xxx.css`
2. 在 `App.tsx` 的导航表里注册（底部 6 格导航在 `components/DesktopNav.tsx` / App 内）
3. 后端加接口，`api.ts` 加一行封装
4. **记得 bump 版本号**（见下）

---

## 五·五、视觉规范（重要）

任何界面改动（页面、抽屉、卡片、配图）都必须遵守
[`docs/skills/looseleaf-ui/SKILL.md`](docs/skills/looseleaf-ui/SKILL.md)：

- 颜色只用规范里的 9 个变量，一屏彩色强调 ≤ 3 种
- 纸色永远暖（`--paper` 系），不用纯白 / 纯灰 / 冷灰
- 卡片 = 铅笔描边 + 歪圆角 + 纸阴影；标题带荧光笔或胶带这类手作痕迹
- 同一条信息不要在一个界面里出现两次；已发生的降为灰阶

---

## 五·六、分层维护守则（每次改代码都要遵守）

完整版见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)，这里是要点。

### 后端四层，调用只能向下

```
L4 传输层  Handler / do_GET / do_POST …     只收发，不写 SQL、不算业务
L3 领域层  dashboard / quick_parse / _push_bundle / ai_chat / 导入解析
L2 仓储层  db / ensure_column / 各表读写    只 SQL，不做业务判断
L1 基础层  now_iso / today_str / _http_json / 密码哈希 / 常量
```

### 对外契约（冻结，只许加不许改）

- **HTTP 32 条接口**：路径、方法、请求体字段、响应字段都不许变
- **`web-app/src/api.ts` 59 个导出 + `types.ts` 12 个类型**：签名不许变
- **前端页面不许直接 `fetch('/api/…')`**，一律走 `api.ts`

### 每次改动的三行声明

动手前先说清楚：

```
本次只修改：【XX 层】
涉及文件：
不动的部分：其他层 + 全部对外契约
```

层名只能填：`L1 基础层` / `L2 仓储层` / `L3 领域层` / `L4 传输层` /
`前端 lib` / `前端 组件` / `前端 页面` / `样式` / `文档`。

### 契约验收（做完必跑）

```bash
python3 tools/api_snapshot.py --check        # 线上实例
YOUJI_BASE=http://127.0.0.1:8899 python3 tools/api_snapshot.py --check   # 副本实例
```

只采 12 条只读接口，比对**字段名与嵌套结构**：少字段判失败，多字段放行，
数值/null/空列表的差异忽略。所以线上库和空库都能校验。
基线在 `docs/api-baseline.json`，正常情况下不需要重新生成。

⚠ **功能测试必须在副本上跑**（`python3 server.py 8899 127.0.0.1`），
在线上库造数据会把基线比对搞脏。dist 膨胀时用 `python3 tools/prune_dist.py` 裁剪。

### 已知待解耦项（按这个顺序做，每步接口不变）

| 步骤 | 只动 | 内容 |
|---|---|---|
| S1 | L2 | `Handler` 里 62 处 `conn.execute` 抽成仓储函数 |
| S2 | L3 | 5 个收 `handler` 参数的函数改成返回 `(status, payload)` |
| S3 | L1 | 魔法数字集中（默认提前 30 分、预算兜底 1500） |
| S4 | L3 | 文件过大再按领域拆文件 |

---

## 五·七、桌面小组件

> **两套并存**：
> - `ios/YouJiWidget/` —— **原生 WidgetKit 扩展（主线）**，iPhone + Mac 桌面都用它
> - `web-app/public/widget.js` —— Scriptable 脚本（历史方案，仍可用）
>
> 原生扩展的坑与规范见 `docs/widget-design/SPEC.md` **§6**：
> 按 family 分派版式、画布按实际宽高比、禁止硬下限、Mac 调暗外观的遮罩渲染、
> 数据同步桥、`-DWIDGET_DEBUG` 虚线框。
> 本地预览：`bash tools/小组件预览.command`（彩色 + 遮罩两套图）。

### Scriptable（历史方案）

五版：小号 V5 荧光笔 / 中号 M1 双栏 / 大号 L1 上下两段 / 超大 XXL 活页周表（704×344）/ 超大竖排 XXL-Tall 手账双日（344×704）。
**完整规格见 [`docs/widget-design/SPEC.md`](docs/widget-design/SPEC.md)，改之前必读。**

实现方式：设置页生成只读令牌 → 复制填好地址的脚本 → Scriptable 里粘贴。
脚本 `web-app/public/widget.js` 用 `DrawContext` 按 pt 坐标绘制，再用 `backgroundImage` 铺满。

### 五条硬规则（全部在真机踩过）

1. **只能用 `w.backgroundImage = 图` 铺满。**
   `addImage` + `resizable = true` **不会拉伸**——实测图片按 338pt 原尺寸摆在组件左上角，
   右边空 56pt、上下居中 9pt，整块排版全歪。这是 2026-12-22 真机事故的原因。
2. **不要设 `w.backgroundColor` / `backgroundGradient`** —— 会盖住 backgroundImage，组件变空白。
   纸底色必须画进图里（`ctx.opaque = true` + 先填一层纸色）。
3. **不要用嵌套 stack 排版** —— Scriptable 不按 `size` 铺开，两栏会重叠，一律用坐标画。
4. **坐标按 pt 写死，`ctx.size` 就是设计尺寸**（小 158×158 / 中 338×158 / 大 338×338），
   不要再乘 2 画——图会被当成 2 倍尺寸放大裁切。高清交给 `respectScreenScale = true`。
5. **字宽只能估**（汉字 1em、字母数字 0.56em、冒号点号 0.28em），荧光笔黄条靠它算长度。
6. **macOS 上纸底不能铺满不透明** —— 系统会给桌面小组件画一层「液态玻璃」容器背景，
   我们若铺一块 100% 不透明的纸，玻璃就被整个盖住，桌面上一块死板卡片（2026-12-22 反馈）。
   `IS_MAC` 为真时：`ctx.opaque = false`、纸底 `alpha = 0.72`、卡片 `alpha = 0.88`；
   iOS 保持全不透明，手账纸的实感不能丢。

### 坐标只有一处：`widget.js` 的 `const L`

所有坐标写在 `const L = { ... }` 这张表里，绘制函数只引用它，不许再出现散落的数字。
预览工具（`tools/widget_preview.py`）和校验工具（`tools/widget_lint.py`）都**直接读这张表**，
所以「看到的」和「画出来的」永远是同一套。

### 文字不许贴边

任何文字块都必须落在「卡片减去 11pt 内边距」的框里。贴底的文字用
**卡底 − 11 − 行高（字号 × 1.2）** 算，不要直接写卡底数字——2026-12-22 真机就是
`本月` 写到 131（卡底 142），直接压出卡片外面。

### 验收（每次改完必跑）

```bash
python3 tools/widget_lint.py            # 89 个文字块越界检查，改完必跑
python3 tools/widget_preview.py --json /tmp/snap.json --out docs/widget-design/widget-live.html
```

`widget_lint.py` 会检查：外边距 16 / 间距 8 / 圆角 12 / 内边距 11、字号是否在阶梯里、
每个文字块有没有越界、卡片底部有没有对齐内容区。退出码非 0 就是有违规。

### 五·七·一、Mac 桌面组件（不走 Scriptable）

Mac 上 Scriptable 的组件是 iPhone 投过来的**镜像**，刷新要等系统同步，实测慢到没法用。
所以 Mac 单独走一条路：**原生窗口 + 网页**。

| 文件 | 作用 |
|---|---|
| `web-app/public/widget.html` | 组件页面，复用超大 XXL 的设计稿，每 20 秒拉一次 `/api/widget` |
| `mac/widget/DesktopWidget.swift` | 无边框窗口（`desktopIconWindow` 层，所有应用窗口之下），加载上面那个页面 |
| `tools/编译桌面组件.command` | `swiftc` 编译 → 读令牌写配置 → 装 LaunchAgent → 起进程 |

```bash
bash tools/编译桌面组件.command    # 改完 Swift 或页面后重跑
```

- 布局：右上角，704×344；按住 **⌥ 拖**可挪位置，位置存在 `~/Library/Application Support/YoujiWidget/config.json`
- 窗口不接收鼠标（`ignoresMouseEvents = true`），挡不住桌面图标
- 菜单栏 **▤**：重新载入 / 打开设置 / 退出
- 日志：`/tmp/youji-widget.log`
- 页面地址也能直接在 Safari 打开：`http://127.0.0.1:8787/widget.html?token=<令牌>`

**iPhone / iPad 仍然用 Scriptable**（iOS 桌面只收系统组件，没别的办法）。
两边共用同一份设计规格（`docs/widget-design/SPEC.md` §3.5），不会出现两套样子。

---

## 六、必须遵守的约定（踩过的坑）

1. **改中文源文件只能用编辑器/补丁工具，不要用 PowerShell 的 `-replace` + `Set-Content`**
   —— 会把 UTF-8 写成乱码，出过事故。
2. **每次改动 bump 版本号**，两处必须同步：
   - `web-app/public/sw.js` 的 `const BUILD = '...'`
   - `web-app/src/pages/Settings.tsx` 的 `<p className="set-build">界面版本 ...</p>`
   然后重新 `npx vite build`，否则手机端 Service Worker 不更新。
3. **测试用副本，不要动 `data/app.db`**：
   复制 `server.py` + `push.mjs` + `web-app/dist` 到临时目录，用 **其他端口** 启动
   （`python3 server.py 8899 127.0.0.1`），新库会自动 seed 演示账号。
   ⚠️ **启动测试实例必须显式传端口**：Windows 允许多进程 bind 同一端口，
   只写 `python3 server.py` 会抢 8787，表现为「手机上登录随机报服务器错误」。
4. **`SwipeRow.tsx` 组件本体不要改**，各页面只通过 props 调（`rowColor` `actionColor` 等）。
5. **任何全屏遮罩，收起时不能把这一下的点击漏给底下页面**：
   - 监听 `click` 关闭，不要用 `pointerdown`
   - 关闭时调 `lib/backdrop.ts` 的 `markBackdropClose()`（`main.tsx` 里已装守卫）
   - 遮罩打开期间锁住页面：`html.xxx-open #root { pointer-events: none }`
6. **不要在 flex 容器上加 `::before/::after` 做装饰** —— 它会变成第三个 flex item，
   把 `space-between` 的两端布局挤到中间（`.sec-hd` 踩过）。
7. **Mac/Linux 的 `.command` 脚本必须是 LF 换行**，CRLF 会报 `bad interpreter`。
8. 前端输入框字号不能小于 **16px**，否则 iOS 会自动放大页面。

---

## 七、配置项

`config.json`（可选，参考 `config.example.json`）：

```json
{
  "port": 8787,
  "public_url": "https://你的域名",
  "node_bin": "",
  "allow_register": false
}
```

环境变量可覆盖：`PORT` `PUBLIC_URL` `NODE_BIN` `ALLOW_REGISTER`。
文件读取用 `utf-8-sig`，兼容 Windows 记事本存的 BOM。

AI 小助走另一个文件 `ai.local.json`（参考 `ai.local.example.json`）。
「课表照片识别」已于 2026-12-22 彻底移除（改用识别学习通课表二维码），
`timetable_from_photo()` 及其配套的 4 个解析函数已删除，`vision_*` 字段仅保留未用。

课表二维码导入（`timetable_from_qr` / `POST /api/timetable/qr`）：
二维码解出的是 `https://kb.chaoxing.com/res/app/curriculum/schedule.html?curriculumUuid=<uuid>`，
服务端用 `https://<host>/curriculum/getOtherLessons?curriculumUuid=<uuid>&week=N` 按周拉取
（4 路并发、结果缓存 10 分钟），再按「课程名+老师+周几+起始节+长度+地点」合并出 `weeks`。
只允许 `https://*.chaoxing.com`，避免被当成 SSRF 跳板。

AI 模型降级：`ai.local.json` 的 `model` 是首选，`model_fallbacks` 是候选列表（数组）。
`_ai_provider_retry()` 会按顺序尝试：首选返回 429/1305/1302 这类「排队/限流」就自动换下一个；
某个模型返回 400/403（不存在/没权限）也直接跳过。成功用过的模型 5 分钟内优先复用，
避免每轮都先去撞一次排队的免费池。日志里会出现「[ai] 免费模型排队，本轮降级到 xxx」。

---

## 八、已知限制 / 待办

| 项 | 现状 | 想法 |
|---|---|---|
| 找回密码 | 没有 | 个人版故意简化；要做需邮箱服务 |
| 天气接口 | Open-Meteo 免费版**仅限非商业** | 商用换和风天气（有免费商用额度）|
| 多账号 | 结构支持，默认关闭注册 | `allow_register: true` 打开 |
| 备份 | 手动复制 `data/app.db` | 可加「设置里一键导出」|
| 预算对账 | 有月预算，无账户对账 | 可加「余额校正」|
| 回收站 | 删了就没了 | 可加软删除 |
| 测试 | 无自动化测试 | 至少给关键接口加冒烟脚本 |

---

## 九、改完怎么发版

```bash
# 1. 改代码 + bump 版本号（sw.js 和 Settings.tsx）
cd web-app && npx vite build && cd ..

# 2. 提交 + 打标签
git add -A
git commit -m "v1.7: 说明这次改了什么"
git tag -a v1.7 -m "v1.7"

# 3. 打包（排除 data / node_modules）
#    Windows：
powershell -c "Compress-Archive -Path .\* -DestinationPath ..\友记-生活助理-源码-v1.7.zip -Force"
#    macOS：
zip -r ../友记-生活助理-源码-v1.7.zip . -x "data/*" "web-app/node_modules/*" ".git/*"
```

**打包前检查**：不能有 `data/`、`config.json`、`ai.local.json`、`node_modules/`。

---

## 十、快速上手清单（新 AI 读到这里就够动手了）

1. `python3 server.py` 跑起来，浏览器开 `127.0.0.1:8787`，用 demo 账号进
2. 想改界面 → 看 `src/pages/<页面>` + 对应 `.css`；想改数据 → 看 `server.py` 里同名接口
3. 改完 `cd web-app && npx vite build`，刷新页面看效果
4. bump 版本号 → commit → 打 tag → 打包
5. 拿不准的，先读 `MAC-傻瓜版.md`（怎么跑）和 `README.md`（怎么用）
