import { request } from '@/api/http'
import { captureHomeUpdate } from '@/stores/sync-manifest'
import type {
  CollectionAggregate,
  CollectionContext,
  CollectionQuery,
  PracticePaper,
} from '@/types'

/** 文档:GET /api/mistakes?groupBy=&order=，聚合查询错题 */
export function fetchMistakeGroups(params: CollectionQuery = {}) {
  return request<CollectionAggregate>('/mistakes', { query: params })
}

/** 文档:POST /api/mistakes，body 三元组，幂等 */
export async function addMistake(payload: CollectionContext) {
  const currentStore = captureHomeUpdate()
  const result = await request<null>('/mistakes', {
    method: 'POST',
    body: payload,
  })
  currentStore()?.invalidateProfile(payload.subjectCode)
  return result
}

/** 文档:DELETE /api/mistakes，body 三元组，答对自动移除错题（幂等） */
export async function removeMistakeByContext(payload: CollectionContext) {
  const currentStore = captureHomeUpdate()
  const result = await request<null>('/mistakes', {
    method: 'DELETE',
    body: payload,
  })
  currentStore()?.invalidateProfile(payload.subjectCode)
  return result
}

/** 文档:DELETE /api/mistakes/all，清空错题 */
export async function clearMistakes() {
  const currentStore = captureHomeUpdate()
  const result = await request<null>('/mistakes/all', { method: 'DELETE' })
  currentStore()?.invalidateProfile()
  return result
}

/** 文档:GET /api/mistakes/practice?subjectCode= 或 ?paperId= */
export function fetchMistakePractice(params: { subjectCode?: string; paperId?: string }) {
  return request<PracticePaper>('/mistakes/practice', { query: params })
}
