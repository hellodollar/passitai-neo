# H5 前端契约

记录已确认的登录注册、考试计划、收藏、错题和共用作答入口，以及必要的浏览器状态与导航规则。其他页面不扩写业务约定；后续明确确认后再补充。

HTTP 见 [client-api.md](client-api.md)，数据语义见 [data-model.md](data-model.md)，发布、CDN 和兼容性排查见 [client-maintenance.md](client-maintenance.md)。

## 文档维护

根目录的 `README.md` 负责快速开始，`AGENTS.md` 负责项目修改规则。现行实现、维护步骤和接口分别更新对应的已有文档。HTTP 契约从 API 仓库同步，实体关系以 API 的数据模型为准。

| 目录           | 有内容时放什么                                           |
| -------------- | -------------------------------------------------------- |
| `docs/design/` | 产品设计、已交付能力与产品愿景，集中维护并明确当前状态。 |
| `docs/todo/`   | 已确认要实施的工作。                                     |
| `docs/issues/` | 已发现的缺陷及待核对的差异，记录证据、状态和验收条件。   |

三个目录在 `docs/` 下平级，有对应内容时再创建。阶段报告和已结案复盘通过 Git 历史查阅。移动文档时更新引用，验收后更新对应的现行说明。

### 任务优先级约定

`docs/todo/` 与 `docs/issues/` 统一采用全系 4 级优先级，用于跨端对齐与排期判断：

| 等级   | 定位                | 适用范围                                                                                                         | 执行与排期规则                                                                       |
| ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **P0** | 阻断 / 立即对齐     | 后端接口、路由、字段或生成常量变更下沉的对齐 TODO；安全/权限缺陷；登录、刷题、交卷等核心主流程不可用或数据错乱。 | 最高优先级；进入本仓库工作时**先于新需求**核对处理，验收后立即删除，不得带 P0 上线。 |
| **P1** | 高优先级 / 核心业务 | 当前迭代已确认的核心业务能力、显著影响高频学习操作的缺陷或关键交互阻断。                                         | 当前迭代内按序优先安排完成。                                                         |
| **P2** | 中优先级 / 常规改进 | 非阻断的体验完善、次要字段展示增强、常规组件整理或结构优化。                                                     | 常规排期，可在触碰相关模块时顺手合并处理。                                           |
| **P3** | 低优先级 / 锦上添花 | 非核心视觉/交互打磨、低频操作收纳、文案微调、无紧迫性的探索性优化。                                              | 暂不主动排期，闲时或迭代对应页面时按需处理。                                         |

**文件命名与生命周期**：

- `docs/todo/` 与 `docs/issues/` 新增文件统一命名为 `p<0-3>-<kebab-case>.md`（如 `p0-client-api-sync.md`、`p3-ui-polish.md`），文档须明确写出**优先级、现状问题、拟议方案与验收标准**。
- 验收完成后同步更新现行文档并直接删除对应文件；目录清空后不保留占位文件。

## SPA 路由与页面职责

Vue Router 使用 `createWebHistory(import.meta.env.BASE_URL)`，CF 为深链提供 `index.html` 回退；页面地址不是独立 HTML 文件。

| 页面     | 路由 / name                                                    | 页面与职责                                             |
| -------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| 登录     | `/login` / `login`                                             | `views/auth/LoginView.vue`，登录并返回有效目标         |
| 注册     | `/register` / `register`                                       | `views/auth/RegisterView.vue`，注册并返回有效目标      |
| 首页     | `/` / `home`                                                   | `views/home/HomeView.vue`，计划、当前科目及模板入口    |
| 收藏列表 | `/favorites` / `favorites`                                     | `views/favorites/FavoritesView.vue`，独立维护收藏列表  |
| 错题列表 | `/mistakes` / `mistakes`                                       | `views/mistakes/MistakesView.vue`，独立维护错题列表    |
| 普通题集 | `/practice/:paperId` / `practice`                              | `PracticeView`，props 为 `source: practice`、`paperId` |
| 收藏练习 | `/favorites/practice/:groupBy/:groupId` / `favorites-practice` | `PracticeView`，props 为来源、分组和资源 ID            |
| 错题练习 | `/mistakes/practice/:groupBy/:groupId` / `mistakes-practice`   | 同一 `PracticeView`，来源为 `mistakes`                 |

完整路由以 `src/router/index.ts` 为准。`groupBy` 只允许 `subject`、`paper`；静态链接直接写路径，带参数跳转使用路由 name，不另建路径映射层。

