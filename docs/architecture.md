# H5 前端架构与交互规范

本文件定义 `passitai-neo` 的路由职责、核心业务闭环、浏览器存储隔离、竞态规则与视觉 Token 基准。HTTP 契约见 [contracts/client.md](contracts/client.md)，共享实体见 [API 数据模型](../../passitai-api/docs/data-model.md)，构建与发布见 [ops.md](ops.md)。

## 1. SPA 路由、登录回跳与历史

使用 `createWebHistory(import.meta.env.BASE_URL)`（Cloudflare SPA 回退至 `index.html`），完整路由与 `RouteMeta`（`auth / layout / wide / scroll`）集中在 `src/router/index.ts`；`App.vue` 直接按 `route.meta` 渲染页面容器与底栏，不再散落页面白名单：

| 页面            | 路由 / name                                                               | 职责                                                                          |
| --------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 登录 / 注册     | `/login`、`login` / `/register`、`register`                               | 公开页，互相切换保留 `redirect`，`resolveLoginRedirect` 拒绝外链与认证循环    |
| 首页            | `/`、`home`                                                               | 考试计划摘要、PassIt 科目画像、四类练习资源入口与通知条                       |
| 收藏 / 错题     | `/favorites`、`favorites` / `/mistakes`、`mistakes`                       | 独立列表页，共用 `useCollectionGroups` 筛选、排序与竞态保护                   |
| 普通 / 集合练习 | `/practice/:paperId`、`/(favorites\|mistakes)/practice/:groupBy/:groupId` | 共用 `PracticeView`，通过路由 props 传入来源、分组（`subject \| paper`）与 ID |
| 练习报告        | `/practice/:paperId/result/:submissionId`                                 | `PracticeResultView`，展示客观/主观自动判分依据与人工三档自评                 |
| 我的            | `/me`                                                                     | 账号、外观、刷题设置与通知入口                                                |

- 练习入口写入 `returnTo` 并保留 query；退出经 `resolvePracticeReturn` 与 `returnToPracticeList`（仅 `history.state.back` 完整匹配时 `back()`，否则 `replace`）。
- 会话失效先清身份再跳登录并保存完整目标；已登录访问登录/注册页回首页。

## 2. 考试计划、首页画像与四类练习资源

- **考试计划（`useExamPlanStore`）**：省份来自生成字典，专业按省份与学历读 `GET /api/options/majors`；计划提交 `{ provinceCode, majorCode, subjectCodes }`，仅笔试科目（`examType === 'written'`）可选，实践考核科目（`practical`）仅展示提示、不开放练习与评估。科目显隐与排序属于首页本地浏览记忆。
- **四类练习资源映射（`PRACTICE_RESOURCE_META`）**：`baseline`（`Target` / `primary`）、`pastExams`（`History` / `info`）、`mockExams`（`Timer` / `accent`）、`aiEnhance`（`Sparkles` / `ai`），训练能力结构项使用 `paperStructure`（`Layers` / `secondary`）。
- **首页 `SubjectProfileCard` 与 `SubjectEvaluationPopup`**：
  - 主分舞台展示 `PassIt <分数> 分`（44px 品牌主色至 AI 渐变；未评估显示中性「未评估」+「去评估 ›」）；下方 4 列指标带统一顺序：`今日练习`、`7日练习`（按上海自然日汇总交卷的实际作答题数，含今天）、`待纠错`（未清错题数）、`待提升`（`diagnosis.gaps.length`，未评估显 `—`）。
  - 评估详情直出「核心评分卡」「训练能力（五项掌握度标签）」「待提升（最多 5 条 `diagnosis.gaps` + 错题特征）」「下一步（直跳题集 / 错题本 / 携带 `enhanceType / pointKeys / questionTypes` 发起千人千练生成）」，历史评估收于顶栏「历史」入口。
  - `HomePracticeResources` 全部题集展示掌握度与已练轮次（缺记录时展示初始「薄弱 / 已练 0 轮」），`aiEnhance` 支持手动生成 5 类补强卷与二次确认删除。

- 今日与近 7 日练习量优先读取画像中的 `recentVolume`。未提供时，无交卷或最后交卷早于窗口直接显示零，其余按交卷倒序读取历史，最多 5 页，每页 50 条。画像先展示，统计不完整时不把部分合计当作完整值，跨上海自然日不复用旧统计。

## 3. 作答闭环、交卷与练习报告

- **普通题集**：`canSubmit: true`，单选/判断即选即判，多选手动确认；交卷 `POST /api/practice/papers/:paperId/submissions` 携带幂等 `submissionId`（`rec` + 12 位 hex）、`userAnswers` 与 `durationSeconds`，含选答分组（`answerCount < items.length`）时明示规则并按最高 `answerCount` 题封顶。
- **收藏/错题集合练习**：`canSubmit: false`（纯刷题），每题保留真实 `subjectCode / paperId / favId / mistakeId`，不混用聚合 ID。
- **练习报告（`PracticeResultView`）**：支持「全部 / 需复习 / 主观判分」筛选；主观题默认展示 `aiAnswer || correctAnswer` 并支持切换 `aiMemoAnswer` 背诵简答；展示服务端 `subjectiveGrading` 自动判分依据，并通过「微调评分」对已作答主观题提交三档自评（100% / 50% / 0%），失败保留草稿、成功即时更新得分并刷新画像。

