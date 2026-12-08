# P0：接入客户端增量同步清单接口（`GET /api/sync/manifest`）

- **优先级**：P0（后端新增接口，消费方按需接入以实现按题集增量缓存与无变更 `304` 省流）
- **来源**：`passitai-api` 已上线两层增量同步清单接口 `GET /api/sync/manifest`（完整契约见本仓库已同步镜像 `docs/contracts/client.md`）。

## 1. 现状问题

当前客户端每次打开或切换科目均全量拉取专业/科目字典、练习资源列表与题集详情，无法感知单道题目解析小修、科目画像更新或新专业/新真题考期上线，也无法在内容未变时通过 `ETag` / `304` 跳过重复拉取。

## 2. 对接要点

1. **接口与鉴权**：
   - `GET /api/sync/manifest?subjectCodes=13811,15043`（需 `Authorization: Bearer <app-token>`；`subjectCodes` 可选，逗号分隔，去重后最多 30 个）。
   - 响应携带 `ETag` 与 `Cache-Control: private, no-cache`；后端 CORS 已放行请求头 `If-None-Match` 并暴露响应头 `ETag`。
2. **返回结构**：
   ```ts
   interface SyncManifest {
     catalogVersion: string // 12 位 hex，覆盖 majors + major_summaries + subjects
     subjects: Array<{
       subjectCode: string
       manifestVersion: string // 12 位 hex
       profileVersion: string | null // ISO 8601 UTC 或 null
       resources: Array<{
         id: string
         type: 'baseline' | 'pastExams' | 'mockExams' | 'aiEnhance'
         papers: Array<{
           paperId: string
           contentVersion: string // 12 位 hex，改任意引用题目内容即变化
           questionCount: number
         }>
       }>
     }>
   }
   ```
   - 仅返回启用笔试科目与公共题集（`ownerId = null`）；用户私有 `aiEnhance` 题集仍走 `/api/practice/resources` 与 `/api/subjects/:code/ai-enhance/generate`。
3. **客户端缓存策略建议**：
   - 启动或刷新时携带上次缓存的 `ETag` 发送 `If-None-Match`；收到 `304 Not Modified` 直接复用本地缓存。
   - `catalogVersion` 变化 → 刷新本地专业/科目/考期字典缓存。
   - 对比每个 `subjectCode` 的 `manifestVersion`、`profileVersion` 与各 `paperId` 的 `contentVersion`：
     - 同 `paperId` 且 `contentVersion` 变化 → 静默刷新该题集缓存，保留本地未提交的 `questionId -> answer` 草稿；
     - 新增 `paperId` → 按需拉取；已从 `resources` 移除的 `paperId` → 标记本地下架。

## 3. 验收标准

- 客户端可正常携带 `If-None-Match` 请求 `GET /api/sync/manifest` 并正确处理 `200` 与 `304`（空响应体不报错）。
- 目录变更、单题小修与画像更新均可触发精准局部缓存刷新，无变更时不重复拉取题集。
- 接入验收完成后删除本 TODO 文件。
