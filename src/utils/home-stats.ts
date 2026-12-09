import { diffShanghaiCalendarDays } from '@/utils/date'

export function formatProfileScore(value: number) {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

/** 按上海时区日历边界统计今日与近 7 日累计练习题数。 */
export function summarizeRecentPracticeVolume(
  records: ReadonlyArray<{ answeredCount: number; createdAt: string }>,
  now = new Date(),
) {
  let todayAnswered = 0
  let weeklyAnswered = 0

  for (const record of records) {
    const count =
      typeof record.answeredCount === 'number' && Number.isFinite(record.answeredCount)
        ? Math.max(0, record.answeredCount)
        : 0
    if (count === 0) continue
    const createdAt = new Date(record.createdAt)
    if (Number.isNaN(createdAt.getTime())) continue
    const dayDiff = diffShanghaiCalendarDays(createdAt, now)
    if (dayDiff === 0) todayAnswered += count
    if (dayDiff >= 0 && dayDiff < 7) weeklyAnswered += count
  }

  return { todayAnswered, weeklyAnswered }
}
