<script setup lang="ts">
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  ListOrdered,
  TrendingUp,
} from '@lucide/vue'
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { evaluateSubject } from '@/api/subject-profile'
import EmptyState from '@/components/common/EmptyState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import PracticeResultQuestionDetail from '@/components/practice/PracticeResultQuestionDetail.vue'
import SubjectEvaluationPopup from '@/components/subject-profile/SubjectEvaluationPopup.vue'
import { usePracticeResult } from '@/composables/usePracticeResult'
import { RESULT_STATUS_LABELS, SUBJECTIVE_SELF_GRADE_OPTIONS } from '@/constants/practice'
import { questionTypeLabels } from '@/generated/domain-values'
import { useAuthStore } from '@/stores/auth'
import type {
  PracticeResultQuestion,
  PracticeResultQuestionStatus,
  SubjectiveSelfGradeRating,
  UserSubjectEvaluation,
} from '@/types'
import { resolvePracticeReturn, returnToPracticeList } from '@/utils/browse/navigation'
import { formatQuestionText, isChoiceQuestionType } from '@/utils/practice/question'
import { estimateSubjectiveSelfGrade } from '@/utils/practice/result'
import { showSuccessToast } from '@/utils/toast'

const props = defineProps<{ paperId: string; submissionId: string }>()

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const {
  result,
  loading,
  loadError,
  submittingSelfGrade,
  selfGradeError,
  loadResult,
  submitSelfGrade,
} = usePracticeResult({
  paperId: () => props.paperId,
  submissionId: () => props.submissionId,
  subjectName: () => (typeof route.query.subjectName === 'string' ? route.query.subjectName : ''),
})

type ResultFilter = 'all' | 'review' | 'subjective'

const filter = ref<ResultFilter>('all')
const selectedQuestionId = ref('')
const questionHeading = useTemplateRef('questionHeading')
const navigationHeading = useTemplateRef('navigationHeading')
const selfGradeRatings = ref<Record<string, SubjectiveSelfGradeRating>>({})
const adjustingScore = ref(false)
const evaluationPopupOpen = ref(false)
const latestEvaluation = ref<UserSubjectEvaluation | null>(null)
const evaluatingSubject = ref(false)
let evaluationRequest = 0

const statusStyles: Record<PracticeResultQuestionStatus, string> = {
  correct: 'bg-success/10 text-success dark:bg-success/15',
  wrong: 'bg-error/10 text-error dark:bg-error/15',
  unanswered: 'bg-base-200/65 text-base-content/70 dark:bg-base-300/45',
  pending: 'bg-warning/10 text-warning dark:bg-warning/15',
  graded: 'bg-primary/10 text-primary dark:bg-primary/15',
}

const legendLabels: Record<PracticeResultQuestionStatus, string> = {
  correct: '正确',
  wrong: '错误',
  unanswered: '未答',
  pending: '待评分',
  graded: '已判分',
}

const legendDotStyles: Record<PracticeResultQuestionStatus, string> = {
  correct: 'bg-success',
  wrong: 'bg-error',
  unanswered: 'border border-base-300 bg-base-100 dark:bg-base-200',
  pending: 'bg-warning',
  graded: 'bg-primary',
}

const questions = computed(() => result.value?.questions ?? [])
const subjectiveQuestions = computed(() =>
  questions.value.filter((question) => !isChoiceQuestionType(question.questionType)),
)
const reviewQuestions = computed(() =>
  questions.value.filter((question) => {
    if (question.status !== 'graded') return question.status !== 'correct'
    const grading = question.subjectiveGrading
    return grading && (grading.reason || grading.score < grading.maxScore)
  }),
)
const filters = computed(() => [
  { id: 'all' as const, label: '全部', questions: questions.value },
  { id: 'review' as const, label: '需复习', questions: reviewQuestions.value },
  { id: 'subjective' as const, label: '主观判分', questions: subjectiveQuestions.value },
])
const visibleFilters = computed(() =>
  filters.value.filter((option) => option.id !== 'subjective' || option.questions.length > 0),
)
const filteredQuestions = computed(
  () => filters.value.find((option) => option.id === filter.value)?.questions ?? [],
)
const activeIndex = computed(() =>
  Math.max(
    0,
    filteredQuestions.value.findIndex((question) => question.id === selectedQuestionId.value),
  ),
)
const activeQuestion = computed(() => filteredQuestions.value[activeIndex.value])
const statuses = computed(() => [
  ...new Set(filteredQuestions.value.map((question) => question.status)),
])

