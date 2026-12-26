# 友记 · 生活助理

> 大学生 Vibe Coding 创意征集 · 参赛作品
>
> **一句话**：把课表、待办、记账和提醒合成一个入口，用 AI 编程工具从零做到每天真正在用。

<p align="center">
  <img src="docs/screenshots/01-overview.png" width="230" alt="总览">
  <img src="docs/screenshots/02-bills.png" width="230" alt="账单">
  <img src="docs/screenshots/03-timetable.png" width="230" alt="课表">
</p>

---

## 一、解决什么问题

我的日常是碎的：

- 课表在教务系统里，要登录、找周次、自己算"今天第几周上什么课"
- 作业截止时间散在群里和各科老师口中
- 每天几十块的零散开销，月底想不起来钱花在哪
- 出门要不要带伞、穿几件，每天开天气 App

四个问题，四个 App，**没有一个知道我的作息**。

所以我把目标收窄成一句话：**打开就能看到今天该做什么、花了多少、还差什么。**

凡是不服务于这个目标的功能，一律不做。

## 二、怎么体验

| | |
|---|---|
| **在线体验** | https://mac-mini.tailc3bfc8.ts.net |
| **演示账号** | `demo@local` / `demo1234` |
| **iOS App** | 源码在 `ios/`，Xcode 打开 `YouJi.xcodeproj` 直接编译运行 |

> 服务跑在一台家用 Mac mini 上（Python 标准库 + SQLite），通过内网穿透对外提供访问。如果打不开，说明那台机器在休眠，可看下方目录里的录屏。

## 三、AI 是怎么参与开发的（本作品的核心）

这个项目**没有一行代码是我手写的**。

| | |
|---|---|
| **我做的** | 定义问题、制定验收标准、选方案、决定改不改、判断什么算"能用" |
| **AI 做的** | 全部代码的生成、修改与调试（DeepSeek Harness） |

比赛要求"AI 工具须真实参与代码生成、修改、调试或功能实现"，我不是"用 AI 辅助"，而是**只用 AI**。所以我更需要证明一件事：**我知道它什么时候写错了。**

举三个真实故障（全部由我在使用中发现）：

**① macOS 桌面小组件在"调暗外观"下完全空白**

别人的日历、天气都正常，我的五个小组件是空白卡片。第一反应是缓存没刷新，删掉重加——还是空白。
查系统日志后确认：**它在渲染，只是我看不见**。根因是系统在这种外观下把组件当遮罩处理（只保留明暗），而我在画布上铺了一整张不透明的纸，整片区域亮度一致，于是渲染出一块纯色方块。

**② 同一个组件，Mac 上正常，手机上变成另一套版式还被裁切**

根因：选版式的代码拿"画布尺寸是否相等"做分支判断，而我后来把画布高度改成了按比例计算——它不再等于判断里的那个值，于是掉进了默认分支。**这种错误不会报错，只会让两个平台悄悄长成两个样子。**

**③ 某个尺寸下待办卡片被切掉一半**

根因：布局函数里有个"最小高度"保护值 `max(420, 实际高度)`，而那个尺寸实际只有 343 高——**下限比实际还大，直接画到了画布外面**。

**这三个故障没有一个是"代码写错了"，全部是"判断标准错了"。** 这就是我在这个项目里的价值。

完整的四个故障定位过程、被否决的方案、每个取舍的理由，另有一份 6 页《开发决策记录》可提供。

## 四、核心功能

| 模块 | 能力 |
|---|---|
| **总览** | 今天还剩几节课、这周还能花多少、待办、上次推送的信封 |
| **课表** | 20 周课表，校园系统**二维码导入**；**周次可前后切换**（周六看下周、对比上周）；学校调课/调休后**一键重新同步** |
| **待办** | 撕纸机完成动效（拖进碎纸机才算完成）、左滑编辑删除、截止倒计时 |
| **记账** | 快记（自绘数字键盘）、分类、账户、月预算、仪表盘、环形图 |
| **推送** | 早 6:00 早报、21:30 明日预告、课前 30 分钟、待办截止提醒 |
| **AI 小助** | 一句话记账（"午饭 18 奶茶 12"自动拆两笔）、对话查账 |
| **iOS** | 原生壳（钥匙串登录）+ 5 种尺寸桌面小组件 |

