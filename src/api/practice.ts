import { getActivePinia } from 'pinia'

import { request } from '@/api/http'
import { useSyncManifestStore } from '@/stores/sync-manifest'
import type {
  PaginationResult,
  PaperDetail,
  PracticeResource,
  PracticeSubmission,
  PracticeSubmissionSummary,
  SubjectiveSelfGradeBody,
  SubmitPracticePaperBody,
} from '@/types'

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
  const cached = syncStore?.getCachedPaper(paperId)
  if (cached) return cached
  const paper = await request<PaperDetail>(`/practice/papers/${encodeURIComponent(paperId)}`)
  syncStore?.setCachedPaper(paper)
  return paper
}

/** 文档:POST /api/practice/papers/:paperId/submissions */
export function submitPracticePaper(paperId: string, payload: SubmitPracticePaperBody) {
  return request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions`,
    {
      method: 'POST',
      body: payload,
    },
  )
}

/** 文档:GET /api/practice/papers/:paperId/submissions/:submissionId */
export function fetchPracticeSubmission(paperId: string, submissionId: string) {
  return request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions/${encodeURIComponent(submissionId)}`,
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

/** 文档:PUT /api/practice/papers/:paperId/submissions/:submissionId/subjective-self-grade */
export function submitSubjectiveSelfGrade(
  paperId: string,
  submissionId: string,
  payload: SubjectiveSelfGradeBody,
) {
  return request<PracticeSubmission>(
    `/practice/papers/${encodeURIComponent(paperId)}/submissions/${encodeURIComponent(submissionId)}/subjective-self-grade`,
    {
      method: 'PUT',
      body: payload,
    },
  )
}
