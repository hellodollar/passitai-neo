import { STORAGE_KEYS } from '@/constants/app'
import {
  practiceResourceTypes,
  type PracticeResourceType,
} from '@/generated/practice-resource-values'
import { diffShanghaiCalendarDays } from '@/utils/date'

/** 收录时间文案：按 刚刚（1 小时内）、今天、昨天、近 7 天、更早分档展示。 */
export function formatCollectedTimeText(lastCollectedAt: string, now = new Date()) {
  const collectedAt = new Date(lastCollectedAt)
  if (Number.isNaN(collectedAt.getTime())) return ''
  if (now.getTime() - collectedAt.getTime() < 3_600_000) return '刚刚'

  const dayDiff = diffShanghaiCalendarDays(collectedAt, now)
  if (dayDiff <= 0) return '今天'
  if (dayDiff === 1) return '昨天'
  if (dayDiff < 7) return '近 7 天'
  return '更早'
}

export type BrowsePage = 'home' | 'favorites' | 'mistakes'
type CollectionFilters = {
  groupBy: 'subject' | 'paper'
  sort: 'count' | 'recent'
  order: 'asc' | 'desc'
}
type HomeSelection = {
  subjectCode: string
  resourceType: PracticeResourceType
}
type BrowseState = CollectionFilters &
  HomeSelection & {
    scrollTop: number
    subjectOrder: string[]
    hiddenSubjectCodes: string[]
  }
type Query = Record<string, unknown>
const PREFIX = STORAGE_KEYS.browsePrefix
const memory = new Map<string, BrowseState>()
const RESOURCE_TYPE_SET = new Set<string>(practiceResourceTypes)

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function parseResourceType(value: unknown): PracticeResourceType {
  const candidate = text(value)
  return RESOURCE_TYPE_SET.has(candidate) ? (candidate as PracticeResourceType) : 'baseline'
}

export function parseCollectionFilters(
  query: Query,
  fallback?: Partial<CollectionFilters>,
): CollectionFilters {
  const groupBy = query.groupBy ?? fallback?.groupBy
  const sort = query.sort ?? fallback?.sort
  const order = query.order ?? fallback?.order
  return {
    groupBy: groupBy === 'paper' ? 'paper' : 'subject',
    sort: sort === 'count' ? 'count' : 'recent',
    order: order === 'asc' ? 'asc' : 'desc',
  }
}

export function parseHomeSelection(query: Query, fallback?: Partial<HomeSelection>): HomeSelection {
  const subjectCode = text(query.subjectCode ?? fallback?.subjectCode)
  return {
    subjectCode: /^(?:[A-Z]{2}-)?[0-9]{5,8}(?:-test)?$/.test(subjectCode) ? subjectCode : '',
    resourceType: parseResourceType(query.resourceType ?? fallback?.resourceType),
  }
}

function normalizeState(value: unknown): BrowseState {
  const raw = value && typeof value === 'object' ? (value as Query) : {}
  const codes = (value: unknown) =>
    Array.isArray(value)
      ? [
          ...new Set(
            value.filter(
              (item): item is string => typeof item === 'string' && /^[\w-]{1,64}$/.test(item),
            ),
          ),
        ]
      : []
  return {
    ...parseCollectionFilters(raw),
    ...parseHomeSelection(raw),
    scrollTop:
      typeof raw.scrollTop === 'number' && Number.isFinite(raw.scrollTop)
        ? Math.max(0, raw.scrollTop)
        : 0,
    subjectOrder: codes(raw.subjectOrder),
    hiddenSubjectCodes: codes(raw.hiddenSubjectCodes),
  }
}

/** 只保存页面选择，不缓存接口列表或作答；按账号、页面隔离。 */
export function readBrowseState(userId: string, page: BrowsePage): BrowseState {
  const key = `${PREFIX}${userId}:${page}`
  if (!userId) return normalizeState(null)
  if (memory.has(key)) return normalizeState(memory.get(key))
  try {
    return normalizeState(JSON.parse(window.sessionStorage.getItem(key) ?? 'null'))
  } catch {
    return normalizeState(null)
  }
}

export function writeBrowseState(userId: string, page: BrowsePage, patch: Partial<BrowseState>) {
  if (!userId) return
  const key = `${PREFIX}${userId}:${page}`
  const state = normalizeState({ ...readBrowseState(userId, page), ...patch })
  memory.set(key, state)
  try {
    window.sessionStorage.setItem(key, JSON.stringify(state))
  } catch {
    // 存储不可用时，本次应用会话仍能记住页面选择。
  }
}

export function clearBrowseState(userId: string) {
  const prefix = `${PREFIX}${userId}:`
  for (const key of memory.keys()) if (key.startsWith(prefix)) memory.delete(key)
  try {
    const keys = Object.keys(window.sessionStorage).filter((key) => key.startsWith(prefix))
    for (const key of keys) window.sessionStorage.removeItem(key)
  } catch {
    // 清理失败不阻断登出，新账号仍使用独立状态。
  }
}
