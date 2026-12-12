import type {
  PracticeAnswerRecord,
  PracticePaperItem,
  PracticeRecord,
  PracticeRecordAnswer,
  PracticeRecordClearScope,
  PracticeRecordContext,
  PracticeRecordIdentity,
  PracticeRecordProgress,
  PracticeRecordSummary,
  Question,
} from '@/types'

import { getPreviewOptions, getQuestionOptions, isChoiceQuestionType } from './question'
import {
  RECORD_PREFIX,
  practiceRecordKey as recordKey,
  currentPracticeClearToken,
  isPracticeRecordCurrent,
  markPracticeRecordsCleared,
  notifyPracticeRecordChange,
} from './record-control'
import { computeDurationSeconds } from './submission'

const SOURCES = ['practice', 'favorites', 'mistakes'] as const
const SUBMISSION_ID_PATTERN = /^rec[0-9a-f]{12}$/

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isStartedAt(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= Date.now() + 60_000
  )
}

function isSubmissionId(value: unknown): value is string {
  return typeof value === 'string' && SUBMISSION_ID_PATTERN.test(value)
}

function isValidAnswer(questionId: string, raw: unknown): raw is PracticeRecordAnswer {
  return (
    isObject(raw) &&
    raw.questionId === questionId &&
    typeof raw.fingerprint === 'string' &&
    typeof raw.text === 'string' &&
    Array.isArray(raw.values) &&
    raw.values.length <= 8 &&
    raw.values.every((item) => typeof item === 'string' && item.length <= 32)
  )
}

function parseAnswers(value: unknown): Record<string, PracticeRecordAnswer> {
  if (!isObject(value)) return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([questionId, raw]) => {
      if (!isValidAnswer(questionId, raw)) return []
      return [
        [
          questionId,
          {
            questionId,
            fingerprint: raw.fingerprint,
            text: raw.text,
            values: [...raw.values],
          },
        ],
      ]
    }),
  )
}

function sameAnswers(left: PracticeRecord['answers'], right: PracticeRecord['answers']) {
  const ids = Object.keys(left)
  return (
    ids.length === Object.keys(right).length &&
    ids.every((id) => {
      const a = left[id]!
      const b = right[id]
      return (
        b &&
        a.fingerprint === b.fingerprint &&
        a.text === b.text &&
        JSON.stringify([...a.values].sort()) === JSON.stringify([...b.values].sort())
      )
    })
  )
}

function parsePendingSubmission(
  value: unknown,
  revision: number,
): PracticeRecord['pendingSubmission'] {
  if (
    !isObject(value) ||
    !isSubmissionId(value.submissionId) ||
    value.answerRevision !== revision
  ) {
    return null
  }
  const raw = value.payload
  if (
    !isObject(raw) ||
    raw.submissionId !== value.submissionId ||
    (raw.durationSeconds !== undefined &&
      (typeof raw.durationSeconds !== 'number' ||
        !Number.isFinite(raw.durationSeconds) ||
        raw.durationSeconds < 0 ||
        raw.durationSeconds > 86_400)) ||
    !isObject(raw.userAnswers)
  ) {
    return null
  }
  const userAnswers: PracticeRecordProgress['submissionAnswers'] = {}
  for (const [id, answer] of Object.entries(raw.userAnswers)) {
    if (typeof answer === 'string') {
      userAnswers[id] = answer
    } else if (Array.isArray(answer) && answer.every((item) => typeof item === 'string')) {
      userAnswers[id] = [...answer]
    } else {
      return null
    }
  }
  return {
    submissionId: value.submissionId,
    answerRevision: revision,
    payload:
      raw.durationSeconds !== undefined
        ? { submissionId: value.submissionId, userAnswers, durationSeconds: raw.durationSeconds }
        : { submissionId: value.submissionId, userAnswers },
  }
}

function isRecordHeader(
  value: unknown,
  identity: PracticeRecordIdentity,
): value is Record<string, unknown> &
  Pick<PracticeRecord, 'clearToken' | 'subjectCode' | 'startedAt' | 'answerRevision'> {
  if (
    !isObject(value) ||
    value.userId !== identity.userId ||
    value.paperId !== identity.paperId ||
    value.source !== identity.source ||
    !SOURCES.includes(identity.source) ||
    typeof value.clearToken !== 'string' ||
    typeof value.subjectCode !== 'string' ||
    !isStartedAt(value.startedAt) ||
    !isRevision(value.answerRevision)
  ) {
    return false
  }
  return true
}