const questionGroups = computed(() => {
  const groups = new Map<number, PracticeResultQuestion[]>()
  for (const question of filteredQuestions.value) {
    const sectionIndex = question.sectionIndex ?? -1
    const entries = groups.get(sectionIndex) ?? []
    entries.push(question)
    groups.set(sectionIndex, entries)
  }
  return [...groups.entries()].map(([sectionIndex, items]) => ({
    sectionIndex,
    name: result.value?.sections?.[sectionIndex]?.name || '题目',
    items,
  }))
})

const activeSection = computed(() => {
  const index = activeQuestion.value?.sectionIndex
  return index === undefined ? undefined : result.value?.sections?.[index]
})
const optionalAnswerCount = computed(() => {
  const section = activeSection.value
  if (!section || !section.answerCount || section.answerCount >= section.questionIds.length) {
    return undefined
  }
  return section.answerCount
})
const answeredSubjective = computed(() =>
  subjectiveQuestions.value.filter((question) => question.userAnswer.trim()),
)
const showSelfGrade = computed(
  () =>
    filter.value === 'subjective' &&
    answeredSubjective.value.length > 0 &&
    (adjustingScore.value || result.value?.subjectiveScore === null),
)
const ratedCount = computed(
  () => answeredSubjective.value.filter((question) => selfGradeRatings.value[question.id]).length,
)
const allRated = computed(
  () => ratedCount.value > 0 && ratedCount.value === answeredSubjective.value.length,
)
const nextUnrated = computed(() => {
  const unrated = answeredSubjective.value.filter(
    (question) => !selfGradeRatings.value[question.id],
  )
  return (
    unrated.find((question) => question.index > (activeQuestion.value?.index ?? 0)) ?? unrated[0]
  )
})
const scorePreview = computed(() =>
  result.value && allRated.value
    ? estimateSubjectiveSelfGrade(result.value, selfGradeRatings.value)
    : null,
)

const scoreHeadline = computed(() => {
  const current = result.value
  if (!current) return null
  if (current.score !== null) return { value: current.score, unit: '分', label: '综合得分' }
  if (current.objectiveScore !== null) {
    return { value: current.objectiveScore, unit: '分', label: '客观得分' }
  }
  if (current.correctCount + current.wrongCount > 0) {
    return { value: current.accuracy, unit: '%', label: '客观正确率' }
  }
  return null
})

const showScoreBreakdown = computed(
  () =>
    result.value !== null &&
    result.value.objectiveScore !== null &&
    result.value.subjectiveScore !== null,
)

const elapsedText = computed(() => {
  const seconds = result.value?.elapsedSeconds
  if (typeof seconds !== 'number') return ''
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return minutes > 0 ? `${minutes}分${rest}秒` : `${rest}秒`
})

async function selectQuestion(question: PracticeResultQuestion | undefined) {
  if (!question) return
  selectedQuestionId.value = question.id
  await nextTick()
  questionHeading.value?.focus({ preventScroll: true })
  questionHeading.value?.scrollIntoView({ block: 'nearest' })
}

function goToQuestionList() {
  navigationHeading.value?.focus({ preventScroll: true })
  navigationHeading.value?.scrollIntoView({ block: 'start' })
}

async function handleSubmitSelfGrade() {
  if (!allRated.value) return
  const ok = await submitSelfGrade(selfGradeRatings.value)
  if (ok) {
    adjustingScore.value = false
    selfGradeRatings.value = {}
    showSuccessToast('主观评分已更新，得分与科目画像已同步')
  }
}

async function evaluateAfterPractice() {
  const subjectCode = result.value?.subjectCode
  if (!subjectCode || evaluatingSubject.value) return
  const request = ++evaluationRequest
  const token = auth.session?.token
  evaluatingSubject.value = true
  try {
    const evaluation = await evaluateSubject(subjectCode, { triggerType: 'practice' })
    if (request !== evaluationRequest || token !== auth.session?.token) return
    latestEvaluation.value = evaluation
    evaluationPopupOpen.value = true
  } catch {
    // 请求层已显示错误。
  } finally {
    if (request === evaluationRequest) evaluatingSubject.value = false
  }
}

