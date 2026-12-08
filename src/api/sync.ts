import { requestConditional, type ConditionalRequestResult } from '@/api/http'
import type { SyncManifest } from '@/types'

const MAX_SYNC_SUBJECT_CODES = 30

/** 规范化同步科目码：去空白、去重、按字典序排序并截断至最多 30 个。 */
export function normalizeSyncSubjectCodes(subjectCodes: readonly string[] = []): string[] {
  const unique = new Set<string>()
  for (const raw of subjectCodes) {
    const code = raw.trim()
    if (code) unique.add(code)
  }
  return [...unique].sort().slice(0, MAX_SYNC_SUBJECT_CODES)
}

/** 文档:GET /api/sync/manifest?subjectCodes=（支持 ETag / If-None-Match -> 304） */
export function fetchSyncManifest(
  options: {
    subjectCodes?: readonly string[]
    etag?: string | null
    signal?: AbortSignal
  } = {},
): Promise<ConditionalRequestResult<SyncManifest>> {
  const codes = normalizeSyncSubjectCodes(options.subjectCodes)
  const headers = new Headers()
  if (options.etag?.trim()) headers.set('If-None-Match', options.etag.trim())
  return requestConditional<SyncManifest>('/sync/manifest', {
    query: codes.length > 0 ? { subjectCodes: codes.join(',') } : undefined,
    headers,
    signal: options.signal,
  })
}
