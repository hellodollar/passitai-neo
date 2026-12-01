// Generated from passitai-api/src/constants. Run pnpm sync in passitai-api.
export const domainValues = {
  notificationStatus: ['draft', 'published', 'withdrawn'],
  dataStatus: ['enabled', 'disabled'],
  sourceType: ['system', 'crawler', 'manual', 'import', 'ai'],
  userRole: ['admin', 'user'],
  educationLevel: ['本科', '专科'],
  examType: ['written', 'practical'],
  examStatus: ['open', 'closed'],
  recordStatus: ['notStarted', 'inProgress', 'completed'],
  questionType: ['single', 'multiple', 'judge', 'nounExplain', 'shortAnswer', 'essay'],
  paperType: ['pointCoverage', 'highFrequency', 'errorTarget', 'realSource'],
  paperSourceType: ['system', 'ai'],
  paperAssessmentPreset: ['overall', 'highFrequency', 'errorProne'],
} as const

export const questionTypeLabels = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  nounExplain: '名词解释',
  shortAnswer: '简答题',
  essay: '论述题',
} as const satisfies Record<(typeof domainValues.questionType)[number], string>

export type DomainValue<K extends keyof typeof domainValues> = (typeof domainValues)[K][number]

export const paperTypeLabels = {
  pointCoverage: '考点覆盖',
  highFrequency: '高频考点',
  errorTarget: '易错题',
  realSource: '真题',
} as const satisfies Record<(typeof domainValues.paperType)[number], string>

export const paperAssessmentPresetLabels = {
  overall: 'Overall',
  highFrequency: 'High frequency',
  errorProne: 'Error prone',
} as const satisfies Record<(typeof domainValues.paperAssessmentPreset)[number], string>

export const NATIONAL_PROVINCE_CODE = '000000' as const
export const NATIONAL_PROVINCE_NAME = '全国通用' as const
export const NATIONAL_SUBJECT_PREFIX = 'CN' as const

export const provinceOptions = [
  { code: '110000', name: '北京市' },
  { code: '120000', name: '天津市' },
  { code: '130000', name: '河北省' },
  { code: '140000', name: '山西省' },
  { code: '150000', name: '内蒙古自治区' },
  { code: '210000', name: '辽宁省' },
  { code: '220000', name: '吉林省' },
  { code: '230000', name: '黑龙江省' },
  { code: '310000', name: '上海市' },
  { code: '320000', name: '江苏省' },
  { code: '330000', name: '浙江省' },
  { code: '340000', name: '安徽省' },
  { code: '350000', name: '福建省' },
  { code: '360000', name: '江西省' },
  { code: '370000', name: '山东省' },
  { code: '410000', name: '河南省' },
  { code: '420000', name: '湖北省' },
  { code: '430000', name: '湖南省' },
  { code: '440000', name: '广东省' },
  { code: '450000', name: '广西壮族自治区' },
  { code: '460000', name: '海南省' },
  { code: '500000', name: '重庆市' },
  { code: '510000', name: '四川省' },
  { code: '520000', name: '贵州省' },
  { code: '530000', name: '云南省' },
  { code: '540000', name: '西藏自治区' },
  { code: '610000', name: '陕西省' },
  { code: '620000', name: '甘肃省' },
  { code: '630000', name: '青海省' },
  { code: '640000', name: '宁夏回族自治区' },
  { code: '650000', name: '新疆维吾尔自治区' },
  { code: '710000', name: '台湾省' },
  { code: '810000', name: '香港特别行政区' },
  { code: '820000', name: '澳门特别行政区' },
] as const

export type ProvinceCode = (typeof provinceOptions)[number]['code']

export const subjectProvinceOptions = [
  { code: '000000', name: '全国通用' },
  { code: '110000', name: '北京市' },
  { code: '120000', name: '天津市' },
  { code: '130000', name: '河北省' },
  { code: '140000', name: '山西省' },
  { code: '150000', name: '内蒙古自治区' },
  { code: '210000', name: '辽宁省' },
  { code: '220000', name: '吉林省' },
  { code: '230000', name: '黑龙江省' },
  { code: '310000', name: '上海市' },
  { code: '320000', name: '江苏省' },
  { code: '330000', name: '浙江省' },
  { code: '340000', name: '安徽省' },
  { code: '350000', name: '福建省' },
  { code: '360000', name: '江西省' },
  { code: '370000', name: '山东省' },
  { code: '410000', name: '河南省' },
  { code: '420000', name: '湖北省' },
  { code: '430000', name: '湖南省' },
  { code: '440000', name: '广东省' },
  { code: '450000', name: '广西壮族自治区' },
  { code: '460000', name: '海南省' },
  { code: '500000', name: '重庆市' },
  { code: '510000', name: '四川省' },
  { code: '520000', name: '贵州省' },
  { code: '530000', name: '云南省' },
  { code: '540000', name: '西藏自治区' },
  { code: '610000', name: '陕西省' },
  { code: '620000', name: '甘肃省' },
  { code: '630000', name: '青海省' },
  { code: '640000', name: '宁夏回族自治区' },
  { code: '650000', name: '新疆维吾尔自治区' },
  { code: '710000', name: '台湾省' },
  { code: '810000', name: '香港特别行政区' },
  { code: '820000', name: '澳门特别行政区' },
] as const

export type SubjectProvinceCode = (typeof subjectProvinceOptions)[number]['code']

export const openedProvinceOptions = [
  { code: '110000', name: '北京市' },
  { code: '310000', name: '上海市' },
  { code: '440000', name: '广东省' },
  { code: '420000', name: '湖北省' },
  { code: '330000', name: '浙江省' },
] as const

export type OpenedProvinceCode = (typeof openedProvinceOptions)[number]['code']
