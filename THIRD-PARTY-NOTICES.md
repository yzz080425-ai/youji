# 第三方组件与素材声明

本项目包含或依赖以下第三方内容，均在各自的许可证下使用。

## 运行时分发（会随产品一起交付）

| 名称 | 用途 | 许可证 | 说明 |
|---|---|---|---|
| [React](https://react.dev/) | 前端框架 | MIT | 编译进 `web-app/dist`，MIT 允许商用与再分发，需保留版权声明 |
| [React DOM](https://react.dev/) | 前端渲染 | MIT | 同上 |
| [Motion](https://motion.dev/) | 交互动画 | MIT | 同上 |
| [站酷快乐体 ZCOOL KuaiLe](https://github.com/googlefonts/zcool-kuaile) | 手写风字体 | SIL Open Font License 1.1 | 全文见 `docs/licenses/ZCOOLKuaiLe-OFL.txt` |

MIT 许可证要求：在分发物中保留原始版权声明与许可声明。本文件即用于满足该要求。

## 仅构建时使用（不随产品分发）

TypeScript、Vite、oxlint —— 均为 MIT，只在 `npm run build` 时使用，产物中不含其代码。

## 外部服务（不涉及代码分发，但涉及使用条款）

| 服务 | 用途 | 条款要点 |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | 天气数据 | **免费接口仅限非商业用途**。若你将本项目用于商业产品，请改用其付费套餐，或替换为和风天气等允许商用的服务 |
| [Web Push / VAPID](https://datatracker.ietf.org/doc/html/rfc8292) | 浏览器推送 | 开放标准，无授权费用；每次部署自行生成密钥 |
| [Tailscale](https://tailscale.com/) / Cloudflare Tunnel | 可选的内网穿透 | 各自的服务条款，与本项目无耦合 |

## 设计参考声明

界面设计**参考**了 [looseleaf](https://github.com/kevintngo/looseleaf) 的设计语言
（纸质手账风、信封、写字板、缝线分隔线、荧光笔标注等交互范式）。

- 本项目中的代码（HTML/CSS/TS）均为独立实现，**未复制该项目的源码**
- 本项目**不再分发**该项目的专有字体（原 `Kevin Sans` 系列已移除，改用 OFL 授权的站酷快乐体）
- 设计风格本身通常不受版权保护，但如果你所在地区的法律或该仓库的许可证有额外要求，
  请在使用前自行确认

## 本次交付中已移除的内容

为避免授权风险，售卖的模板相比作者自用版本移除了：

1. `Kevin Sans` 字体（来源与许可证不明确，不随产品分发）
2. `IBM Plex Mono` 字体文件（实际未被界面使用）
3. 作者的个人配置、API Key、推送密钥与演示数据