import assert from 'node:assert/strict'
import test from 'node:test'

import { loadSource } from './helpers/load-source.mjs'

const { toSubmissionAnswers } = await loadSource('utils/practice/submission.ts')

test('交卷数据按题型转换，并排除不属于当前题集的旧答案', () => {
  const questions = [
    { id: 'single', type: 'single' },
    { id: 'multiple', type: 'multiple' },
    { id: 'essay', type: 'essay' },
  ]
  const records = {
    single: { questionId: 'single', text: 'A', values: ['A'] },
    multiple: { questionId: 'multiple', text: 'A、C', values: ['A', 'C'] },
    essay: { questionId: 'essay', text: '我的论述', values: [] },
    stale: { questionId: 'stale', text: '旧题答案', values: [] },
  }

  assert.deepEqual(toSubmissionAnswers(records, questions), {
    single: 'A',
    multiple: ['A', 'C'],
    essay: '我的论述',
  })
})
