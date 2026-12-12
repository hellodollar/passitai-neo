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

test('相同科目清单并发合并，切换科目取消旧请求并忽略迟到响应', async () => {
  const store = useSyncManifestStore()
  const requests = []
  globalThis.fetch = (_url, options) =>
    new Promise((resolve) => {
      requests.push({ signal: options.signal, resolve })
    })
  const first = store.sync(['15043'])
  const same = store.sync([' 15043 ', '15043'])
  assert.equal(requests.length, 1)
  const next = store.sync(['13811'])
  assert.equal(requests[0].signal.aborted, true)
  requests[1].resolve(Response.json({ ok: true, data: manifestFixture({ subjects: [] }) }))
  await next
  requests[0].resolve(Response.json({ ok: true, data: manifestFixture() }))
  assert.deepEqual(await Promise.all([first, same]), [null, null])
  assert.equal(store.manifest.subjects.length, 0)
  assert.equal(store.error, null)
  assert.equal(store.isLoading, false)
})

test('并发题集只下载一次，清单版本变化后旧详情不能污染新缓存', async () => {
  const store = useSyncManifestStore()
  const id = 'pap000000000001'
  const requests = []
  const data = manifestFixture()
  globalThis.fetch = async (url) => {
    if (String(url).includes('/sync/manifest')) return Response.json({ ok: true, data })
    return new Promise((resolve) => requests.push(resolve))
  }
  await store.sync(['15043'])
  const old = Promise.all([fetchPaper(id), fetchPaper(id)])
  assert.equal(requests.length, 1)
  data.subjects[0].resources[0].papers[0].contentVersion = 'new'
  data.subjects[0].manifestVersion = 'new'
  await store.sync(['15043'])
  const next = fetchPaper(id)
  assert.equal(requests.length, 2)
  requests[1](Response.json({ ok: true, data: paperFixture(id, '新版') }))
  await next
  requests[0](Response.json({ ok: true, data: paperFixture(id, '旧版') }))
  await old
  assert.equal((await fetchPaper(id)).sections[0].items[0].title, '新版')
  assert.equal(requests.length, 2)
})

test('首页复用同一科目集合的成功清单，过期、科目变化、失败和重置后重新获取', async (t) => {
  const store = useSyncManifestStore()
  const clock = t.mock.method(Date, 'now', () => 1000)
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    if (calls.length === 3) return Response.json({}, { status: 400 })
    return Response.json({ ok: true, data: manifestFixture() })
  }
  await store.syncHome(['15043'])
  await store.syncHome([' 15043 ', '15043'])
  assert.equal(calls.length, 1)
  clock.mock.mockImplementation(() => 31000)
  await store.syncHome(['15043'])
  assert.equal(calls.length, 2)
  await store.syncHome(['13811'])
  assert.ok(store.error)
  await store.syncHome(['13811'])
  assert.equal(calls.length, 4)
  store.reset()
  await store.syncHome(['13811'])
  assert.equal(calls.length, 5)
})

test('首页快照按科目与版本失效，旧引用和交卷结果不能跨会话复用', async () => {
  const store = useSyncManifestStore()
  const data = manifestFixture()
  globalThis.fetch = async () => Response.json({ ok: true, data })
  const code = '15043'
  const first = store.homeSnapshot(code)
  first.profile = { loadedAt: 1 }
  first.resources = { loadedAt: 2 }
  await store.sync([code])
  assert.equal(store.homeSnapshot(code).profile.loadedAt, 1)
  data.subjects[0].profileVersion = 'new'
  await store.sync([code])
  assert.equal(store.homeSnapshot(code).profile, undefined)
  assert.equal(store.homeSnapshot(code).resources.loadedAt, 2)
  data.subjects[0].manifestVersion = 'new'
  await store.sync([code])
  assert.equal(store.homeSnapshot(code).resources, undefined)
  store.rememberSubmission({ paperId: 'p', id: 's' })
  assert.equal(store.takeSubmission('other', 's'), null)
  store.rememberSubmission({ paperId: 'p', id: 's' })
  store.reset()
  first.profile = { loadedAt: 3 }
  assert.equal(store.takeSubmission('p', 's'), null)
  assert.deepEqual(store.homeSnapshot(code), {})
})

test('评估仅刷新画像，补强卷更新同时淘汰列表，切换会话后忽略迟到写入', async () => {
  const { evaluateSubject, deleteAiEnhancePaper } = await loadSource('api/subject-profile.ts')
  const store = useSyncManifestStore()
  const code = '15043'
  globalThis.fetch = async () => Response.json({ ok: true, data: {} })
  const seed = () => {
    const entry = store.homeSnapshot(code)
    entry.profile = { loadedAt: 1 }
    entry.resources = { loadedAt: 2 }
  }
  seed()
  await evaluateSubject(code)
  assert.equal(store.homeSnapshot(code).profile, undefined)
  assert.equal(store.homeSnapshot(code).resources.loadedAt, 2)
  seed()
  await deleteAiEnhancePaper(code, 'papfixture')
  assert.deepEqual(store.homeSnapshot(code), {})
  const pending = deleteAiEnhancePaper(code, 'papfixture')
  store.reset()
  seed()
  await pending
  assert.equal(store.homeSnapshot(code).profile.loadedAt, 1)
  assert.equal(store.homeSnapshot(code).resources.loadedAt, 2)
})
