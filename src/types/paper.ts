import type { DomainValue } from '@/generated/domain-values'
import type { catalogPaperModes, catalogPaperTypes } from '@/generated/paper-catalog-values'

import type { Question, QuestionType } from './question'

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

export type PaperDetail = Paper & {
  sections: {
    name: string
    questionType?: QuestionType
    perScore?: number
    answerCount?: number
    questionIds: string[]
    items: Question[]
  }[]
}
