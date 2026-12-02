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

export const RESULT_STATUS_META: Record<
  PracticeResultQuestionStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  correct: {
    label: '正确',
    badgeClass: 'bg-success/10 text-success dark:bg-success/15',
    dotClass: 'bg-success',
  },
  wrong: {
    label: '错误',
    badgeClass: 'bg-error/10 text-error dark:bg-error/15',
    dotClass: 'bg-error',
  },
  unanswered: {
    label: '未作答',
    badgeClass: 'bg-base-200/65 text-base-content/70 dark:bg-base-300/45',
    dotClass: 'border border-base-300 bg-base-100 dark:bg-base-200',
  },
  pending: {
    label: '待评分',
    badgeClass: 'bg-warning/10 text-warning dark:bg-warning/15',
    dotClass: 'bg-warning',
  },
  graded: {
    label: '已判分',
    badgeClass: 'bg-primary/10 text-primary dark:bg-primary/15',
    dotClass: 'bg-primary',
  },
}

/** 主观题自动判分采分点命中展示文案与徽标样式（绿 full / 黄 partial / 灰 miss）。 */
export const SUBJECTIVE_GRADING_POINT_META: Record<
  SubjectiveGradingPointStatus,
  { label: string; badgeClass: string }
> = {
  full: { label: '命中', badgeClass: 'bg-success/10 text-success dark:bg-success/15' },
  partial: { label: '部分命中', badgeClass: 'bg-warning/10 text-warning dark:bg-warning/15' },
  miss: {
    label: '未命中',
    badgeClass: 'bg-base-200/80 text-base-content/55 dark:bg-base-300/50',
  },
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
}> = [
  { value: 'standard', label: '参考答案' },
  { value: 'memo', label: '背诵简答' },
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

/** 练习资源类型统一图标、短名与语义色映射（首页四类入口与评估详情「训练能力」共用）。 */
export const PRACTICE_RESOURCE_META: Record<
  PracticeResourceType,
  {
    shortLabel: string
    icon: LucideIcon
    tileClass: string
    activeIconClass: string
    barClass: string
    toneClass: string
  }
> = {
  baseline: {
    shortLabel: '基础',
    icon: Target,
    tileClass: 'bg-primary/10 text-primary',
    activeIconClass: 'text-primary',
    barClass: 'bg-primary',
    toneClass: 'text-primary/75',
  },
  mockExams: {
    shortLabel: '模拟',
    icon: Timer,
    tileClass: 'bg-accent/10 text-accent',
    activeIconClass: 'text-accent',
    barClass: 'bg-accent',
    toneClass: 'text-accent/75',
  },
  pastExams: {
    shortLabel: '真题',
    icon: History,
    tileClass: 'bg-info/10 text-info',
    activeIconClass: 'text-info',
    barClass: 'bg-info',
    toneClass: 'text-info/75',
  },
  aiEnhance: {
    shortLabel: '补强',
    icon: Sparkles,
    tileClass: 'bg-ai/10 text-ai',
    activeIconClass: 'text-ai',
    barClass: 'bg-ai',
    toneClass: 'text-ai/75',
  },
}

export const TRAINING_ABILITY_SLOT_ORDER: readonly PracticeResourceType[] = [
  'baseline',
  'pastExams',
  'mockExams',
  'aiEnhance',
]

/** 首页概览与评价详情共用的指标顺序与展示名称。 */
export const SUBJECT_PRACTICE_STATS = [
  { key: 'todayAnswered', label: '今日练习' },
  { key: 'weeklyAnswered', label: '7日练习' },
  { key: 'unresolvedMistakes', label: '待纠错' },
  { key: 'improvementCount', label: '待提升' },
] as const
