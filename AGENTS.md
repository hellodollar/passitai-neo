# passitai-neo — Agent Guide

## 1. 定位与业务全景

`passitai-neo` 是 PassIt AI 的移动端 H5 刷题客户端（Vue 3 + TypeScript + Vite + Pinia + Vue Router + Tailwind CSS + daisyUI + ofetch + pnpm），对接 `passitai-api` 的 `/api`（`app` scope JWT）：

- **业务主线**：`登录/注册` → `考试计划（省份/学历/专业/笔试科目）` → `首页科目画像（PassIt 得分 + 四类练习资源）` → `刷题作答与交卷（PracticeView）` → `练习报告与主观题自评（PracticeResultView）` → `收藏 / 错题复盘 / Quick Score 评估与千人千练私有补强`。
- **跨仓边界**：接口与字典唯一源在 `passitai-api`（经 `pnpm sync` 生成 `src/generated/` 与 `docs/contracts/client.md`）；与 `passitai-desktop` 共享 `/api` 契约，但各自独立维护交互与本地存储。

## 2. 第一性原则与设计准则

1. **最小闭环优先**：动笔前先确认考生真实操作、受影响页面与必要约束，用最小改动跑通闭环。
2. **不过度设计**：只增加当前需求必需的页面、状态与交互；不为未来假设建通用引擎、配置平台或转发包装层。
3. **单一事实源**：枚举、标签与协议消费 `src/generated/` 与 `docs/contracts/client.md`；能由既有状态通过 `computed` 推导的值不冗余存储。
4. **用户语言边界**：界面只展示考生能理解的文案，不暴露存储键、接口字段或内部实现；缺失答案/分数/画像时明确未提供，不编造占位数据。
5. **重做即清理**：确认重做时移除废弃路径与兼容别名；微调时不顺手换布局、主题或业务结构。

## 3. 按任务查阅文档（渐进阅读路由）

> 本文件只保留常驻硬规则，路由细节、视觉标尺与存储隔离以 `docs/` 唯一源为准；动工前先查对应文档。

| 任务类型                                     | 必读现行文档                                       | 对应代码入口                                   |
| -------------------------------------------- | -------------------------------------------------- | ---------------------------------------------- |
| 路由、页面职责、视觉标尺、存储隔离与竞态规则 | [架构与交互规范](docs/architecture.md)             | `src/views/`、`src/components/`、`src/stores/` |
| 客户端全部 HTTP 接口与字段契约               | [Client API（镜像）](docs/contracts/client.md)     | `src/api/`、`src/types/`                       |
| 实体关系、ID、编码与题目指纹                 | [API 数据模型](../passitai-api/docs/data-model.md) | `src/generated/`、`src/utils/`                 |
| 本地构建、环境变量、缓存与 Cloudflare 发布   | [运维手册](docs/ops.md)                            | `vite.config.ts`、`wrangler.jsonc`             |
| 待对接 P0 事项（如有）                       | `docs/todo/p0-*.md`（优先于新需求处理）            | 对应受影响模块                                 |

## 4. 架构边界与硬红线（强制）

### 模块与结构边界

- **目录职责**：`views/<业务>/`（路由页 `XxxView.vue`）、`components/common/`（通用基础 UI 与导航/提示组件）、`components/<业务>/`、`composables/`（`useXxx.ts`）、`api/`（统一经 `api/http.ts`）、`stores/`（由 `useAuthStore` 单点重置会话级状态）、`types/`（与后端字段 1:1 对齐，统一经 `@/types` 聚合导出）、`constants/`、`utils/`（纯函数）、`generated/`（只读）。
- **已确认结构边界**：`FavoritesView` 与 `MistakesView` 独立维护页面（共用 `useCollectionGroups`，不合并为 `LibraryView`）；普通题集、收藏、错题统一进入 `PracticeView`（不重建独立 `PaperView`）；考试计划统一使用 `exam-plan` / `useExamPlanStore`。