## 4. 浏览器存储隔离与请求竞态

| 状态     | 载体与键                                                               | 隔离与失效                                                            |
| -------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 会话     | `localStorage`: `passitai:auth-session`                                | 同 origin 共享，经 `storage` 与前台检查同步                           |
| 外观偏好 | `localStorage`: `passitai:appearance`                                  | 设备全局（`system / light / dark`），登出保留                         |
| 刷题设置 | `localStorage`: `passitai:practice-settings:<userId>`                  | 按账号隔离，登出保留                                                  |
| 浏览记忆 | `sessionStorage`: `passitai:browse:<userId>:<page>`                    | 按账号与页面隔离（带内存兜底），不存列表与答案                        |
| 本地作答 | `localStorage`: `passitai:practice-record:<userId>:<source>:<paperId>` | 按账号、来源（集合为 `collection:<groupBy>:<groupId>`）与清理代际隔离 |

- 退出或清理会话清空当前账号本地作答、浏览记忆并由 `useAuthStore` 单点显式重置所有会话级业务 Store（含 `useSyncManifestStore` 同步清单与公开题集会话缓存，不动服务端收藏/错题/报告）。
- 首页在考试计划就绪后经 `useSyncManifestStore` 调用 `GET /api/sync/manifest`（携带 `If-None-Match` 支持 `304`），按 `catalogVersion` / `profileVersion` / `manifestVersion` / `contentVersion` 精准刷新目录、画像、资源与题集缓存。同一会话中，科目集合和取消信号相同的并发清单请求共享结果，新查询取消旧查询。题集详情按题集 ID 和内容版本合并并发读取，只有请求开始和结束时版本一致且已知的详情才进入会话缓存。
- 首页路由与考试计划并行加载。相同笔试科目集合的成功清单、各科画像和资源列表在当前会话内复用 30 秒，过期快照先展示再刷新。交卷、自评、评估和错题变更使对应画像失效，补强卷增删使该科画像和资源同时失效。首页和我的只保留本地作答的来源、题集 ID、保存时间与有效已答数。
- 交卷成功后，报告页可在 30 秒内按题集 ID 与交卷 ID 一次性复用当前会话的提交响应。直接访问、重载或未命中时读取服务端报告。
- 首页/收藏/错题由 `useBrowseScroll` 在内容渲染后恢复滚动；Store 与页面/弹窗异步竞态统一经 `createSessionGuard`（支持纪元递增、会话令牌核对与 `AbortController` 自动取消）防御，离页或切账号立即中止并忽略迟到响应。

## 5. 视觉、字号、图标与圆角标尺（以首页为基准）

全站遵循 `src/assets/styles/app.css` 定义的 `neo` / `neo-dark` 扁平清透鸢尾风，统一使用主题语义色（禁止硬编码 Tailwind 调色板）：

- **表面层级**：列表页画布 `bg-base-200/80 dark:bg-base-100`，扁平卡片 `rounded-2xl bg-base-100 dark:bg-base-200`（无阴影无外环）；沉浸作答页保留连续 `bg-base-100`；浅底槽 `bg-base-200/65 dark:bg-base-300/45`；弱分割线 `bg-base-content/[0.06] dark:bg-base-content/[0.08]`；顶/底固定栏 `bg-base-100/92 backdrop-blur-xl`。
- **文字四级透明度**：`100%`（主文字）→ `/70`（交互次文字）→ `/55`（副标题/元信息）→ `/30`（装饰箭头/空占位）；语义浅底统一 `/10`（深色 `/15`），激活胶囊 `/12`（深色 `/18`）。
- **字号阶梯**：顶栏/卡片主标题 `16px font-semibold`（题干 `16px font-medium`）、分区标题 `15px font-semibold`、列表项/按钮 `14px font-medium`、元信息/紧凑控件 `12px`、微标签/角标 `11px`（禁用零散 `10/13/17px`）。
- **图标与圆角**：Lucide 默认描边；主行图标块 `size-9 rounded-xl` + `16px`，顶栏按钮 `size-9` + `18px`，宫格 `size-7 rounded-lg` + `15px`，空态 `size-12 rounded-2xl` + `24px`。圆角同心递减：大容器 `rounded-2xl` → 中控件 `rounded-xl` → 小按钮 `rounded-lg` → 多选方标 `rounded-md` → 仅头像/圆图标/单选标/状态点/轻量胶囊用 `rounded-full`。
