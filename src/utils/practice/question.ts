import type { SubjectiveReferenceAnswerMode } from '@/constants/practice'
import type {
  PracticeAnswerRecord,
  PracticePaperItem,
  QuestionContent,
  QuestionListItem,
  QuestionType,
} from '@/types'

export type NormalizedQuestionOption = {
  label: string
  text: string
  value: string
}

/** 将题库文本中的简单换行标记（`<br>` / `<br />`、`\r\n`）转为纯文本换行符，安全插值展示。 */
export function formatQuestionText(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\r\n?/g, '\n')
    .trim()
}

/** 按展示模式获取主观题参考答案：参考答案优先展示 aiAnswer，缺失时回退 correctAnswer。 */
export function getSubjectiveReferenceAnswer(
  question: Pick<QuestionContent, 'correctAnswer' | 'aiAnswer' | 'aiMemoAnswer'> | null | undefined,
  mode: SubjectiveReferenceAnswerMode = 'standard',
): string {
  if (!question) return ''
  if (mode === 'memo') return formatQuestionText(question.aiMemoAnswer)
  return formatQuestionText(question.aiAnswer || question.correctAnswer)
}

/** 把 API 题目转换为练习页使用的题目视图模型。 */
export function toQuestionListItem(item: PracticePaperItem, subjectCode: string): QuestionListItem {
  return {
    id: item.id,
    subjectCode: item.subjectCode || subjectCode,
    title: item.title,
    questionType: item.type,
    knowledgePoints: item.knowledgePoints,
    options: item.options ?? {},
    correctAnswer: item.correctAnswer,
    aiAnswer: item.aiAnswer,
    aiMemoAnswer: item.aiMemoAnswer,
    explanation: item.explanation,
  }
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
const JUDGE_OPTIONS: readonly NormalizedQuestionOption[] = [
  { label: '对', text: '正确', value: 'true' },
  { label: '错', text: '错误', value: 'false' },
]

function parseOptionLine(line: string): NormalizedQuestionOption | null {
  const match = line.trim().match(/^([A-Ha-h])\s*[.\u3001)\uff09:：]\s*(.+)$/)
  if (!match?.[1] || !match?.[2]?.trim()) return null
  const label = match[1].toUpperCase()
  return { label, text: match[2].trim(), value: label }
}

function uniqueOptions(options: NormalizedQuestionOption[]) {
  const seen = new Set<string>()
  return options.filter((option) => {
    const key = option.value || option.label
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function getPreviewOptions(
  questionType: QuestionType | undefined,
): NormalizedQuestionOption[] {
  if (questionType === 'judge') {
    return JUDGE_OPTIONS.map((option) => ({ ...option }))
  }
  if (questionType === 'single' || questionType === 'multiple') {
    return ['选项 A', '选项 B', '选项 C', '选项 D'].map((text, index) => {
      const label = OPTION_LETTERS[index]!
      return { label, text, value: label }
    })
  }
  return []
}

export function parseQuestionTitle(question: QuestionContent | undefined) {
  const title = formatQuestionText(question?.title)
  if (!title) return { title: '', options: [] as NormalizedQuestionOption[] }
  const lines = title.split('\n')
  const parsedOptions = uniqueOptions(
    lines
      .map((line) => parseOptionLine(line))
      .filter((option): option is NormalizedQuestionOption => Boolean(option)),
  )
  if (parsedOptions.length < 2) return { title, options: [] as NormalizedQuestionOption[] }
  const firstOptionIndex = lines.findIndex((line) => Boolean(parseOptionLine(line)))
  const titleLines = firstOptionIndex >= 0 ? lines.slice(0, firstOptionIndex) : lines
  return { title: titleLines.join('\n').trim() || title, options: parsedOptions }
}

function normalizeOption(option: string, fallbackLabel: string): NormalizedQuestionOption | null {
  const formatted = formatQuestionText(option)
  const parsed = parseOptionLine(formatted)
  if (parsed) return parsed
  return formatted ? { label: fallbackLabel, text: formatted, value: fallbackLabel } : null
}

export function getQuestionOptions(question: QuestionContent | undefined) {
  if (!question) return []
  if (question.questionType === 'judge') {
    return JUDGE_OPTIONS.map((option) => ({ ...option }))
  }
  const letterOptions = OPTION_KEYS.map((key) => {
    const option = question.options?.[key]
    return option ? normalizeOption(option, key) : null
  }).filter((option): option is NormalizedQuestionOption => Boolean(option))
  return letterOptions.length > 0
    ? uniqueOptions(letterOptions)
    : parseQuestionTitle(question).options
}

function parseChoiceAnswerValues(value: string | string[]) {
  const tokens = (Array.isArray(value) ? value.join('、') : value)
    .trim()
    .toUpperCase()
    .split(/[\s,，、;；]/)
    .map((item) => item.trim())
    .filter(Boolean)
  return tokens.length === 1 && /^[A-H]{2,8}$/.test(tokens[0]!) ? [...tokens[0]!] : tokens
}

/** 选择题（单选/多选/判断）可本地判分；其余题型交卷后待服务端批阅。 */
export function isChoiceQuestionType(type: QuestionType | undefined): boolean {
  return type === 'single' || type === 'multiple' || type === 'judge'
}

export function resolveOptionValues(
  rawValues: string | string[],
  question: QuestionContent,
  options = getQuestionOptions(question),
) {
  const expectedValues = new Set(parseChoiceAnswerValues(rawValues))
  if (question.questionType === 'judge') {
    if (expectedValues.has('TRUE') || expectedValues.has('正确') || expectedValues.has('对')) {
      expectedValues.add('TRUE')
    }
    if (expectedValues.has('FALSE') || expectedValues.has('错误') || expectedValues.has('错')) {
      expectedValues.add('FALSE')
    }
  }
  const availableOptions = options.length > 0 ? options : getPreviewOptions(question.questionType)
  return availableOptions
    .filter((option) =>
      [option.value, option.label, option.text].some((value) =>
        expectedValues.has(value.trim().toUpperCase()),
      ),
    )
    .map((option) => option.value)
}

export function formatChoiceAnswerDisplay(
  values: string | string[],
  question: QuestionContent,
  options = getQuestionOptions(question),
): string {
  const resolved = resolveOptionValues(values, question, options)
  if (resolved.length === 0) return ''
  const availableOptions = options.length > 0 ? options : getPreviewOptions(question.questionType)
  return availableOptions
    .filter((option) => resolved.includes(option.value))
    .map((option) => (question.questionType === 'judge' ? option.text : option.label))
    .join('、')
}

export function getCorrectOptionValues(
  question: QuestionContent | undefined,
  options = getQuestionOptions(question),
) {
  if (!question) return []
  return resolveOptionValues(question.correctAnswer ?? '', question, options)
}

export function isAnswerCorrect(record: PracticeAnswerRecord, question: QuestionContent) {
  const reference = (question.correctAnswer ?? '').trim()
  if (!reference) return false
  const isChoice = isChoiceQuestionType(question.questionType)
  const options = isChoice ? getQuestionOptions(question) : []
  const expectedValues = isChoice
    ? getCorrectOptionValues(question, options)
    : [reference.toUpperCase()]
  const actualValues = isChoice
    ? resolveOptionValues(record.values.length > 0 ? record.values : record.text, question, options)
    : [record.text.trim().toUpperCase()]
  const expected = expectedValues
    .map((value) => value.toUpperCase())
    .sort()
    .join(',')
  const actual = actualValues
    .map((value) => value.toUpperCase())
    .sort()
    .join(',')
  return actual.length > 0 && actual === expected
}
