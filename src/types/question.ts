import type { DomainValue } from '@/generated/domain-values'

export type QuestionType = DomainValue<'questionType'>
export type QuestionOptionKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
export type QuestionOptions = Partial<Record<QuestionOptionKey, string>>

/** 全站统一的题目模型（与后端题集/收藏/错题接口字段 1:1 对齐）。 */
export type Question = {
  id: string
  subjectCode: string
  title: string
  type: QuestionType
  knowledgePoints?: string[]
  options: QuestionOptions
  correctAnswer: string
  aiAnswer?: string | null
  aiMemoAnswer?: string | null
  explanation: string | null
}