## 五、技术栈

```
后端    Python 标准库 + SQLite        —— 零第三方依赖，3693 行，35 个接口
推送    push.mjs（自研）              —— aes128gcm + VAPID，不引第三方推送库
前端    React 19 + TypeScript         —— 约 1 万行，运行时依赖只有 4 个
样式    手写 CSS 约 1 万行             —— 无 UI 组件库，自建手账纸质设计系统
iOS     Swift + WKWebView + WidgetKit —— 钥匙串登录、安全区注入、5 种小组件
```

几个刻意的取舍：

- **后端零依赖**：这东西要在一台家用 Mac 上跑好几年，任何第三方库都可能在系统升级后编译失败，而我没有能力修依赖地狱。代价是路由、鉴权、密码哈希都要自己写。
- **自研 Web Push**：现成方案基本要求服务端装 Node 和一堆依赖，与上一条冲突。于是照着 RFC 8291 / 8292 自己实现。
- **手写 CSS**：界面要的是纸的纹理、撕边、铅笔画歪的圆角，组件库给的是规整圆角，方向相反。

## 六、本地运行

```bash
python3 server.py            # 默认 8787，浏览器打开 127.0.0.1:8787
```

首次启动会自动建库并写入演示账号 `demo@local / demo1234`。

前端改了之后：

```bash
cd web-app
npm install
npx vite build               # 构建进 dist，后端直接托管
```

iOS：

```bash
open ios/YouJi.xcodeproj     # Xcode 直接跑；装真机见 ios/装到手机.command
```

## 七、目录结构

```
life-assistant-template/
├─ server.py            后端（Python 标准库 + SQLite，零第三方依赖）
├─ push.mjs             Web Push 实现（aes128gcm + VAPID，无依赖）
├─ web-app/             前端（React 19 + TS + Vite）
│  ├─ src/pages/        Home / Todos / Expenses / Accounts / Timetable / Settings
│  ├─ src/components/   Shredder（撕纸机）/ SwipeRow / NumberPad / Drawer …
│  └─ src/*.css         looseleaf(调色板+字体) / paper-theme / rough(手绘质感)
├─ ios/                 原生外壳 + WidgetKit 扩展
├─ mac/                 macOS 启动、公网地址、自启脚本
├─ tools/               发布、预览、校验脚本
└─ docs/                设计文档、开发决策记录、截图
```

---

## 附：完整说明

以下为项目原有文档，包含配置、推送开通、常见问题等细节。


一个**移动优先**的个人生活助理 PWA：课表、待办、记账、预算、推送。
界面是手账纸质感——写字板待办、信封推送、手写勾选框、自绘数字/日期键盘，
和自己的手机界面放一起不会显得像「后台管理」。

后端 **零第三方依赖**（Python 标准库 + SQLite），前端 React + TypeScript + Vite。

<p align="center">
  <img src="docs/screenshots/待办-写字板.png" width="240" alt="总览">
</p>

---

### 一、功能明细

| 模块 | 能力 |
|---|---|
| **总览** | 资产/预算一览、今日课表、写字板待办、右上角「上次推送」信封 |
| **待办** | 撕纸机完成动效、左滑删除/编辑、截止倒计时、**学习通作业导入**（截图/文字 → AI 拆成待办）、截止前推送提醒 |
| **账单** | 收支记账、分类、账户扣款、报销回补、搜索、日/月汇总、预算仪表盘 |
| **账户** | 多账户余额、转账、信用卡额度 |
| **课表** | 周视图、自定义周次（可断开）、单双周、今日剩余课程、本周课表、**扫码导入**（学习通课表二维码，自动带出课程/老师/地点/节次/周次） |
| **推送** | Web Push：早报（天气+穿衣）、前一晚预告（含次日课程）、**课前 30 分钟提醒** |
| **小助** | AI 对话记账（可选，需自己填 API Key） |

