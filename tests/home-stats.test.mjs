import assert from 'node:assert/strict'
import test from 'node:test'

import { loadSource } from './helpers/load-source.mjs'

const { formatProfileScore, summarizeRecentPracticeVolume } =
  await loadSource('utils/home-stats.ts')
const { diffShanghaiCalendarDays, getShanghaiDayGroup } = await loadSource('utils/date.ts')
const { fetchPracticeRecords } = await loadSource('api/practice.ts')

test('分数展示保留零分和满分，小数统一保留一位', () => {
  assert.equal(formatProfileScore(0), '0')
  assert.equal(formatProfileScore(100), '100')
  assert.equal(formatProfileScore(88), '88')
  assert.equal(formatProfileScore(88.24), '88.2')
})

test('上海时区日历天差与日期分组正确处理跨日与非法时间', () => {
  const now = new Date('2026-11-27T01:00:00+08:00')
  assert.equal(diffShanghaiCalendarDays(new Date('2026-11-26T16:30:00Z'), now), 0)
  assert.equal(diffShanghaiCalendarDays(new Date('2026-11-26T15:59:00Z'), now), 1)
  assert.equal(getShanghaiDayGroup('2026-11-26T16:30:00Z', now), '今天')
  assert.equal(getShanghaiDayGroup('2026-11-26T23:50:00+08:00', now), '昨天')
  assert.equal(getShanghaiDayGroup('2026-11-25T23:50:00+08:00', now), '更早')
  assert.equal(getShanghaiDayGroup('invalid', now), '更早')
})

test('今日与近 7 日累计练习按上海时区日历边界准确汇总', () => {
  const now = new Date('2026-11-27T10:00:00+08:00')
  const volume = summarizeRecentPracticeVolume(
    [
      // 今天凌晨（上海时区）-> 计入今日与近 7 日
      { answeredCount: 40, createdAt: '2026-11-26T16:30:00Z' },
      // 今天上午 -> 计入今日与近 7 日
      { answeredCount: 60, createdAt: '2026-11-27T09:15:00+08:00' },
      // 昨天 -> 计入近 7 日
      { answeredCount: 120, createdAt: '2026-11-26T23:50:00+08:00' },
      // 6 天前（边界内）-> 计入近 7 日
      { answeredCount: 30, createdAt: '2026-11-21T00:10:00+08:00' },
      // 7 天前（超出 7 日窗口）-> 不计入
      { answeredCount: 50, createdAt: '2026-11-20T23:59:00+08:00' },
      // 非法时间忽略
      { answeredCount: 99, createdAt: 'invalid' },
    ],
    now,
  )
  assert.deepEqual(volume, { todayAnswered: 100, weeklyAnswered: 250 })
})

test('fetchPracticeRecords 正确拼接科目、分页参数并透传 AbortSignal', async () => {
  const previousFetch = globalThis.fetch
  const calls = []
  const controller = new AbortController()
  globalThis.fetch = async (url, init = {}) => {
    const target = new URL(String(url), 'https://fixture.invalid')
    calls.push({ pathname: target.pathname, search: target.search, signal: init.signal })
    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          total: 1,
          items: [{ id: 'rec000000000001', paperId: 'pap1', answeredCount: 20 }],
        },
      }),
      { headers: { 'content-type': 'application/json' } },
    )
  }
  try {
    const res = await fetchPracticeRecords(
      { subjectCode: 'GD-15043', page: 1, limit: 50 },
      controller.signal,
    )
    assert.equal(res.total, 1)
    assert.equal(calls[0].pathname, '/api/practice/records')
    assert.equal(calls[0].search, '?subjectCode=GD-15043&page=1&limit=50')
    assert.equal(calls[0].signal, controller.signal)
  } finally {
    globalThis.fetch = previousFetch
  }
})

test('画像提供统计、没有交卷或末次交卷早于七日窗口时不读取历史', async () => {
  const { loadRecentVolume } = await loadSource('api/practice.ts')
  const previous = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    throw new Error('unexpected request')
  }
  const signal = new AbortController().signal
  const profile = {
    subjectCode: '15043',
    practiceCount: 300,
    sourcePracticeAt: new Date().toISOString(),
  }
  const recentVolume = { todayAnswered: 0, weeklyAnswered: 800 }
  const empty = { todayAnswered: 0, weeklyAnswered: 0 }
  try {
    assert.deepEqual(await loadRecentVolume({ ...profile, recentVolume }, signal), recentVolume)
    assert.deepEqual(
      await loadRecentVolume({ ...profile, practiceCount: 0, sourcePracticeAt: null }, signal),
      empty,
    )
    assert.deepEqual(
      await loadRecentVolume({ ...profile, sourcePracticeAt: '2000-01-01T00:00:00Z' }, signal),
      empty,
    )
    assert.equal(calls, 0)
  } finally {
    globalThis.fetch = previous
  }
})

test('旧画像按页读到七日边界即停止，超过五页不展示截断合计，取消后停止翻页', async () => {
  const { loadRecentVolume } = await loadSource('api/practice.ts')
  const previous = globalThis.fetch
  const controller = new AbortController()
  const profile = {
    subjectCode: '15043',
    practiceCount: 300,
    sourcePracticeAt: new Date().toISOString(),
  }
  let calls = 0
  let boundary = true
  globalThis.fetch = async () => {
    calls++
    const items = Array.from({ length: 50 }, () => ({
      createdAt: profile.sourcePracticeAt,
      answeredCount: 2,
    }))
    if (boundary && calls === 2) items[49].createdAt = '2000-01-01T00:00:00Z'
    return Response.json({ ok: true, data: { items, total: 300 } })
  }
  try {
    assert.deepEqual(await loadRecentVolume(profile, controller.signal), {
      todayAnswered: 198,
      weeklyAnswered: 198,
    })
    assert.equal(calls, 2)
    calls = 0
    boundary = false
    assert.equal(await loadRecentVolume(profile, controller.signal), null)
    assert.equal(calls, 5)
    controller.abort()
    assert.equal(await loadRecentVolume(profile, controller.signal), null)
    assert.equal(calls, 5)
  } finally {
    globalThis.fetch = previous
  }
})
