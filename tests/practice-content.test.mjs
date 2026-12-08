import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { loadSource } from './helpers/load-source.mjs'

const { fetchPracticeContent } = await loadSource('api/practice-content.ts')
const { preparePracticePaper } = await loadSource('utils/practice/paper.ts')
const { isAnswerCorrect } = await loadSource('utils/practice/question.ts')
const previousFetch = globalThis.fetch
let requests, respond

beforeEach(() => {
  requests = []
  globalThis.fetch = async (url) => {
    const target = new URL(String(url), 'https://fixture.invalid')
    requests.push(target)
    return new Response(JSON.stringify({ ok: true, data: respond(target) }), {
      headers: { 'content-type': 'application/json' },
    })
  }
})
afterEach(() => {
  globalThis.fetch = previousFetch
})

test('普通题集保留接口答案及解析，正确和错误选择均可判定，无需额外查科目', async () => {
  respond = (url) => {
    assert.equal(url.pathname, '/api/practice/papers/pap-one')
    return {
      id: 'pap-one',
      name: '考点通练',
      subjectCode: '13811',
      type: 'pointCoverage',
      paperMode: 'bank',
      sourceType: 'system',
      questionCount: 1,
      createdAt: '2026-04-01T00:00:00Z',
      sections: [
        {
          name: '单选题',
          questionType: 'single',
          questionIds: ['que-one'],
          items: [
            {
              id: 'que-one',
              subjectCode: '13811',
              title: '问题',
              type: 'single',
              options: { A: '选项一', B: '选项二' },
              correctAnswer: 'A',
              explanation: '选项一正确',
            },
          ],
        },
      ],
    }
  }
  const loaded = await fetchPracticeContent({ source: 'practice', paperId: 'pap-one' })
  assert.deepEqual(
    requests.map((url) => url.pathname),
    ['/api/practice/papers/pap-one'],
  )
  assert.equal(loaded.canSubmit, true)
  assert.equal(loaded.paper.subjectCode, '13811')
  const prepared = preparePracticePaper(loaded.paper)
  assert.equal(prepared.questions[0].subjectCode, '13811')
  assert.equal(prepared.itemsById.get('que-one').paperId, 'pap-one')
  const question = prepared.questions[0]
  assert.equal(question.correctAnswer, 'A')
  assert.equal(question.explanation, '选项一正确')
  assert.equal(
    isAnswerCorrect({ questionId: question.id, text: 'A', values: ['A'] }, question),
    true,
  )
  assert.equal(
    isAnswerCorrect({ questionId: question.id, text: 'B', values: ['B'] }, question),
    false,
  )
})

test('全国科目码题集保留 AI 辅助答案与背诵要点', async () => {
  respond = (url) => {
    assert.equal(url.pathname, '/api/practice/papers/pap-cn')
    return {
      id: 'pap-cn',
      name: '中国近现代史纲要',
      subjectCode: '15043',
      type: 'pointCoverage',
      paperMode: 'bank',
      sourceType: 'system',
      questionCount: 1,
      createdAt: '2026-04-01T00:00:00Z',
      sections: [
        {
          name: '简答题',
          questionType: 'shortAnswer',
          questionIds: ['que-cn'],
          items: [
            {
              id: 'que-cn',
              subjectCode: '15043',
              title: '简述维新派与守旧派论战的主要问题与意义。',
              type: 'shortAnswer',
              options: {},
              correctAnswer: '原始答案',
              aiAnswer: '润色答案<br />第二段',
              aiMemoAnswer: '背诵要点',
              explanation: null,
            },
          ],
        },
      ],
    }
  }
  const loaded = await fetchPracticeContent({
    source: 'practice',
    paperId: 'pap-cn',
  })
  assert.equal(loaded.paper.subjectCode, '15043')
  const prepared = preparePracticePaper(loaded.paper)
  assert.equal(prepared.questions[0].aiAnswer, '润色答案<br />第二段')
  assert.equal(prepared.questions[0].aiMemoAnswer, '背诵要点')
})

for (const source of ['favorites', 'mistakes']) {
  for (const groupBy of ['subject', 'paper']) {
    test(`${source} 按 ${groupBy} 进入时保留分组及每题真实来源（同构解包）`, async () => {
      const paper = {
        name: '集合练习',
        subjectCode: '15043',
        questionCount: 1,
        sections: [
          {
            name: '单选题',
            questionType: 'single',
            questionIds: ['que-one'],
            items: [
              {
                id: 'que-one',
                paperId: 'pap-origin',
                subjectCode: '15043',
                title: '题目',
                type: 'single',
                options: { A: '选项一', B: '选项二' },
                correctAnswer: 'A',
                explanation: '解析',
                favId: 'fav-one',
                mistakeId: 'mistake-one',
              },
            ],
          },
        ],
      }
      respond = (url) => {
        assert.equal(url.pathname, `/api/${source}/practice`)
        const expectedParam = groupBy === 'paper' ? 'paperId' : 'subjectCode'
        assert.deepEqual([...url.searchParams], [[expectedParam, 'resource-one']])
        return paper
      }
      const loaded = await fetchPracticeContent({ source, groupBy, groupId: 'resource-one' })
      assert.deepEqual(loaded.paper, paper)
      assert.equal(loaded.canSubmit, false)
      assert.equal(requests.length, 1)
    })
  }
}
