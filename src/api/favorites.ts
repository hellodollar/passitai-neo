import { request } from '@/api/http'
import type {
  CollectionAggregate,
  CollectionContext,
  CollectionQuery,
  FavoriteMutationResult,
  PracticePaperLite,
} from '@/types'

/** 文档:GET /api/favorites?groupBy=&order=，聚合查询收藏 */
export function fetchFavoriteGroups(params: CollectionQuery = {}) {
  return request<CollectionAggregate>('/favorites', { query: params })
}

/** 文档:PUT /api/favorites，body 三元组，幂等 */
export function addFavorite(payload: CollectionContext) {
  return request<FavoriteMutationResult>('/favorites', {
    method: 'PUT',
    body: payload,
  })
}

/** 文档:DELETE /api/favorites，body 三元组，幂等（真实题集训练页） */
export function removeFavorite(payload: CollectionContext) {
  return request<null>('/favorites', {
    method: 'DELETE',
    body: payload,
  })
}

/** 文档:DELETE /api/favorites/:recordId，按收藏记录 ID 取消（收藏训练页），幂等 */
export function removeFavoriteByRecord(recordId: string) {
  return request<null>(`/favorites/${recordId}`, { method: 'DELETE' })
}

/** 文档:DELETE /api/favorites/all，清空收藏 */
export function clearFavorites() {
  return request<null>('/favorites/all', { method: 'DELETE' })
}

/** 文档:GET /api/favorites/practice?subjectCode= 或 ?paperId= */
export function fetchFavoritePractice(params: { subjectCode?: string; paperId?: string }) {
  return request<PracticePaperLite>('/favorites/practice', { query: params })
}
