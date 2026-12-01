import type { DomainValue, SubjectProvinceCode } from '@/generated/domain-values'

export type OptionItem = {
  id: string
  code: string
  name: string
}

export type SubjectOptionItem = OptionItem & {
  provinceCode?: SubjectProvinceCode
  examType: DomainValue<'examType'>
}
