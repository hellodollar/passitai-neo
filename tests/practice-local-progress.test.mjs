import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { loadSource } from './helpers/load-source.mjs'

const {
  createPracticeRecord,
  updatePracticeRecord,
  readPracticeRecord,
  writePracticeRecord,
  listPracticeRecords,
  clearPracticeRecords,
  clearUserPracticeRecords,
} = await loadSource('utils/practice/record.ts')
const { isPracticeRecordCurrent, subscribePracticeRecordChanges } = await loadSource(
  'utils/practice/record-control.ts',
)
const { preparePracticeSubmission, settlePracticeSubmission } = await loadSource(
  'utils/practice/submission.ts',
)

class MemoryStorage {
  items = new Map()
  failWrites = false
  failRemovals = false
  get length() {
    return this.items.size
  }
  key(index) {
    return [...this.items.keys()][index] ?? null
  }
  getItem(key) {
    return this.items.get(key) ?? null
  }
  setItem(key, value) {
    if (this.failWrites) throw new Error('quota')
    this.items.set(key, String(value))
  }
  removeItem(key) {
    if (this.failRemovals) throw new Error('blocked')
    this.items.delete(key)
  }
}
const context = {
  userId: 'usrone',
  paperId: 'papone',
  subjectCode: '15043',
  source: 'practice',
}
const answer = { questionId: 'que_one', fingerprint: 'fp1', text: '甲', values: ['A'] }
const input = { questionId: 'que_two', fingerprint: 'fp2', text: '未确认', values: [] }
const recordKey = (ctx = context) =>
  `passitai:practice-record:${encodeURIComponent(ctx.userId)}:${ctx.source}:${encodeURIComponent(ctx.paperId)}`
const makeRecord = (ctx = context) =>
  updatePracticeRecord(createPracticeRecord(ctx), {
    startedAt: Date.now(),
    currentQuestionId: 'que_two',
    answers: { que_one: answer },
    inputs: { que_two: input },
    pendingSubmissionId: '',
    submissionAnswers: { que_one: 'A' },
  })
const previousWindow = globalThis.window
const previousDocument = globalThis.document
let storage
beforeEach(() => {
  storage = new MemoryStorage()
  globalThis.window = Object.assign(new EventTarget(), { localStorage: storage })
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
})
afterEach(() => {
  if (previousWindow === undefined) delete globalThis.window
  else globalThis.window = previousWindow
  if (previousDocument === undefined) delete globalThis.document
  else globalThis.document = previousDocument
})

test('单题集清除答案、输入、位置及提交状态，不删除另一个来源或账号记录', () => {
  const original = makeRecord()
  original.pendingSubmission = {
    submissionId: 'rec123456abcdef',
    answerRevision: original.answerRevision,
    payload: {
      submissionId: 'rec123456abcdef',
      userAnswers: { que_one: 'A' },
      durationSeconds: 12,
    },
  }
  original.lastSubmission = {
    submissionId: 'recabcdef123456',
    answerRevision: 0,
    submittedAt: new Date().toISOString(),
  }
  writePracticeRecord(original)
  const otherSource = { ...context, source: 'favorites' }
  const otherUser = { ...context, userId: 'usrother' }
  writePracticeRecord(makeRecord(otherSource))
  writePracticeRecord(makeRecord(otherUser))
  assert.equal(clearPracticeRecords({ kind: 'paper', identity: context }), true)
  assert.equal(readPracticeRecord(context), null)
  assert.equal(writePracticeRecord(original), false)
  assert.ok(readPracticeRecord(otherSource))
  assert.ok(readPracticeRecord(otherUser))
  const newRecord = createPracticeRecord(context)
  assert.notEqual(newRecord.clearToken, original.clearToken)
  assert.deepEqual(newRecord.answers, {})
  assert.equal(writePracticeRecord(makeRecord(context)), true)
})

test('缺失 clearToken 的记录不会被解释为当前代际', () => {
  const invalid = makeRecord()
  delete invalid.clearToken
  storage.setItem(recordKey(), JSON.stringify(invalid))
  assert.equal(readPracticeRecord(context), null)
  assert.deepEqual(listPracticeRecords(context.userId), [])
})

test('清除全部含收藏和错题本地作答，不碰其他用户、登录和刷题设置', () => {
  for (const source of ['practice', 'favorites', 'mistakes']) {
    writePracticeRecord(makeRecord({ ...context, source }))
  }
  const other = { ...context, userId: 'usrother' }
  writePracticeRecord(makeRecord(other))
  storage.setItem('passitai:auth-session', 'auth')
  storage.setItem('practice-settings', 'settings')
  assert.equal(clearPracticeRecords({ kind: 'all', userId: context.userId }), true)
  assert.deepEqual(listPracticeRecords(context.userId), [])
  assert.ok(readPracticeRecord(other))
  assert.equal(storage.getItem('passitai:auth-session'), 'auth')
  assert.equal(storage.getItem('practice-settings'), 'settings')
})

