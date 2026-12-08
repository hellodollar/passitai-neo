import type { DomainValue } from '@/generated/domain-values'

export type QuestionType = DomainValue<'questionType'>
export type QuestionOptionKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
export type QuestionOptions = Partial<Record<QuestionOptionKey, string>>

/** 题集详情与练习页共用的题目字段。 */
export type QuestionContent = {
  id: string
  title: string
  questionType: QuestionType
  knowledgePoints?: string[]
  options: QuestionOptions
  correctAnswer: string
  aiAnswer?: string | null
  aiMemoAnswer?: string | null
  explanation: string | null
}

export type QuestionListItem = QuestionContent & {
  subjectCode: string
}
