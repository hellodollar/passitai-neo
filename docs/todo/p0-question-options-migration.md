# P0：对齐题目 `options`、判断题 `true/false` 与收藏/错题同构契约

## 背景

`passitai-api` 已在上线前完成以下 3 项数据与客户端接口契约收口，`docs/contracts/client.md` 已通过 `pnpm sync` 同步至本仓库：

1. **题目选项统一为 `options` 对象**：`0007 questions` 移除 6 个顶层散列 `A / B / C / D / E / F`，统一返回 `options: Partial<Record<'A' | 'B' | 'C' | 'D' | 'E' | 'F', string>>`（判断题与主观题固定为 `{}`），同时 `optionsFingerprint` 仅对 `single / multiple` 生成（避免同科判断题/主观题空选项误碰撞）。
2. **判断题（`judge`）统一为 `true / false` + `options: {}`**：全链路统一 `correctAnswer` 为 `'true' | 'false'`、`options` 为 `{}`；交卷接口 `POST /api/practice/papers/:paperId/submissions` 的 `userAnswers[questionId]` 对应判断题只接受 `'true'` / `'false'`（不再接受 `'A'` / `'B'`）。
3. **收藏 / 错题接口全面对齐 `subjectCode` 并与题集练习真正同构**：
   - `PUT/DELETE /api/favorites`、`POST/DELETE /api/mistakes` 三元组请求体由 `subjectId` 改为 `subjectCode`；
   - `GET /api/favorites`、`GET /api/mistakes` 聚合项由 `subjectId` 改为 `subjectCode`；
   - `GET /api/favorites/practice`、`GET /api/mistakes/practice` 查询参数由 `subjectId` 改为 `subjectCode`（与 `paperId` 二选一），响应直接返回与 `GET /api/practice/papers/:paperId` 同构的题集对象（去掉外层 `{ paper }` 包装，分组补齐 `questionIds`，题目字段统一使用 `type` / `subjectCode` / `options`，不再返回 `questionType` / `subjectId`）。

## 待消费方适配项

1. **题目类型与选项渲染**：全站（题集详情、相似题、高频错题、收藏/错题练习）移除顶层 `A..F`，统一按 `question.options?.[key]` 读取。
2. **判断题渲染与交卷**：不再依赖 `options.A / options.B`，固定渲染「正确 / 错误」二选一，状态值与交卷提交统一使用 `'true'` / `'false'`。
3. **收藏与错题模块**：
   - 收藏/记错/移除请求体传 `{ questionId, subjectCode, paperId }`；
   - 聚合列表读取 `subjectCode`，跳转练习改传 `?subjectCode=`；
   - 收藏/错题练习页直接复用普通题集 `PracticePaper` 解包结构（去掉 `.paper` 解包与 `questionType` / `subjectId` 映射）。

## 验收标准

- 普通刷题、历年真题、模拟考、收藏练习、错题练习、相似题、交卷判分（含判断题）全链路正常；
- 类型检查、构建与单测全部通过，验收完成后删除本 TODO。
