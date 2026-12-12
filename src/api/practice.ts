import { getActivePinia } from 'pinia'

import { request } from '@/api/http'
import { captureHomeUpdate, useSyncManifestStore } from '@/stores/sync-manifest'
import type {
  PaginationResult,
  PaperDetail,
  PracticeResource,
  PracticeSubmission,
  PracticeSubmissionSummary,
  SubjectiveSelfGradeBody,
  SubmitPracticePaperBody,
  UserSubjectProfile,
} from '@/types'
import { diffShanghaiCalendarDays } from '@/utils/date'
import { summarizeRecentPracticeVolume } from '@/utils/home-stats'

/** 文档:GET /api/practice/resources?subjectCode= */
export function fetchPracticeResources(subjectCode: string, signal?: AbortSignal) {
  return request<PracticeResource[]>('/practice/resources', { query: { subjectCode }, signal })
}

/** 文档:GET /api/practice/papers/:paperId（命中清单 contentVersion 时直接复用会话缓存） */
export async function fetchPaper(
  paperId: string,
  options: { bypassCache?: boolean } = {},
): Promise<PaperDetail> {
  const pinia = !options.bypassCache ? getActivePinia() : undefined
  const syncStore = pinia ? useSyncManifestStore(pinia) : null
  const fetchDetail = () => request<PaperDetail>(`/practice/papers/${encodeURIComponent(paperId)}`)
  return syncStore ? syncStore.loadPaper(paperId, fetchDetail) : fetchDetail()
}

/** 文档:POST /api/practice/papers/:paperId/submissions */
export async function submitPracticePaper(paperId: string, payload: SubmitPracticePaperBody) {
  const currentStore = captureHomeUpdate()
  const submission = await request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions`,
    {
      method: 'POST',
      body: payload,
    },
  )
  const store = currentStore()
  if (store) {
    store.invalidateProfile(submission.subjectCode)
    if (submission.paperId === paperId && submission.id === payload.submissionId) {
      store.rememberSubmission(submission)
    }
  }
  return submission
}

/** 文档:GET /api/practice/papers/:paperId/submissions/:submissionId */
export function fetchPracticeSubmission(
  paperId: string,
  submissionId: string,
  signal?: AbortSignal,
) {
  return request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions/${encodeURIComponent(submissionId)}`,
    { signal },
  )
}

/** 文档:GET /api/practice/records?subjectCode=&paperId=&page=&limit= */
export function fetchPracticeRecords(
  query: { subjectCode?: string; paperId?: string; page?: number; limit?: number } = {},
  signal?: AbortSignal,
) {
  return request<PaginationResult<PracticeSubmissionSummary>>('/practice/records', {
    query,
    signal,
  })
}

/** 优先使用画像内的上海自然日统计。旧接口仅在近七天有交卷时查询明细。 */
export async function loadRecentVolume(
  profile: Pick<
    UserSubjectProfile,
    'subjectCode' | 'recentVolume' | 'practiceCount' | 'sourcePracticeAt'
  >,
  signal: AbortSignal,
) {
  const { recentVolume, practiceCount, sourcePracticeAt, subjectCode } = profile
  if (recentVolume) return recentVolume
  const now = new Date()
  const latest = sourcePracticeAt ? new Date(sourcePracticeAt) : null
  if (
    practiceCount === 0 ||
    (latest && Number.isFinite(latest.getTime()) && diffShanghaiCalendarDays(latest, now) >= 7)
  ) {
    return { todayAnswered: 0, weeklyAnswered: 0 }
  }

  const limit = 50
  const collected: PracticeSubmissionSummary[] = []
  for (let page = 1; page <= 5; page++) {
    if (signal.aborted) return null
    const { items, total } = await fetchPracticeRecords({ subjectCode, page, limit }, signal)
    if (signal.aborted) return null
    collected.push(...items)
    if (items.length < limit || collected.length >= total) break
    const oldest = new Date(items[items.length - 1]!.createdAt)
    if (Number.isFinite(oldest.getTime()) && diffShanghaiCalendarDays(oldest, now) >= 7) break
    // 已达到旧接口的读取上限，不能把部分统计当作完整结果。
    if (page === 5) return null
  }
  return summarizeRecentPracticeVolume(collected, now)
}

/** 文档:PUT /api/practice/papers/:paperId/submissions/:submissionId/subjective-self-grade */
export async function submitSubjectiveSelfGrade(
  paperId: string,
  submissionId: string,
  payload: SubjectiveSelfGradeBody,
) {
  const currentStore = captureHomeUpdate()
  const updated = await request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions/${encodeURIComponent(submissionId)}/subjective-self-grade`,
    {
      method: 'PUT',
      body: payload,
    },
  )
  currentStore()?.invalidateProfile(updated.subjectCode)
  return updated
}
