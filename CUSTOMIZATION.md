# BroadcastChannel 自定义改造说明

本仓库是基于 [`miantiao-me/BroadcastChannel`](https://github.com/miantiao-me/BroadcastChannel) 的个人定制 Fork，面向 **Cloudflare Workers** 部署，汇总了在原项目基础上新增的主题样式、前端交互、全量分页索引与转发原时间接口。

## 1. 自定义文件清单

| 路径 | 职责说明 |
| :--- | :--- |
| `public/kawaii/kawaii-blue.css` | 浅色宝宝蓝 / 深色冰蓝双主题样式（统一 `:root` / `html[data-theme="dark"]` CSS 变量色板）、瀑布流排版、外链预览弹窗、分页条、页头漫游按钮、长动态折叠与完整 `prefers-reduced-motion` 节能适配 |
| `public/kawaii/kawaii-ui.js` | 前端增强脚本（单 IIFE 封装）：深浅主题切换、搜索栏适配、X / Telegraph / Reddit 站内全文预览弹窗（含超时/竞态中止与关窗停播）、转发原消息时间展示、全量页码条与年月归档跳转、页头「随机漫步 / 去年同月」、超长动态批量防回流折叠、桌面端键盘快捷键（`/`、`←`、`→`、`Esc`） |
| `public/kawaii/images/*.webp` | 压缩后的 WebP 静态资源（`header-banner.webp`、`darkbanner.webp`、`deco.webp`、`deco2.webp`、`deco3.webp`） |
| `public/_headers` | Cloudflare Workers Static Assets 静态资源分层缓存与安全头配置（`/_astro/*`、`/kawaii/*`、`/kawaii/images/*`、`/page-index.json`） |
| `public/page-index.json` | 面向浏览器的精简分页与按月归档索引（仅包含 `total_posts`、`total_pages`、`latest_id`、`cursors`、`months`） |
| `data/page-index-state.json` | 非公开增量同步状态（`head`、`tail_cursors`、`tail_months`），仅供 `sync_page_index.py` 使用 |
| `scripts/sync_page_index.py` | 零第三方依赖的 Python 增量抓取与分页索引同步脚本（支持从旧单文件自动迁移拆分） |
| `src/lib/fwd-time.ts` | 转发原消息发送时间查询核心逻辑（4s 单次 / 8.5s 总超时、`TELEGRAM_HOST` 优先、`ocache` 5 分钟缓存、重定向白名单与跨站拦截） |
| `src/lib/fwd-time.test.ts` | `fwd-time` 模块的 Vitest 单元测试 |
| `src/pages/api/fwd-time.ts` | `/api/fwd-time` 薄路由入口，返回 `{ datetime }` |
| `wrangler.jsonc` | Cloudflare Workers 部署配置与 `SESSION` KV 命名空间绑定 |
| `.github/workflows/update-page-index.yml` | 每 6 小时自动运行 `scripts/sync_page_index.py` 并提交索引更新 |

## 2. 部署配置（Cloudflare Workers）

### 站点环境变量

在 Cloudflare Workers 的环境变量中通过 `HEADER_INJECT` / `FOOTER_INJECT` 引入自定义样式与脚本：

```html
<script src="/kawaii/kawaii-ui.js?v=5" defer></script>
<link rel="stylesheet" href="/kawaii/kawaii-blue.css?v=10">
```

> 每次修改 `kawaii-ui.js` 或 `kawaii-blue.css` 后，建议递增 `?v=` 参数刷新浏览器与边缘缓存。

其他关键环境变量：

* `CHANNEL`：目标 Telegram 频道英文名（服务端必填）
* `TELEGRAM_HOST`：上游抓取域名（如 `telegram.dog`；`/api/fwd-time` 也会优先复用该白名单域名）
* `STATIC_PROXY`：静态资源代理前缀（默认 `/static/`）
* `LOCALE` / `TIMEZONE`：站点语言与时区（如 `zh-CN`、`Asia/Shanghai`）

### GitHub Actions 变量

* `vars.CHANNEL`（Repository Variables）：供 `Sync Page Index` 工作流读取目标频道英文名。

## 3. GitHub Actions 维护约定

| Workflow | 用途 | 推荐状态 |
| :--- | :--- | :--- |
| `update-page-index.yml` | 每 6 小时增量同步 `public/page-index.json` 与 `data/page-index-state.json` | **启用** |
| `ci.yml` | PR / push 时自动校验 `typecheck`、`test`、`eslint src` 与 Cloudflare Workers `build` | **启用**（忽略索引与文档变更） |
| `docker.yml` | 上游构建并推送 GHCR 多架构 Docker 镜像 | **在 Actions 面板中禁用**（Cloudflare 部署无需镜像，保留文件禁用可避免合并上游冲突） |
| `sync.yml` | 上游每日自动同步 | **建议禁用定时触发**，改为按需手动同步，防止覆盖本地自定义或触发冲突 |

## 4. 合并上游 `miantiao-me/BroadcastChannel` 自检清单

1. **检查可能冲突的本地改动文件**：重点确认 `wrangler.jsonc`（保留 `kv_namespaces` 的 `SESSION` 绑定）与 `eslint.config.mjs`（保留 `ignores`）。
2. **确认 CI 全部通过**：`pnpm typecheck`、`pnpm test`、`pnpm eslint src` 与 `SERVER_ADAPTER=cloudflare_workers pnpm build` 均无报错。
3. **线上冒烟验证**：
   * 首页头图（浅色/深色模式）、三个装饰动图与页码条/年月跳转正常；
   * 外链预览弹窗打开并关闭后，视频停播且 `/` 搜索与 `←`/`→` 翻页快捷键仍正常工作；
   * 转发消息右上角原发送时间正常显示（`/api/fwd-time` 返回 200）。
