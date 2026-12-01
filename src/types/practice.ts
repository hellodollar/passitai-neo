import type { PracticeResourceType } from '@/generated/practice-resource-values'

import type { CollectionSource } from './collection'
import type { Paper } from './paper'
import type { QuestionContent, QuestionType } from './question'

// ---- Practice ----

export type PracticeSource = 'practice' | CollectionSource

export type PracticeResource = {
  id: string
  name: string
  type: PracticeResourceType
  list: Paper[]
}

/** 收藏/错题练习数据：与练习题集 paper 同构（无 type/assessmentType/latestRecord） */
export type CollectionPracticePaper = {
  paper: PracticePaperLite
}

export type PracticePaperLite = {
  /** 真实题集 ID；按科目聚合时没有题集 ID。 */
  id?: string
  name: string
  subjectId: string
  subjectCode?: string
  questionCount: number
  sections: Array<{
    name: string
    questionType?: QuestionType
    perScore?: number
    answerCount?: number
    items: PracticePaperItem[]
  }>
}

export type PracticePaperItem = QuestionContent & {
  /** 收藏记录 ID，与错题记录 ID 分开；未收藏时为 null。 */
  favId?: string | null
  /** 错题记录 ID，只用于移除错题，不可用于取消收藏。 */
  mistakeId?: string | null
  subjectId?: string | null
  paperId?: string | null
  /** 错题练习接口附加字段 */
  wrongCount?: number
  lastWrongAt?: string | null
}

export type SubjectiveGradingPointStatus = 'full' | 'partial' | 'miss'

export type SubjectiveGradingMatchedBy = 'alias' | 'bigram' | 'none'

export type SubjectiveGradingReason = 'empty' | 'too_short' | 'copied_stem' | 'gibberish'

export type SubjectiveGradingPoint = {
  id: string
  label: string
  weight: number
  status: SubjectiveGradingPointStatus
  scoreRatio: number
  matchedBy: SubjectiveGradingMatchedBy
}

export type SubjectiveQuestionGrading = {
  score: number
  maxScore: number
  rate: number
  rubricSource: 'rubric' | 'fallback'
  hitCount: number
  totalPoints: number
  points: SubjectiveGradingPoint[]
  reason?: SubjectiveGradingReason
}

export type PracticeSubmission = {
  id: string
  subjectCode: string
  paperId: string
  paperName: string
  userAnswers: Record<string, string | string[]>
  totalQuestions: number
  answeredCount: number
  objectiveTotal: number
  objectiveCorrect: number
  objectiveScore: number | null
  subjectiveScore: number | null
  score: number | null
  subjectiveGrading?: Record<string, SubjectiveQuestionGrading>
  durationSeconds: number | null
  createdAt: string
}

export type PracticeSubmissionSummary = Omit<
  PracticeSubmission,
  'userAnswers' | 'subjectiveGrading'
>

export type SubmitPracticePaperBody = {
  submissionId: string
  userAnswers: Record<string, string | string[]>
  /** 本次作答耗时（秒，0–86400） */
  durationSeconds?: number
}

export type SubjectiveSelfGradeRating = 'mastered' | 'partial' | 'missed'

export type SubjectiveSelfGradeBody = {
  ratings: Record<string, SubjectiveSelfGradeRating>
}

export type PracticeSettings = {
  shuffleQuestions: boolean
  autoNext: boolean
  recordWrongQuestions: boolean
  autoSubmitAfterCompletion: boolean
  /** 答对自动移除错题 */
  removeMistakeOnCorrect: boolean
}

export type PracticeResultQuestionStatus = 'correct' | 'wrong' | 'unanswered' | 'pending' | 'graded'

export type PracticeResultQuestion = {
  id: string
  index: number
  title: string
  questionType: QuestionType
  sectionIndex?: number
  userAnswer: string
  correctAnswer: string
  options?: Array<{ label: string; text: string; chosen: boolean; correct: boolean }>
  aiAnswer?: string
  aiMemoAnswer?: string
  explanation?: string
  status: PracticeResultQuestionStatus
  subjectiveGrading?: SubjectiveQuestionGrading
}

export type PracticeResultSection = {
  name: string
  questionType?: QuestionType
  perScore?: number
  answerCount?: number
  questionIds: string[]
}

export type PracticeSubmissionResult = {
  submissionId: string
  subjectCode: string
  paperId: string
  paperName: string
  subjectName?: string
  objectiveScore: number | null
  subjectiveScore: number | null
  score: number | null
  totalCount: number
  answeredCount: number
  correctCount: number
  wrongCount: number
  unansweredCount: number
  accuracy: number
  elapsedSeconds?: number
  submittedAt?: string
  sections?: PracticeResultSection[]
  questions: PracticeResultQuestion[]
}
