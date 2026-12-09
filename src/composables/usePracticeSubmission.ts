import { nextTick, ref, type ComputedRef, type Ref } from 'vue'

import { fetchPracticeSubmission, submitPracticePaper } from '@/api/practice'
import type { PracticeAnswerRecord, PracticeRecord, PracticeSubmission, Question } from '@/types'
import { isPracticeRecordCurrent } from '@/utils/practice/record-control'
import {
  preparePracticeSubmission,
  settlePracticeSubmission,
  toSubmissionAnswers,
} from '@/utils/practice/submission'

export type PracticeSubmissionOptions = {
  canSubmit: Ref<boolean>
  collectionMode: ComputedRef<boolean> | Ref<boolean>
  paperId: () => string
  subjectName: () => string
  userId: () => string | undefined
  questions: Ref<Question[]>
  answerRecords: Ref<Record<string, PracticeAnswerRecord>>
  remainingRequiredCount: ComputedRef<number> | Ref<number>
  recordReady: Ref<boolean>
  localRecord: Ref<PracticeRecord | null>
  pendingSubmissionId: Ref<string>
  autoSubmitAfterCompletion: () => boolean
  captureSession: () => () => boolean
  saveRecordNow: () => void
  onBeforeOpenConfirm: () => void
  onSubmitted: (payload: {
    paperId: string
    submissionId: string
    subjectName: string
  }) => Promise<void> | void
  submitPaper?: typeof submitPracticePaper
  fetchSubmission?: typeof fetchPracticeSubmission
}

/**
 * 练习交卷与超时对账状态机：
 * 统一封装确认弹窗、幂等快照落盘、重复提交复用报告与后台待提交核对。
 */
export function usePracticeSubmission(options: PracticeSubmissionOptions) {
  const submitConfirmOpen = ref(false)
  const submitting = ref(false)
  const submitError = ref('')
  const submitPaper = options.submitPaper ?? submitPracticePaper
  const fetchSubmission = options.fetchSubmission ?? fetchPracticeSubmission

  function resetSubmissionState() {
    submitting.value = false
    submitConfirmOpen.value = false
    submitError.value = ''
  }

  function isCurrentSubmissionContext(isSessionCurrent: () => boolean, record: PracticeRecord) {
    return (
      isSessionCurrent() &&
      options.recordReady.value &&
      options.paperId() === record.paperId &&
      options.canSubmit.value &&
      !options.collectionMode.value &&
      isPracticeRecordCurrent(record) &&
      options.userId() === record.userId &&
      options.localRecord.value?.userId === record.userId &&
      options.localRecord.value.paperId === record.paperId &&
      options.localRecord.value.source === record.source
    )
  }

  /** 答完必答题时按设置自动交卷；仅真实题集，收藏/错题纯刷题无交卷概念。 */
  async function maybeAutoSubmitOnComplete(isSessionCurrent: () => boolean) {
    if (!options.canSubmit.value || submitting.value || submitConfirmOpen.value) return
    if (
      !options.autoSubmitAfterCompletion() ||
      !isSessionCurrent() ||
      options.questions.value.length === 0 ||
      options.remainingRequiredCount.value > 0
    ) {
      return
    }
    await confirmSubmitPaper()
  }

  async function requestSubmitPaper() {
    if (!options.canSubmit.value) return
    const isSessionCurrent = options.captureSession()
    options.onBeforeOpenConfirm()
    submitError.value = ''
    await nextTick()
    if (!isSessionCurrent()) return
    submitConfirmOpen.value = true
  }

  async function confirmSubmitPaper() {
    if (!options.canSubmit.value || submitting.value) return

    const paperIdParam = options.paperId()
    options.saveRecordNow()
    const record = options.localRecord.value
    if (
      !paperIdParam ||
      !options.recordReady.value ||
      !record ||
      record.paperId !== paperIdParam ||
      record.source !== 'practice' ||
      options.userId() !== record.userId ||
      options.questions.value.length === 0
    ) {
      submitError.value = '当前练习信息已失效，请返回后重新进入。'
      return
    }

    const isSessionCurrent = options.captureSession()
    const subjectName = options.subjectName()
    submitting.value = true
    submitError.value = ''
    try {
      const plan = preparePracticeSubmission(
        record,
        toSubmissionAnswers(options.answerRecords.value, options.questions.value),
      )
      let submissionId: string
      if (plan.kind === 'report') {
        submissionId = plan.submissionId
      } else {
        options.localRecord.value = plan.record
        options.pendingSubmissionId.value = plan.pending.submissionId
        // 请求发出前保存幂等 ID 和固定快照，超时或刷新后可继续重试。
        options.saveRecordNow()
        const submission = await submitPaper(paperIdParam, plan.pending.payload)
        if (!isCurrentSubmissionContext(isSessionCurrent, record)) return
        options.saveRecordNow()
        options.localRecord.value = settlePracticeSubmission(
          options.localRecord.value!,
          plan.record,
          submission,
        )
        options.pendingSubmissionId.value =
          options.localRecord.value.pendingSubmission?.submissionId ?? ''
        options.saveRecordNow()
        submissionId = submission.id
      }

      if (!isCurrentSubmissionContext(isSessionCurrent, record)) return
      submitConfirmOpen.value = false
      await options.onSubmitted({ paperId: paperIdParam, submissionId, subjectName })
    } catch (error) {
      if (isCurrentSubmissionContext(isSessionCurrent, record)) {
        submitError.value = error instanceof Error ? error.message : '交卷失败，请重试。'
      }
    } finally {
      if (isSessionCurrent()) submitting.value = false
    }
  }

  /** 超时请求可能已成功：后台核对元信息，不打断本地恢复、不自动跳报告。 */
  async function reconcilePendingSubmission(record: PracticeRecord) {
    if (!options.canSubmit.value || record.source !== 'practice' || !record.pendingSubmission) {
      return
    }
    const isSessionCurrent = options.captureSession()
    let submission: PracticeSubmission
    try {
      submission = await fetchSubmission(record.paperId, record.pendingSubmission.submissionId)
    } catch {
      // 尚未提交或网络不可用，保留快照，下一次交卷使用同一个 ID 重试。
      return
    }
    if (!isCurrentSubmissionContext(isSessionCurrent, record)) return
    options.saveRecordNow()
    try {
      options.localRecord.value = settlePracticeSubmission(
        options.localRecord.value!,
        record,
        submission,
      )
      options.pendingSubmissionId.value =
        options.localRecord.value.pendingSubmission?.submissionId ?? ''
      options.saveRecordNow()
    } catch {
      // 不可信或不匹配的响应不能改变本地答案及待提交状态。
    }
  }

  return {
    submitConfirmOpen,
    submitting,
    submitError,
    requestSubmitPaper,
    confirmSubmitPaper,
    maybeAutoSubmitOnComplete,
    reconcilePendingSubmission,
    resetSubmissionState,
  }
}