function parseRecord(value: unknown, identity: PracticeRecordIdentity): PracticeRecord | null {
  if (!isRecordHeader(value, identity)) return null
  let lastSubmission: PracticeRecord['lastSubmission'] = null
  const last = value.lastSubmission
  if (
    isObject(last) &&
    isSubmissionId(last.submissionId) &&
    isRevision(last.answerRevision) &&
    last.answerRevision <= value.answerRevision &&
    typeof last.submittedAt === 'string' &&
    Number.isFinite(Date.parse(last.submittedAt))
  ) {
    lastSubmission = {
      submissionId: last.submissionId,
      answerRevision: last.answerRevision,
      submittedAt: last.submittedAt,
    }
  }
  const answers = parseAnswers(value.answers)
  const lostAnswers =
    !isObject(value.answers) || Object.keys(answers).length !== Object.keys(value.answers).length
  return {
    ...identity,
    clearToken: value.clearToken,
    subjectCode: value.subjectCode,
    startedAt: value.startedAt,
    currentQuestionId: typeof value.currentQuestionId === 'string' ? value.currentQuestionId : '',
    answers,
    inputs: parseAnswers(value.inputs),
    answerRevision: value.answerRevision + (lostAnswers ? 1 : 0),
    pendingSubmission: lostAnswers
      ? null
      : parsePendingSubmission(value.pendingSubmission, value.answerRevision),
    lastSubmission,
    savedAt:
      typeof value.savedAt === 'number' && Number.isFinite(value.savedAt) ? value.savedAt : 0,
  }
}

function parseStoredRecord(raw: string | null, identity: PracticeRecordIdentity) {
  try {
    const record = raw === null ? null : parseRecord(JSON.parse(raw), identity)
    return record && isPracticeRecordCurrent(record) ? record : null
  } catch {
    return null
  }
}

export function createPracticeRecord(
  context: PracticeRecordContext,
  now = Date.now(),
): PracticeRecord {
  let clearToken = ''
  try {
    clearToken = currentPracticeClearToken(context)
  } catch {
    // 存储不可用时仍允许作答，后续写入会返回失败。
  }
  return {
    ...context,
    clearToken,
    startedAt: now,
    currentQuestionId: '',
    answers: {},
    inputs: {},
    answerRevision: 0,
    pendingSubmission: null,
    lastSubmission: null,
    savedAt: now,
  }
}

/** 读取本地作答记录，按最新题集上下文核对清理代际。 */
export function readPracticeRecord(context: PracticeRecordContext): PracticeRecord | null {
  try {
    const record = parseStoredRecord(window.localStorage.getItem(recordKey(context)), context)
    if (!record) return null
    const contextualRecord = {
      ...record,
      subjectCode: context.subjectCode,
    }
    return isPracticeRecordCurrent(contextualRecord) ? contextualRecord : null
  } catch {
    return null
  }
}

export function writePracticeRecord(record: PracticeRecord) {
  try {
    if (!isPracticeRecordCurrent(record)) return false
    const key = recordKey(record)
    const value = JSON.stringify(record)
    window.localStorage.setItem(key, value)
    if (!isPracticeRecordCurrent(record)) {
      if (window.localStorage.getItem(key) === value) window.localStorage.removeItem(key)
      return false
    }
    notifyPracticeRecordChange()
    return true
  } catch {
    return false
  }
}

/** 输入和位置可频繁保存；确认答案变化才递增版本，并为交卷记录固定请求快照。 */
export function updatePracticeRecord(
  record: PracticeRecord,
  progress: PracticeRecordProgress,
  now = Date.now(),
): PracticeRecord {
  const changed = !sameAnswers(record.answers, progress.answers)
  const answerRevision = record.answerRevision + (changed ? 1 : 0)
  const id = progress.pendingSubmissionId
  const existing = record.pendingSubmission
  const pendingSubmission =
    !id || (changed && existing?.submissionId === id)
      ? null
      : existing?.submissionId === id && existing.answerRevision === answerRevision
        ? existing
        : {
            submissionId: id,
            answerRevision,
            payload: {
              submissionId: id,
              userAnswers: Object.fromEntries(
                Object.entries(progress.submissionAnswers).map(([key, answer]) => [
                  key,
                  Array.isArray(answer) ? [...answer] : answer,
                ]),
              ),
              durationSeconds: computeDurationSeconds(progress.startedAt, now),
            },
          }
  return {
    ...record,
    startedAt: progress.startedAt,
    currentQuestionId: progress.currentQuestionId,
    answers: parseAnswers(progress.answers),
    inputs: parseAnswers(progress.inputs),
    answerRevision,
    pendingSubmission,
    savedAt: now,
  }
}