### 不可逾越的红线

- **严禁手改镜像与生成文件**：`docs/contracts/client.md`（源在 `../passitai-api/docs/contracts/client.md`）与 `src/generated/*.ts` 均由 `passitai-api` 的 `pnpm sync` 生成，绝不直接编辑。
- **零凭据泄露**：绝不打印 Token、密码、完整会话或用户答案；`VITE_` 属于公开构建内容，禁止放密钥。
- **视觉与弹窗统一**：复用 `neo` / `neo-dark` 语义色（禁止硬编码 Tailwind 调色板如 `emerald-*` / `red-*`），底部弹层用 `BasePopup`、居中弹层用 `BaseDialog`，不另造遮罩系统。
- **存储与数据隔离**：发布缓存与本地作答分开，禁止用 `localStorage.clear()` 处理版本更新；明确区分 `subjectId` 与 `subjectCode`、`favId` 与 `mistakeId`，绝不混用。

## 5. 编码质量与工程规范

- **风格与类型**：`<script setup lang="ts">` + Composition API，两空格、单引号、**无分号**（`oxfmt` 仅格式化改动文件）；TypeScript `strict`（零 `any`、禁用大范围断言掩盖接口不符）；`src/types/` 外部统一从 `@/types` 导入。
- **单一异步 Store 范式**：远程配置/状态 Store 统一使用 `createSessionGuard()`，状态命名统一 `isLoaded / isLoading / error: Ref<string | null>` 与 `load() / save() / reset()`；由 `useAuthStore` 单点显式调用各会话级 Store 的 `reset()`，业务 Store 不重复 `watch` Token。
- **竞态与生命周期防御**：请求发出时固定身份和目标，支持取消的传递 `AbortSignal`，离页/卸载/切账号后忽略迟到响应与旧 401；主动取消不弹业务错误，失败请求保留旧数据与重试入口，绝不伪装为「暂无数据」。
- **单向数据流与语义化**：不直接修改 props，派生状态用 `computed`；原生语义元素（`button` / `a` / `form`），用户与接口文本默认插值展示不直注 HTML。

## 6. 核心命令与验证口径

| 命令          | 说明                                                      |
| ------------- | --------------------------------------------------------- |
| `pnpm dev`    | 启动本地 Vite（端口 `5180`，代理本机 API）                |
| `pnpm build`  | 执行 Vite 生产构建（需 HTTPS `VITE_API_BASE_URL`）        |
| `pnpm check`  | 串行执行 `vue-tsc`、`oxlint`、`oxfmt --check` 与 `eslint` |
| `pnpm test`   | 执行 `node --test tests/*.test.mjs` 隔离回归测试          |
| `pnpm deploy` | 发布已构建的 `dist/` 至 Cloudflare Workers                |

- 唯一提交前验收口径：**`pnpm check && pnpm test`**；涉及构建或发布配置时额外验证 `VITE_API_BASE_URL=https://api.example.com/api pnpm build`（不触发真实部署）。

## 7. 交付自检清单（Definition of Done）

每次完成改动前逐项核对：

1. **优先清 P0**：若 `docs/todo/` 存在 `p0-*.md`，先核对处理并在验收后删除。
2. **范围干净**：仅保留任务相关文件，无硬编码调色板、无手改 `src/generated/` 或 `docs/contracts/client.md`。
3. **测试跟进**：逻辑、状态流转、账号切换或协议适配改动已补/改 `tests/*.test.mjs`，不弱化原断言。
4. **关键规则落文档（一规则一归属）**：路由、存储键、视觉标尺或核心交互边界变动已同步更新 [docs/architecture.md](docs/architecture.md)（只写现在时快照）。
5. **实跑门禁**：按需 `pnpm exec oxfmt <改动文件>` 后实跑 `pnpm check && pnpm test` 并如实汇报结果。