已废弃 `LibraryView + module`。收藏和错题各自维护列表请求、筛选、排序、空态及浏览记忆，后续允许独立调整。首页题集、收藏分组、错题分组全部进入 `views/practice/PracticeView.vue`；移除独立 `PaperView` 和 `/papers/:paperId` 预览路由，不保留兼容别名。

## 登录、回跳与历史

- 登录、注册互相切换保留 query 中的 `redirect`。成功后用 `resolveLoginRedirect` 返回有效站内路由；拒绝外链、登录注册循环和未匹配地址，无效时回首页。
- 登录、注册、未找到页公开，其他路由需登录。会话失效先清身份，再跳登录并保存完整目标；已登录访问登录注册页回首页。
- 练习入口写入 `returnTo`，保留入口 query；退出用 `resolvePracticeReturn`。普通练习可返回首页、收藏或错题，集合练习只能返回对应列表，无效值回到来源默认页。
- `returnToPracticeList` 仅在 `history.state.back` 与目标完整匹配时后退；直开或历史不匹配时 replace，避免退到站外、登录或再次作答。
- 来源和分组来自路由 props，不从 query 的 `source` 或 ID 前缀猜测。`subjectName` 仅作展示。

## 考试计划与 Store

报考省份用 API 生成的选项，专业从 `GET /api/options/majors` 按省份和学历读取。范围见 [Client API](client-api.md#当前报考范围)。

统一使用 `exam-plan`，替代 `practice-scope`。接口、类型、Store 分别为 `api/exam-plan.ts`、`types/exam-plan.ts`、`stores/exam-plan.ts`。

- `useExamPlanStore.plan` 保存计划；`load()` 复用已加载结果及进行中的请求，失败可重试；`save()` 成功更新共享状态；`reset()` 清理会话并使旧请求失效。
- `components/exam-plan/ExamPlanPopup.vue` 管理选择和草稿，`ExamPlanCard.vue` 展示摘要，`ExamPlanSubjectsPopup.vue` 发出科目选择、显隐及移动事件，首页管理浏览状态。
- 计划使用 `provinceCode`、`majorCode`、`subjectCodes`。省份或学历变化清空专业及科目，专业变化重新选择科目；仅 `examType === 'written'` 的笔试科目可勾选，非笔试科目在列表中禁用展示；保存失败保留草稿。弹层关闭或换账号后，旧选项与保存响应不能更新当前界面。实践考核科目（`examType === 'practical'`）仅作科目展示，不开放线上练习与 PassIt 画像评估，首页 `HomePracticeResources` 直接展示实践课提示。
- 科目显隐和顺序属于首页浏览记忆，不冒充服务端计划。科目业务码使用完整大写省份前缀。
- `useAuthStore` 管理登录身份，退出或换账号重置考试计划及相关会话 Store。收藏、错题列表不另建 Store，临时状态留在各自页面。

## 首页练习资源与个人科目画像

`HomePracticeResources` 从 `GET /api/practice/resources?subjectCode=<科目码>` 读取当前科目的编排题集。资源类型枚举由 `src/generated/practice-resource-values.ts`（`PracticeResourceType`）生成，前端固定按下表映射 Lucide 图标与主题语义色，不随接口顺序或文案变动：

| 资源类型 (`type`) | 业务含义 | 固定图标 (`@lucide/vue`) | 主题语义色 |
| ----------------- | -------- | ------------------------ | ---------- |
| `baseline`        | 基准能力 | `Target`                 | `primary`  |
| `mockExams`       | 模拟考试 | `Timer`                  | `accent`   |
| `pastExams`       | 历年真题 | `History`                | `info`     |
| `aiEnhance`       | AI 增强  | `Sparkles`               | `ai`       |

- `HomePracticeResources` 的基准能力与历年真题使用紧凑连续列表：单项最小触摸高度 48px，以弱分割线区分题集，不嵌套独立卡片、不展示进度条。左侧标题可换行，掌握度标签紧跟标题，已练轮次放在标题下方；右侧统一展示题量：有本地作答时为「已答 / 总题量」，否则为总题量，未完成时在题量下方提示「继续」。箭头固定在最右侧，不随练习状态改变题量的位置。基准能力仅保留行内小图标，真题去掉重复图标。所有题集均展示掌握度标签和已练轮次；优先使用服务端训练记录，缺少记录时展示「薄弱」「已练 0 轮」，仅作为初始展示，不写入画像或推断分数，也不从本地答题量推断轮次。整行仍进入同一个 `PracticeView`，保留接口顺序与题集原名，模拟考试及 AI 增强保留原列表布局，同步展示默认标签与轮次。
- `SubjectProfileCard` 随当前选中笔试科目加载 `GET /api/subjects/:code/profile`，并并行读取 `GET /api/practice/records?subjectCode=` 按上海时区汇总今日与近 7 日练习题量；卡片采用主视觉舞台设计：上半区柔和鸢尾渐变底呈现 **`PassIt <分数> 分`**（44px 品牌主色至 AI 色渐变数字；未评估时仅显示中性「未评估」，右侧入口为「去评估 ›」，已评估为「详情 ›」）、与一键开练按钮（优先续练当前科目最近有本地作答进度的题集显示「继续练习」，否则打开首个可用题集显示「开始刷题」）；下半区用弱分割线 4 列通栏指标带呈现 `今日练习`、`7日练习`、`待纠错`（有待清错题时点击直达错题本）、`待提升`（评估诊断项数量）。考试计划收敛为顶部整卡可点的轻量专业与考期摘要条（`ExamPlanCard`），科目横滑切换与「管理」合并单行以把首屏留给评分与刷题；`HomePracticeResources` 顶部四类切换改为紧凑分段条，已开始作答的题集行展示作答数量与「继续」提示，所有题集均展示掌握度和已练轮次，缺少训练记录时采用初始「薄弱 / 已练 0 轮」，规则见上文。
- `SubjectEvaluationPopup` 承接 Quick Score 学习诊断（`POST /api/subjects/:code/evaluate`）与评估记录分页（`GET /api/subjects/:code/evaluations`，收敛在顶栏左上角「历史」入口，不占正文双 Tab）：正文采用白卡浅底画布自上而下直出展示（不折叠）：① 核心评分卡（与首页同构的鸢尾渐变主分区 + 4 列通栏指标带：`今日练习`、`7日练习`、`待纠错`、`待提升`，不展示 `readinessLevel` 阶段标签与后端拼接的 `diagnosis.summary` 公式文案；低保鲜度或主观题偏少时仅以柔和单行提示）；② 显眼的「训练能力」卡（直出五项水平：基础 / 真题 / 模拟 / 补强 / 题型，直接消费服务端返回的 `slotLevels[slot]` 与 `paperStructureLevel` 柔和四档掌握度标签，`薄弱` 默认柔灰，不显示数值与进度条；仅当历史旧评估缺失档位字段时按后端 60/75/88 门槛兜底）；③ 下方「待提升」卡（精简展示最多 5 条 `diagnosis.gaps` 风险点标题与现状 `gap.current`，不拼接 `→ target` 样板长句，并合并展示 `weaknessProfile` 丢分题型、薄弱考点、久未复习考点及反复/易混淆错题数，结合 `profile.pointStats` / `questionTypeStats` 补充历史累计错次）；④ 「下一步」（`paper` 带 `returnTo` 直跳对应 `paperId` 刷题，`mistakes` 跳转错题本，`aiGenerate` 携带 `enhanceType`、薄弱 `pointKeys` 与 `questionTypes` 调用 `POST /api/subjects/:code/ai-enhance/generate` 生成补强卷后刷新资源与画像并进入练习）。不再展示底部「已掌握」（`strengths`）区块。
- 首页与详情的四项指标顺序与名称统一由 `SUBJECT_PRACTICE_STATS` 定义：今日练习、7日练习、待纠错、待提升。今日与近 7 日练习量使用同一份按上海时区汇总的交卷数据，由首页传入详情，7 日包含今日及前 6 个自然日；查看历史评估不改变练习量。「待纠错」为当前全部未清错题数，首页使用当前画像，详情优先使用传入的当前画像。「待提升」只统计该次评估 `diagnosis.gaps` 的条数，首页读取后端摘要 `latestEvaluation.gapCount`，详情按当前所查看评估的 `diagnosis.gaps.length` 展示；题型、考点等补充特征不重复累加。尚未评估时待提升显示 `—`，已评估且无差距时显示 `0`；结果页单独打开详情时，未传入的今日/7日练习量显示 `—`，不冒充 0。
- 首页概览与评价详情视觉统一：页面与详情弹窗画布统一为 `bg-base-200/80 dark:bg-base-100`（首页顶部叠加清透鸢尾径向光晕），模块间距 `gap-3 / space-y-3`。PassIt 主分使用 44px 品牌主色至 AI 色的渐变数字（`min-h-11` 防切换科目高度跳动），0 分也保留品牌色强调；未评估时只显示中性「未评估」文案，不显示横线或 0 分，右侧入口改为「去评估」；点击仍先打开评估面板，不自动发起评估。4 列通栏指标带用细分割线替代嵌套灰块，真实数值用 `text-base font-semibold text-base-content`，空占位 `—` 用轻字重弱灰 `text-sm font-medium text-base-content/30` 与真实数字清晰区分。首页四类资源入口与评价详情「训练能力」共用 `PRACTICE_RESOURCE_ICONS` 固定图标与语义色（`baseline` `Target/primary`、`pastExams` `History/info`、`mockExams` `Timer/accent`、`aiEnhance` `Sparkles/ai`、`paperStructure` `Layers/secondary`）。评价详情三大分区（`训练能力`、`待提升`、`下一步`）统一卡片内标题结构（`size-7 rounded-lg` 彩色底块 + 15px 图标 + 15px 标题），全部子项图标统一去底（`size-5` + 14px 柔和语义色）并使用统一弱分割线；文字严格遵循四级透明度（`100% / 70% / 55% / 30%`），沿用扁平卡片与深浅主题，不增加新评价状态。
- `aiEnhance` 分类提供手动生成（5 类 `aiEnhanceTypes`）与删除私有补强卷（`DELETE /api/subjects/:code/ai-enhance/papers/:paperId`，需二次确认弹窗），操作成功后同步刷新资源列表与科目画像。
- 题集形式字段统一使用 `paperMode: 'bank' | 'exam'`（对应 `src/generated/paper-catalog-values.ts` 的 `PaperMode`）；`mockExams` 与 `pastExams` 列表展示直接透传服务端 `name`，不按 `type` 过滤。

## 收藏、错题与共用内容读取

收藏与错题保持独立路由页面（`FavoritesView` / `MistakesView`），不合回共享列表视图；两页共用的筛选、排序、竞态保护与浏览状态同步收敛在 `composables/useCollectionGroups.ts`，请求仍分别通过 `fetchFavoriteGroups` / `fetchMistakeGroups` 传入，共享排序选项在 `constants/collection.ts`。

- 列表 query 为 `groupBy`、`sort`、`order`，默认按科目、最近收录倒序；query 优先于浏览记忆。失败保留上次成功列表及对应筛选，不能用新分组解释旧列表。
- `openPractice` 按已展示分组取 `subjectId` 或 `paperId`，传入 `groupId` 和 `returnTo`。
- `api/practice-content.ts` 按来源读取内容。集合协议仍用 `subjectId`；普通题集返回 `subjectCode`，适配时查询真实科目 ID，不将业务码塞入 ID 参数。
- 集合每题保留实际科目和来源题集，本地聚合标识不能代替真实 `paperId` 发起收藏/错题操作。`favId` 和 `mistakeId` 按接口各自使用，不混用。

普通练习题集下发 `correctAnswer`、`explanation`，适配层原样保留，供选择题确认后的对错、正确选项及解析展示使用；单选和判断选择即确认，多选点击“确认答案”后反馈。答对自动下一题及错题同步沿用现有设置。普通题集已开启交卷闭环（`canSubmit: true`）：交卷请求 `POST /api/practice/papers/:paperId/submissions` 携带幂等 `submissionId`（`rec` + 12 位十六进制）、`userAnswers` 与耗时 `durationSeconds`（0–86400 秒）；当题集分组存在选答题（`sections[].answerCount < items.length`）时，作答面板与答题卡明示选答规则、交卷确认按各组 `answerCount` 统计必答未答题数，主观自评预计分值按分组最高 `answerCount` 题汇总封顶。普通题集读取科目详情 `GET /api/subjects/:code` 时按需透传当前考试计划 `provinceCode`，以支持全国通用科目（`CN-*`、`provinceCode = '000000'`）按省查询考期；科目选择与管理列表中 `provinceCode === '000000'` 展示「全国通用」标签，报考省份选择器仍仅使用 `openedProvinceOptions`。收藏与错题集合练习保持纯刷题，不开放交卷（`canSubmit: false`）。

### 练习报告

`/practice/:paperId/result/:submissionId` 使用 `PracticeResultView`，读取题集与本次交卷详情。宽屏并排展示题号与详情，小屏上下排列。题号按题集原分组和题序紧凑换行，随整页滚动。支持全部、需复习和主观判分三个筛选。需复习包含错误、未作答、待评分及自动判分有失分或异常的题。没有逐题评分依据的历史已判分题可在主观判分筛选中查看。筛选和切题只更改页内状态。

- 客观题同时展示我的答案、正确答案、选项与解析，选项标记复用作答判分的解析规则。主观题对照展示我的答案和参考答案，默认取 `aiAnswer || correctAnswer`，有 `aiMemoAnswer` 时可切换背诵简答。作答和参考答案按纯文本保留换行。
- 逐题分数、采分点命中与异常说明来自交卷的 `subjectiveGrading`，标记为「自动判分」。总分与主观得分取服务端汇总，即使经过人工自评也保留逐题自动判分依据。选答分组在对应题目旁显示选答规则。
- 已判分时通过「微调评分」开启人工自评。历史未判分记录进入「主观判分」即显示自评。自评仅可选本次已作答的主观题，按掌握、部分掌握、未掌握分别给 100%、50%、0%。服务端按提交的评级重算整份报告，界面在评完全部已作答主观题后才显示预计分数和开放提交，避免漏掉题目。选答计分和无分值题集的均分规则见 [Client API](client-api.md#交卷与结果)。失败保留草稿，成功以回执更新得分。科目评估不依赖人工自评。

## 浏览器存储与账号隔离

| 状态     | 载体与键                                                                             | 隔离及失效                                                     |
| -------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| 会话     | localStorage：`passitai:auth-session`                                                | 当前 origin 一份会话，同源标签页同步账号变化                   |
| 外观偏好 | localStorage：`passitai:appearance`                                                  | 设备全局，支持 `system / light / dark`，登出不清理             |
| 刷题设置 | localStorage：`passitai:practice-settings:<userId>`                                  | 按账号隔离，纯本地持久化，登出不清理，重新登录同账号直接恢复   |
| 浏览记忆 | sessionStorage：`passitai:browse:<userId>:<page>`，另有内存兜底                      | 按账号与 `home/favorites/mistakes` 隔离，不保存接口列表和答案  |
| 本地作答 | localStorage：`passitai:practice-record:<userId>:<source>:<paperId>`，ID 经 URL 编码 | 按账号、来源和资源隔离；指纹与账号/单题集清理代际控制恢复/回写 |
| 考试计划 | 当前会话 Store + 服务端计划                                                          | 读取缓存、保存更新、换账号 reset，不另写持久化副本             |

集合本地资源标识为 `collection:<groupBy>:<groupId>`，不是题集 ID。普通题集、收藏、错题即使涉及同题，也不共用答案键。

localStorage 同源共享；sessionStorage 不作为跨标签同步通道，不假定新标签一定为空或与原标签持续同步。身份通过 `storage` 及恢复前台检查；当前标签使用 Store 更新，不依赖自己收到 `storage` 事件。

退出或会话清理会清除该账号本地作答、当前标签浏览记忆并重置 Store。清理作答使用既有作用域和清理代际，不删服务端收藏/错题/报告。已具备跨标签清理失效同步，未实现同题并行编辑合并，不能宣称答案实时协同。

`usePracticeRecord` 防抖保存进度，在页面隐藏、`pagehide`、卸载时尽力保存；仅恢复当前版本且指纹有效的内容。存储受限按现有失败提示处理，不承诺浏览器清理或系统强杀后绝不丢失。

## 滚动与请求竞态

- 首页、收藏、错题由 `useBrowseScroll` 在内容加载后等待 Vue 更新及下一帧再恢复 `window` 滚动位置。离页/`pagehide` 记录位置，未恢复的加载页不能覆盖原位置。
- 其他路由按 Router 历史位置或回顶部，同路径 query 切换不强制置顶。
- `HomePracticeResources` 从 `/api/practice/resources` 读取已编排题集，在 watcher 清理时取消 `AbortController`，signal 传入请求；科目、账号变化及卸载取消旧请求。
- 收藏/错题列表、考试计划弹层、作答加载使用序号、Token、开合或卸载状态检查，忽略迟到响应。不是所有请求均已物理取消，不能只依赖 abort 保证正确性。
- 请求开始固定身份，旧请求成功、失败或 401 不能覆盖新账号。离页清理计时器与监听，主动取消不作为业务失败提示。

## 移动端 H5 边界

已有安全区留白、原生 dialog、题目横滑与纵向滚动区分；不等于所有浏览器均已验证。

业务下拉刷新未接入，也未统一拦截浏览器原生下拉刷新。刷新按页面初始化及本地恢复处理，不能描述成“仅刷新列表”。浏览器/微信返回、前后台恢复与键盘遮挡按维护文档真机验证。

微信和系统浏览器分别验证缓存、返回与存储，不假定共用会话。`pageshow` / BFCache 专项恢复、自动版本更新提示尚未接入，不列为已完成能力。