export function questionFingerprint(question: PracticePaperItem) {
  const options = question.options ?? {}
  const content = [
    question.id,
    question.type,
    question.title,
    options.A ?? '',
    options.B ?? '',
    options.C ?? '',
    options.D ?? '',
    options.E ?? '',
    options.F ?? '',
  ].join('\u001f')
  let hash = 2166136261
  for (let index = 0; index < content.length; index++) {
    hash = Math.imul(hash ^ content.charCodeAt(index), 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function restoreRecordAnswer(
  raw: PracticeRecordAnswer,
  question: Question,
  fingerprint: string,
  confirmed: boolean,
): PracticeAnswerRecord | null {
  if (raw.fingerprint !== fingerprint) return null
  if (isChoiceQuestionType(question.type)) {
    const options = getQuestionOptions(question)
    const allowed = new Set(
      (options.length > 0 ? options : getPreviewOptions(question.type)).map(
        (option) => option.value,
      ),
    )
    if (
      raw.values.some((value) => !allowed.has(value)) ||
      new Set(raw.values).size !== raw.values.length ||
      (question.type !== 'multiple' && raw.values.length > 1) ||
      (confirmed && raw.values.length === 0)
    ) {
      return null
    }
  } else if (raw.values.length > 0 || (confirmed && !raw.text.trim())) {
    return null
  }
  return { questionId: question.id, text: raw.text, values: [...raw.values] }
}

/** 继续沿用题目指纹校验；题目变化会使当前答案版本和待提交快照失效。 */
export function restorePracticeRecord(
  record: PracticeRecord,
  questions: Question[],
  fingerprints: Record<string, string>,
) {
  const answers: Record<string, PracticeAnswerRecord> = {}
  const storedAnswers: PracticeRecord['answers'] = {}
  const inputs: PracticeRecord['inputs'] = {}
  const byId = new Map(questions.map((question) => [question.id, question]))
  for (const [id, raw] of Object.entries(record.answers)) {
    const question = byId.get(id)
    if (!question) continue
    const answer = restoreRecordAnswer(raw, question, fingerprints[id] ?? '', true)
    if (answer) {
      answers[id] = answer
      storedAnswers[id] = raw
    }
  }
  for (const [id, raw] of Object.entries(record.inputs)) {
    const question = byId.get(id)
    if (
      question &&
      !answers[id] &&
      restoreRecordAnswer(raw, question, fingerprints[id] ?? '', false)
    ) {
      inputs[id] = raw
    }
  }
  const index = questions.findIndex((question) => question.id === record.currentQuestionId)
  const currentIndex = index >= 0 ? index : 0
  const changed = !sameAnswers(record.answers, storedAnswers)
  const restoredRecord: PracticeRecord = {
    ...record,
    answers: storedAnswers,
    inputs,
    currentQuestionId: questions[currentIndex]?.id ?? '',
    answerRevision: record.answerRevision + (changed ? 1 : 0),
    pendingSubmission: changed ? null : record.pendingSubmission,
  }
  return { answers, inputs, currentIndex, record: restoredRecord }
}

/** 登出清理当前账号的本地记录。 */
export function clearUserPracticeRecords(userId: string) {
  if (clearPracticeRecords({ kind: 'all', userId })) return true
  // 登出不能被存储额度不足阻断；先尽力删除本账号数据，再尝试补写屏障。
  try {
    for (const key of storedUserKeys(userId)) window.localStorage.removeItem(key)
    try {
      markPracticeRecordsCleared({ kind: 'all', userId })
    } catch {
      // 浏览器完全禁止存储时仍允许退出。
    }
    notifyPracticeRecordChange()
    return true
  } catch {
    return false
  }
}

function storedUserKeys(userId: string) {
  const storage = window.localStorage
  const prefix = `${RECORD_PREFIX}${encodeURIComponent(userId)}:`
  return Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
    (key): key is string => Boolean(key && key.startsWith(prefix)),
  )
}

/** 列表只统计有效的已确认作答，不复制草稿、答案正文或待交卷内容。 */
export function listPracticeRecords(userId: string): PracticeRecordSummary[] {
  try {
    return storedUserKeys(userId).flatMap((key) => {
      try {
        const raw: unknown = JSON.parse(window.localStorage.getItem(key) ?? '')
        if (
          !isObject(raw) ||
          typeof raw.paperId !== 'string' ||
          !SOURCES.includes(raw.source as PracticeRecord['source'])
        ) {
          return []
        }
        const identity = {
          userId,
          paperId: raw.paperId,
          source: raw.source as PracticeRecord['source'],
        }
        if (key !== recordKey(identity) || !isRecordHeader(raw, identity)) return []
        if (!isPracticeRecordCurrent({ ...identity, clearToken: raw.clearToken })) return []
        let answeredCount = 0
        if (isObject(raw.answers)) {
          for (const id of Object.keys(raw.answers)) {
            if (isValidAnswer(id, raw.answers[id])) answeredCount++
          }
        }
        return [
          {
            source: identity.source,
            paperId: identity.paperId,
            answeredCount,
            savedAt:
              typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : 0,
          },
        ]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

/** 先持久化清理屏障，再移除数据；删除失败也不会恢复已清理的旧答案。 */
export function clearPracticeRecords(scope: PracticeRecordClearScope) {
  try {
    const storage = window.localStorage
    const userId = scope.kind === 'paper' ? scope.identity.userId : scope.userId
    const targets = storedUserKeys(userId)
      .filter((key) => scope.kind === 'all' || key === recordKey(scope.identity))
      .map((key) => ({ key, value: storage.getItem(key) }))
    if (!markPracticeRecordsCleared(scope)) return false
    for (const { key, value } of targets) {
      try {
        // 其他标签页可能已在屏障之后开始新作答，不能删掉新代际数据。
        if (storage.getItem(key) === value) storage.removeItem(key)
      } catch {
        // 屏障已写入，残留的旧代际记录不再可读、可写。
      }
    }
    notifyPracticeRecordChange()
    return true
  } catch {
    return false
  }
}
