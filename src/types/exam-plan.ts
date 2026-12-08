import type { DomainValue, ProvinceCode } from '@/generated/domain-values'

export type ScheduledExam = {
  period: string
  examDate: string
  session?: string
}

export type ExamPlanSubject = {
  id: string
  code: string
  name: string
  credit: number
  examType: DomainValue<'examType'>
  courseCategory?: 'required' | 'elective'
  nextExam: ScheduledExam | null
}

export type ExamPlan = {
  provinceCode: ProvinceCode
  majorCode: string
  subjectCodes: string[]
  major: {
    id: string
    code: string
    name: string
    level: DomainValue<'level'>
  }
  subjects: ExamPlanSubject[]
  nextExam: ScheduledExam | null
}

export type UpdateExamPlanBody = Pick<ExamPlan, 'provinceCode' | 'majorCode' | 'subjectCodes'>
