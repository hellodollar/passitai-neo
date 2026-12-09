import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { ref } from 'vue'

import { loadSource } from './helpers/load-source.mjs'

const { usePracticeSubmission } = await loadSource('composables/usePracticeSubmission.ts')
const { createPracticeRecord, updatePracticeRecord } = await loadSource('utils/practice/record.ts')
const { preparePracticeSubmission } = await loadSource('utils/practice/submission.ts')
const { createSessionGuard } = await loadSource('utils/session-guard.ts')

const previousWindow = globalThis.window
const startedAt = Date.now() - 8000
const context = {
  userId: 'usrone',
  paperId: 'papone',
  source: 'practice',
  subjectCode: '15043',
}
const questionsFixture = [
  {
    id: 'que_one',
    subjectCode: '15043',
    type: 'single',
    title: '单选题',
    options: { A: '甲', B: '乙' },
    correctAnswer: 'A',
    explanation: null,
  },
]
const singleAnswer = { questionId: 'que_one', fingerprint: 'fp1', text: 'A', values: ['A'] }

function makeRecord(answers = { que_one: singleAnswer }) {
  return updatePracticeRecord(createPracticeRecord(context, startedAt), {
    startedAt,
    currentQuestionId: 'que_one',
    answers,
    inputs: {},
    pendingSubmissionId: '',
    submissionAnswers: Object.keys(answers).length ? { que_one: 'A' } : {},
  })
}

function makeSubmission(id, payload = { userAnswers: { que_one: 'A' }, durationSeconds: 8 }) {
  return {
    id,
    subjectCode: '15043',
    paperId: context.paperId,
    paperName: '测试题集',
    userAnswers: payload.userAnswers,
    totalQuestions: 1,
    answeredCount: Object.keys(payload.userAnswers).length,
    objectiveTotal: 1,
    objectiveCorrect: 1,
    objectiveScore: 100,
    subjectiveScore: null,
    score: 100,
    durationSeconds: payload.durationSeconds,
    createdAt: '2026-12-08T00:00:00Z',
  }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function createHarness(overrides = {}) {
  let token = 'tok-1'
  const guard = createSessionGuard(() => token)
  const localRecord = ref(overrides.record ?? makeRecord())
  const pendingSubmissionId = ref(localRecord.value?.pendingSubmission?.submissionId ?? '')
  const saved = []
  const submitted = []
  const submitCalls = []
  const fetchCalls = []

  const model = usePracticeSubmission({
    canSubmit: ref(true),
    collectionMode: ref(false),
    paperId: () => context.paperId,
    subjectName: () => '测试科目',
    userId: () => (token === 'tok-1' ? context.userId : 'usrtwo'),
    questions: ref(questionsFixture),
    answerRecords: ref({ que_one: singleAnswer }),
    remainingRequiredCount: ref(0),
    recordReady: ref(true),
    localRecord,
    pendingSubmissionId,
    autoSubmitAfterCompletion: () => true,
    captureSession: guard.captureWrite,
    saveRecordNow: () => saved.push(localRecord.value?.pendingSubmission?.submissionId ?? ''),
    onBeforeOpenConfirm: () => {},
    onSubmitted: (payload) => submitted.push(payload),
    submitPaper:
      overrides.submitPaper ??
      (async (paperId, payload) => {
        submitCalls.push({ paperId, payload })
        return makeSubmission(payload.submissionId, payload)
      }),
    fetchSubmission:
      overrides.fetchSubmission ??
      (async (paperId, submissionId) => {
        fetchCalls.push({ paperId, submissionId })
        return makeSubmission(submissionId)
      }),
  })

  return {
    model,
    guard,
    localRecord,
    pendingSubmissionId,
    saved,
    submitted,
    submitCalls,
    fetchCalls,
    setToken(next) {
      token = next
    },
  }
}

beforeEach(() => {
  const storage = new Map()
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
  }
})

afterEach(() => {
  if (previousWindow === undefined) delete globalThis.window
  else globalThis.window = previousWindow
})

test('正常交卷落盘幂等快照并结算报告；答案未变时二次交卷直接复用报告', async () => {
  const h = createHarness()
  await h.model.confirmSubmitPaper()

  assert.equal(h.submitCalls.length, 1)
  assert.equal(h.submitted.length, 1)
  assert.equal(h.submitted[0].paperId, context.paperId)
  assert.equal(h.submitted[0].submissionId, h.localRecord.value.lastSubmission.submissionId)
  assert.equal(h.pendingSubmissionId.value, '')
  assert.equal(h.model.submitConfirmOpen.value, false)

  // 二次交卷直接复用上次报告，不再重复调用交卷接口
  await h.model.confirmSubmitPaper()
  assert.equal(h.submitCalls.length, 1)
  assert.equal(h.submitted.length, 2)
  assert.equal(h.submitted[1].submissionId, h.submitted[0].submissionId)
})

test('交卷在途期间会话失效或切账号时，忽略迟到响应且不跳转报告', async () => {
  const pending = deferred()
  const h = createHarness({
    submitPaper: async (_paperId, payload) => {
      await pending.promise
      return makeSubmission(payload.submissionId, payload)
    },
  })

  const promise = h.model.confirmSubmitPaper()
  assert.equal(h.model.submitting.value, true)
  h.guard.reset()
  pending.resolve()
  await promise

  assert.equal(h.submitted.length, 0)
  assert.equal(h.localRecord.value.lastSubmission, null)
})

test('交卷接口失败时保留错误信息并恢复可重试状态', async () => {
  const h = createHarness({
    submitPaper: async () => {
      throw new Error('网络繁忙')
    },
  })

  await h.model.confirmSubmitPaper()
  assert.equal(h.model.submitting.value, false)
  assert.equal(h.model.submitError.value, '网络繁忙')
  assert.ok(h.localRecord.value.pendingSubmission)
  assert.equal(h.submitted.length, 0)
})

test('后台核对超时待提交成功后结算本地记录，不自动跳转报告', async () => {
  const plan = preparePracticeSubmission(makeRecord(), { que_one: 'A' }, () => 'rec123456abcdef')
  const h = createHarness({ record: plan.record })

  await h.model.reconcilePendingSubmission(plan.record)
  assert.equal(h.fetchCalls.length, 1)
  assert.equal(h.localRecord.value.pendingSubmission, null)
  assert.equal(h.localRecord.value.lastSubmission.submissionId, 'rec123456abcdef')
  assert.equal(h.submitted.length, 0)
})
