import type { LucideIcon } from '@lucide/vue'
import { History, Sparkles, Target, Timer } from '@lucide/vue'

import type {
  PracticeResourceType,
  TrainingMasteryLevel,
} from '@/generated/practice-resource-values'
import type {
  PracticeResultQuestionStatus,
  SubjectiveGradingPointStatus,
  SubjectiveGradingReason,
  SubjectiveSelfGradeRating,
} from '@/types'

export const RESULT_STATUS_LABELS: Record<PracticeResultQuestionStatus, string> = {
  correct: '回答正确',
  wrong: '回答错误',
  unanswered: '未作答',
  pending: '待评分',
  graded: '已判分',
}

/** 主观题自动判分采分点命中徽标样式（绿 full / 黄 partial / 灰 miss）。 */
export const SUBJECTIVE_GRADING_POINT_BADGE_CLASSES: Record<SubjectiveGradingPointStatus, string> =
  {
    full: 'bg-success/10 text-success dark:bg-success/15',
    partial: 'bg-warning/10 text-warning dark:bg-warning/15',
    miss: 'bg-base-200/80 text-base-content/55 dark:bg-base-300/50',
  }

export const SUBJECTIVE_GRADING_REASON_MESSAGES: Record<SubjectiveGradingReason, string> = {
  empty: '未填写作答内容，未计分',
  too_short: '作答内容过短，未覆盖采分要点',
  copied_stem: '作答与题干高度重复，未计分',
  gibberish: '检测到无效字符或乱填内容，未计分',
}

export type SubjectiveReferenceAnswerMode = 'standard' | 'memo'

/** 练习报告主观题参考答案版本切换（默认「参考答案」，展示 aiAnswer || correctAnswer）。 */
export const SUBJECTIVE_REFERENCE_ANSWER_TABS: ReadonlyArray<{
  value: SubjectiveReferenceAnswerMode
  label: string
  emptyText: string
  rows: number
}> = [
  { value: 'standard', label: '参考答案', emptyText: '暂无参考答案', rows: 4 },
  { value: 'memo', label: '背诵简答', emptyText: '暂无背诵简答', rows: 3 },
]

export const SUBJECTIVE_SELF_GRADE_OPTIONS: ReadonlyArray<{
  value: SubjectiveSelfGradeRating
  label: string
  ratio: string
  activeClass: string
}> = [
  {
    value: 'mastered',
    label: '掌握',
    ratio: '100%',
    activeClass: 'border-success/40 bg-success/10 font-semibold text-success dark:bg-success/15',
  },
  {
    value: 'partial',
    label: '部分掌握',
    ratio: '50%',
    activeClass: 'border-warning/40 bg-warning/10 font-semibold text-warning dark:bg-warning/15',
  },
  {
    value: 'missed',
    label: '未掌握',
    ratio: '0%',
    activeClass: 'border-error/40 bg-error/10 font-semibold text-error dark:bg-error/15',
  },
]

/** 四档掌握度柔和语义色（weak 默认柔灰）；文案统一来自 src/generated/practice-resource-values.ts。 */
export const TRAINING_MASTERY_BADGE_CLASSES: Record<TrainingMasteryLevel, string> = {
  weak: 'bg-base-200/80 text-base-content/55 dark:bg-base-300/50',
  aware: 'bg-info/10 text-info dark:bg-info/15',
  familiar: 'bg-primary/10 text-primary dark:bg-primary/15',
  mastered: 'bg-success/10 text-success dark:bg-success/15',
}

/** 练习资源类型统一图标映射（首页四类入口与评价详情「训练能力」共用）。 */
export const PRACTICE_RESOURCE_ICONS: Record<PracticeResourceType, LucideIcon> = {
  baseline: Target,
  mockExams: Timer,
  pastExams: History,
  aiEnhance: Sparkles,
}

/** 首页概览与评价详情共用的指标顺序与展示名称。 */
export const SUBJECT_PRACTICE_STATS = [
  { key: 'todayAnswered', label: '今日练习' },
  { key: 'weeklyAnswered', label: '7日练习' },
  { key: 'unresolvedMistakes', label: '待纠错' },
  { key: 'improvementCount', label: '待提升' },
] as const
