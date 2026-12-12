const MS_PER_DAY = 86_400_000

let dateFormatter: Intl.DateTimeFormat | undefined
let dateTimeFormatter: Intl.DateTimeFormat | undefined

/** 统一北京时间（Asia/Shanghai）日期与时间格式化规则。 */
export function formatShanghaiDate(value = new Date()) {
  return (dateFormatter ??= new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })).format(value)
}

export function diffShanghaiCalendarDays(target: Date, now = new Date()): number {
  return Math.round(
    (Date.parse(formatShanghaiDate(now)) - Date.parse(formatShanghaiDate(target))) / MS_PER_DAY,
  )
}

export function getShanghaiDayGroup(value: string, now = new Date()): '今天' | '昨天' | '更早' {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '更早'
  const dayDiff = diffShanghaiCalendarDays(date, now)
  if (dayDiff === 0) return '今天'
  if (dayDiff === 1) return '昨天'
  return '更早'
}

export function formatShanghaiDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return (dateTimeFormatter ??= new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })).format(date)
}