界面细节：手绘风、撕纸边、荧光笔标注、缝线分隔线、全站自绘键盘（无第三方 UI 库）。

### 二、跑起来（3 分钟）

**环境**：Python 3.9+（不需要 pip 装任何包）、Node.js 18+（只在用推送和前端构建时需要）

### macOS / Linux

```bash
python3 server.py          # Mac 上命令是 python3，不是 python
# 或者双击/运行： bash start.command
```

> Mac 用户先看 **`MAC-傻瓜版.md`**（一步一步照着点，只用一个脚本），
> 手机要收推送看 **`MAC-推送配置.md`**（Tailscale + https + 保持不休眠）。

### Windows

```bash
python server.py
# 也可以直接双击 start.bat
```

启动后（会自动建库、建演示账号、写示例数据），浏览器打开：

```
http://127.0.0.1:8787
演示账号： demo@local / demo1234
指定端口： python3 server.py 9000
```

想让手机/局域网访问：

```bash
python3 server.py 8787 0.0.0.0
```

### 重置示例数据

```bash
python tools/seed_demo.py                       # 默认 http://127.0.0.1:8787
python tools/seed_demo.py http://127.0.0.1:9000 # 指定地址
```

会清掉演示账号现有的待办和账单，重建一份「像在用」的数据（5 条待办、7 笔账、5 门课、预算 1300）。

### 改前端

```bash
cd web-app
npm install
npm run dev      # 开发模式，热更新
npm run build    # 产物进 web-app/dist，后端直接托管，刷新页面即生效
```

### 三、配置

根目录放一个 `config.json`（可选，参考 `config.example.json`）：

```json
{
  "port": 8787,
  "public_url": "https://你的域名",
  "node_bin": "",
  "allow_register": false
}
```

- `port` —— 服务端口，环境变量 `PORT` 优先
- `public_url` —— 公网地址。**用了推送就必须改**：VAPID 需要一个真实地址，否则苹果会返回 403
- `node_bin` —— node 路径，留空则自动查找
- `allow_register` —— 是否允许自助注册，**默认 false**（见下一节）

> 也可以用环境变量覆盖：`PORT`、`PUBLIC_URL`、`NODE_BIN`、`ALLOW_REGISTER`。
> Windows 上如果配置不生效，检查 `config.json` 是不是被记事本存成了带 BOM 的 UTF-8
> （代码已兼容 BOM，但仍建议存成纯 UTF-8）。

### 多用户 / 注册开关

默认**只有一个演示账号** `demo@local / demo1234`，登录页不显示注册入口。

想让别人自己注册（比如和家人各用一套），把 `config.json` 改成：

```json
{ "allow_register": true }
```

重启后登录页会出现「没有账号？注册一个」，注册完自动登录，数据各自独立。

```bash
# 也可以临时用环境变量开（不用改文件）
ALLOW_REGISTER=1 python server.py          # Linux / macOS
$env:ALLOW_REGISTER=1; python server.py    # Windows PowerShell
```

不想开放注册、但想手动加个账号：注册开关打开 → 用网页注册一个 → 再关掉开关即可
（已注册的账号照样能登录）。

AI 小助（可选）：把 `ai.local.example.json` 复制成 `ai.local.json`，填自己的 `api_key`。
不填也不影响其他功能，只是小助会提示未配置。

嫌免费模型高峰期总排队，可以配一个兜底列表（免费优先、排队自动降级到付费的便宜模型）：

```json
{
  "base_url": "https://open.bigmodel.cn/api/paas/v4",
  "api_key": "你的 key",
  "model": "glm-4.7-flash",
  "model_fallbacks": ["glm-4.5-air"]
}
```

首选模型返回 429/1305 这类排队错误时，会自动换下一个；用过的模型 5 分钟内优先复用。