test('屏障写入失败时手动清理不伪报成功，也不删除原记录；登出尽力清除', () => {
  writePracticeRecord(makeRecord())
  storage.failWrites = true
  assert.equal(clearPracticeRecords({ kind: 'all', userId: context.userId }), false)
  assert.ok(readPracticeRecord(context))
  assert.equal(clearUserPracticeRecords(context.userId), true)
  assert.equal(storage.getItem(recordKey()), null)
})

test('删除原键失败时屏障仍使旧记录不可读、不可回写，不影响重新作答', () => {
  const old = makeRecord()
  writePracticeRecord(old)
  storage.failRemovals = true
  assert.equal(clearPracticeRecords({ kind: 'paper', identity: context }), true)
  assert.ok(storage.getItem(recordKey()))
  assert.equal(readPracticeRecord(context), null)
  assert.equal(isPracticeRecordCurrent(old), false)
  assert.equal(writePracticeRecord(old), false)
  assert.equal(writePracticeRecord(makeRecord()), true)
})

test('清理后的迟到交卷响应不能登记报告，也不能复用旧提交', () => {
  const old = preparePracticeSubmission(makeRecord(), { que_one: 'A' }, () => 'rec123456abcdef')
  const response = {
    id: old.pending.submissionId,
    subjectCode: 'GD-15043',
    paperId: context.paperId,
    paperName: '测试题集',
    userAnswers: old.pending.payload.userAnswers,
    totalQuestions: 2,
    answeredCount: 1,
    objectiveTotal: 2,
    objectiveCorrect: 1,
    objectiveScore: null,
    subjectiveScore: null,
    score: null,
    durationSeconds: old.pending.payload.durationSeconds ?? 0,
    createdAt: new Date().toISOString(),
  }
  clearPracticeRecords({ kind: 'paper', identity: context })
  assert.throws(() => preparePracticeSubmission(old.record, { que_one: 'A' }))
  assert.throws(() => settlePracticeSubmission(makeRecord(), old.record, response))
})

test('先后清理不同单题集与全量作用域保留独立屏障，不使之前清理的记录重新有效', () => {
  const first = makeRecord()
  const second = makeRecord({ ...context, paperId: 'papmock' })
  clearPracticeRecords({ kind: 'paper', identity: context })
  clearPracticeRecords({ kind: 'paper', identity: { ...context, paperId: 'papmock' } })
  clearPracticeRecords({ kind: 'paper', identity: { ...context, paperId: 'papother' } })
  assert.equal(isPracticeRecordCurrent(first), false)
  assert.equal(isPracticeRecordCurrent(second), false)
})

test('清理扫描后新一轮已写入的同键记录不会被删除', () => {
  writePracticeRecord(makeRecord())
  const originalSet = storage.setItem.bind(storage)
  storage.setItem = (key, value) => {
    originalSet(key, value)
    if (key.startsWith('passitai:practice-record-clear:')) {
      const fresh = makeRecord()
      fresh.answers.que_new = { ...answer, questionId: 'que_new' }
      originalSet(recordKey(), JSON.stringify(fresh))
    }
  }
  assert.equal(clearPracticeRecords({ kind: 'all', userId: context.userId }), true)
  assert.ok(readPracticeRecord(context).answers.que_new)
})

test('写入期间发生清理时，二次代际检查阻止刚写入的旧记录复活', () => {
  const old = makeRecord()
  const originalSet = storage.setItem.bind(storage)
  storage.setItem = (key, value) => {
    originalSet(key, value)
    if (key === recordKey()) clearPracticeRecords({ kind: 'paper', identity: context })
  }
  assert.equal(writePracticeRecord(old), false)
  assert.equal(readPracticeRecord(context), null)
})

test('同页保存/清理和跨标签 storage 事件通知进度订阅；解绑后不再响应', () => {
  let changes = 0
  const unsubscribe = subscribePracticeRecordChanges(() => {
    changes++
  })
  writePracticeRecord(makeRecord())
  assert.equal(changes, 1)
  clearPracticeRecords({ kind: 'all', userId: context.userId })
  assert.equal(changes, 2)
  window.dispatchEvent(Object.assign(new Event('storage'), { key: recordKey() }))
  assert.equal(changes, 3)
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'unrelated' }))
  assert.equal(changes, 3)
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(changes, 4)
  unsubscribe()
  window.dispatchEvent(Object.assign(new Event('storage'), { key: null }))
  assert.equal(changes, 4)
})

test('列表仅保留进度摘要，排除草稿、损坏的答案和其他账号', () => {
  const record = makeRecord()
  record.answers.invalid = answer
  storage.setItem(recordKey(), JSON.stringify(record))
  writePracticeRecord(makeRecord({ ...context, userId: 'other' }))
  assert.deepEqual(listPracticeRecords(context.userId), [
    { source: 'practice', paperId: context.paperId, answeredCount: 1, savedAt: record.savedAt },
  ])
})