function openRecommendedPaper(paperId: string) {
  void router.push({
    name: 'practice',
    params: { paperId },
    query: {
      subjectName: result.value?.subjectName || undefined,
      returnTo: resolvePracticeReturn(route.query, 'practice'),
    },
  })
}

function returnToPractice() {
  returnToPracticeList(router, resolvePracticeReturn(route.query, 'practice'))
}

watch(
  [() => props.paperId, () => props.submissionId, () => auth.session?.token],
  () => {
    selectedQuestionId.value = ''
    filter.value = 'all'
    selfGradeRatings.value = {}
    adjustingScore.value = false
    evaluationPopupOpen.value = false
    latestEvaluation.value = null
    evaluatingSubject.value = false
    evaluationRequest++
  },
  { flush: 'sync' },
)
onScopeDispose(() => evaluationRequest++)
</script>

<template>
  <section
    class="min-h-dvh bg-base-200/80 pb-[calc(1.5rem+env(safe-area-inset-bottom))] dark:bg-base-100"
  >
    <PageHeader title="练习报告" back-label="返回练习" @back="returnToPractice" />

    <div
      class="space-y-3 px-4 pt-[calc(3.75rem+env(safe-area-inset-top))] md:px-6 md:pt-[calc(4.5rem+env(safe-area-inset-top))]"
    >
      <div
        v-if="loading"
        class="space-y-3"
        role="status"
        aria-live="polite"
        aria-label="正在加载练习报告"
      >
        <div class="rounded-2xl bg-base-100 dark:bg-base-200">
          <div class="flex items-start justify-between gap-4 px-4 py-3.5 md:px-5">
            <div class="min-w-0 flex-1 space-y-2">
              <span
                class="block h-3 w-20 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"
              ></span>
              <span
                class="block h-5 w-48 animate-pulse rounded bg-base-200 dark:bg-base-300/60"
              ></span>
              <span
                class="block h-3.5 w-32 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"
              ></span>
            </div>
            <div class="space-y-1.5 text-right">
              <span class="block h-8 w-14 animate-pulse rounded-xl bg-primary/10"></span>
              <span
                class="ml-auto block h-3 w-12 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"
              ></span>
            </div>
          </div>
          <div
            class="flex items-center justify-between gap-4 border-t border-base-content/[0.06] px-4 py-3 dark:border-base-content/[0.08] md:px-5"
          >
            <div class="grid flex-1 grid-cols-4 gap-2 sm:flex sm:gap-6">
              <div v-for="i in 4" :key="i" class="space-y-1.5">
                <span
                  class="block h-3 w-9 animate-pulse rounded bg-base-200/75 dark:bg-base-300/45"
                ></span>
                <span
                  class="block h-4 w-7 animate-pulse rounded bg-base-200 dark:bg-base-300/60"
                ></span>
              </div>
            </div>
            <span class="h-8 w-20 shrink-0 animate-pulse rounded-lg bg-primary/10"></span>
          </div>
        </div>
        <div class="grid items-start gap-3 md:grid-cols-[17rem_minmax(0,1fr)]">
          <div class="space-y-3 rounded-2xl bg-base-100 p-4 dark:bg-base-200">
            <span
              class="block h-4 w-20 animate-pulse rounded bg-base-200 dark:bg-base-300/60"
            ></span>
            <span
              class="block h-10 w-full animate-pulse rounded-xl bg-base-200/75 dark:bg-base-300/45"
            ></span>
            <div class="grid grid-cols-6 gap-1.5 pt-1">
              <span
                v-for="i in 12"
                :key="i"
                class="size-7 animate-pulse rounded-full bg-base-200/75 dark:bg-base-300/45"
              ></span>
            </div>
          </div>
          <div class="space-y-3.5 rounded-2xl bg-base-100 p-4 dark:bg-base-200 md:p-5">
            <div class="flex gap-2">
              <span class="h-4 w-16 animate-pulse rounded bg-base-200 dark:bg-base-300/60"></span>
              <span
                class="h-4 w-14 animate-pulse rounded-full bg-base-200/75 dark:bg-base-300/45"
              ></span>
            </div>
            <div class="space-y-2">
              <span
                class="block h-4 w-full animate-pulse rounded bg-base-200 dark:bg-base-300/60"
              ></span>
              <span
                class="block h-4 w-3/4 animate-pulse rounded bg-base-200 dark:bg-base-300/60"
              ></span>
            </div>
            <span
              class="block h-14 w-full animate-pulse rounded-xl bg-base-200/75 dark:bg-base-300/45"
            ></span>
            <div class="space-y-2.5 pt-1">
              <span
                v-for="i in 3"
                :key="i"
                class="block h-8 w-full animate-pulse rounded-lg bg-base-200/60 dark:bg-base-300/35"
              ></span>
            </div>
          </div>
        </div>
      </div>
      <div v-else-if="loadError || !result" class="rounded-2xl bg-base-100 dark:bg-base-200">
        <EmptyState
          :icon="CircleAlert"
          tone="error"
          title="报告加载失败"
          description="请检查网络后重试"
          action-label="重试"
          embedded
          @action="loadResult"
        />
      </div>

      <template v-else>
        <section class="rounded-2xl bg-base-100 dark:bg-base-200" aria-label="成绩概览">
          <div
            class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-4 py-3.5 md:px-5"
          >
            <div class="min-w-0">
              <p v-if="result.subjectName" class="text-xs font-medium text-base-content/55">
                {{ result.subjectName }}
              </p>
              <h2
                class="text-base font-semibold leading-snug tracking-tight wrap-anywhere text-base-content md:text-lg"
              >
                {{ result.paperName }}
              </h2>
              <p
                v-if="showScoreBreakdown || elapsedText"
                class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-base-content/55"
              >
                <template v-if="showScoreBreakdown">
                  <span>客观 {{ result.objectiveScore }} 分</span>
                  <span>主观 {{ result.subjectiveScore }} 分</span>
                </template>
                <span v-if="elapsedText" class="inline-flex items-center gap-1"
                  ><Clock3 :size="13" aria-hidden="true" />{{ elapsedText }}</span
                >
              </p>
            </div>
            <div v-if="scoreHeadline" class="text-right">
              <p class="text-3xl leading-none font-bold tracking-tight tabular-nums text-primary">
                {{ scoreHeadline.value
                }}<span class="ml-0.5 text-xs font-medium text-base-content/55">{{
                  scoreHeadline.unit
                }}</span>
              </p>
              <p class="mt-1.5 text-[11px] font-medium text-base-content/55">
                {{ scoreHeadline.label }}
              </p>
            </div>
          </div>

          <div
            class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-base-content/[0.06] px-4 py-3 dark:border-base-content/[0.08] md:px-5"
          >
            <dl class="grid min-w-0 flex-1 grid-cols-4 gap-x-2 sm:flex sm:gap-x-6">
              <div>
                <dt class="text-[11px] font-medium text-base-content/55">已作答</dt>
                <dd
                  class="mt-1 text-base font-semibold leading-none tabular-nums text-base-content"
                >
                  {{ result.answeredCount }}/{{ result.totalCount }}
                </dd>
              </div>
              <div>
                <dt class="text-[11px] font-medium text-base-content/55">正确</dt>
                <dd
                  class="mt-1 text-base font-semibold leading-none tabular-nums"
                  :class="result.correctCount > 0 ? 'text-success' : 'text-base-content/30'"
                >
                  {{ result.correctCount }}
                </dd>
              </div>
              <div>
                <dt class="text-[11px] font-medium text-base-content/55">错误</dt>
                <dd
                  class="mt-1 text-base font-semibold leading-none tabular-nums"
                  :class="result.wrongCount > 0 ? 'text-error' : 'text-base-content/30'"
                >
                  {{ result.wrongCount }}
                </dd>
              </div>
              <div>
                <dt class="text-[11px] font-medium text-base-content/55">未答</dt>
                <dd
                  class="mt-1 text-base font-semibold leading-none tabular-nums"
                  :class="
                    result.unansweredCount > 0 ? 'text-base-content/70' : 'text-base-content/30'
                  "
                >
                  {{ result.unansweredCount }}
                </dd>
              </div>
            </dl>
            <button
              v-if="result.subjectCode"
              type="button"
              class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary transition-all duration-150 active:scale-[0.97] active:bg-primary/15 disabled:opacity-50 dark:bg-primary/15"
              :disabled="evaluatingSubject"
              @click="evaluateAfterPractice"
            >
              <span
                v-if="evaluatingSubject"
                class="loading loading-spinner loading-xs"
                aria-hidden="true"
              ></span>
              <TrendingUp v-else :size="14" aria-hidden="true" />
              {{ evaluatingSubject ? '评估中…' : '评估科目' }}
            </button>
          </div>
        </section>

        <div class="grid items-start gap-3 md:grid-cols-[17rem_minmax(0,1fr)]">
          <section
            class="min-w-0 rounded-2xl bg-base-100 dark:bg-base-200"
            aria-labelledby="result-navigation"
          >
            <div class="px-4 pt-3.5">
              <h2
                id="result-navigation"
                ref="navigationHeading"
                tabindex="-1"
                class="scroll-mt-16 text-[15px] font-semibold leading-tight tracking-tight focus:outline-none"
              >
                作答明细
              </h2>
              <div
                class="mt-2.5 flex gap-1 rounded-xl bg-base-200/65 p-1 dark:bg-base-300/45"
                role="group"
                aria-label="作答筛选"
              >
                <button
                  v-for="option in visibleFilters"
                  :key="option.id"
                  type="button"
                  class="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs transition-all duration-150 active:scale-[0.97]"
                  :class="
                    filter === option.id
                      ? 'bg-base-100 font-semibold text-base-content dark:bg-base-200'
                      : 'font-medium text-base-content/55 hover:bg-base-100/60 active:bg-base-100/75 dark:hover:bg-base-200/60 dark:active:bg-base-200/75'
                  "
                  :aria-pressed="filter === option.id"
                  @click="filter = option.id"
                >
                  {{ option.label }}
                  <span class="tabular-nums">{{ option.questions.length }}</span>
                </button>
              </div>
            </div>
            <div v-if="questionGroups.length" class="space-y-3 px-4 py-3">
              <section v-for="group in questionGroups" :key="group.sectionIndex">
                <h3 class="mb-2 text-xs font-medium wrap-anywhere text-base-content/55">
                  {{ group.name }}
                </h3>
                <div
                  class="grid grid-cols-[repeat(auto-fill,minmax(1.875rem,1fr))] justify-items-center gap-x-1 gap-y-1.5"
                >
                  <button
                    v-for="question in group.items"
                    :key="question.id"
                    type="button"
                    class="relative flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-all duration-150 active:scale-95"
                    :class="[
                      statusStyles[question.status],
                      {
                        'ring-2 ring-primary ring-offset-1 ring-offset-base-100 dark:ring-offset-base-200':
                          activeQuestion?.id === question.id,
                      },
                    ]"
                    :aria-pressed="activeQuestion?.id === question.id"
                    :aria-label="`第 ${question.index} 题，${RESULT_STATUS_LABELS[question.status]}${selfGradeRatings[question.id] ? '，已选自评' : ''}`"
                    @click="selectQuestion(question)"
                  >
                    {{ question.index }}
                    <span
                      v-if="selfGradeRatings[question.id]"
                      class="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-primary"
                      aria-hidden="true"
                    ></span>
                  </button>
                </div>
              </section>
            </div>
            <div
              v-if="statuses.length"
              class="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-base-content/[0.06] px-4 py-2.5 text-[11px] font-medium dark:border-base-content/[0.08]"
            >
              <span
                v-for="status in statuses"
                :key="status"
                class="inline-flex items-center gap-1.5 text-base-content/55"
              >
                <span
                  class="size-1.5 rounded-full"
                  :class="legendDotStyles[status]"
                  aria-hidden="true"
                ></span>
                {{ legendLabels[status] }}
              </span>
            </div>
          </section>

          <article
            v-if="activeQuestion"
            class="min-w-0 overflow-hidden rounded-2xl bg-base-100 dark:bg-base-200"
            aria-labelledby="result-question"
          >
            <div class="space-y-3.5 p-4 md:p-5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs leading-snug">
                <div class="flex flex-wrap items-center gap-2 text-base-content/55">
                  <span class="font-semibold text-base-content/70"
                    >第 {{ activeQuestion.index }} 题</span
                  >
                  <span>{{ questionTypeLabels[activeQuestion.questionType] }}</span>
                  <span
                    class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    :class="statusStyles[activeQuestion.status]"
                  >
                    {{ RESULT_STATUS_LABELS[activeQuestion.status] }}
                  </span>
                </div>
                <button
                  v-if="
                    filter === 'subjective' &&
                    result.subjectiveScore !== null &&
                    answeredSubjective.length
                  "
                  type="button"
                  class="inline-flex h-8 items-center rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary transition-all duration-150 active:scale-[0.97] active:bg-primary/15 disabled:opacity-50 dark:bg-primary/15"
                  :disabled="submittingSelfGrade"
                  :aria-expanded="showSelfGrade"
                  @click="adjustingScore = !adjustingScore"
                >
                  {{ adjustingScore ? '收起微调' : '微调评分' }}
                </button>
              </div>

              <div>
                <p
                  v-if="optionalAnswerCount"
                  class="mb-2 inline-flex rounded-lg bg-info/10 px-2.5 py-1 text-xs font-medium text-info dark:bg-info/15"
                >
                  本组 {{ activeSection?.questionIds.length }} 题选 {{ optionalAnswerCount }} 题
                </p>
                <h3
                  id="result-question"
                  ref="questionHeading"
                  tabindex="-1"
                  class="scroll-mt-[calc(3.5rem+env(safe-area-inset-top))] whitespace-pre-wrap text-base font-medium leading-[1.6] wrap-anywhere text-base-content focus:outline-none"
                >
                  {{ formatQuestionText(activeQuestion.title) }}
                </h3>
              </div>

              <PracticeResultQuestionDetail :key="activeQuestion.id" :question="activeQuestion" />
            </div>

            <form
              v-if="showSelfGrade"
              class="space-y-3 border-t border-base-content/[0.06] bg-base-200/65 px-4 py-3.5 dark:border-base-content/[0.08] dark:bg-base-300/45 md:px-5"
              @submit.prevent="handleSubmitSelfGrade"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <h4 class="text-sm font-semibold text-base-content">
                  {{ result.subjectiveScore === null ? '主观题自评' : '微调主观评分' }}
                </h4>
                <p class="text-xs tabular-nums text-base-content/55">
                  已评 {{ ratedCount }}/{{ answeredSubjective.length }} 题
                </p>
              </div>
              <fieldset
                v-if="activeQuestion.userAnswer.trim()"
                :key="activeQuestion.id"
                :disabled="submittingSelfGrade"
                class="grid grid-cols-3 gap-1.5"
              >
                <legend class="sr-only">第 {{ activeQuestion.index }} 题掌握程度</legend>
                <label
                  v-for="option in SUBJECTIVE_SELF_GRADE_OPTIONS"
                  :key="option.value"
                  class="flex min-h-10 cursor-pointer flex-wrap items-center justify-center gap-x-1 rounded-xl border px-1.5 text-center text-xs transition-all duration-150 active:scale-[0.98] focus-within:outline-2 focus-within:outline-primary"
                  :class="
                    selfGradeRatings[activeQuestion.id] === option.value
                      ? option.activeClass
                      : 'border-transparent bg-base-100 font-medium text-base-content/70 active:bg-base-200/60 dark:bg-base-200 dark:active:bg-base-300/50'
                  "
                >
                  <input
                    v-model="selfGradeRatings[activeQuestion.id]"
                    class="sr-only"
                    type="radio"
                    name="question-rating"
                    :value="option.value"
                  />
                  <span>{{ option.label }}</span>
                  <span class="tabular-nums opacity-70">{{ option.ratio }}</span>
                </label>
              </fieldset>
              <p
                v-if="scorePreview"
                class="flex flex-wrap gap-x-3 text-xs tabular-nums text-base-content/70"
              >
                <span>预计主观 {{ scorePreview.subjectiveScore }} 分</span>
                <span v-if="scorePreview.totalScore !== null" class="font-semibold text-primary"
                  >预计总分 {{ scorePreview.totalScore }} 分</span
                >
              </p>
              <p v-else class="text-xs leading-snug text-base-content/55">
                评完本次已作答的主观题后，可重新计算主观总分。
              </p>
              <p v-if="selfGradeError" role="alert" class="text-xs font-medium text-error">
                {{ selfGradeError }}
              </p>
              <div class="flex flex-wrap items-center justify-end gap-2">
                <button
                  v-if="nextUnrated && nextUnrated.id !== activeQuestion.id"
                  type="button"
                  class="inline-flex h-9 items-center rounded-xl bg-base-100 px-3 text-xs font-medium text-primary transition-all duration-150 active:scale-[0.97] dark:bg-base-200"
                  @click="selectQuestion(nextUnrated)"
                >
                  去评第 {{ nextUnrated.index }} 题
                </button>
                <button
                  type="submit"
                  class="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-content transition-all duration-150 active:scale-[0.98] active:opacity-90 disabled:opacity-50"
                  :disabled="submittingSelfGrade || !allRated"
                >
                  <span
                    v-if="submittingSelfGrade"
                    class="loading loading-spinner loading-xs"
                    aria-hidden="true"
                  ></span>
                  {{
                    submittingSelfGrade
                      ? '提交中…'
                      : result.subjectiveScore === null
                        ? '提交自评'
                        : '确认微调'
                  }}
                </button>
              </div>
            </form>

            <nav
              aria-label="题目切换"
              class="grid grid-cols-3 items-center gap-1 border-t border-base-content/[0.06] px-3 py-2 dark:border-base-content/[0.08]"
            >
              <button
                type="button"
                class="flex h-10 items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-base-content/70 transition-all duration-150 active:scale-[0.98] active:bg-base-200/60 disabled:opacity-35 dark:active:bg-base-300/50"
                :disabled="activeIndex === 0"
                @click="selectQuestion(filteredQuestions[activeIndex - 1])"
              >
                <ChevronLeft :size="16" aria-hidden="true" />上一题
              </button>
              <button
                type="button"
                class="flex h-10 items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium tabular-nums text-base-content/70 transition-all duration-150 active:scale-[0.97] active:bg-base-200/60 md:hidden dark:active:bg-base-300/50"
                @click="goToQuestionList"
              >
                <ListOrdered :size="15" aria-hidden="true" />题号 {{ activeIndex + 1 }}/{{
                  filteredQuestions.length
                }}
              </button>
              <span class="hidden text-center text-xs tabular-nums text-base-content/55 md:block"
                >{{ activeIndex + 1 }} / {{ filteredQuestions.length }}</span
              >
              <button
                type="button"
                class="flex h-10 items-center justify-end gap-1 rounded-xl px-2.5 text-sm font-medium text-base-content/70 transition-all duration-150 active:scale-[0.98] active:bg-base-200/60 disabled:opacity-35 dark:active:bg-base-300/50"
                :disabled="activeIndex >= filteredQuestions.length - 1"
                @click="selectQuestion(filteredQuestions[activeIndex + 1])"
              >
                下一题<ChevronRight :size="16" aria-hidden="true" />
              </button>
            </nav>
          </article>

          <div v-else class="rounded-2xl bg-base-100 dark:bg-base-200">
            <EmptyState
              v-if="filter === 'review'"
              :icon="CircleCheck"
              tone="success"
              title="没有需要复习的题目"
              description="可切换「全部」浏览完整作答记录"
              embedded
            />
            <EmptyState v-else :icon="ListOrdered" tone="neutral" title="暂无作答明细" embedded />
          </div>
        </div>
      </template>
    </div>

    <SubjectEvaluationPopup
      v-if="result?.subjectCode"
      v-model="evaluationPopupOpen"
      :subject-code="result.subjectCode"
      :subject-name="result.subjectName"
      :initial-evaluation="latestEvaluation"
      @open-paper="openRecommendedPaper"
      @open-mistakes="router.push({ name: 'mistakes' })"
    />
  </section>
</template>
