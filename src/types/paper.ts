import type { DomainValue } from '@/generated/domain-values'
import type { catalogPaperModes, catalogPaperTypes } from '@/generated/paper-catalog-values'

import type { QuestionOptions, QuestionType } from './question'

export type PaperType = (typeof catalogPaperTypes)[number]
export type PaperMode = (typeof catalogPaperModes)[number]

export type Paper = {
  id: string
  subjectCode: string
  name: string
  type: PaperType
  paperMode: PaperMode
  sourceType: DomainValue<'paperSourceType'>
  questionCount: number
  createdAt: string
}

export type PaperQuestion = {
  id: string
  subjectCode: string
  knowledgePoints?: string[]
  title: string
  type: QuestionType
  options: QuestionOptions
  correctAnswer: string
  aiAnswer?: string | null
  aiMemoAnswer?: string | null
  explanation: string | null
}

export type PaperDetail = Paper & {
  sections: {
    name: string
    questionType?: QuestionType
    perScore?: number
    answerCount?: number
    questionIds: string[]
    items: PaperQuestion[]
  }[]
}
