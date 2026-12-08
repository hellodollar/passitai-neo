# passitai-neo

PassIt AI 移动端 H5 客户端（Vue 3 + TypeScript + Vite + Pinia + Tailwind CSS + daisyUI），部署于 Cloudflare Workers Static Assets。

## 快速开始

```bash
pnpm install
cp .env.example .env
pnpm dev   # http://localhost:5180（默认代理本机 API http://127.0.0.1:8787）
```

## 常用命令

| 命令          | 用途                                              |
| ------------- | ------------------------------------------------- |
| `pnpm dev`    | 启动本地开发服务器（端口 `5180`）                 |
| `pnpm build`  | 生成生产 `dist/`（需 HTTPS `VITE_API_BASE_URL`）  |
| `pnpm check`  | 串行执行 `vue-tsc`、`oxlint`、`oxfmt` 与 `eslint` |
| `pnpm test`   | 运行 `tests/*.test.mjs` 隔离回归测试              |
| `pnpm deploy` | 上传已构建的 `dist/` 至 Cloudflare Workers        |

## 文档结构

- [AGENTS.md](AGENTS.md) — Agent 宪法、硬红线与交付自检清单
- [docs/architecture.md](docs/architecture.md) — SPA 路由、首页画像与刷题闭环、存储隔离与视觉规范
- [docs/ops.md](docs/ops.md) — 环境变量、Cloudflare Workers 发布、缓存与移动端排查 Runbook
- [docs/contracts/client.md](docs/contracts/client.md) — 客户端 HTTP 契约镜像（由 `passitai-api` 同步，禁止手改）
- [API 数据模型](../passitai-api/docs/data-model.md) — 跨端共享实体、ID 与编码约束
