# 让手机能收到推送（Mac 版）

> 目标：Mac 上跑服务，手机浏览器打开一个 **https 地址**，就能像之前一样收到
> 早报、明日预告、课前 30 分钟提醒。

---

## 为什么必须要 https

浏览器的推送（Web Push）只在**安全环境**下可用：

| 访问方式 | 能不能推送 |
|---|---|
| `http://127.0.0.1:8787`（Mac 本机） | 能（localhost 算安全环境） |
| `http://192.168.x.x:8787`（手机连同一 Wi-Fi） | ❌ 不能 |
| `https://xxxx.ts.net`（Tailscale） | ✅ 能 ← 用这个 |

所以必须给手机一个 https 地址。你之前 Windows 上用的就是 Tailscale 的 `*.ts.net` 地址，Mac 上一模一样。

---

## 第一步：Mac 上装 Tailscale

1. 下载：<https://tailscale.com/download/mac>
2. 安装后**登录同一个账号**（和你 Windows 上那个一样）
3. 菜单栏点 Tailscale 图标 → 确认已连接
4. 菜单栏图标 → **Install CLI**（把 `tailscale` 命令装到命令行）

验证：

```bash
tailscale status
```

能看到自己这台 Mac 就对了。

> 如果提示 `command not found: tailscale`，说明第 4 步没做。也可以直接用完整路径：
> `/Applications/Tailscale.app/Contents/MacOS/Tailscale`

---

## 第二步：把服务变成 https

先启动服务（两个终端窗口，或后台跑）：

```bash
# 窗口 1：启动服务（顺便让 Mac 不休眠）
bash mac/keep-awake.command
```

```bash
# 窗口 2：开 https 隧道
tailscale serve --bg 8787
```

看地址：

```bash
tailscale serve status
```

会看到类似：

```
https://macbook-air-abc123.tailxxxx.ts.net/
|-- proxy http://127.0.0.1:8787
```

**这个 https 地址就是手机要访问的地址。**

### 如果只想让手机在内网用（不开公网）

`serve` 默认只有**你自己的 tailnet 设备**能访问 —— 手机装 Tailscale 并登录同一账号即可，
地址一样能用，等于不暴露公网。

### 想让手机不装 Tailscale 也能访问（和之前一样）

```bash
tailscale funnel --bg 8787
```

> Funnel 需要在 [Tailscale 后台](https://login.tailscale.com/admin/dns) 打开 Funnel 功能
> （DNS 页面里勾选 Enable Funnel），否则会报错。

---

## 第三步：手机打开并开启推送

1. 手机浏览器打开上面那个 `https://xxxx.ts.net` 地址
2. 用**原来的账号**登录（数据恢复方法见文末）
3. 设置 → 推送 → 打开开关 → 系统弹窗点「允许」
4. 点「发一条测试」验证

**iPhone 特别注意**：必须 **Safari 打开 → 分享 → 添加到主屏幕 → 从主屏幕图标进入**，
Safari 里直接开是收不到推送的（苹果限制）。

---

## 第四步：让 Mac 别睡着（关键）

推送是**服务器主动发**的。Mac 一睡眠，服务就停了，消息发不出去。

三种办法，选一个：

| 方法 | 做法 | 说明 |
|---|---|---|
| **推荐** | 用 `bash mac/keep-awake.command` 启动 | 只要这个进程在跑，Mac 就不休眠 |
| 简单 | 系统设置 → 锁定屏幕 → 「显示器关闭时…防止自动休眠」 | 全局生效 |
| 彻底 | `bash mac/install-autostart.command` | 登录后自动启动服务 + 自动开隧道 + 自动保持唤醒 |

> 合盖（MacBook）还是会睡，插件推送就断。介意的话：接电源 + 外接显示器时保持合盖运行，
> 或者用「防止睡眠」类小工具。

---

## 第五步：恢复你之前的数据（可选）

老数据在备份里：`友记-数据备份-2026-12-20.zip` → 里面的 `cloud-data/app.db`

```bash
# 把 app.db 放回项目的 data 目录
mkdir -p data
cp ~/Downloads/app.db data/app.db
# 顺便把推送密钥也放回去（保持订阅一致）
cp ~/Downloads/vapid.json data/vapid.json 2>/dev/null || true
```

放好再启动，登录原来的账号，账本、待办、课表都回来了。

> 注意：手机上原来的推送订阅是**绑在旧地址**上的，换到新地址后收不到，
> 需要在新地址里重新点一次「开启推送」（重新订阅一次就好，不收钱）。

---

## 每日时间线（装好之后的效果）

| 时间 | 收到什么 |
|---|---|
| 06:30 | 早报：今天天气 + 穿什么 |
| 每节课前 30 分钟 | 「29 分钟后上课 · 08:00｜商务数据调查与分析 · 新实训楼504」 |
| 21:30 | 明日预告：明天几节课 + 明天天气 |

时间都能在「设置 → 推送」里改。

---

## 排错

| 现象 | 原因 / 处理 |
|---|---|
| 手机打开 https 地址 502 | 服务没启动，或端口不是 8787。先本机开 `http://127.0.0.1:8787` 确认 |
| `tailscale serve` 报 certificate 错误 | Tailscale 后台没开 HTTPS。管理后台 → DNS → 开启 HTTPS Certificates |
| 设置里点开启推送没反应 | 必须 https 或 localhost；iPhone 必须从主屏幕图标进入 |
| 测试推送「没发出去」 | 看终端日志；确认 Mac 没睡、Tailscale 在线 |
| 到点没收到消息 | 服务时间没对上：`date` 看时区是不是 Asia/Shanghai |

---

## 一条命令看全部状态

```bash
tailscale serve status          # 隧道通不通 + 地址是什么
curl -s http://127.0.0.1:8787/api/health   # 服务活着没
tail -f data/server.log         # 推送发送记录
```