课表照片识别（已停用，代码保留）：原本用 `ai.local.json` 的 `vision_*` 三个字段调用视觉模型，
现改为识别学习通导出的课表二维码，不再需要视觉模型。

### 课表怎么导入（学习通）

1. 学习通 → 课表 → 分享 → 生成「我的课表」二维码
2. 友记 → 课表 → 设置卡右下角「扫码导入课表」：会先弹一段教程，照着做，
   点「选择二维码截图」上传刚才保存的二维码图片
3. 核对预览（课程名 / 周几 / 第几节 / 周次 / 地点 / 老师）→「加到课表」→ 保存

二维码里是学习通的公开分享链接（`kb.chaoxing.com/...?curriculumUuid=...`），
服务端按周拉取后合并成整学期课表；不需要登录学习通，也不需要 AI Key。

```json
{
  "vision_base_url": "https://你的视觉服务/v1",
  "vision_api_key": "视觉服务的 key",
  "vision_model": "qwen-vl-max"
}
```

### 四、推送怎么开

1. 用 **HTTPS** 访问（`http://localhost` 也可以，其他域名必须是 https，Tailscale / Cloudflare Tunnel / 自签都行）
2. 设置 → 推送 → 打开开关，允许通知
3. 设置 → 推送 → 「发一条测试」验证
4. 早报 / 预告 / 课前提醒的时间都在设置里改

推送实现是纯 Node 的 `push.mjs`（aes128gcm + VAPID，无第三方依赖），
第一次使用会自动生成 `data/vapid.json`，**这个文件不要泄露**。

### 五、目录

```
├─ server.py               后端（API + 静态托管 + 定时推送）
├─ push.mjs                Web Push 实现（Node，无依赖）
├─ start.bat               Windows 一键启动
├─ start-hidden.pyw        Windows 后台启动（无黑窗，日志写 data/server.log）
├─ config.example.json     配置模板
├─ ai.local.example.json   AI 小助配置模板
├─ tools/seed_demo.py      示例数据
├─ data/                   运行时生成：app.db / secret.txt / vapid.json（不要提交）
└─ web-app/                前端源码
   ├─ src/pages/           页面
   ├─ src/components/      组件（数字键盘 / 日期键盘 / 信封 / 写字板 …）
   └─ dist/                构建产物
```

### 六、技术说明

- **鉴权**：自签 HMAC token，30 天有效；密码 PBKDF2-SHA256 12 万轮加盐
- **多用户**：所有表都有 `user_id`，数据天然按用户隔离（单实例可开多个账号）
- **课表**：整份 JSON 存在 `settings.timetable`，读写简单、够用
- **天气**：Open-Meteo 免费接口，**免费版仅限非商业用途**，商用请换成和风天气或付费套餐
- **数据库**：SQLite 单文件，备份 = 复制 `data/app.db`

### 七、常见问题

**Q：手机打开是白屏 / 老版本？**
浏览器缓存了 Service Worker。设置 → 界面版本 看一下，或清一次站点数据。

**Q：推送点开没反应？**
iOS 需要「添加到主屏幕」后从主屏幕图标打开，Safari 里直接打开收不到推送。

**Q：想换成自己的品牌？**
改 `web-app/src/pages/*` 里的标题、`public/manifest.webmanifest` 的名称和图标即可。

### 八、授权与第三方

代码授权见 `LICENSE`：**可用于自己的项目、可改、可交付给客户，不可转售源码本身**
（如需「可转售」授权请另行联系）。

第三方组件、字体与外部服务的许可证汇总见 **`THIRD-PARTY-NOTICES.md`**，要点：

- React / React DOM / Motion —— MIT，可商用，已保留声明
- 字体只有一款：站酷快乐体（SIL OFL 1.1），全文在 `docs/licenses/`
- 天气用 Open-Meteo **免费接口，仅限非商业用途**；商用请换成和风天气等
- 界面设计语言参考过 looseleaf，代码为独立实现，未复制其源码，也未分发其专有字体
