# H5 运维手册（Runbook）

适用于 `passitai-neo` 的本地启动、检查验证、Cloudflare Workers 发布与移动端排查。架构与交互见 [architecture.md](architecture.md)，接口见 [contracts/client.md](contracts/client.md)。

## 1. 环境变量与本地开发

| 变量                    | 本地默认                | Cloudflare 构建                                      |
| ----------------------- | ----------------------- | ---------------------------------------------------- |
| `VITE_API_BASE_URL`     | `/api`（Vite 代理）     | 完整 HTTPS 地址（如 `https://api.passitai.com/api`） |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8787` | 线上不使用代理                                       |

- 复制 `.env.example` 为 `.env`，启动相邻 `passitai-api` 后运行 `pnpm dev`（端口 `5180`）。
- 生产构建强校验 `VITE_API_BASE_URL` 必须为完整 HTTPS 地址；`VITE_` 变量编入静态产物，严禁存放密钥。

## 2. 检查与 Cloudflare 发布

```bash
pnpm check && pnpm test                                 # 静态门禁（类型/lint/格式）+ 隔离单测
VITE_API_BASE_URL=https://api.passitai.com/api pnpm build
pnpm deploy                                             # 仅上传 dist/（Workers Static Assets + SPA 回退）
```

- Vue 仅启用 Composition API，新增组件使用 `<script setup>`。路由按需加载，跨页共用图标合并分包。仅 `/assets/*` 下带内容哈希的文件使用一年不可变缓存，固定名称资源放在该目录外。
- 线上由 Cloudflare Workers Builds 触发：构建命令 `pnpm run build`、部署命令 `npx wrangler deploy`（开启构建缓存，`pnpm-workspace.yaml` 固定 `preferOffline`）。
- 格式化排除规则维护在 `.oxfmtrc.json`（排除 `src/generated/**`、`docs/contracts/client.md`、`pnpm-lock.yaml`）。
- 回滚在 Cloudflare 选择上一可用版本重新部署（前端回滚不回退后端与本地作答）；切忌让用户执行 `localStorage.clear()` 排查版本缓存。

## 3. 移动端与跨域排查清单

- 真机重点核验移动 Safari、Android 浏览器与微信内置浏览器的：SPA 深链刷新、浏览器返回与 `returnTo`、软键盘与底部安全区、原生 `dialog`、横滑切题与前后台恢复（不假定微信与系统浏览器共享会话）。
- 线上浏览器直连 `VITE_API_BASE_URL` 并携带 `Authorization: Bearer <JWT>`，换域名须同步核对 DNS、TLS 与后端 `CORS_ORIGINS`。
- 报障记录提交 SHA、部署版本、脱敏 URL、系统/浏览器版本、复现步骤与失败状态码，严禁附带 Token、密码或用户答案。
