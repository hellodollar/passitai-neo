import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { createPinia, setActivePinia } from 'pinia'

import { loadSource } from './helpers/load-source.mjs'

const { normalizeSyncSubjectCodes } = await loadSource('api/sync.ts')
const { fetchPaper } = await loadSource('api/practice.ts')
const { useSyncManifestStore } = await loadSource('stores/sync-manifest.ts')
const { diffSyncManifest } = await loadSource('utils/sync-manifest.ts')

const previousFetch = globalThis.fetch
let calls

function manifestFixture(overrides = {}) {
  return {
    catalogVersion: 'cat000000000001',
    subjects: [
      {
        subjectCode: '15043',
        manifestVersion: 'man000000000001',
        profileVersion: '2026-12-08T01:00:00Z',
        resources: [
          {
            id: 'pres000000000001',
            type: 'baseline',
            papers: [
              { paperId: 'pap000000000001', contentVersion: 'ver000000000001', questionCount: 10 },
              { paperId: 'pap000000000002', contentVersion: 'ver000000000002', questionCount: 20 },
            ],
          },
        ],
      },
    ],
    ...overrides,
  }
}

function paperFixture(id, title = '题干一') {
  return {
    id,
    subjectCode: '15043',
    name: '基础测试卷',
    type: 'pointCoverage',
    paperMode: 'bank',
    sourceType: 'system',
    questionCount: 1,
    createdAt: '2026-12-08T00:00:00Z',
    sections: [
      {
        name: '单选题',
        questionType: 'single',
        questionIds: ['qst000000000001'],
        items: [
          {
            id: 'qst000000000001',
            subjectCode: '15043',
            title,
            type: 'single',
            options: { A: '甲', B: '乙' },
            correctAnswer: 'A',
            explanation: null,
          },
        ],
      },
    ],
  }
}

beforeEach(() => {
  calls = []
  setActivePinia(createPinia())
})

afterEach(() => {
  globalThis.fetch = previousFetch
})

test('normalizeSyncSubjectCodes 去重、按字典序排序并截断至 30 个', () => {
  const input = Array.from({ length: 35 }, (_, index) =>
    String(10000 + ((index * 11) % 35)).padStart(5, '0'),
  )
  const normalized = normalizeSyncSubjectCodes([' 15043 ', '13811', '15043', '', ...input])
  assert.equal(normalized.length, 30)
  assert.deepEqual(normalized, [...normalized].sort())
  assert.equal(new Set(normalized).size, 30)
})

test('sync 携带 If-None-Match 正确处理 200 与 304 空响应体，且缓存命中不重复拉取题集', async () => {
  let step = 0
  let paperFetchCount = 0
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url)
    const headers = new Headers(options.headers)
    calls.push({ href, ifNoneMatch: headers.get('if-none-match') })

    if (href.startsWith('/api/sync/manifest')) {
      step += 1
      if (step === 1) {
        return new Response(JSON.stringify({ ok: true, data: manifestFixture() }), {
          status: 200,
          headers: { 'content-type': 'application/json', etag: '"etag-v1"' },
        })
      }
      if (step === 2) {
        return new Response(null, {
          status: 304,
          headers: { etag: '"etag-v1"' },
        })
      }
      return new Response(
        JSON.stringify({
          ok: true,
          data: manifestFixture({
            catalogVersion: 'cat000000000002',
            subjects: [
              {
                subjectCode: '15043',
                manifestVersion: 'man000000000002',
                profileVersion: '2026-12-08T02:00:00Z',
                resources: [
                  {
                    id: 'pres000000000001',
                    type: 'baseline',
                    papers: [
                      {
                        paperId: 'pap000000000001',
                        contentVersion: 'ver000000000099',
                        questionCount: 10,
                      },
                    ],
                  },
                ],
              },
            ],
          }),
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json', etag: '"etag-v2"' },
        },
      )
    }

    if (href === '/api/practice/papers/pap000000000001') {
      paperFetchCount += 1
      return new Response(
        JSON.stringify({
          ok: true,
          data: paperFixture('pap000000000001', `第${paperFetchCount}版`),
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      )
    }

    throw new Error(`Unexpected request: ${href}`)
  }

  const store = useSyncManifestStore()
  const first = await store.sync(['15043', '15043'])
  assert.equal(first.notModified, false)
  assert.equal(store.etag, '"etag-v1"')
  assert.equal(calls[0].href, '/api/sync/manifest?subjectCodes=15043')
  assert.equal(calls[0].ifNoneMatch, null)

  // 拉取题集后写入缓存，再次读取直接命中缓存
  const p1 = await fetchPaper('pap000000000001')
  const p1Again = await fetchPaper('pap000000000001')
  assert.equal(paperFetchCount, 1)
  assert.equal(p1.sections[0].items[0].title, '第1版')
  assert.equal(p1Again.sections[0].items[0].title, '第1版')

  // 二次同步携带 If-None-Match 收到 304 空响应体不报错，且缓存继续命中
  const second = await store.sync(['15043'])
  assert.equal(second.notModified, true)
  assert.equal(calls.at(-1).ifNoneMatch, '"etag-v1"')
  await fetchPaper('pap000000000001')
  assert.equal(paperFetchCount, 1)

  // 三次同步收到新版本，精准失效变更题集并汇报目录/画像/资源差异
  const third = await store.sync(['15043'])
  assert.equal(third.notModified, false)
  assert.equal(store.etag, '"etag-v2"')
  assert.deepEqual(third.diff, {
    catalogChanged: true,
    changedProfileSubjects: ['15043'],
    changedResourceSubjects: ['15043'],
    changedPaperIds: ['pap000000000001'],
    removedPaperIds: ['pap000000000002'],
  })

  // 变更题集缓存已失效，重新读取拉取新版
  const p1Refreshed = await fetchPaper('pap000000000001')
  assert.equal(paperFetchCount, 2)
  assert.equal(p1Refreshed.sections[0].items[0].title, '第2版')

  // reset 清空清单、ETag 与题集缓存
  store.reset()
  assert.equal(store.manifest, null)
  assert.equal(store.etag, null)
  assert.equal(store.getCachedPaper('pap000000000001'), null)
})

test('diffSyncManifest 首次同步不产生变更，后续精准识别目录、画像、资源与单题集差异', () => {
  const v1 = manifestFixture()
  assert.deepEqual(diffSyncManifest(null, v1), {
    catalogChanged: false,
    changedProfileSubjects: [],
    changedResourceSubjects: [],
    changedPaperIds: [],
    removedPaperIds: [],
  })

  const v2 = manifestFixture({
    subjects: [
      {
        subjectCode: '15043',
        manifestVersion: 'man000000000002',
        profileVersion: '2026-12-08T01:00:00Z',
        resources: [
          {
            id: 'pres000000000001',
            type: 'baseline',
            papers: [
              { paperId: 'pap000000000001', contentVersion: 'ver000000000001', questionCount: 10 },
              { paperId: 'pap000000000002', contentVersion: 'ver000000000003', questionCount: 20 },
            ],
          },
        ],
      },
    ],
  })

  assert.deepEqual(diffSyncManifest(v1, v2), {
    catalogChanged: false,
    changedProfileSubjects: [],
    changedResourceSubjects: ['15043'],
    changedPaperIds: ['pap000000000002'],
    removedPaperIds: [],
  })
})
