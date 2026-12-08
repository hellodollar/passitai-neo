# P0 · 全国科目码与考试计划对齐

- 依据 [Client API](../contracts/client.md) 对齐考试计划、科目列表、练习题集与学情画像的类型和调用。
- 专业展示用 `level`，科目与题集按全国 `subjectCode` 关联，报考省份以考试计划或省专业计划为准。
- 删除客户端对 `000000` 标签、`subject.provinceCode`、`SubjectProvinceCode` 及旧 `domainValues.educationLevel` 的依赖，统一改用 `domainValues.level` 与全国 `subjectCode`。
